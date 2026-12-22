package main

import (
	"log"
	"sync"
	"time"

	"github.com/maintainer/agent/platform"
)

// Interactive shells opened from the browser.

const (
	maxPendingInput = 1 << 20
	// Shells are kept this long while the server is unreachable
	orphanedShellLimit = 60 * time.Second
	inputDroppedNotice = "\r\n[Eingabe verworfen: Das laufende Programm nimmt keine Eingaben an]\r\n"
)

// TerminalExitMessage tells the server that a shell is gone.
type TerminalExitMessage struct {
	Type      string `json:"type"`
	SessionID string `json:"sessionId"`
	ExitCode  int    `json:"exitCode"`
	Reason    string `json:"reason"` // exited | closed | spawn_failed
	Error     string `json:"error,omitempty"`
}

type terminalSession struct {
	id   string
	term platform.Terminal

	mu      sync.Mutex
	pending [][]byte // input in the order it arrived
	bytes   int
	closed  bool

	wake      chan struct{}
	done      chan struct{}
	closeOnce sync.Once
}

func newTerminalSession(id string, term platform.Terminal) *terminalSession {
	return &terminalSession{id: id, term: term, wake: make(chan struct{}, 1), done: make(chan struct{})}
}

// enqueue never blocks: the shell may not be reading, and other messages
// (also those of other shells) must go on.
func (s *terminalSession) enqueue(data []byte) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.bytes+len(data) > maxPendingInput {
		return false
	}
	s.pending = append(s.pending, data)
	s.bytes += len(data)
	select {
	case s.wake <- struct{}{}:
	default:
	}
	return true
}

func (s *terminalSession) writeLoop() {
	for {
		select {
		case <-s.done:
			return
		case <-s.wake:
		}
		for {
			s.mu.Lock()
			if len(s.pending) == 0 {
				s.mu.Unlock()
				break
			}
			data := s.pending[0]
			s.pending = s.pending[1:]
			s.mu.Unlock()
			_, err := s.term.Write(data)
			s.mu.Lock()
			s.bytes -= len(data)
			s.mu.Unlock()
			if err != nil {
				log.Printf("Failed to write to terminal %s: %v", short(s.id), err)
				return
			}
		}
	}
}

// close ends the shell; closed marks that it did not exit by itself.
func (s *terminalSession) close() {
	s.mu.Lock()
	s.closed = true
	s.mu.Unlock()
	s.closeOnce.Do(func() {
		close(s.done)
		s.term.Close()
	})
}

type terminalSet struct {
	mu       sync.Mutex
	sessions map[string]*terminalSession
	orphan   *time.Timer
}

func (t *terminalSet) add(s *terminalSession) bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	if _, exists := t.sessions[s.id]; exists {
		return false
	}
	if t.sessions == nil {
		t.sessions = make(map[string]*terminalSession)
	}
	t.sessions[s.id] = s
	return true
}

func (t *terminalSet) get(id string) *terminalSession {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.sessions[id]
}

func (t *terminalSet) remove(id string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	delete(t.sessions, id)
}

func (t *terminalSet) ids() []string {
	t.mu.Lock()
	defer t.mu.Unlock()
	ids := make([]string, 0, len(t.sessions))
	for id := range t.sessions {
		ids = append(ids, id)
	}
	return ids
}

func (t *terminalSet) closeAll() {
	t.mu.Lock()
	all := make([]*terminalSession, 0, len(t.sessions))
	for _, s := range t.sessions {
		all = append(all, s)
	}
	t.mu.Unlock()
	for _, s := range all {
		s.close()
	}
}

// serverLost starts the countdown for shells nobody can see any more;
// serverBack stops it.
func (t *terminalSet) serverLost(limit time.Duration) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.orphan != nil || len(t.sessions) == 0 {
		return
	}
	t.orphan = time.AfterFunc(limit, func() {
		log.Printf("Server not reachable for %v, closing open shells", limit)
		t.closeAll()
	})
}

