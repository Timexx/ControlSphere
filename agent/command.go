package main

import (
	"fmt"
	"log"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/maintainer/agent/platform"
)

// Execution of single commands sent by the server.

const (
	defaultCommandTimeout = 10 * time.Minute
	maxCommandTimeout     = 6 * time.Hour
	killGrace             = 5 * time.Second
	maxCommandOutput      = 5 << 20 // later output is discarded, not collected
)

// Values of CommandResponseMessage.Reason; empty means the command ended by itself.
const (
	reasonTimeout     = "timeout"
	reasonCancelled   = "cancelled"
	reasonShutdown    = "agent_stopped" // the agent or the machine is going down
	reasonStartFailed = "start_failed"
	reasonNotRunning  = "not_running" // cancel for an unknown command
	reasonDuplicate   = "duplicate"
	reasonSignature   = "signature"
	reasonClock       = "clock"
	reasonFormat      = "format"
)

var commandIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

type runningCommand struct {
	id     string
	power  bool
	stop   chan struct{}
	mu     sync.Mutex
	reason string
}

// requestStop asks the command to end; the first reason wins.
func (c *runningCommand) requestStop(reason string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.reason == "" {
		c.reason = reason
		close(c.stop)
	}
}

func (c *runningCommand) stopReason() string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.reason
}

type commandSet struct {
	mu       sync.Mutex
	running  map[string]*runningCommand
	stopping bool
	active   sync.WaitGroup
}

// add registers a command; the reason says why it must not start.
func (s *commandSet) add(c *runningCommand) (reason string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.stopping {
		return reasonShutdown
	}
	if _, exists := s.running[c.id]; exists {
		return reasonDuplicate
	}
	if s.running == nil {
		s.running = make(map[string]*runningCommand)
	}
	s.running[c.id] = c
	s.active.Add(1)
	return ""
}

func (s *commandSet) remove(c *runningCommand) {
	s.mu.Lock()
	delete(s.running, c.id)
	s.mu.Unlock()
	s.active.Done()
}

func (s *commandSet) get(id string) *runningCommand {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.running[id]
}

func (s *commandSet) ids() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	ids := make([]string, 0, len(s.running))
	for id := range s.running {
		ids = append(ids, id)
	}
	return ids
}

// stopAll ends all commands and waits (up to limit) until they are reported.
func (s *commandSet) stopAll(reason string, limit time.Duration) {
	s.mu.Lock()
	s.stopping = true
	for _, c := range s.running {
		c.requestStop(reason)
	}
	s.mu.Unlock()
	done := make(chan struct{})
	go func() {
		s.active.Wait()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(limit):
	}
}

func (a *Agent) respond(commandID, output string, completed bool, exitCode int, reason string) {
	a.sendCommandResponse(CommandResponseMessage{
		Type:      "command_response",
		MachineID: a.machineID(),
		CommandID: commandID,
		Output:    output,
		ExitCode:  exitCode,
		Completed: completed,
		Reason:    reason,
	})
}

// commandOutput forwards output until the command is reported as finished.
type commandOutput struct {
	agent  *Agent
	id     string
	mu     sync.Mutex
	closed bool
	sent   int
	full   bool
}

func (o *commandOutput) write(text string) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if text == "" || o.closed || o.full {
		return
	}
	if o.sent+len(text) > maxCommandOutput {
		o.full = true
		text = fmt.Sprintf("\n[Ausgabe nach %d MB abgeschnitten]\n", maxCommandOutput>>20)
	}
	o.sent += len(text)
	o.agent.respond(o.id, text, false, 0, "")
}

func (o *commandOutput) finish(exitCode int, reason string) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.closed = true
	o.agent.respond(o.id, "", true, exitCode, reason)
}

// Common Linux power commands, so that one bulk job fits mixed machines.
var windowsPowerCommands = map[string]string{
	"reboot":             "shutdown /r /t 0",
	"shutdown -r now":    "shutdown /r /t 0",
	"shutdown -h now":    "shutdown /s /t 0",
	"shutdown now":       "shutdown /s /t 0",
	"poweroff":           "shutdown /s /t 0",
	"systemctl reboot":   "shutdown /r /t 0",
	"systemctl poweroff": "shutdown /s /t 0",
	"init 6":             "shutdown /r /t 0",
	"init 0":             "shutdown /s /t 0",
}

func commandTimeout(seconds int) time.Duration {
	limit := time.Duration(seconds) * time.Second
	if seconds <= 0 {
		return defaultCommandTimeout
	}
	if seconds > int(maxCommandTimeout/time.Second) {
		return maxCommandTimeout
	}
	return limit
}

