//go:build linux

package main

import (
	"slices"
	"strings"
	"testing"
	"time"
)

// shellServer starts an agent whose shells see an empty home directory.
func shellServer(t *testing.T) *wireServer {
	t.Helper()
	t.Setenv("HOME", t.TempDir())
	t.Setenv("HISTFILE", "") // nothing is written while the directory is removed
	return startWireAgent(t)
}

func startShell(c *wireConn, id string) {
	c.t.Helper()
	c.sendSecure("spawn_shell", "spawn_shell", id, map[string]string{"sessionId": id})
}

func typeInShell(c *wireConn, id, input string) {
	c.t.Helper()
	c.sendSecure("terminal_stdin", "terminal_input", id, map[string]string{"data": input})
}

func waitShellOutput(c *wireConn, id, want string) {
	c.t.Helper()
	var out strings.Builder
	c.next(func(m wireMessage) bool {
		if m.Type == "terminal_output" && m.SessionID == id {
			out.WriteString(m.Output)
		}
		return strings.Contains(out.String(), want)
	}, 8*time.Second)
}

func waitShellExit(c *wireConn, id string) wireMessage {
	c.t.Helper()
	return c.next(func(m wireMessage) bool {
		return m.Type == "terminal_exit" && m.SessionID == id
	}, 8*time.Second)
}

func TestTerminalReportsExitCode(t *testing.T) {
	c, _ := shellServer(t).accept()
	startShell(c, "x1")
	typeInShell(c, "x1", "exit 5\r")
	if m := waitShellExit(c, "x1"); m.ExitCode != 5 || m.Reason != "exited" {
		t.Fatalf("unexpected exit %+v", m)
	}
}

func TestUnsignedRequestsAreIgnored(t *testing.T) {
	s := shellServer(t)
	c, _ := s.accept()
	for _, msg := range []interface{}{
		map[string]interface{}{"type": "spawn_shell", "data": map[string]string{"sessionId": "u1"}},
		map[string]interface{}{"type": "trigger_scan", "data": map[string]string{}},
		secureMessage(t, "another-key", "spawn_shell", "spawn_shell", "u2", map[string]string{"sessionId": "u2"}),
		secureMessage(t, "another-key", "trigger_scan", "trigger_scan", "s", map[string]string{}),
	} {
		if err := c.ws.WriteJSON(msg); err != nil {
			t.Fatal(err)
		}
	}
	// Handled in order: once this one answers, the others are done with
	startShell(c, "u3")
	typeInShell(c, "u3", "exit 0\r")
	waitShellExit(c, "u3")
	if ids := s.agent.terminals.ids(); len(ids) != 0 {
		t.Fatalf("unsigned shells were opened: %v", ids)
	}
	if s.agent.scan.running {
		t.Fatal("an unsigned request started a scan")
	}
}

func TestTerminalCloseEndsItsProcesses(t *testing.T) {
	c, _ := shellServer(t).accept()
	startShell(c, "c1")
	duration := uniqueSleep()
	typeInShell(c, "c1", "sleep "+duration+"\r")
	waitSleep(t, duration, true, 8*time.Second)

	c.sendSecure("terminal_close", "terminal_close", "c1", struct{}{})
	closed := time.Now()
	if m := waitShellExit(c, "c1"); m.Reason != "closed" {
		t.Fatalf("unexpected exit %+v", m)
	}
	waitSleep(t, duration, false, time.Until(closed.Add(5*time.Second)))
}

func TestTerminalSurvivesReconnect(t *testing.T) {
	s := shellServer(t)
	c, _ := s.accept()
	startShell(c, "k1")
	typeInShell(c, "k1", "echo 'REA''DY'\r")
	waitShellOutput(c, "k1", "READY")
	c.ws.Close()

	c2, reg := s.accept()
	if !slices.Contains(reg.Terminals, "k1") {
		t.Fatalf("terminals after reconnect: %v", reg.Terminals)
	}
	typeInShell(c2, "k1", "echo 'STILL_''HERE'\r")
	waitShellOutput(c2, "k1", "STILL_HERE")
}

func TestOrphanedShellsAreClosed(t *testing.T) {
	var set terminalSet
	session := newTerminalSession("o1", &fakeTerminal{})
	set.add(session)
	set.serverLost(50 * time.Millisecond)
	select {
	case <-session.done:
	case <-time.After(5 * time.Second):
		t.Fatal("session was not closed")
	}
}

func TestReturningServerKeepsShells(t *testing.T) {
	var set terminalSet
	session := newTerminalSession("o2", &fakeTerminal{})
	set.add(session)
	set.serverLost(500 * time.Millisecond)
	set.serverBack()
	select {
	case <-session.done:
		t.Fatal("session was closed although the server is back")
	case <-time.After(time.Second):
	}
}

func TestInputForUnknownTerminal(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	typeInShell(c, "gone", "x")
	if m := waitShellExit(c, "gone"); m.Reason != "closed" {
		t.Fatalf("unexpected exit %+v", m)
	}
}

func TestTerminalInputIsLimited(t *testing.T) {
	session := newTerminalSession("q1", &fakeTerminal{}) // nothing takes the input
	if session.enqueue(make([]byte, maxPendingInput+1)) {
		t.Fatal("oversized input was accepted")
	}
	if !session.enqueue(make([]byte, maxPendingInput)) {
		t.Fatal("input up to the limit was refused")
	}
	if session.enqueue([]byte("x")) {
		t.Fatal("input beyond the limit was accepted")
	}
}
