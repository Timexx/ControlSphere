package platform

import (
	"fmt"
	"sync"
	"time"
)

const (
	loginWindow       = 15 * time.Minute
	loginThreshold    = 5
	loginReportEvery  = time.Minute // per source, unless it gets more severe
	loginForgetAfter  = time.Hour
	loginMaxSources   = 10000
	loginMaxPerSource = 1000
)

// loginTracker counts failed logins per source in a sliding window and turns
// them into events. Attempts are judged by their own time, so what happened
// while the agent was down is recognised as well.
type loginTracker struct {
	mu      sync.Mutex
	sources map[string]*loginSource
	admins  map[string]*adminLogin
}

type loginSource struct {
	attempts []time.Time
	peak     int // highest count since the last report
	pending  bool
	reported time.Time
	rank     int
}

type adminLogin struct {
	eventType string
	account   string
	source    string
	count     int
	last      time.Time
}

func (t *loginTracker) failed(source string, at time.Time, times int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.sources == nil {
		t.sources = map[string]*loginSource{}
	}
	s := t.sources[source]
	if s == nil {
		if len(t.sources) >= loginMaxSources {
			return
		}
		s = &loginSource{}
		t.sources[source] = s
	}
	for ; times > 0; times-- {
		s.attempts = append(s.attempts, at)
	}
	start := 0
	for start < len(s.attempts) && at.Sub(s.attempts[start]) > loginWindow {
		start++
	}
	if over := len(s.attempts) - loginMaxPerSource; over > start {
		start = over
	}
	s.attempts = append([]time.Time(nil), s.attempts[start:]...)
	if n := len(s.attempts); n >= loginThreshold {
		s.pending = true
		s.peak = max(s.peak, n)
	}
}

func (t *loginTracker) admin(eventType, account, source string, at time.Time) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.admins == nil {
		t.admins = map[string]*adminLogin{}
	}
	key := eventType + ":" + source
	a := t.admins[key]
	if a == nil {
		if len(t.admins) >= loginMaxSources {
			return
		}
		a = &adminLogin{eventType: eventType, account: account, source: source}
		t.admins[key] = a
	}
	a.count++
	a.last = at
}

func loginSeverity(count int) (string, int) {
	switch {
	case count >= 50:
		return "critical", 3
	case count >= 10:
		return "high", 2
	}
	return "medium", 1
}

// report hands new events to send. They count as reported only if send
// succeeds; otherwise the next call offers them again.
func (t *loginTracker) report(now time.Time, send func([]SecurityEvent) error) error {
	t.mu.Lock()
	var events []SecurityEvent
	reported := map[*loginSource]int{}
	for source, s := range t.sources {
		if !s.pending {
			if n := len(s.attempts); n == 0 || now.Sub(s.attempts[n-1]) > loginForgetAfter {
				delete(t.sources, source)
			}
			continue
		}
		severity, rank := loginSeverity(s.peak)
		if now.Sub(s.reported) < loginReportEvery && rank <= s.rank {
			continue
		}
		reported[s] = s.peak
		events = append(events, SecurityEvent{
			Type:     "failed_auth",
			Severity: severity,
			Message: fmt.Sprintf("%d failed login attempts from %s within %d minutes",
				s.peak, source, int(loginWindow.Minutes())),
			Fingerprint: "failed_auth:" + source,
			Data: map[string]string{
				"source_ip":     source,
				"attempt_count": fmt.Sprint(s.peak),
				"last_attempt":  s.attempts[len(s.attempts)-1].UTC().Format(time.RFC3339),
			},
		})
	}
	admins := t.admins
	t.admins = nil
	for _, a := range admins {
		events = append(events, SecurityEvent{
			Type:        a.eventType,
			Severity:    "medium",
			Message:     fmt.Sprintf("Login as %s from %s", a.account, a.source),
			Fingerprint: a.eventType + ":" + a.source,
			Data: map[string]string{
				"source_ip":   a.source,
				"login_count": fmt.Sprint(a.count),
				"last_login":  a.last.UTC().Format(time.RFC3339),
			},
		})
	}
	t.mu.Unlock()
	if len(events) == 0 {
		return nil
	}

	err := send(events)

	t.mu.Lock()
	defer t.mu.Unlock()
	if err != nil {
		for key, a := range admins {
			if newer := t.admins[key]; newer != nil {
				newer.count += a.count
			} else {
				if t.admins == nil {
					t.admins = map[string]*adminLogin{}
				}
				t.admins[key] = a
			}
		}
		return err
	}
	for s, peak := range reported {
		_, s.rank = loginSeverity(peak)
		s.reported = now
		// More may have arrived while sending
		if s.peak == peak {
			s.pending, s.peak = false, 0
		}
	}
	return nil
}
