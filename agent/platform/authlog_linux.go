package platform

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

const authStatePath = "/var/lib/maintainer-agent/authlog.json"

// Files are only a fallback: Debian 12 and later no longer write them.
var authLogFiles = []string{"/var/log/auth.log", "/var/log/secure", "/var/log/messages"}

var sshSyslogLine = regexp.MustCompile(` sshd(?:-session|-auth)?\[\d+\]: (.*)$`)

// authPosition is how far the log was read; it survives a restart.
type authPosition struct {
	Cursor string `json:"cursor,omitempty"`
	File   string `json:"file,omitempty"`
	Inode  uint64 `json:"inode,omitempty"`
	Offset int64  `json:"offset,omitempty"`
}

// authLog watches the logins of the SSH server. One journalctl process stays
// open: searching the journal again every few seconds takes long on machines
// with a large journal.
type authLog struct {
	start   sync.Once
	tracker loginTracker

	mu     sync.Mutex
	status CheckStatus
	pos    authPosition
	saved  authPosition
}

// begin starts watching with the first call.
func (l *authLog) begin() {
	l.start.Do(func() {
		if data, err := os.ReadFile(authStatePath); err == nil {
			json.Unmarshal(data, &l.pos)
			l.saved = l.pos
		}
		l.setStatus(CheckError, CheckStarting)
		go l.watch()
	})
}

func (l *authLog) poll(send func([]SecurityEvent) error) {
	l.begin()
	pos := l.position()
	if err := l.tracker.report(time.Now(), send); err != nil {
		log.Printf("Login events could not be sent: %v", err)
		return // the position stays, so a restart reads them again
	}
	l.save(pos)
}

func (l *authLog) position() authPosition {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.pos
}

func (l *authLog) setPosition(pos authPosition) {
	l.mu.Lock()
	l.pos = pos
	l.mu.Unlock()
}

func (l *authLog) save(pos authPosition) {
	if pos == l.saved {
		return
	}
	data, err := json.Marshal(pos)
	if err == nil {
		err = WriteFileAtomic(authStatePath, data)
	}
	if err != nil {
		log.Printf("Position in the login log could not be saved: %v", err)
		return
	}
	l.saved = pos
}

func (l *authLog) setStatus(status, detail string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.status.Status != status || l.status.Detail != detail {
		log.Printf("Login monitoring: %s %s", status, detail)
	}
	l.status = CheckStatus{Status: status, Detail: detail}
}

// check returns the current state; a running watcher was active just now.
func (l *authLog) check() CheckStatus {
	l.begin()
	l.mu.Lock()
	defer l.mu.Unlock()
	status := l.status
	status.At = time.Now()
	return status
}

func (l *authLog) watch() {
	for {
		wait := 30 * time.Second
		switch {
		case !sshInstalled():
			l.setStatus(CheckOK, "no SSH server installed")
			wait = 10 * time.Minute
		case journalAvailable():
			if err := l.followJournal(); err != nil {
				l.setStatus(CheckError, err.Error())
			}
		default:
			path := firstExisting(authLogFiles)
			if path == "" {
				l.setStatus(CheckUnavailable, "neither journal nor log file found")
				wait = 10 * time.Minute
				break
			}
			if err := l.readFile(path); err != nil {
				l.setStatus(CheckError, err.Error())
				break
			}
			l.setStatus(CheckOK, "")
			wait = 5 * time.Second
		}
		time.Sleep(wait)
	}
}

func sshInstalled() bool {
	if _, err := exec.LookPath("sshd"); err == nil {
		return true
	}
	return firstExisting([]string{"/usr/sbin/sshd", "/usr/local/sbin/sshd"}) != ""
}

func journalAvailable() bool {
	if _, err := os.Stat("/run/systemd/system"); err != nil {
		return false
	}
	_, err := exec.LookPath("journalctl")
	return err == nil
}

func firstExisting(paths []string) string {
	for _, path := range paths {
		if _, err := os.Stat(path); err == nil {
			return path
		}
	}
	return ""
}

