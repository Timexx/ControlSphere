package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/maintainer/agent/platform"
)

const (
	scanInterval    = 30 * time.Minute
	scanRetry       = 5 * time.Minute // after a scan that did not reach the server
	scanSendTimeout = 3 * time.Minute
	// The monitoring of Windows starts with its first poll after 10 s
	loginStartTimeout = 20 * time.Second
)

type PackageInfo = platform.PackageInfo
type ScanSummary = platform.PackageSummary
type SecurityFinding = platform.SecurityFinding
type SecurityEvent = platform.SecurityEvent
type CheckStatus = platform.CheckStatus

// ScanPayload is the result of a scan. A check that failed has a status in
// Checks and no results, which is not the same as "nothing found".
type ScanPayload struct {
	MachineID         string                 `json:"machineId"`
	Packages          []PackageInfo          `json:"packages,omitempty"`
	Summary           *ScanSummary           `json:"summary,omitempty"`
	ConfigFindings    []SecurityFinding      `json:"configFindings"`
	IntegrityFindings []SecurityFinding      `json:"integrityFindings"`
	Checks            map[string]CheckStatus `json:"checks"`
}

// scanState makes sure that only one scan runs at a time.
type scanState struct {
	mu      sync.Mutex
	running bool
	next    time.Time
}

func (s *scanState) begin(due bool) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.running || (due && time.Now().Before(s.next)) {
		return false
	}
	s.running = true
	return true
}

func (s *scanState) end(ok bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.running = false
	s.next = time.Now().Add(scanInterval)
	if !ok {
		s.next = time.Now().Add(scanRetry)
	}
}

// startScan runs a scan in the background, unless one is running already.
// With due it only does so if the last one is long enough ago.
func (a *Agent) startScan(due bool) {
	if a.machineID() == "" || !a.scan.begin(due) {
		return
	}
	go func() {
		ok := false
		defer func() { a.scan.end(ok) }()
		if err := a.runScan(); err != nil {
			log.Printf("Security scan failed: %v", err)
			a.sendScanProgress("failed", 0, 0, time.Now())
			return
		}
		ok = true
	}()
}

func (a *Agent) runScan() error {
	started := time.Now()
	progress := func(phase string, percent int) {
		var eta int64
		if percent > 5 {
			elapsed := time.Since(started)
			eta = int64((elapsed * time.Duration(100-percent) / time.Duration(percent)).Seconds()) + 1
		}
		a.sendScanProgress(phase, percent, eta, started)
	}
	payload := ScanPayload{
		MachineID: a.machineID(),
		Checks:    map[string]CheckStatus{},
	}

	progress("inventory", 5)
	packages, summary, err := platform.Current.CollectPackages()
	switch {
	case err != nil:
		log.Printf("Package list could not be read: %v", err)
		payload.Checks["packages"] = CheckStatus{Status: platform.CheckError, Detail: fmt.Sprintf("%.200s", err.Error()), At: time.Now()}
	case len(packages) == 0:
		payload.Checks["packages"] = CheckStatus{Status: platform.CheckUnavailable, Detail: "no supported package manager", At: time.Now()}
	default:
		payload.Packages, payload.Summary = packages, &summary
		payload.Checks["packages"] = CheckStatus{Status: platform.CheckOK, Detail: summary.Warning, At: time.Now()}
	}

	progress("integrity", 40)
	var commit func()
	payload.IntegrityFindings, payload.Checks["integrity"], commit = checkIntegrity(integrityBaselinePath())

	progress("config", 70)
	payload.ConfigFindings, payload.Checks["config"] = platform.Current.CheckConfig()
	payload.Checks["logins"] = settledLoginCheck()

	log.Printf("Security scan: %d packages, %d integrity findings, %d config findings",
		len(payload.Packages), len(payload.IntegrityFindings), len(payload.ConfigFindings))

	progress("finalizing", 80)
	if err := a.post("/api/agent/scan", payload, scanSendTimeout); err != nil {
		return err
	}
	// Only now: findings that did not arrive are found again next time
	commit()
	return nil
}

// settledLoginCheck waits for the login monitoring to get going. The status of
// a scan right after the start would otherwise stand until the next one.
func settledLoginCheck() CheckStatus {
	deadline := time.Now().Add(loginStartTimeout)
	for {
		check := platform.Current.LoginCheck()
		if check.Detail != platform.CheckStarting || time.Now().After(deadline) {
			return check
		}
		time.Sleep(100 * time.Millisecond)
	}
}

// sendScanProgress is best effort.
func (a *Agent) sendScanProgress(phase string, percent int, etaSeconds int64, started time.Time) {
	a.post("/api/agent/scan/progress", map[string]interface{}{
		"machineId":  a.machineID(),
		"phase":      phase,
		"progress":   percent,
		"etaSeconds": etaSeconds,
		"startedAt":  started.Format(time.RFC3339),
	}, 10*time.Second)
}

// reportLogins sends what the login monitoring found since the last call.
func (a *Agent) reportLogins() {
	if a.machineID() == "" {
		return
	}
	platform.Current.PollLogins(func(events []SecurityEvent) error {
		err := a.post("/api/agent/security-events", map[string]interface{}{
			"machineId": a.machineID(),
			"events":    events,
		}, 30*time.Second)
		if err == nil {
			log.Printf("Security events sent: %d", len(events))
		}
		return err
	})
}

// post sends a JSON document to the server.
func (a *Agent) post(path string, body interface{}, timeout time.Duration) error {
	base := a.httpBaseURL()
	if base == "" || a.machineID() == "" {
		return errors.New("not registered")
	}
	data, err := json.Marshal(body)
	if err != nil {
		return err
	}
	req, err := http.NewRequest(http.MethodPost, base+path, bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Agent-Secret", a.config.SecretKey)

	client := *a.httpClient
	client.Timeout = timeout
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	answer, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode >= 300 {
		return fmt.Errorf("%s: status %d: %.200q", path, resp.StatusCode, answer)
	}
	return nil
}
