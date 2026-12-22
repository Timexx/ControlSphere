package platform

import (
	"errors"
	"testing"
	"time"
)

var loginStart = time.Date(2026, 12, 22, 9, 0, 0, 0, time.UTC)

func collectLogins(t *testing.T, tracker *loginTracker, now time.Time) []SecurityEvent {
	t.Helper()
	var got []SecurityEvent
	if err := tracker.report(now, func(events []SecurityEvent) error { got = events; return nil }); err != nil {
		t.Fatal(err)
	}
	return got
}

func TestSshdLines(t *testing.T) {
	for _, test := range []struct {
		name  string
		lines []string
		want  map[string]int
	}{
		{"wrong password, with the line of PAM", []string{
			"pam_unix(sshd:auth): authentication failure; logname= uid=0 euid=0 tty=ssh ruser= rhost=10.0.0.5  user=tim",
			"Failed password for tim from 10.0.0.5 port 50000 ssh2",
			"Failed password for tim from 10.0.0.5 port 50000 ssh2",
			"Connection closed by authenticating user tim 10.0.0.5 port 50000 [preauth]",
		}, map[string]int{"10.0.0.5": 2}},
		{"unknown user counts once", []string{
			"Invalid user admin from 10.0.0.6 port 1",
			"Failed none for invalid user admin from 10.0.0.6 port 1 ssh2",
			"Failed password for invalid user admin from 10.0.0.6 port 1 ssh2",
			"Connection closed by invalid user admin 10.0.0.6 port 1 [preauth]",
		}, map[string]int{"10.0.0.6": 1}},
		{"only wrong keys", []string{
			"Connection closed by authenticating user root 10.0.0.7 port 2 [preauth]",
			"Connection closed by authenticating user root 10.0.0.7 port 3 [preauth]",
		}, map[string]int{"10.0.0.7": 2}},
		{"IPv6", []string{"Failed password for tim from fe80::1 port 4 ssh2"}, map[string]int{"fe80::1": 1}},
		{"repeated", []string{"message repeated 3 times: [ Failed password for tim from 10.0.0.8 port 5 ssh2]"}, map[string]int{"10.0.0.8": 3}},
		{"forged address in the user name", []string{
			"Invalid user x from 1.1.1.1 port 9 from 10.0.0.9 port 6",
			"Failed password for invalid user x from 1.1.1.1 port 9 ssh2 from 10.0.0.9 port 6 ssh2",
		}, map[string]int{"10.0.0.9": 1}},
		{"harmless", []string{
			"Accepted publickey for tim from 10.0.0.1 port 7 ssh2: ED25519 SHA256:abc",
			"Server listening on 0.0.0.0 port 22.",
			"Connection closed by 10.0.0.1 port 8 [preauth]",
		}, nil},
	} {
		t.Run(test.name, func(t *testing.T) {
			tracker := &loginTracker{}
			parser := sshdLog{tracker: tracker}
			for _, line := range test.lines {
				parser.line(line, loginStart)
			}
			if len(tracker.sources) != len(test.want) || len(tracker.admins) != 0 {
				t.Fatalf("sources: %v, admins: %v", tracker.sources, tracker.admins)
			}
			for ip, n := range test.want {
				if s := tracker.sources[ip]; s == nil || len(s.attempts) != n {
					t.Fatalf("%s: got %+v, want %d", ip, s, n)
				}
			}
		})
	}
}

func TestRootLogin(t *testing.T) {
	tracker := &loginTracker{}
	parser := sshdLog{tracker: tracker}
	parser.line("Accepted password for root from 10.0.0.5 port 7 ssh2", loginStart)
	got := collectLogins(t, tracker, loginStart)
	if len(got) != 1 || got[0].Type != "root_login" || got[0].Fingerprint != "root_login:10.0.0.5" || got[0].Message != "Login as root from 10.0.0.5" {
		t.Fatalf("got %+v", got)
	}
	if again := collectLogins(t, tracker, loginStart); len(again) != 0 {
		t.Fatalf("reported twice: %+v", again)
	}
}

func TestFailedLoginsInWindow(t *testing.T) {
	tracker := &loginTracker{}
	// Four per window are never reported, however long it goes on
	for i := 0; i < 40; i++ {
		tracker.failed("slow", loginStart.Add(time.Duration(i)*4*time.Minute), 1)
	}
	if got := collectLogins(t, tracker, loginStart.Add(3*time.Hour)); len(got) != 0 {
		t.Fatalf("got %+v", got)
	}
	tracker.failed("fast", loginStart, 4)
	if got := collectLogins(t, tracker, loginStart); len(got) != 0 {
		t.Fatalf("below the threshold: %+v", got)
	}
	tracker.failed("fast", loginStart, 1)
	got := collectLogins(t, tracker, loginStart)
	if len(got) != 1 || got[0].Severity != "medium" || got[0].Message != "5 failed login attempts from fast within 15 minutes" ||
		got[0].Data["source_ip"] != "fast" || got[0].Data["attempt_count"] != "5" {
		t.Fatalf("got %+v", got)
	}

	// Continued attack: once a minute, but at once if it gets more severe
	tracker.failed("fast", loginStart.Add(10*time.Second), 1)
	if got := collectLogins(t, tracker, loginStart.Add(10*time.Second)); len(got) != 0 {
		t.Fatalf("too soon: %+v", got)
	}
	tracker.failed("fast", loginStart.Add(20*time.Second), 5)
	if got := collectLogins(t, tracker, loginStart.Add(20*time.Second)); len(got) != 1 || got[0].Severity != "high" {
		t.Fatalf("got %+v", got)
	}
	// Nothing new, nothing to report
	if got := collectLogins(t, tracker, loginStart.Add(10*time.Minute)); len(got) != 0 {
		t.Fatalf("got %+v", got)
	}
}

func TestUnsentLoginsAreKept(t *testing.T) {
	tracker := &loginTracker{}
	tracker.failed("a", loginStart, 5)
	tracker.admin("root_login", "root", "b", loginStart)
	offline := errors.New("offline")
	if err := tracker.report(loginStart, func([]SecurityEvent) error { return offline }); err != offline {
		t.Fatalf("got %v", err)
	}
	if got := collectLogins(t, tracker, loginStart); len(got) != 2 {
		t.Fatalf("got %+v", got)
	}
}

func TestLoginTrackerForgets(t *testing.T) {
	tracker := &loginTracker{}
	tracker.failed("a", loginStart, 5)
	collectLogins(t, tracker, loginStart)
	collectLogins(t, tracker, loginStart.Add(2*time.Hour))
	if len(tracker.sources) != 0 {
		t.Fatalf("still known: %v", tracker.sources)
	}
}
