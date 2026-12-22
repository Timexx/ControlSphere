//go:build linux

package main

import (
	"net/http"
	"testing"
	"time"
)

// startWireAgent runs an agent against a test server, with reconnects.
func startWireAgent(t *testing.T) *wireServer {
	t.Helper()
	s := newWireServer(t)
	a := &Agent{
		config:     Config{ServerURL: s.url, SecretKey: wireKey},
		httpClient: &http.Client{Timeout: 5 * time.Second},
		seenNonces: map[string]time.Time{},
		scan:       scanState{next: time.Now().Add(time.Hour)}, // no real scan during tests
	}
	s.agent = a
	done := make(chan struct{})
	stopped := make(chan struct{})
	go func() {
		defer close(stopped)
		for {
			if a.connect() == nil {
				a.run()
			}
			select {
			case <-done:
				return
			case <-time.After(100 * time.Millisecond):
			}
		}
	}()
	t.Cleanup(func() {
		close(done)
		a.stopWork()
		a.closeConn()
		<-stopped
	})
	return s
}