func (t *terminalSet) serverBack() {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.orphan != nil {
		t.orphan.Stop()
		t.orphan = nil
	}
}

func (a *Agent) spawnShell(data SpawnShellData) {
	log.Printf("Spawning shell for session: %s", short(data.SessionID))
	if data.SessionID == "" || a.terminals.get(data.SessionID) != nil {
		log.Printf("Ignoring spawn_shell without or with a used session id")
		return
	}
	term, err := platform.Current.SpawnTerminal()
	if err != nil {
		log.Printf("Failed to spawn terminal: %v", err)
		a.sendTerminal(TerminalExitMessage{
			Type: "terminal_exit", SessionID: data.SessionID, ExitCode: 1, Reason: "spawn_failed", Error: err.Error(),
		})
		return
	}
	a.runTerminal(newTerminalSession(data.SessionID, term))
}

func (a *Agent) runTerminal(s *terminalSession) {
	if !a.terminals.add(s) {
		s.close()
		return
	}
	go s.writeLoop()

	readerDone := make(chan struct{})
	go func() {
		defer close(readerDone)
		var text utf8Chunker
		buf := make([]byte, 8192)
		for {
			n, err := s.term.Read(buf)
			if n > 0 && !a.sendTerminalOutput(s, text.push(buf[:n])) {
				return
			}
			if err != nil { // EIO after the shell has ended is normal
				a.sendTerminalOutput(s, text.flush())
				return
			}
		}
	}()

	go func() {
		code := s.term.Wait()
		select { // the last lines
		case <-readerDone:
		case <-s.done:
		case <-time.After(2 * time.Second):
		}
		s.mu.Lock()
		reason := "exited"
		if s.closed {
			reason = "closed"
		}
		s.mu.Unlock()
		s.close()
		a.terminals.remove(s.id)
		log.Printf("Shell of session %s ended (%s, exit code %d)", short(s.id), reason, code)
		a.sendTerminal(TerminalExitMessage{Type: "terminal_exit", SessionID: s.id, ExitCode: code, Reason: reason})
	}()
}

// sendTerminalOutput holds output back while the server is unreachable. The
// shell then simply waits, and nothing is lost.
func (a *Agent) sendTerminalOutput(s *terminalSession, text string) bool {
	if text == "" {
		return true
	}
	for {
		if !a.waitOnline(s.done) {
			return false
		}
		err := a.writeJSON(TerminalOutputMessage{Type: "terminal_output", SessionID: s.id, Output: text})
		if err == nil {
			return true
		}
		select { // the read loop notices the broken connection as well
		case <-s.done:
			return false
		case <-time.After(200 * time.Millisecond):
		}
	}
}

func (a *Agent) sendTerminal(v interface{}) {
	if err := a.writeJSON(v); err != nil {
		log.Printf("Failed to send terminal message: %v", err)
	}
}

func (a *Agent) terminalStdin(data TerminalStdinData) {
	s := a.terminals.get(data.SessionID)
	if s == nil {
		log.Printf("Input for unknown terminal session %s", short(data.SessionID))
		a.sendTerminal(TerminalExitMessage{Type: "terminal_exit", SessionID: data.SessionID, ExitCode: 1, Reason: "closed"})
		return
	}
	if !s.enqueue([]byte(data.Data)) {
		log.Printf("Terminal %s does not take input, dropped %d bytes", short(s.id), len(data.Data))
		a.sendTerminal(TerminalOutputMessage{Type: "terminal_output", SessionID: s.id, Output: inputDroppedNotice})
	}
}

func (a *Agent) terminalResize(data TerminalResizeData) {
	if data.Cols < 1 || data.Cols > 1000 || data.Rows < 1 || data.Rows > 1000 {
		return
	}
	if s := a.terminals.get(data.SessionID); s != nil {
		s.term.Resize(data.Cols, data.Rows)
	}
}

func (a *Agent) terminalClose(sessionID string) {
	if s := a.terminals.get(sessionID); s != nil {
		log.Printf("Closing shell of session %s", short(sessionID))
		s.close()
	}
}
