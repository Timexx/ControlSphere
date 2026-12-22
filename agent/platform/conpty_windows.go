//go:build windows

package platform

import (
	"fmt"
	"os"
	"strings"
	"sync"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

// conptyTerminal is a real Windows pseudo console (Windows 10 1809 and newer):
// echo, colours, resizing and Ctrl+C work as in a local window.
type conptyTerminal struct {
	console windows.Handle
	in      *os.File // our end of the console's input
	out     *os.File // our end of the console's output
	process windows.Handle
	pid     int

	mu      sync.Mutex // guards console against use after close
	closed  bool
	exited  chan struct{}
	code    int
	closing sync.Once
}

func conptyAvailable() bool {
	kernel := windows.NewLazySystemDLL("kernel32.dll")
	return kernel.NewProc("CreatePseudoConsole").Find() == nil
}

func startConpty(args []string, cols, rows int) (_ *conptyTerminal, err error) {
	var consoleIn, ourIn, ourOut, consoleOut windows.Handle
	if err = windows.CreatePipe(&consoleIn, &ourIn, nil, 0); err != nil {
		return nil, fmt.Errorf("input pipe: %w", err)
	}
	if err = windows.CreatePipe(&ourOut, &consoleOut, nil, 0); err != nil {
		windows.CloseHandle(consoleIn)
		windows.CloseHandle(ourIn)
		return nil, fmt.Errorf("output pipe: %w", err)
	}

	var console windows.Handle
	err = windows.CreatePseudoConsole(windows.Coord{X: int16(cols), Y: int16(rows)}, consoleIn, consoleOut, 0, &console)
	// The console holds its own duplicates
	windows.CloseHandle(consoleIn)
	windows.CloseHandle(consoleOut)
	if err != nil {
		windows.CloseHandle(ourIn)
		windows.CloseHandle(ourOut)
		return nil, fmt.Errorf("CreatePseudoConsole: %w", err)
	}
	defer func() {
		if err != nil {
			windows.CloseHandle(ourIn)
			windows.CloseHandle(ourOut)
			windows.ClosePseudoConsole(console)
		}
	}()

	attributes, err := windows.NewProcThreadAttributeList(1)
	if err != nil {
		return nil, fmt.Errorf("attribute list: %w", err)
	}
	defer attributes.Delete()
	// The attribute value is the handle itself, not a pointer to it
	err = attributes.Update(windows.PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE,
		*(*unsafe.Pointer)(unsafe.Pointer(&console)), unsafe.Sizeof(console))
	if err != nil {
		return nil, fmt.Errorf("attribute: %w", err)
	}

	quoted := make([]string, len(args))
	for i, arg := range args {
		quoted[i] = syscall.EscapeArg(arg)
	}
	commandLine, err := windows.UTF16PtrFromString(strings.Join(quoted, " "))
	if err != nil {
		return nil, err
	}
	startup := windows.StartupInfoEx{ProcThreadAttributeList: attributes.List()}
	startup.Cb = uint32(unsafe.Sizeof(startup))
	// Without this the shell would inherit the redirected output of a service
	startup.Flags = windows.STARTF_USESTDHANDLES
	var info windows.ProcessInformation
	err = windows.CreateProcess(nil, commandLine, nil, nil, false,
		windows.EXTENDED_STARTUPINFO_PRESENT|windows.CREATE_UNICODE_ENVIRONMENT, nil, nil, &startup.StartupInfo, &info)
	if err != nil {
		return nil, fmt.Errorf("CreateProcess: %w", err)
	}
	windows.CloseHandle(info.Thread)

	t := &conptyTerminal{
		console: console,
		in:      os.NewFile(uintptr(ourIn), "conpty-in"),
		out:     os.NewFile(uintptr(ourOut), "conpty-out"),
		process: info.Process,
		pid:     int(info.ProcessId),
		exited:  make(chan struct{}),
	}
	go func() {
		windows.WaitForSingleObject(t.process, windows.INFINITE)
		var code uint32
		windows.GetExitCodeProcess(t.process, &code)
		windows.CloseHandle(t.process)
		t.code = int(code)
		close(t.exited)
	}()
	return t, nil
}

func (t *conptyTerminal) Read(p []byte) (int, error)  { return t.out.Read(p) }
func (t *conptyTerminal) Write(p []byte) (int, error) { return t.in.Write(p) }

func (t *conptyTerminal) Resize(cols, rows int) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.closed {
		return os.ErrClosed
	}
	return windows.ResizePseudoConsole(t.console, windows.Coord{X: int16(cols), Y: int16(rows)})
}

func (t *conptyTerminal) Wait() int {
	<-t.exited
	return t.code
}

func (t *conptyTerminal) Close() error {
	t.closing.Do(func() {
		select {
		case <-t.exited:
		default:
			killTree(t.pid)
		}
		t.mu.Lock()
		t.closed = true
		t.mu.Unlock()
		// ClosePseudoConsole flushes its output first and may wait for a
		// reader, so it must not hold up the caller. It ends the output pipe,
		// which releases a pending Read.
		go func() {
			windows.ClosePseudoConsole(t.console)
			t.in.Close()
			t.out.Close()
		}()
	})
	return nil
}
