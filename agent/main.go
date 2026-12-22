package main

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/maintainer/agent/platform"
	"github.com/shirou/gopsutil/v3/cpu"
	"github.com/shirou/gopsutil/v3/disk"
	"github.com/shirou/gopsutil/v3/host"
	"github.com/shirou/gopsutil/v3/mem"
)

var (
	serverURL      = flag.String("server", "ws://localhost:3000/ws/agent", "Maintainer server WebSocket URL")
	secretKey      = flag.String("key", "", "Secret key for authentication")
	configFile     = flag.String("config", "", "Path to config file (default: OS-specific)")
	svcInstall     = flag.Bool("install", false, "Install as Windows Service (Windows only)")
	svcUninstall   = flag.Bool("uninstall", false, "Uninstall Windows Service (Windows only)")
	showVersion    = flag.Bool("version", false, "Print the agent version and exit")
)

type Config struct {
	ServerURL string `json:"server_url"`
	SecretKey string `json:"secret_key"`
}

// RegisterMessage is sent during agent registration
type RegisterMessage struct {
	Type      string `json:"type"`
	Hostname  string `json:"hostname"`
	IP        string `json:"ip"`
	OSInfo    OSInfo `json:"osInfo"`
	SecretKey    string `json:"secretKey"`
	Platform     string `json:"platform"`
	AgentVersion string `json:"agentVersion"`
	Arch         string `json:"arch"`

	// What survived a reconnect, and which optional messages are understood
	Features        []string `json:"features"`
	Terminals       []string `json:"terminals"`
	RunningCommands []string `json:"runningCommands"`
}

// HeartbeatMessage is sent periodically with metrics and port data
type HeartbeatMessage struct {
	Type      string  `json:"type"`
	MachineID string  `json:"machineId"`
	Metrics   Metrics `json:"metrics"`
	Ports     []Port  `json:"ports"`
}

// TerminalOutputMessage is sent when terminal produces output
type TerminalOutputMessage struct {
	Type      string `json:"type"`
	SessionID string `json:"sessionId"`
	Output    string `json:"output"`
}

// CommandResponseMessage is sent when command execution completes
type CommandResponseMessage struct {
	Type      string `json:"type"`
	MachineID string `json:"machineId"`
	CommandID string `json:"commandId"`
	Output    string `json:"output"`
	ExitCode  int    `json:"exitCode"`
	Completed bool   `json:"completed"`
	Reason    string `json:"reason,omitempty"` // why it did not end by itself
}

// Message is the generic incoming message from server
type Message struct {
	Type      string          `json:"type"`
	Data      json.RawMessage `json:"data,omitempty"`
	MachineID string          `json:"machineId,omitempty"`
	Error     string          `json:"error,omitempty"`
}

// Type aliases — canonical definitions live in the platform package.
type OSInfo = platform.OSInfo

type DiskInfo struct {
	Path  string  `json:"path"`  // Mount point or drive letter (e.g., C:\, /dev/sda1, /home)
	Usage float64 `json:"usage"` // Percentage
	Total float64 `json:"total"` // GB
	Used  float64 `json:"used"`  // GB
}

type Metrics struct {
	CPUUsage  float64    `json:"cpuUsage"`
	RAMUsage  float64    `json:"ramUsage"`
	RAMTotal  float64    `json:"ramTotal"`
	RAMUsed   float64    `json:"ramUsed"`
	DiskUsage float64    `json:"diskUsage"` // Aggregate total for backward compat
	DiskTotal float64    `json:"diskTotal"` // Aggregate total
	DiskUsed  float64    `json:"diskUsed"`  // Aggregate total
	Disks     []DiskInfo `json:"disks"`     // Per-disk breakdown
	Uptime    uint64     `json:"uptime"`
}

type Port = platform.Port

type ExecuteCommandData struct {
	CommandID string `json:"commandId"`
	Command   string `json:"command"`

	TimeoutSeconds int `json:"timeoutSeconds,omitempty"`
}

type SpawnShellData struct {
	SessionID string `json:"sessionId"`
}

type TerminalStdinData struct {
	SessionID string `json:"sessionId"`
	Data      string `json:"data"`
}

// SecureMessageData wraps terminal commands with HMAC for integrity verification
type SecureMessageData struct {
	SessionID string      `json:"sessionId"`
	MachineID string      `json:"machineId"`
	Payload   json.RawMessage `json:"payload"` // keep raw payload bytes for deterministic HMAC
	Nonce     string      `json:"nonce"`
	Timestamp string      `json:"timestamp"`
	HMAC      string      `json:"hmac"`
}

type TerminalResizeData struct {
	SessionID string `json:"sessionId"`
	Cols      int    `json:"cols"`
	Rows      int    `json:"rows"`
}

type AuditEvent struct {
	Action    string    `json:"action"`
	Message   string    `json:"message,omitempty"`
	Severity  string    `json:"severity,omitempty"`
	Command   string    `json:"command,omitempty"`
	ExitCode  *int      `json:"exitCode,omitempty"`
	Reason    string    `json:"reason,omitempty"`
	Timestamp time.Time `json:"timestamp,omitempty"`
}

type PackageInfo = platform.PackageInfo
type ScanSummary = platform.PackageSummary
type SecurityFinding = platform.SecurityFinding
type SecurityEvent = platform.SecurityEvent

