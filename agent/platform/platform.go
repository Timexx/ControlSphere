// Package platform provides an OS-abstraction layer for the Maintainer Agent.
// Each supported operating system implements the Platform interface with its
// own files (platform_linux.go, platform_windows.go, …). The active
// implementation is selected at compile time via Go build tags.
package platform

import (
	"os"
	"os/exec"
	"time"
)

// Terminal represents an interactive pseudo-terminal session.
// On Linux this wraps a PTY (*os.File), on Windows a ConPTY handle.
type Terminal interface {
	// Read reads output from the terminal.
	Read(p []byte) (n int, err error)
	// Write sends input to the terminal.
	Write(p []byte) (n int, err error)
	// Resize changes the terminal dimensions.
	Resize(cols, rows int) error
	// Close terminates the terminal session and everything started in it.
	Close() error
	// Wait blocks until the shell has ended and returns its exit code.
	Wait() int
}

// Port describes a listening network port.
type Port struct {
	Port    int    `json:"port"`
	Proto   string `json:"proto"`
	Service string `json:"service"`
	State   string `json:"state"`
}

// OSInfo describes the operating system of the host.
type OSInfo struct {
	Distro  string `json:"distro"`
	Release string `json:"release"`
	Kernel  string `json:"kernel"`

	// From /etc/os-release, empty elsewhere
	ID        string `json:"id,omitempty"`        // "debian", "ubuntu", …
	VersionID string `json:"versionId,omitempty"` // "13", "22.04", …
	IDLike    string `json:"idLike,omitempty"`
	Codename  string `json:"codename,omitempty"`
}

// PackageInfo describes an installed software package.
type PackageInfo struct {
	Name    string   `json:"name"`
	Version string   `json:"version"`
	Manager string   `json:"manager,omitempty"`
	Status  string   `json:"status,omitempty"`
	CveIds  []string `json:"cveIds,omitempty"`

	// Security advisories name the source package, not the binary one
	SourceName    string `json:"sourceName,omitempty"`
	SourceVersion string `json:"sourceVersion,omitempty"`
	Arch          string `json:"arch,omitempty"`
}

// PackageSummary summarises a package scan result.
type PackageSummary struct {
	Total           int `json:"total"`
	Updates         int `json:"updates"`
	SecurityUpdates int `json:"securityUpdates"`

	// Warning explains why the update status may be out of date
	Warning string `json:"warning,omitempty"`
}

// Results of a single security check.
const (
	CheckOK          = "ok"
	CheckUnavailable = "unavailable" // cannot work on this machine
	CheckError       = "error"       // should work, but failed
)

// CheckStarting is the detail of a check that is about to work.
const CheckStarting = "starting"

// CheckStatus tells whether a security check really looked at anything, so
// that "no findings" is never mistaken for "not checked".
type CheckStatus struct {
	Status string    `json:"status"`
	Detail string    `json:"detail,omitempty"`
	At     time.Time `json:"at"`
}

// SecurityFinding represents a config drift or integrity issue.
type SecurityFinding struct {
	TargetPath string `json:"targetPath"`
	Message    string `json:"message"`
	Severity   string `json:"severity"`
	Expected   string `json:"expected,omitempty"`
	Actual     string `json:"actual,omitempty"`
	Hash       string `json:"hash,omitempty"`

	// For integrity findings: "modified", "added", "removed", or "package"
	// for everything a package update changed
	Kind     string   `json:"kind,omitempty"`
	Packages []string `json:"packages,omitempty"`
	Paths    []string `json:"paths,omitempty"`
}

// SecurityEvent represents a general security event such as a failed login.
type SecurityEvent struct {
	Type        string            `json:"type"`
	Severity    string            `json:"severity"`
	Message     string            `json:"message"`
	Data        map[string]string `json:"data,omitempty"`
	Fingerprint string            `json:"fingerprint,omitempty"`
}

// Platform is the main interface that each OS must implement.
type Platform interface {
	// ---------- Identity & paths ----------

	// ConfigPath returns the default agent configuration file path.
	ConfigPath() string

	// RuntimePlatform returns the platform identifier ("linux", "windows", …).
	RuntimePlatform() string

	// ---------- Terminal ----------

	// SpawnTerminal starts an interactive shell session and returns a Terminal.
	SpawnTerminal() (Terminal, error)

	// ---------- Command execution ----------

	// ShellCommand returns the command + args used to evaluate a single shell
	// expression, e.g. []string{"/bin/bash", "-c"} for Linux or
	// []string{"powershell.exe", "-Command"} for Windows.
	ShellCommand() []string

	// PrepareCommand sets a command up, before it starts, so that it can be
	// ended together with its child processes.
	PrepareCommand(cmd *exec.Cmd)

	// TerminateCommand ends a started command and its children: politely
	// first, by force after grace.
	TerminateCommand(cmd *exec.Cmd, grace time.Duration)

	// ExitCode maps the state of an ended process to a shell-like exit code.
	ExitCode(state *os.ProcessState) int

	// ---------- OS info ----------

	// GetOSInfo returns operating system identification data.
	GetOSInfo() OSInfo

	// GetOutboundIP returns the primary outbound IP address of the host.
	GetOutboundIP() string

	// ---------- Metrics ----------

	// RootDiskPath returns the disk path used for the primary partition metric
	// (e.g. "/" on Linux, "C:\\" on Windows).
	RootDiskPath() string

	// ---------- Networking ----------

	// CollectPorts returns currently listening TCP/UDP ports.
	CollectPorts() []Port

	// ---------- Packages ----------

	// CollectPackages enumerates installed packages and available updates.
	CollectPackages() ([]PackageInfo, PackageSummary, error)

	// ---------- Security monitoring ----------

	// CriticalFiles returns a list of file paths whose integrity should be
	// monitored for unexpected changes.
	CriticalFiles() []string

	// IntegrityRoots returns root directories to walk for file integrity
	// monitoring.
	IntegrityRoots() []string

	// IntegritySkipDirs returns directories that should be skipped during
	// filesystem integrity walks (procfs, sysfs, etc.).
	IntegritySkipDirs() map[string]bool

	// PackageFiles returns what the package manager knows about its files, or
	// nil if it cannot tell.
	PackageFiles() *PackageFiles

	// CheckConfig looks for insecure settings.
	CheckConfig() ([]SecurityFinding, CheckStatus)

	// PollLogins hands new events of the login monitoring to send. They are
	// offered again if send fails. The first call starts the monitoring.
	PollLogins(send func([]SecurityEvent) error)

	// LoginCheck tells whether the login monitoring works.
	LoginCheck() CheckStatus

	// ---------- Signal handling ----------

	// ShutdownSignals returns the OS signals the agent should listen for in
	// order to perform a graceful shutdown.
	ShutdownSignals() []os.Signal
}

// Current is the active Platform implementation, set by OS-specific init()
// functions in platform_linux.go / platform_windows.go.
var Current Platform
