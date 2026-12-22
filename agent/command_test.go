//go:build linux

package main

import (
	"bytes"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

// uniqueSleep returns a sleep duration that identifies one process in /proc.
func uniqueSleep() string {
	return fmt.Sprintf("4711.%d", time.Now().UnixNano())
}

// sleepRunning reports whether a process with the arguments `sleep <duration>` exists.
func sleepRunning(duration string) bool {
	want := []byte("sleep\x00" + duration + "\x00")
	files, _ := filepath.Glob("/proc/[0-9]*/cmdline")
	for _, f := range files {
		if data, err := os.ReadFile(f); err == nil && bytes.Equal(data, want) {
			return true
		}
	}
	return false
}

func waitSleep(t *testing.T, duration string, running bool, limit time.Duration) {
	t.Helper()
	deadline := time.Now().Add(limit)
	for sleepRunning(duration) != running {
		if time.Now().After(deadline) {
			t.Fatalf("sleep %s: running is not %t after %v", duration, running, limit)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

// waitCommandOutput reads until the unfinished command has printed want.
func waitCommandOutput(c *wireConn, id, want string) {
	c.t.Helper()
	var out strings.Builder
	c.next(func(m wireMessage) bool {
		if m.Type != "command_response" || m.CommandID != id {
			return false
		}
		out.WriteString(m.Output)
		if m.Completed {
			c.t.Errorf("command %s ended early: %+v", id, m)
			return true
		}
		return strings.Contains(out.String(), want)
	}, 5*time.Second)
}

func TestCommandTimeoutKillsChildren(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	duration := uniqueSleep()
	start := time.Now()
	c.command("to", "sleep "+duration+" & wait", "timeoutSeconds", 1)
	waitSleep(t, duration, true, 3*time.Second)
	_, done := c.result("to", 9*time.Second)
	if done.ExitCode != 124 || done.Reason != "timeout" {
		t.Fatalf("unexpected answer %+v", done)
	}
	if elapsed := time.Since(start); elapsed > 8*time.Second {
		t.Fatalf("timeout took %v", elapsed)
	}
	waitSleep(t, duration, false, time.Second)
}

func TestCancelCommand(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	c.command("stop", "echo before; sleep 30")
	waitCommandOutput(c, "stop", "before\n")
	c.sendSecure("cancel_command", "cancel_command", "s", map[string]string{"commandId": "stop"})
	_, done := c.result("stop", 8*time.Second)
	if done.ExitCode != 130 || done.Reason != "cancelled" {
		t.Fatalf("unexpected answer %+v", done)
	}
}

func TestCancelUnknownCommand(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	c.sendSecure("cancel_command", "cancel_command", "s", map[string]string{"commandId": "nothing"})
	_, done := c.result("nothing", 5*time.Second)
	if !done.Completed || done.Reason != "not_running" {
		t.Fatalf("unexpected answer %+v", done)
	}
}

func TestCommandExitCodes(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	for i, tc := range []struct {
		command string
		want    int
	}{
		{"exit 7", 7},
		{"kill -9 $$", 137},
		{"no-such-command-4711", 127},
	} {
		id := fmt.Sprintf("exit%d", i)
		c.command(id, tc.command)
		_, done := c.result(id, 5*time.Second)
		if done.ExitCode != tc.want || done.Reason != "" {
			t.Errorf("%q: exit code %d, reason %q, want %d", tc.command, done.ExitCode, done.Reason, tc.want)
		}
	}
}

func TestCommandStdoutAndStderr(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	c.command("both", "echo to-stdout; echo to-stderr >&2")
	out, done := c.result("both", 5*time.Second)
	if !strings.Contains(out, "to-stdout\n") || !strings.Contains(out, "to-stderr\n") || done.ExitCode != 0 {
		t.Fatalf("output %q, exit code %d", out, done.ExitCode)
	}
}

// The 3-byte characters make sure that some 8192-byte block ends inside one.
func TestCommandOutputKeepsCharactersWhole(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	c.command("utf", "printf x; printf 'ä%.0s' {1..20000}; printf '─%.0s' {1..20000}")
	out, done := c.result("utf", 9*time.Second)
	want := "x" + strings.Repeat("ä", 20000) + strings.Repeat("─", 20000)
	if strings.ContainsRune(out, utf8.RuneError) {
		t.Fatal("output contains U+FFFD")
	}
	if out != want || done.ExitCode != 0 {
		t.Fatalf("%d of %d bytes, exit code %d", len(out), len(want), done.ExitCode)
	}
}

func TestCommandOutputLimit(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	c.command("huge", `head -c 7000000 /dev/zero | tr '\0' a`)
	out, done := c.result("huge", 9*time.Second)
	if done.ExitCode != 0 || done.Reason != "" {
		t.Fatalf("unexpected answer: exit code %d, reason %q", done.ExitCode, done.Reason)
	}
	notice := fmt.Sprintf("\n[Ausgabe nach %d MB abgeschnitten]\n", maxCommandOutput>>20)
	if !strings.HasSuffix(out, notice) {
		t.Fatalf("notice is missing (%d bytes received)", len(out))
	}
	if got := len(out) - len(notice); got > maxCommandOutput {
		t.Fatalf("%d bytes of output exceed the limit", got)
	}
}

func TestCommandSurvivesReconnect(t *testing.T) {
	s := startWireAgent(t)
	c, _ := s.accept()
	c.command("keep", "echo start; sleep 2; echo fertig")
	waitCommandOutput(c, "keep", "start\n")
	c.ws.Close()

	c2, reg := s.accept()
	if !slices.Contains(reg.RunningCommands, "keep") {
		t.Fatalf("running commands after reconnect: %v", reg.RunningCommands)
	}
	out, done := c2.result("keep", 7*time.Second)
	if !strings.Contains(out, "fertig\n") || done.ExitCode != 0 {
		t.Fatalf("output %q, exit code %d", out, done.ExitCode)
	}
}

func TestDuplicateCommandIsNotStartedAgain(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	c.command("dup", "echo start; sleep 1; echo once")
	waitCommandOutput(c, "dup", "start\n")
	c.command("dup", "echo second")
	out, done := c.result("dup", 5*time.Second)
	if out != "once\n" || done.ExitCode != 0 || done.Reason != "" {
		t.Fatalf("unexpected answer %+v (output %q)", done, out)
	}
	// Nothing more may arrive for this id.
	c.command("after", "sleep 0.5")
	c.next(func(m wireMessage) bool {
		if m.Type == "command_response" && m.CommandID == "dup" {
			t.Errorf("additional answer %+v", m)
		}
		return m.CommandID == "after" && m.Completed
	}, 5*time.Second)
}

func TestCommandTimeoutValues(t *testing.T) {
	maxSeconds := int(maxCommandTimeout / time.Second)
	for _, tc := range []struct {
		seconds int
		want    time.Duration
	}{
		{0, defaultCommandTimeout},
		{-1, defaultCommandTimeout},
		{5, 5 * time.Second},
		{maxSeconds, maxCommandTimeout},
		{maxSeconds + 1, maxCommandTimeout},
		{math.MaxInt, maxCommandTimeout},
	} {
		if got := commandTimeout(tc.seconds); got != tc.want {
			t.Errorf("commandTimeout(%d) = %v, want %v", tc.seconds, got, tc.want)
		}
	}
}

func TestUTF8ChunkerSplitCharacter(t *testing.T) {
	var c utf8Chunker
	euro := []byte("€") // three bytes
	for i, want := range []string{"", "", "€"} {
		if got := c.push(euro[i : i+1]); got != want {
			t.Fatalf("push %d returned %q, want %q", i, got, want)
		}
	}
	if got := c.flush(); got != "" {
		t.Fatalf("flush returned %q", got)
	}
}

func TestUTF8ChunkerInvalidBytesAndFlush(t *testing.T) {
	var c utf8Chunker
	for _, in := range []string{"\xff", "\x80\x80\x80\x80", "a\xfe"} {
		if got := c.push([]byte(in)); got != in {
			t.Errorf("push(%q) = %q", in, got)
		}
	}
	if got := c.push([]byte("a\xe2\x82")); got != "a" {
		t.Fatalf("push returned %q", got)
	}
	if got := c.flush(); got != "\xe2\x82" {
		t.Fatalf("flush returned %q", got)
	}
	if got := c.flush(); got != "" {
		t.Fatalf("second flush returned %q", got)
	}
}