type ScanPayload struct {
	MachineID         string            `json:"machineId"`
	Packages          []PackageInfo     `json:"packages"`
	Summary           ScanSummary       `json:"summary"`
	ConfigFindings    []SecurityFinding `json:"configFindings,omitempty"`
	IntegrityFindings []SecurityFinding `json:"integrityFindings,omitempty"`
	Events            []SecurityEvent   `json:"events,omitempty"`
}

type Agent struct {
	config    Config
	link      link
	outbox    outbox
	commands  commandSet
	terminals terminalSet
	httpMu    sync.Mutex
	httpClient *http.Client
	shutdownCh chan struct{} // signals graceful shutdown (e.g. update)

	packageScanMu   sync.Mutex
	lastPackageScan time.Time

	scanProgressMu sync.Mutex
	scanStartedAt  time.Time
	
	// Security monitoring state
	fileHashes         map[string]fileHashEntry // Hash cache for integrity monitoring
	fileHashesMu       sync.Mutex
	
	// Track reported events to avoid duplicates
	reportedEvents     map[string]time.Time // fingerprint -> last reported time
	reportedEventsMu   sync.Mutex
	
	// Track cumulative failed login counts per IP (persists across scans)
	failedLoginCounts  map[string]int // IP -> total count
	failedLoginsMu     sync.Mutex

	// Nonces of verified secure messages (replay protection)
	seenNonces   map[string]time.Time
	seenNoncesMu sync.Mutex

	// Self-update state of this process (nil if no update is in flight)
	pending *pendingUpdate
}

// verifyHMAC verifies the HMAC signature of a secure message
// Returns the unwrapped payload if valid, error otherwise
func (a *Agent) verifyHMAC(secureData SecureMessageData, messageType string) (json.RawMessage, error) {
	// Reconstruct the message exactly like Node.js JSON.stringify on the server
	// Field order: type, sessionId, machineId, payload, nonce, timestamp
	// CRITICAL: payload is sent as a JSON string, so we embed it directly (already serialized)
	// Do NOT use %s with string() which would add quotes - use it as-is from the raw bytes
	
	// The payload field in secureData.Payload is already a JSON string like `{"data":"h"}`
	// We need to embed it as: "payload":{"data":"h"} (not "payload":"{\"data\":\"h\"}")
	msgToSignStr := fmt.Sprintf(
		"{\"type\":\"%s\",\"sessionId\":\"%s\",\"machineId\":\"%s\",\"payload\":%s,\"nonce\":\"%s\",\"timestamp\":\"%s\"}",
		messageType,
		secureData.SessionID,
		secureData.MachineID,
		string(secureData.Payload), // Already a JSON string, insert as-is without extra quotes
		secureData.Nonce,
		secureData.Timestamp,
	)
	msgBytes := []byte(msgToSignStr)

	// Compute expected HMAC using our secret key
	mac := hmac.New(sha256.New, []byte(a.config.SecretKey))
	mac.Write(msgBytes)
	expectedHMAC := hex.EncodeToString(mac.Sum(nil))

	// Compare HMACs (constant-time comparison to prevent timing attacks)
	if !hmac.Equal([]byte(expectedHMAC), []byte(secureData.HMAC)) {
		return nil, errSignature
	}

	// Verify timestamp (prevent replay attacks with old messages)
	msgTime, err := time.Parse(time.RFC3339, secureData.Timestamp)
	if err != nil {
		return nil, fmt.Errorf("%w: invalid timestamp", errFormat)
	}

	// Allow reasonable clock skew (default +/-5 minutes); warn if beyond 60s
	age := time.Since(msgTime)
	const maxSkew = 5 * time.Minute
	if age < -maxSkew || age > maxSkew {
		return nil, fmt.Errorf("%w: message is %v old", errClock, age)
	}
	if age < -60*time.Second || age > 60*time.Second {
		log.Printf("⚠️ clock skew detected for %s: %v (session %s)", messageType, age, short(secureData.SessionID))
	}

	// Reject replays of an already accepted message within the skew window
	if !a.rememberNonce(secureData.Nonce) {
		return nil, errReplay
	}

	return secureData.Payload, nil
}

// short returns at most the first 8 characters (safe for log output).
func short(v string) string {
	if len(v) > 8 {
		return v[:8]
	}
	return v
}

// rememberNonce records a nonce and reports whether it was new. Entries older
// than the accepted timestamp window (+margin) are pruned.
func (a *Agent) rememberNonce(nonce string) bool {
	a.seenNoncesMu.Lock()
	defer a.seenNoncesMu.Unlock()
	if a.seenNonces == nil {
		a.seenNonces = make(map[string]time.Time)
	}
	now := time.Now()
	if len(a.seenNonces) > 1000 {
		for n, t := range a.seenNonces {
			if now.Sub(t) > 11*time.Minute {
				delete(a.seenNonces, n)
			}
		}
	}
	if _, seen := a.seenNonces[nonce]; seen {
		return false
	}
	a.seenNonces[nonce] = now
	return true
}

func (a *Agent) httpBaseURL() string {
	parsed, err := url.Parse(a.config.ServerURL)
	if err != nil {
		return ""
	}

	switch parsed.Scheme {
	case "ws":
		parsed.Scheme = "http"
	case "wss":
		parsed.Scheme = "https"
	}

	parsed.Path = ""
	parsed.RawQuery = ""
	parsed.Fragment = ""

	base := strings.TrimSuffix(parsed.String(), "/")
	return base
}

