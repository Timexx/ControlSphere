package main

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"strings"
	"sync"
	"testing"
	"time"
)

type fakeTerminal struct {
	mu      sync.Mutex
	written bytes.Buffer
}

func (f *fakeTerminal) Read(p []byte) (int, error) { return 0, os.ErrClosed }
func (f *fakeTerminal) Write(p []byte) (int, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.written.Write(p)
}
func (f *fakeTerminal) String() string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.written.String()
}
func (f *fakeTerminal) Resize(cols, rows int) error { return nil }
func (f *fakeTerminal) Close() error                { return nil }
func (f *fakeTerminal) Wait() int                   { select {} }

func captureLog(t *testing.T) *bytes.Buffer {
	t.Helper()
	var buf bytes.Buffer
	log.SetOutput(&buf)
	t.Cleanup(func() { log.SetOutput(os.Stderr) })
	return &buf
}

// secureMessage builds a message like the server does; the payload travels as
// a JSON string.
func secureMessage(t *testing.T, key, wireType, signedType, sessionID string, payload interface{}) Message {
	t.Helper()
	inner, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	quoted, _ := json.Marshal(string(inner))
	ts := time.Now().UTC().Format(time.RFC3339)
	nonce := fmt.Sprintf("n%d", time.Now().UnixNano())
	signed := fmt.Sprintf(`{"type":"%s","sessionId":"%s","machineId":"m1","payload":%s,"nonce":"%s","timestamp":"%s"}`,
		signedType, sessionID, quoted, nonce, ts)
	mac := hmac.New(sha256.New, []byte(key))
	mac.Write([]byte(signed))
	data, err := json.Marshal(SecureMessageData{
		SessionID: sessionID, MachineID: "m1", Payload: quoted, Nonce: nonce, Timestamp: ts,
		HMAC: hex.EncodeToString(mac.Sum(nil)),
	})
	if err != nil {
		t.Fatal(err)
	}
	return Message{Type: wireType, Data: data}
}

// Terminal input regularly contains sudo passwords and must never be logged,
// neither on success nor when the signature is wrong.
func TestTerminalInputIsNotLogged(t *testing.T) {
	const word = "geheimes-testwort"
	for _, signKey := range []string{"right-key", "wrong-key"} {
		t.Run(signKey, func(t *testing.T) {
			buf := captureLog(t)
			term := &fakeTerminal{}
			a := &Agent{
				config:     Config{SecretKey: "right-key"},
				seenNonces: map[string]time.Time{},
			}
			session := newTerminalSession("s1", term)
			a.terminals.add(session)
			go session.writeLoop()
			a.handleMessage(secureMessage(t, signKey, "terminal_stdin", "terminal_input", "s1", map[string]string{"data": word}))

			time.Sleep(100 * time.Millisecond) // written by the session's own goroutine
			session.close()
			if got := term.String(); (got == word) != (signKey == "right-key") {
				t.Fatalf("terminal received %q", got)
			}
			if strings.Contains(buf.String(), word) {
				t.Fatalf("terminal input was logged:\n%s", buf.String())
			}
		})
	}
}

func TestRejectedCommandIsNotLogged(t *testing.T) {
	const word = "geheimes-testwort"
	buf := captureLog(t)
	a := &Agent{config: Config{SecretKey: "right-key"}, seenNonces: map[string]time.Time{}}
	a.handleMessage(secureMessage(t, "wrong-key", "execute_command", "execute_command", "s1",
		map[string]string{"commandId": "c1", "command": "echo " + word}))
	if strings.Contains(buf.String(), word) {
		t.Fatalf("command was logged:\n%s", buf.String())
	}
}

func TestSecretKeyIsNotLogged(t *testing.T) {
	buf := captureLog(t)
	key := normalizeSecretKey("legacy-key-in-an-old-format")
	if strings.Contains(buf.String(), key[:8]) || strings.Contains(buf.String(), "legacy") {
		t.Fatalf("key material was logged:\n%s", buf.String())
	}
}