// executeCommand starts the command and returns at once. Every path ends in
// exactly one completed response.
func (a *Agent) executeCommand(data ExecuteCommandData) {
	log.Printf("Executing command (id: %s, %d bytes)", data.CommandID, len(data.Command))

	run := &runningCommand{id: data.CommandID, power: isPowerCommand(data.Command), stop: make(chan struct{})}
	if reason := a.commands.add(run); reason != "" {
		log.Printf("Command %s not started: %s", data.CommandID, reason)
		if reason != reasonDuplicate { // the running one will answer for this id
			a.respond(data.CommandID, "", true, 1, reason)
		}
		return
	}

	a.emitAudit(AuditEvent{
		Action:    "COMMAND_START",
		Message:   fmt.Sprintf("Command requested: %s", data.Command),
		Severity:  "info",
		Command:   data.Command,
		Timestamp: time.Now(),
	})

	line := data.Command
	if runtime.GOOS == "windows" {
		if mapped, ok := windowsPowerCommands[strings.TrimSpace(line)]; ok {
			log.Printf("Translated Linux command to its Windows equivalent (id: %s)", data.CommandID)
			line = mapped
		}
	}

	out := &commandOutput{agent: a, id: data.CommandID}
	shell := platform.Current.ShellCommand()
	cmd := exec.Command(shell[0], append(shell[1:], line)...)
	platform.Current.PrepareCommand(cmd)

	// An own pipe instead of cmd.StdoutPipe: Wait would close that one and cut
	// off whatever has not been read yet.
	pr, pw, err := os.Pipe()
	if err == nil {
		cmd.Stdout, cmd.Stderr = pw, pw
		if err = cmd.Start(); err != nil {
			pr.Close()
		}
		pw.Close()
	}
	if err != nil {
		log.Printf("Failed to start command %s: %v", data.CommandID, err)
		out.write(fmt.Sprintf("Failed to start command: %v\n", err))
		out.finish(1, reasonStartFailed)
		a.commands.remove(run)
		return
	}

	go func() {
		defer a.commands.remove(run)
		exitCode, reason := a.superviseCommand(run, cmd, pr, out, commandTimeout(data.TimeoutSeconds))
		severity := "info"
		if exitCode != 0 {
			severity = "warn"
		}
		a.emitAudit(AuditEvent{
			Action:    "COMMAND_END",
			Message:   fmt.Sprintf("Command finished: %s", data.Command),
			Severity:  severity,
			Command:   data.Command,
			ExitCode:  &exitCode,
			Reason:    reason,
			Timestamp: time.Now(),
		})
		out.finish(exitCode, reason)
	}()
}

func (a *Agent) superviseCommand(run *runningCommand, cmd *exec.Cmd, pr *os.File, out *commandOutput, limit time.Duration) (int, string) {
	var lastRead atomic.Int64
	var sending atomic.Bool
	readerDone := make(chan struct{})
	go func() {
		defer pr.Close()
		defer close(readerDone)
		var text utf8Chunker
		buf := make([]byte, 8192)
		for {
			n, err := pr.Read(buf)
			if n > 0 {
				sending.Store(true)
				lastRead.Store(time.Now().UnixNano())
				out.write(text.push(buf[:n]))
				lastRead.Store(time.Now().UnixNano())
				sending.Store(false)
			}
			if err != nil {
				out.write(text.flush())
				return
			}
		}
	}()

	exited := make(chan struct{})
	go func() {
		cmd.Wait()
		close(exited)
	}()

	timer := time.NewTimer(limit)
	defer timer.Stop()
	select {
	case <-exited:
	case <-timer.C:
		run.requestStop(reasonTimeout)
	case <-run.stop:
	}

	reason := run.stopReason()
	if reason != "" {
		grace := killGrace
		if reason == reasonShutdown {
			grace = 2 * time.Second
		}
		platform.Current.TerminateCommand(cmd, grace)
		select {
		case <-exited:
		case <-time.After(5 * time.Second):
			log.Printf("Command %s does not react to being killed", run.id)
		}
	}

	// A background process may keep the pipe open. Wait only while output is
	// still arriving; the reader goes on discarding, so that process keeps
	// running undisturbed.
	end := time.Now()
	for waiting := true; waiting; {
		select {
		case <-readerDone:
			waiting = false
		case <-time.After(100 * time.Millisecond):
			quietSince := time.Unix(0, lastRead.Load())
			if quietSince.Before(end) {
				quietSince = end
			}
			quiet := !sending.Load() && time.Since(quietSince) > time.Second
			waiting = !quiet && time.Since(end) < 10*time.Second
		}
	}

	switch reason {
	case reasonTimeout:
		return 124, reason // like timeout(1)
	case reasonCancelled:
		return 130, reason
	case reasonShutdown:
		if run.power {
			return 0, "" // it did what it should: the machine is going down
		}
		return 143, reason
	}
	select {
	case <-exited:
		return platform.Current.ExitCode(cmd.ProcessState), ""
	default:
		return 1, ""
	}
}

func (a *Agent) cancelCommand(commandID string) {
	run := a.commands.get(commandID)
	if run == nil {
		a.respond(commandID, "", true, 1, reasonNotRunning)
		return
	}
	log.Printf("Cancelling command %s", commandID)
	run.requestStop(reasonCancelled)
}