// sendScanProgress posts live scan progress to the server so the UI can render ETA and phase
func (a *Agent) sendScanProgress(phase string, percent int, etaSeconds int64) {
	if a.machineID() == "" {
		return
	}
	base := a.httpBaseURL()
	if base == "" {
		return
	}

	payload := map[string]interface{}{
		"machineId":  a.machineID(),
		"phase":      phase,
		"progress":   percent,
		"etaSeconds": etaSeconds,
		"startedAt":  a.scanStartedAt.Format(time.RFC3339),
	}

	data, err := json.Marshal(payload)
	if err != nil {
		return
	}

	req, err := http.NewRequest("POST", fmt.Sprintf("%s/api/agent/scan/progress", base), bytes.NewBuffer(data))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Agent-Secret", a.config.SecretKey)

	a.httpMu.Lock()
	client := a.httpClient
	a.httpMu.Unlock()

	resp, err := client.Do(req)
	if err != nil {
		return
	}
	defer resp.Body.Close()
	io.Copy(io.Discard, resp.Body)
}

func (a *Agent) emitAudit(event AuditEvent) {
	go a.sendAudit([]AuditEvent{event})
}

func (a *Agent) sendAudit(events []AuditEvent) {
	if len(events) == 0 {
		return
	}
	if a.machineID() == "" {
		return
	}

	base := a.httpBaseURL()
	if base == "" {
		return
	}

	payload := map[string]interface{}{
		"machineId": a.machineID(),
		"events":    events,
	}

	data, err := json.Marshal(payload)
	if err != nil {
		log.Printf("Failed to marshal audit events: %v", err)
		return
	}

	req, err := http.NewRequest("POST", fmt.Sprintf("%s/api/agent/audit", base), bytes.NewBuffer(data))
	if err != nil {
		log.Printf("Failed to build audit request: %v", err)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Agent-Secret", a.config.SecretKey)

	a.httpMu.Lock()
	client := a.httpClient
	a.httpMu.Unlock()

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Audit request failed: %v", err)
		return
	}
	defer resp.Body.Close()
	io.Copy(io.Discard, resp.Body)

	if resp.StatusCode >= 300 {
		log.Printf("Audit request returned status %d", resp.StatusCode)
	}
}