func journalArgs(cursor string) []string {
	args := []string{"--follow", "--no-tail", "--no-pager", "--output=json", "--output-fields=MESSAGE",
		// By unit, not by program: Debian 13 logs as sshd-session, older ones as sshd
		"-u", "ssh.service", "-u", "sshd.service", "-u", "ssh@*.service", "-u", "sshd@*.service"}
	if cursor != "" {
		return append(args, "--after-cursor="+cursor)
	}
	return append(args, fmt.Sprintf("--since=@%d", time.Now().Add(-loginWindow).Unix()))
}

// followJournal returns when journalctl ends, which it normally never does.
func (l *authLog) followJournal() error {
	cursor := l.position().Cursor
	cmd := exec.Command("journalctl", journalArgs(cursor)...)
	// Must not outlive the agent. The signal is tied to the starting thread.
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	cmd.SysProcAttr = &syscall.SysProcAttr{Pdeathsig: syscall.SIGTERM}
	var stderr bytes.Buffer
	cmd.Stderr = &limitedWriter{w: &stderr, left: 2000}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("journalctl: %w", err)
	}
	// A bad option or an unusable cursor ends it at once
	running := time.AfterFunc(3*time.Second, func() { l.setStatus(CheckOK, "") })
	entries := l.readJournal(stdout)
	running.Stop()
	io.Copy(io.Discard, stdout)
	err = cmd.Wait()
	if entries == 0 && cursor != "" {
		l.setPosition(authPosition{})
	}
	detail := strings.TrimSpace(strings.SplitN(stderr.String(), "\n", 2)[0])
	if detail == "" && err != nil {
		detail = err.Error()
	}
	return errors.New(strings.TrimSpace("journalctl ended " + detail))
}

type journalEntry struct {
	Cursor   string          `json:"__CURSOR"`
	Realtime string          `json:"__REALTIME_TIMESTAMP"`
	Message  json.RawMessage `json:"MESSAGE"`
}

// text returns the message, which journalctl writes as a list of numbers if
// it is not valid UTF-8.
func (e journalEntry) text() string {
	var s string
	if json.Unmarshal(e.Message, &s) == nil {
		return s
	}
	var numbers []int
	if json.Unmarshal(e.Message, &numbers) != nil {
		return ""
	}
	raw := make([]byte, len(numbers))
	for i, n := range numbers {
		raw[i] = byte(n)
	}
	return string(raw)
}

func (l *authLog) readJournal(r io.Reader) (entries int) {
	parser := sshdLog{tracker: &l.tracker}
	reader := bufio.NewReaderSize(r, 64<<10)
	for {
		line, err := reader.ReadBytes('\n')
		if err != nil {
			return entries
		}
		var entry journalEntry
		if json.Unmarshal(line, &entry) != nil || entry.Cursor == "" {
			continue
		}
		at := time.Now()
		if micros, err := strconv.ParseInt(entry.Realtime, 10, 64); err == nil {
			at = time.UnixMicro(micros)
		}
		parser.line(entry.text(), at)
		entries++
		l.setPosition(authPosition{Cursor: entry.Cursor})
	}
}

// readFile reads what was added since the last call.
func (l *authLog) readFile(path string) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return err
	}
	var inode uint64
	if stat, ok := info.Sys().(*syscall.Stat_t); ok {
		inode = stat.Ino
	}
	pos := l.position()
	first := pos.File == ""
	if pos.File != path || pos.Inode != inode || info.Size() < pos.Offset {
		pos = authPosition{File: path, Inode: inode}
	}
	if first {
		// The lines carry no usable year or zone, so old ones would count as new
		pos.Offset = info.Size()
	}
	if _, err := file.Seek(pos.Offset, io.SeekStart); err != nil {
		return err
	}
	parser := sshdLog{tracker: &l.tracker}
	reader := bufio.NewReader(file)
	for {
		line, err := reader.ReadString('\n')
		if err != nil {
			break // an unfinished line is read next time
		}
		pos.Offset += int64(len(line))
		if m := sshSyslogLine.FindStringSubmatch(strings.TrimRight(line, "\r\n")); m != nil {
			parser.line(m[1], time.Now())
		}
	}
	l.setPosition(pos)
	return nil
}

type limitedWriter struct {
	w    io.Writer
	left int
}

func (l *limitedWriter) Write(p []byte) (int, error) {
	if n := min(l.left, len(p)); n > 0 {
		l.w.Write(p[:n])
		l.left -= n
	}
	return len(p), nil
}
