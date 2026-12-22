package main

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// Connection to the server: writing, liveness, and what has to survive a
// short interruption (answers to commands, open terminals).

const (
	writeTimeout = 30 * time.Second
	pingInterval = 25 * time.Second
	readTimeout  = 90 * time.Second

	maxOutboxBytes  = 2 << 20
	resendResultFor = 2 * time.Minute
)

// agentFeatures tells the server which optional messages this agent handles.
var agentFeatures = []string{"cancel_command", "command_timeout", "terminal_close"}

// link is the state of the server connection. The zero value is "offline".
type link struct {
	mu        sync.Mutex
	conn      *websocket.Conn
	machineID string
	online    bool          // registered, not merely connected
	onlineCh  chan struct{} // closed while online

	writeMu sync.Mutex // one writer at a time
}

func (l *link) onlineChan() chan struct{} {
	if l.onlineCh == nil {
		l.onlineCh = make(chan struct{})
	}
	return l.onlineCh
}

func (a *Agent) currentConn() *websocket.Conn {
	a.link.mu.Lock()
	defer a.link.mu.Unlock()
	return a.link.conn
}

func (a *Agent) setConn(conn *websocket.Conn) {
	a.link.mu.Lock()
	defer a.link.mu.Unlock()
	a.link.conn = conn
}

func (a *Agent) closeConn() {
	if conn := a.currentConn(); conn != nil {
		conn.Close()
	}
}

func (a *Agent) machineID() string {
	a.link.mu.Lock()
	defer a.link.mu.Unlock()
	return a.link.machineID
}

func (a *Agent) setMachineID(id string) {
	a.link.mu.Lock()
	defer a.link.mu.Unlock()
	a.link.machineID = id
}

func (a *Agent) setOnline(online bool) {
	a.link.mu.Lock()
	defer a.link.mu.Unlock()
	if a.link.online == online {
		return
	}
	a.link.online = online
	if online {
		close(a.link.onlineChan())
	} else {
		a.link.onlineCh = make(chan struct{})
	}
}

// waitOnline blocks until the agent is registered; false if done came first.
func (a *Agent) waitOnline(done <-chan struct{}) bool {
	a.link.mu.Lock()
	ch := a.link.onlineChan()
	a.link.mu.Unlock()
	select {
	case <-ch:
		return true
	default:
	}
	select {
	case <-ch:
		return true
	case <-done:
		return false
	}
}

// writeJSON serializes websocket writes. After a failed write the connection
// is unusable, so it is closed; the read loop then reconnects.
func (a *Agent) writeJSON(v interface{}) error {
	a.link.writeMu.Lock()
	defer a.link.writeMu.Unlock()
	conn := a.currentConn() // only now: it may have changed while waiting
	if conn == nil {
		return fmt.Errorf("no active websocket connection")
	}
	conn.SetWriteDeadline(time.Now().Add(writeTimeout))
	if err := conn.WriteJSON(v); err != nil {
		conn.Close()
		return err
	}
	return nil
}

// watchConnection makes a dead connection fail the pending read, and keeps an
// idle but healthy one alive.
func watchConnection(ctx context.Context, conn *websocket.Conn) {
	conn.SetReadDeadline(time.Now().Add(readTimeout))
	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(readTimeout))
	})
	every(ctx, pingInterval, func() {
		// WriteControl may be called next to other writers
		conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(10*time.Second))
	})
}

// every runs fn periodically until ctx ends.
func every(ctx context.Context, interval time.Duration, fn func()) {
	go func() {
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if ctx.Err() == nil {
					fn()
				}
			}
		}
	}()
}

// ---------------------------------------------------------------------------
// Outbox: answers to commands reach the server even if the connection breaks
// ---------------------------------------------------------------------------

type outbox struct {
	mu     sync.Mutex
	queue  []CommandResponseMessage
	bytes  int
	recent []sentResult
}

// sentResult is a final answer that may have been lost in a dying connection.
type sentResult struct {
	at  time.Time
	msg CommandResponseMessage
}

func (a *Agent) sendCommandResponse(msg CommandResponseMessage) {
	a.outbox.mu.Lock()
	defer a.outbox.mu.Unlock()
	a.outbox.queue = append(a.outbox.queue, msg)
	a.outbox.bytes += len(msg.Output)
	if a.isOnline() {
		a.drainOutbox()
	}
	// Too much waiting: drop the oldest output, never a final answer
	for i := 0; a.outbox.bytes > maxOutboxBytes && i < len(a.outbox.queue); {
		if m := a.outbox.queue[i]; !m.Completed {
			a.outbox.bytes -= len(m.Output)
			a.outbox.queue = append(a.outbox.queue[:i], a.outbox.queue[i+1:]...)
			continue
		}
		i++
	}
}

func (a *Agent) isOnline() bool {
	a.link.mu.Lock()
	defer a.link.mu.Unlock()
	return a.link.online
}

func (o *outbox) remember(msg CommandResponseMessage) {
	if !msg.Completed {
		return
	}
	now := time.Now()
	kept := o.recent[:0]
	for _, r := range o.recent {
		if now.Sub(r.at) < resendResultFor {
			kept = append(kept, r)
		}
	}
	o.recent = append(kept, sentResult{now, msg})
}

// flushOutbox sends what is waiting after a (re)connect. Recent results are
// repeated: the server ignores those it already has.
func (a *Agent) flushOutbox() {
	a.outbox.mu.Lock()
	defer a.outbox.mu.Unlock()
	now := time.Now()
	for _, r := range a.outbox.recent {
		if now.Sub(r.at) < resendResultFor && a.writeJSON(r.msg) != nil {
			return
		}
	}
	a.drainOutbox()
}

// drainOutbox sends the queue in order; the caller holds outbox.mu.
func (a *Agent) drainOutbox() {
	for len(a.outbox.queue) > 0 {
		msg := a.outbox.queue[0]
		if a.writeJSON(msg) != nil {
			return
		}
		a.outbox.queue = a.outbox.queue[1:]
		a.outbox.bytes -= len(msg.Output)
		a.outbox.remember(msg)
	}
}

// pendingIDs lists commands whose final answer may not have arrived yet.
func (o *outbox) pendingIDs() []string {
	o.mu.Lock()
	defer o.mu.Unlock()
	var ids []string
	for _, m := range o.queue {
		if m.Completed {
			ids = append(ids, m.CommandID)
		}
	}
	for _, r := range o.recent {
		if time.Since(r.at) < resendResultFor {
			ids = append(ids, r.msg.CommandID)
		}
	}
	return ids
}