func (a *Agent) sendPackageScan(packages []PackageInfo, summary ScanSummary, configFindings []SecurityFinding, integrityFindings []SecurityFinding, events []SecurityEvent) {
	if a.machineID() == "" {
		return
	}

	a.sendScanProgress("finalizing", 100, 0)

	base := a.httpBaseURL()
	if base == "" {
		return
	}

	payload := ScanPayload{
		MachineID:         a.machineID(),
		Packages:          packages,
		Summary:           summary,
		ConfigFindings:    configFindings,
		IntegrityFindings: integrityFindings,
		Events:            events,
	}

	data, err := json.Marshal(payload)
	if err != nil {
		log.Printf("Failed to marshal package scan: %v", err)
		return
	}

	req, err := http.NewRequest("POST", fmt.Sprintf("%s/api/agent/scan", base), bytes.NewBuffer(data))
	if err != nil {
		log.Printf("Failed to build scan request: %v", err)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Agent-Secret", a.config.SecretKey)

	a.httpMu.Lock()
	client := a.httpClient
	a.httpMu.Unlock()

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Scan request failed: %v", err)
		return
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	if resp.StatusCode >= 300 {
		log.Printf("Scan request returned status %d: %s", resp.StatusCode, string(body))
		return
	}

	// Log successful scan with event details
	log.Printf("✅ Scan sent successfully: %d packages, %d config findings, %d integrity findings, %d security events", 
		len(packages), len(configFindings), len(integrityFindings), len(events))

	if len(body) > 0 {
		log.Printf("Scan response: %s", string(body))
	}
}

// SecurityEventPayload for sending security events separately
type SecurityEventPayload struct {
	MachineID string          `json:"machineId"`
	Events    []SecurityEvent `json:"events"`
}

// checkAndReportSecurityEvents checks for new security events and reports them immediately
func (a *Agent) checkAndReportSecurityEvents() {
	if a.machineID() == "" {
		return
	}

	// Check auth logs for new events
	events := a.checkAuthLogIncremental()
	
	if len(events) == 0 {
		return
	}

	log.Printf("🔍 Found %d potential security events to report", len(events))

	// Filter out already reported events (within last hour)
	a.reportedEventsMu.Lock()
	newEvents := []SecurityEvent{}
	now := time.Now()
	
	for _, evt := range events {
		lastReported, exists := a.reportedEvents[evt.Fingerprint]
		// Report if never reported or if more than 1 hour since last report
		if !exists || now.Sub(lastReported) > time.Hour {
			newEvents = append(newEvents, evt)
			a.reportedEvents[evt.Fingerprint] = now
			log.Printf("  → Will report: %s (fingerprint: %s)", evt.Message, evt.Fingerprint)
		} else {
			log.Printf("  → Skipping (already reported %v ago): %s", now.Sub(lastReported), evt.Fingerprint)
		}
	}
	
	// Cleanup old entries (older than 24 hours)
	for fp, t := range a.reportedEvents {
		if now.Sub(t) > 24*time.Hour {
			delete(a.reportedEvents, fp)
		}
	}
	a.reportedEventsMu.Unlock()

	if len(newEvents) == 0 {
		log.Printf("  → No new events to report (all already reported)")
		return
	}

	log.Printf("🔔 Reporting %d new security events", len(newEvents))
	a.sendSecurityEvents(newEvents)
}

// sendSecurityEvents sends security events to the server immediately
func (a *Agent) sendSecurityEvents(events []SecurityEvent) {
	base := a.httpBaseURL()
	if base == "" {
		return
	}

	payload := SecurityEventPayload{
		MachineID: a.machineID(),
		Events:    events,
	}

	data, err := json.Marshal(payload)
	if err != nil {
		log.Printf("Failed to marshal security events: %v", err)
		return
	}

	req, err := http.NewRequest("POST", fmt.Sprintf("%s/api/agent/security-events", base), bytes.NewBuffer(data))
	if err != nil {
		log.Printf("Failed to build security events request: %v", err)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Agent-Secret", a.config.SecretKey)

	a.httpMu.Lock()
	client := a.httpClient
	a.httpMu.Unlock()

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Security events request failed: %v", err)
		return
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	if resp.StatusCode >= 300 {
		log.Printf("Security events request returned status %d: %s", resp.StatusCode, string(body))
		return
	}

	log.Printf("✅ Security events sent: %d events", len(events))
}

// checkAuthLogIncremental delegates to the platform-specific implementation
// which reads new entries from the OS auth/security log and returns events
// with fingerprints. The platform tracks its own read position internally.
func (a *Agent) checkAuthLogIncremental() []SecurityEvent {
	a.failedLoginsMu.Lock()
	events := platform.Current.CheckAuthLogIncremental(a.failedLoginCounts)
	a.failedLoginsMu.Unlock()
	return events
}

func main() {
	flag.Parse()

	if *showVersion {
		fmt.Println(Version)
		return
	}

	// Windows Service management commands
	if *svcInstall {
		if err := installService(); err != nil {
			log.Fatalf("Failed to install service: %v", err)
		}
		return
	}
	if *svcUninstall {
		if err := uninstallService(); err != nil {
			log.Fatalf("Failed to uninstall service: %v", err)
		}
		return
	}

	// If running as a Windows Service, dispatch to the SCM handler.
	// runAsService() returns false on non-Windows or when running interactively.
	if runAsService() {
		return
	}

	// Interactive / foreground mode
	runAgent()
}

// runAgent contains the main agent loop. It is called directly in foreground
// mode and from the Windows Service handler in service mode.
func runAgent() {
	log.Printf("runAgent: version=%s", Version)

	// Confirm / roll back a pending self-update before anything else
	pending := initSelfUpdate()

	// Use platform-specific default config path if not overridden
	if *configFile == "" {
		*configFile = platform.Current.ConfigPath()
	}

	log.Printf("runAgent: platform=%s, configFile=%s", runtime.GOOS, *configFile)

	config, err := loadConfig()
	if err != nil {
		log.Printf("FATAL: Failed to load config: %v", err)
		return
	}

	log.Printf("runAgent: serverURL=%s, secretKeySet=%t, platform=%s", config.ServerURL, config.SecretKey != "", runtime.GOOS)

	agent := &Agent{
		config:            config,
		httpClient:        &http.Client{Timeout: 30 * time.Second},
		fileHashes:        make(map[string]fileHashEntry),
		reportedEvents:    make(map[string]time.Time),
		failedLoginCounts: make(map[string]int),
		shutdownCh:        make(chan struct{}),
		seenNonces:        make(map[string]time.Time),
		pending:           pending,
	}

	// Handle graceful shutdown with platform-appropriate signals
	sigChan := make(chan os.Signal, 1)
	shutdownCh := agent.shutdownCh
	signal.Notify(sigChan, platform.Current.ShutdownSignals()...)

	go func() {
		<-sigChan
		log.Println("Shutting down gracefully...")
		agent.stopWork()
		close(shutdownCh)
		agent.closeConn()
		// Do NOT call os.Exit here — it bypasses the Windows Service
		// handler's proper shutdown sequence. runAgent() returns
		// once shutdownCh is closed, letting the SCM handler clean up.
	}()

	// Connect and run
	for {
		select {
		case <-shutdownCh:
			log.Println("runAgent: shutdown signal received, exiting connect loop")
			return
		default:
		}

		err := agent.connect()
		if err != nil {
			log.Printf("Connection error: %v. Retrying in 5 seconds...", err)
			select {
			case <-shutdownCh:
				return
			case <-time.After(5 * time.Second):
			}
			continue
		}

		err = agent.run()
		if err != nil {
			log.Printf("Runtime error: %v. Reconnecting in 5 seconds...", err)
		}

		select {
		case <-shutdownCh:
			return
		case <-time.After(5 * time.Second):
		}
	}
}

func loadConfig() (Config, error) {
	config := Config{}

	// Try loading from config file
	if data, err := os.ReadFile(*configFile); err == nil {
		// Strip UTF-8 BOM if present (PowerShell 5.1 writes BOM with -Encoding UTF8)
		if len(data) >= 3 && data[0] == 0xEF && data[1] == 0xBB && data[2] == 0xBF {
			log.Printf("Stripping UTF-8 BOM from config file %s", *configFile)
			data = data[3:]
		}
		if err := json.Unmarshal(data, &config); err != nil {
			log.Printf("⚠️  Failed to parse config file %s: %v", *configFile, err)
		} else {
			log.Printf("✓ Config loaded from %s", *configFile)
		}
	} else {
		log.Printf("⚠️  Config file not found at %s: %v", *configFile, err)
	}

	// Override with flags if provided
	if *serverURL != "" && *serverURL != "ws://localhost:3000/ws/agent" {
		config.ServerURL = *serverURL
	}
	if *secretKey != "" {
		config.SecretKey = *secretKey
	}

	// Defaults
	if config.ServerURL == "" {
		config.ServerURL = "ws://localhost:3000/ws/agent"
	}

	if config.SecretKey == "" {
		return config, fmt.Errorf("secret key is required - use -key flag or set in config file (config: %s)", *configFile)
	}

	// AUTO-MIGRATION: Normalize secret key to 64 hex chars
	config.SecretKey = normalizeSecretKey(config.SecretKey)

	// Save normalized config back to file if it was loaded from file
	if _, err := os.Stat(*configFile); err == nil {
		saveConfig(config)
	}

	return config, nil
}

// normalizeSecretKey ensures the secret key is exactly 64 hex characters
// If the key is shorter or in wrong format, it generates a SHA-256 hash
func normalizeSecretKey(key string) string {
	// Remove any whitespace
	key = strings.TrimSpace(key)
	
	// Check if already valid (64 hex chars)
	matched, _ := regexp.MatchString("^[a-fA-F0-9]{64}$", key)
	if matched {
		return strings.ToLower(key)
	}

	// Legacy migration: Hash the old key to create valid 64-char hex
	log.Printf("⚠️  Secret key format invalid (length: %d). Auto-migrating to SHA-256 hash...", len(key))
	
	hash := sha256.Sum256([]byte(key))
	normalized := fmt.Sprintf("%x", hash)
	
	log.Println("✓ Secret key normalized")
	return normalized
}

// saveConfig writes the config back to the config file
func saveConfig(config Config) {
	data, err := json.MarshalIndent(config, "", "  ")
	if err != nil {
		log.Printf("Warning: Failed to marshal config: %v", err)
		return
	}

	// Ensure directory exists
	dir := filepath.Dir(*configFile)
	if err := os.MkdirAll(dir, 0755); err != nil {
		log.Printf("Warning: Failed to create config directory: %v", err)
		return
	}

	// Write with secure permissions (only root can read)
	if err := os.WriteFile(*configFile, data, 0600); err != nil {
		log.Printf("Warning: Failed to save config: %v", err)
		return
	}

	log.Printf("✓ Config saved to %s", *configFile)
}

func (a *Agent) connect() error {
	log.Printf("Connecting to %s...", a.config.ServerURL)

	// Add connection timeout to prevent hanging on unreachable servers
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	dialer := *websocket.DefaultDialer
	dialer.HandshakeTimeout = 10 * time.Second

	conn, _, err := dialer.DialContext(ctx, a.config.ServerURL, nil)
	if err != nil {
		return fmt.Errorf("dial error: %w", err)
	}

	a.setOnline(false)
	a.setConn(conn)
	log.Println("Connected successfully")

	// Send registration
	return a.register()
}

func (a *Agent) register() error {
	hostname, _ := os.Hostname()
	ip := platform.Current.GetOutboundIP()
	osInfo := platform.Current.GetOSInfo()

	if selfTestSkipRegister == "1" {
		log.Println("selfTestSkipRegister=1: not registering (rollback test build)")
		return nil
	}

	msg := RegisterMessage{
		Type:         "register",
		Hostname:     hostname,
		IP:           ip,
		OSInfo:       OSInfo{Distro: osInfo.Distro, Release: osInfo.Release, Kernel: osInfo.Kernel},
		SecretKey:    a.config.SecretKey,
		Platform:     runtime.GOOS,
		AgentVersion: Version,
		Arch:         runtime.GOARCH,

		Features:        agentFeatures,
		Terminals:       a.terminals.ids(),
		RunningCommands: append(a.commands.ids(), a.outbox.pendingIDs()...),
	}

	return a.writeJSON(msg)
}

func (a *Agent) run() error {
	conn := a.currentConn()
	ctx, cancel := context.WithCancel(context.Background())
	defer func() {
		cancel()
		conn.Close()
		a.setOnline(false)
		a.terminals.serverLost(orphanedShellLimit)
	}()

	watchConnection(ctx, conn)
	every(ctx, 5*time.Second, a.sendHeartbeat)
	every(ctx, 10*time.Second, a.checkAndReportSecurityEvents)

	// Messages are handled strictly one after the other, otherwise keystrokes
	// overtake each other. Handlers must not block.
	for {
		_, raw, err := conn.ReadMessage()
		if err != nil {
			return fmt.Errorf("read error: %w", err)
		}
		conn.SetReadDeadline(time.Now().Add(readTimeout))

		var msg Message
		if err := json.Unmarshal(raw, &msg); err != nil {
			log.Printf("Ignoring malformed message (%d bytes)", len(raw))
			continue
		}
		a.handleMessage(msg)
	}
}

// stopWork ends commands and shells before the process exits.
func (a *Agent) stopWork() {
	a.terminals.closeAll()
	a.commands.stopAll(reasonShutdown, 6*time.Second)
}

func (a *Agent) sendHeartbeat() {
	if a.machineID() == "" {
		// Cannot send heartbeat without machine ID
		return
	}

	metrics := collectMetrics()
	ports := platform.Current.CollectPorts()

	msg := HeartbeatMessage{
		Type:      "heartbeat",
		MachineID: a.machineID(),
		Metrics:   metrics,
		Ports:     ports,
	}

	err := a.writeJSON(msg)
	if err != nil {
		log.Printf("Failed to send heartbeat: %v", err)
	}

	a.maybeRunPackageScan()
}

func (a *Agent) handleMessage(msg Message) {
	switch msg.Type {
	case "registered":
		id := msg.MachineID
		if id == "" && len(msg.Data) > 0 {
			var payload struct {
				MachineID string `json:"machineId"`
			}
			if err := json.Unmarshal(msg.Data, &payload); err == nil {
				id = payload.MachineID
			}
		}
		if id == "" {
			return
		}
		a.setMachineID(id)
		log.Printf("Registered with machine ID: %s", id)
		a.onRegistered()
		a.terminals.serverBack()
		a.setOnline(true)
		a.flushOutbox()

	case "execute_command":
		var data ExecuteCommandData
		if _, err := a.openSecure(msg, "execute_command", &data); err != nil {
			a.rejectCommand(msg, err)
			return
		}
		a.executeCommand(data)

	case "cancel_command":
		var data ExecuteCommandData
		if _, err := a.openSecure(msg, "cancel_command", &data); err != nil {
			log.Printf("⚠️ Rejected cancel_command: %v", err)
			return
		}
		a.cancelCommand(data.CommandID)

	case "update_agent":
		var upd UpdateAgentPayload
		if _, err := a.openSecure(msg, "update_agent", &upd); err != nil {
			a.rejectCommand(msg, err)
			return
		}
		go a.handleUpdateAgent(upd) // downloads for up to minutes

	case "spawn_shell":
		var data SpawnShellData
		if err := json.Unmarshal(msg.Data, &data); err != nil {
			log.Printf("Failed to unmarshal spawn_shell: %v", err)
			return
		}
		a.spawnShell(data)

	case "terminal_stdin":
		var data TerminalStdinData
		// Server signs stdin envelopes with the logical type "terminal_input"
		envelope, err := a.openSecure(msg, "terminal_input", &data)
		if err != nil {
			log.Printf("⚠️ Rejected terminal_input: %v", err)
			return
		}
		data.SessionID = envelope.SessionID
		a.terminalStdin(data)

	case "terminal_resize":
		var data TerminalResizeData
		envelope, err := a.openSecure(msg, "terminal_resize", &data)
		if err != nil {
			log.Printf("⚠️ Rejected terminal_resize: %v", err)
			return
		}
		data.SessionID = envelope.SessionID
		a.terminalResize(data)

	case "terminal_close":
		envelope, err := a.openSecure(msg, "terminal_close", &struct{}{})
		if err != nil {
			log.Printf("⚠️ Rejected terminal_close: %v", err)
			return
		}
		a.terminalClose(envelope.SessionID)

	case "trigger_scan":
		// Immediate security scan triggered by server
		log.Printf("Security scan triggered by server")
		// Don't reset auth log position - server handles deduplication
		// This prevents re-sending old events that are already tracked
		go a.runPackageScan()

	default:
		if msg.Error != "" {
			log.Printf("⚠️ Server reported an error: %.300q", msg.Error)
			return
		}
		log.Printf("Unknown message type: %.64q", msg.Type)
	}
}

var (
	errSignature = errors.New("signature mismatch")
	errClock     = errors.New("clock differs too much from the server")
	errReplay    = errors.New("message was already used")
	errFormat    = errors.New("malformed message")
)

// openSecure verifies a signed message and decodes its payload, which travels
// as a JSON string.
func (a *Agent) openSecure(msg Message, signedType string, out interface{}) (SecureMessageData, error) {
	var envelope SecureMessageData
	if err := json.Unmarshal(msg.Data, &envelope); err != nil {
		return envelope, fmt.Errorf("%w: envelope", errFormat)
	}
	payload, err := a.verifyHMAC(envelope, signedType)
	if err != nil {
		return envelope, err
	}
	var inner string
	if err := json.Unmarshal(payload, &inner); err != nil {
		return envelope, fmt.Errorf("%w: payload", errFormat)
	}
	if err := json.Unmarshal([]byte(inner), out); err != nil {
		return envelope, fmt.Errorf("%w: payload", errFormat)
	}
	return envelope, nil
}

// rejectCommand tells the server why a command does not run. The command id
// comes from an unverified message, so it is only echoed, never acted on.
func (a *Agent) rejectCommand(msg Message, cause error) {
	log.Printf("⚠️ Rejected %s: %v", msg.Type, cause)
	reason := reasonFormat
	switch {
	case errors.Is(cause, errSignature):
		reason = reasonSignature
	case errors.Is(cause, errClock):
		reason = reasonClock
	case errors.Is(cause, errReplay):
		return // the original message is being answered
	}
	var envelope SecureMessageData
	var inner string
	var data ExecuteCommandData
	if json.Unmarshal(msg.Data, &envelope) != nil || json.Unmarshal(envelope.Payload, &inner) != nil ||
		json.Unmarshal([]byte(inner), &data) != nil || !commandIDPattern.MatchString(data.CommandID) {
		return
	}
	a.respond(data.CommandID, "", true, 1, reason)
}

func (a *Agent) maybeRunPackageScan() {
	a.packageScanMu.Lock()
	defer a.packageScanMu.Unlock()

	if time.Since(a.lastPackageScan) < 30*time.Minute {
		return
	}
	a.lastPackageScan = time.Now()

	go a.runPackageScan()
}

func (a *Agent) runPackageScan() {
	a.scanProgressMu.Lock()
	a.scanStartedAt = time.Now()
	a.scanProgressMu.Unlock()

	a.sendScanProgress("inventory", 5, 0)

	pkgs, summary, err := platform.Current.CollectPackages()
	if err != nil {
		log.Printf("Package collection failed (continuing with security checks): %v", err)
		pkgs = []platform.PackageInfo{}
		summary = platform.PackageSummary{}
	}

	eta := func(completedSteps int) int64 {
		a.scanProgressMu.Lock()
		defer a.scanProgressMu.Unlock()
		if completedSteps == 0 {
			return 20
		}
		elapsed := time.Since(a.scanStartedAt)
		avg := elapsed / time.Duration(completedSteps)
		remaining := avg * time.Duration(4-completedSteps)
		if remaining < 2*time.Second {
			remaining = 2 * time.Second
		}
		return int64(remaining.Seconds())
	}

	a.sendScanProgress("inventory", 25, eta(1))

	// Collect security findings
	integrityFindings := a.checkFileIntegrity()
	a.sendScanProgress("integrity", 50, eta(2))

	configFindings := a.checkConfigDrift()
	a.sendScanProgress("config", 75, eta(3))

	authEvents := a.checkAuthLog()

	log.Printf("Security scan: %d packages, %d integrity findings, %d config findings, %d auth events",
		len(pkgs), len(integrityFindings), len(configFindings), len(authEvents))

	a.sendPackageScan(pkgs, summary, configFindings, integrityFindings, authEvents)
}

func collectMetrics() Metrics {
	metrics := Metrics{}

	// CPU
	if cpuPercent, err := cpu.Percent(time.Second, false); err == nil && len(cpuPercent) > 0 {
		metrics.CPUUsage = cpuPercent[0]
	}

	// Memory
	if vmStat, err := mem.VirtualMemory(); err == nil {
		metrics.RAMUsage = vmStat.UsedPercent
		metrics.RAMTotal = float64(vmStat.Total) / 1024 / 1024 / 1024 // GB
		metrics.RAMUsed = float64(vmStat.Used) / 1024 / 1024 / 1024   // GB
	}

	// Disk - enumerate all partitions
	metrics.Disks = collectDiskMetrics()
	
	// Aggregate disk stats for backward compatibility
	var totalDiskTotal, totalDiskUsed float64
	for _, d := range metrics.Disks {
		totalDiskTotal += d.Total
		totalDiskUsed += d.Used
	}
	if totalDiskTotal > 0 {
		metrics.DiskTotal = totalDiskTotal
		metrics.DiskUsed = totalDiskUsed
		metrics.DiskUsage = (totalDiskUsed / totalDiskTotal) * 100
	}

	// Uptime
	if uptime, err := host.Uptime(); err == nil {
		metrics.Uptime = uptime
	}

	return metrics
}

// collectDiskMetrics enumerates all mounted partitions and returns per-disk metrics
func collectDiskMetrics() []DiskInfo {
	var disks []DiskInfo
	
	partitions, err := disk.Partitions(false) // false = exclude virtual/pseudo filesystems
	if err != nil {
		log.Printf("Failed to get disk partitions: %v", err)
		return disks
	}
	
	for _, partition := range partitions {
		// Skip invalid mount points and pseudo filesystems
		if partition.Mountpoint == "" {
			continue
		}
		
		// Get usage stats for this partition
		usageStat, err := disk.Usage(partition.Mountpoint)
		if err != nil {
			continue // Skip partitions we can't read
		}
		
		// Skip very small partitions (< 100MB) - likely boot/recovery partitions
		if usageStat.Total < 100*1024*1024 {
			continue
		}
		
		disks = append(disks, DiskInfo{
			Path:  partition.Mountpoint,
			Usage: usageStat.UsedPercent,
			Total: float64(usageStat.Total) / 1024 / 1024 / 1024,
			Used:  float64(usageStat.Used) / 1024 / 1024 / 1024,
		})
	}
	
	return disks
}

// ==================== SECURITY MONITORING ====================

// computeFileHash computes SHA256 hash of a file
func computeFileHash(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close()

	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return fmt.Sprintf("%x", h.Sum(nil)), nil
}

const (
	// integrityMaxFileSizeDefault: files larger than this are not hashed.
	integrityMaxFileSizeDefault int64 = 64 << 20
	// integrityRehashInterval: even if size+mtime are unchanged, a file is
	// re-hashed when its last real hash is older than this (detects mtime forgery).
	integrityRehashInterval = 24 * time.Hour
)

// Overridable for tests.
var (
	integrityMaxFileSize = integrityMaxFileSizeDefault
	integrityHashFunc    = computeFileHash
	integrityNow         = time.Now
)

// fileHashEntry is the per-path integrity cache entry.
type fileHashEntry struct {
	size     int64
	modTime  time.Time
	hash     string
	hashedAt time.Time
}

// collectIntegrityPaths collects the files to monitor using the platform configuration.
func collectIntegrityPaths() []string {
	return collectIntegrityPathsFrom(
		platform.Current.IntegrityRoots(),
		platform.Current.IntegritySkipDirs(),
		platform.Current.CriticalFiles(),
	)
}

// collectIntegrityPathsFrom walks the given roots (excluding skip dirs) and always adds the critical files.
func collectIntegrityPathsFrom(integrityRoots []string, integritySkipDirs map[string]bool, criticalFiles []string) []string {
	var paths []string
	seen := make(map[string]bool)

	for _, root := range integrityRoots {
		filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return nil
			}

			// Skip known virtual/ephemeral directories
			if d.IsDir() {
				if integritySkipDirs[path] {
					return filepath.SkipDir
				}
				return nil
			}

			// Skip symlinks to avoid loops
			if d.Type()&os.ModeSymlink != 0 {
				return nil
			}

			// Only include regular files
			info, err := d.Info()
			if err != nil || !info.Mode().IsRegular() {
				return nil
			}

			if !seen[path] {
				seen[path] = true
				paths = append(paths, path)
			}
			return nil
		})
	}

	// Always include the critical set to ensure they are monitored even if permissions block traversal
	for _, p := range criticalFiles {
		if !seen[p] {
			seen[p] = true
			paths = append(paths, p)
		}
	}

	return paths
}

