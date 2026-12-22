//go:build linux

package main

import (
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// These tests drive a real agent over a real WebSocket, like the server does.

const wireKey = "wire-test-key"

type wireMessage struct {
	Type            string   `json:"type"`
	SessionID       string   `json:"sessionId"`
	CommandID       string   `json:"commandId"`
	Output          string   `json:"output"`
	ExitCode        int      `json:"exitCode"`
	Completed       bool     `json:"completed"`
	Reason          string   `json:"reason"`
	Terminals       []string `json:"terminals"`
	RunningCommands []string `json:"runningCommands"`
	Features        []string `json:"features"`
}

// wireServer accepts agent connections; each connection is handed to the test.
type wireServer struct {
	t     *testing.T
	conns chan *wireConn
	agent *Agent
	url   string
}

type wireConn struct {
	t    *testing.T
	ws   *websocket.Conn
	msgs chan wireMessage
}

func newWireServer(t *testing.T) *wireServer {
	t.Helper()
	log.SetOutput(io.Discard)
	t.Cleanup(func() { log.SetOutput(os.Stderr) })
	s := &wireServer{t: t, conns: make(chan *wireConn, 4)}
	up := websocket.Upgrader{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/ws/agent") {
			w.WriteHeader(200) // audit, scans
			return
		}
		ws, err := up.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		c := &wireConn{t: t, ws: ws, msgs: make(chan wireMessage, 100000)}
		go func() {
			defer close(c.msgs)
			for {
				var m wireMessage
				if err := ws.ReadJSON(&m); err != nil {
					return
				}
				c.msgs <- m
			}
		}()
		s.conns <- c
	}))
	t.Cleanup(srv.Close)
	s.url = "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws/agent"
	return s
}

// accept waits for the agent to connect and register, and confirms it.
func (s *wireServer) accept() (*wireConn, wireMessage) {
	s.t.Helper()
	select {
	case c := <-s.conns:
		reg := c.next(func(m wireMessage) bool { return m.Type == "register" }, 5*time.Second)
		if err := c.ws.WriteJSON(map[string]string{"type": "registered", "machineId": "m1"}); err != nil {
			s.t.Fatal(err)
		}
		return c, reg
	case <-time.After(10 * time.Second):
		s.t.Fatal("agent did not connect")
	}
	return nil, wireMessage{}
}

// next returns the first message that matches; others are skipped.
func (c *wireConn) next(match func(wireMessage) bool, limit time.Duration) wireMessage {
	c.t.Helper()
	deadline := time.After(limit)
	for {
		select {
		case m, ok := <-c.msgs:
			if !ok {
				c.t.Fatal("connection closed while waiting for a message")
			}
			if match(m) {
				return m
			}
		case <-deadline:
			c.t.Fatal("no matching message in time")
		}
	}
}

func (c *wireConn) sendSecure(wireType, signedType, sessionID string, payload interface{}) {
	c.t.Helper()
	msg := secureMessage(c.t, wireKey, wireType, signedType, sessionID, payload)
	if err := c.ws.WriteJSON(msg); err != nil {
		c.t.Fatal(err)
	}
}

func (c *wireConn) command(id, command string, extra ...interface{}) {
	c.t.Helper()
	payload := map[string]interface{}{"commandId": id, "command": command}
	for i := 0; i+1 < len(extra); i += 2 {
		payload[extra[i].(string)] = extra[i+1]
	}
	c.sendSecure("execute_command", "execute_command", "s", payload)
}

// result collects the output of a command until it is reported as completed.
func (c *wireConn) result(id string, limit time.Duration) (string, wireMessage) {
	c.t.Helper()
	var out strings.Builder
	last := c.next(func(m wireMessage) bool {
		if m.Type != "command_response" || m.CommandID != id {
			return false
		}
		out.WriteString(m.Output)
		return m.Completed
	}, limit)
	return out.String(), last
}

func TestCommandReturnsAllOutput(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	const lines = 40000
	for i := 0; i < 5; i++ {
		id := fmt.Sprintf("big%d", i)
		c.command(id, fmt.Sprintf("seq 1 %d", lines))
		out, done := c.result(id, 20*time.Second)
		if got := strings.Count(out, "\n"); got != lines || !strings.HasSuffix(out, fmt.Sprintf("\n%d\n", lines)) {
			t.Fatalf("run %d: %d of %d lines", i, got, lines)
		}
		if done.ExitCode != 0 {
			t.Fatalf("exit code %d", done.ExitCode)
		}
	}
}

func TestCommandMentioningRebootRunsNormally(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	c.command("r1", "echo /var/run/reboot-required; exit 3")
	out, done := c.result("r1", 5*time.Second)
	if out != "/var/run/reboot-required\n" || done.ExitCode != 3 {
		t.Fatalf("output %q, exit code %d", out, done.ExitCode)
	}
}

func TestBackgroundProcessDoesNotBlockCommand(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	c.command("bg", "sleep 20 & echo started")
	out, done := c.result("bg", 6*time.Second)
	if out != "started\n" || done.ExitCode != 0 {
		t.Fatalf("output %q, exit code %d", out, done.ExitCode)
	}
}

func TestRejectedCommandIsAnswered(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	msg := secureMessage(t, "another-key", "execute_command", "execute_command", "s",
		map[string]string{"commandId": "bad1", "command": "echo no"})
	if err := c.ws.WriteJSON(msg); err != nil {
		t.Fatal(err)
	}
	out, done := c.result("bad1", 5*time.Second)
	if done.ExitCode == 0 || strings.Contains(out, "no\n") || done.Reason != "signature" {
		t.Fatalf("unexpected answer %+v (output %q)", done, out)
	}
}

func TestTerminalInputKeepsItsOrder(t *testing.T) {
	c, _ := startWireAgent(t).accept()
	if err := c.ws.WriteJSON(map[string]interface{}{"type": "spawn_shell", "data": map[string]string{"sessionId": "t1"}}); err != nil {
		t.Fatal(err)
	}
	// Raw mode without echo: what `head` prints is exactly what arrived.
	const total = 5000
	c.sendSecure("terminal_stdin", "terminal_input", "t1",
		map[string]string{"data": fmt.Sprintf("stty raw -echo; printf 'REA''DY'; head -c %d; printf 'EN''D'\r", total)})
	var out strings.Builder
	until := func(marker string) func(wireMessage) bool {
		return func(m wireMessage) bool {
			if m.Type == "terminal_output" && m.SessionID == "t1" {
				out.WriteString(m.Output)
			}
			return strings.Contains(out.String(), marker)
		}
	}
	c.next(until("READY"), 10*time.Second)
	out.Reset()

	var want strings.Builder
	for i := 0; i < total; i++ {
		ch := string(rune('a' + (i*7+i/26)%26))
		want.WriteString(ch)
		c.sendSecure("terminal_stdin", "terminal_input", "t1", map[string]string{"data": ch})
	}
	c.next(until("END"), 20*time.Second)
	if got := strings.SplitN(out.String(), "END", 2)[0]; got != want.String() {
		t.Fatalf("input arrived in a different order (%d of %d characters)", len(got), total)
	}
}