// checkFileIntegrity monitors critical system files for changes
func (a *Agent) checkFileIntegrity() []SecurityFinding {
	a.fileHashesMu.Lock()
	defer a.fileHashesMu.Unlock()

	return checkIntegrityPaths(collectIntegrityPaths(), a.fileHashes)
}

// checkIntegrityPaths compares the given paths against the cache (which it updates)
// and returns findings for modified and removed files. The caller must hold the lock.
func checkIntegrityPaths(paths []string, cache map[string]fileHashEntry) []SecurityFinding {
	var findings []SecurityFinding
	now := integrityNow()

	for _, path := range paths {
		info, err := os.Stat(path)
		if err != nil || !info.Mode().IsRegular() {
			// File doesn't exist or not readable - skip
			continue
		}
		if info.Size() > integrityMaxFileSize {
			// Too large to hash cheaply - skip
			continue
		}

		previous, exists := cache[path]
		if exists && previous.size == info.Size() && previous.modTime.Equal(info.ModTime()) &&
			now.Sub(previous.hashedAt) < integrityRehashInterval {
			// Unchanged by size+mtime and hash is fresh: reuse stored hash
			continue
		}

		currentHash, err := integrityHashFunc(path)
		if err != nil {
			// File doesn't exist or not readable - skip
			continue
		}
		if exists && previous.hash != currentHash {
			findings = append(findings, SecurityFinding{
				TargetPath: path,
				Message:    fmt.Sprintf("File modified: %s", path),
				Severity:   "high",
				Expected:   previous.hash[:16] + "...",
				Actual:     currentHash[:16] + "...",
				Hash:       currentHash,
			})
			log.Printf("🔴 INTEGRITY ALERT: %s has been modified!", path)
		}
		// Update stored hash
		cache[path] = fileHashEntry{
			size:     info.Size(),
			modTime:  info.ModTime(),
			hash:     currentHash,
			hashedAt: now,
		}
	}

	// Detect deletions
	for storedPath := range cache {
		if _, err := os.Stat(storedPath); err != nil && os.IsNotExist(err) {
			findings = append(findings, SecurityFinding{
				TargetPath: storedPath,
				Message:    fmt.Sprintf("File removed: %s", storedPath),
				Severity:   "high",
			})
			delete(cache, storedPath)
		}
	}

	return findings
}

// checkConfigDrift checks for configuration drift from expected values
func (a *Agent) checkConfigDrift() []SecurityFinding {
	var findings []SecurityFinding

	for filePath, expectedValues := range platform.Current.ConfigExpectations() {
		content, err := os.ReadFile(filePath)
		if err != nil {
			continue
		}

		lines := strings.Split(string(content), "\n")
		actualValues := make(map[string]string)

		for _, line := range lines {
			line = strings.TrimSpace(line)
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}

			parts := strings.Fields(line)
			if len(parts) >= 2 {
				actualValues[parts[0]] = parts[1]
			}
		}

		for key, expected := range expectedValues {
			actual, exists := actualValues[key]
			if !exists {
				// Setting not found - might be using default
				continue
			}

			if !strings.EqualFold(actual, expected) {
				severity := "medium"
				if key == "PermitRootLogin" && strings.EqualFold(actual, "yes") {
					severity = "critical"
				}

				findings = append(findings, SecurityFinding{
					TargetPath: filePath,
					Message:    fmt.Sprintf("Config drift detected: %s = %s (expected: %s)", key, actual, expected),
					Severity:   severity,
					Expected:   expected,
					Actual:     actual,
				})
				log.Printf("🟡 CONFIG DRIFT: %s in %s (actual: %s, expected: %s)", key, filePath, actual, expected)
			}
		}
	}

	return findings
}

// checkAuthLog monitors authentication logs for security events (used by package scan)
// This uses the cumulative failed login counts to generate events
func (a *Agent) checkAuthLog() []SecurityEvent {
	var events []SecurityEvent

	// Use cumulative counts from the security monitoring
	a.failedLoginsMu.Lock()
	for ip, totalCount := range a.failedLoginCounts {
		if totalCount >= 3 {
			severity := "medium"
			if totalCount >= 10 {
				severity = "high"
			}
			if totalCount >= 50 {
				severity = "critical"
			}

			fingerprint := fmt.Sprintf("failed_auth:%s", ip)
			events = append(events, SecurityEvent{
				Type:        "failed_auth",
				Severity:    severity,
				Message:     fmt.Sprintf("Multiple failed login attempts detected: %d attempts from %s", totalCount, ip),
				Fingerprint: fingerprint,
				Data: map[string]string{
					"source_ip":     ip,
					"attempt_count": fmt.Sprintf("%d", totalCount),
					"fingerprint":   fingerprint,
				},
			})
		}
	}
	a.failedLoginsMu.Unlock()

	return events
}

