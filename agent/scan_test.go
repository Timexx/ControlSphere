package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/maintainer/agent/platform"
)

// brokenPlatform cannot read its packages.
type brokenPlatform struct{ platform.Platform }

func (brokenPlatform) CollectPackages() ([]platform.PackageInfo, platform.PackageSummary, error) {
	return nil, platform.PackageSummary{}, errors.New("database is locked")
}
func (brokenPlatform) IntegrityRoots() []string             { return nil }
func (brokenPlatform) IntegritySkipDirs() map[string]bool   { return nil }
func (brokenPlatform) CriticalFiles() []string              { return nil }
func (brokenPlatform) PackageFiles() *platform.PackageFiles { return nil }
func (brokenPlatform) CheckConfig() ([]platform.SecurityFinding, platform.CheckStatus) {
	return nil, platform.CheckStatus{Status: platform.CheckOK}
}
func (brokenPlatform) LoginCheck() platform.CheckStatus {
	return platform.CheckStatus{Status: platform.CheckUnavailable, Detail: "no SSH server installed"}
}

// slowLogins needs a moment to start watching.
type slowLogins struct {
	platform.Platform
	calls *int
}

func (p slowLogins) LoginCheck() platform.CheckStatus {
	if *p.calls++; *p.calls < 3 {
		return platform.CheckStatus{Status: platform.CheckError, Detail: platform.CheckStarting}
	}
	return platform.CheckStatus{Status: platform.CheckOK}
}

func TestScanWaitsForTheLoginMonitoring(t *testing.T) {
	previous := platform.Current
	platform.Current = slowLogins{previous, new(int)}
	t.Cleanup(func() { platform.Current = previous })
	if check := settledLoginCheck(); check.Status != platform.CheckOK {
		t.Fatalf("got %+v", check)
	}
}

// A failed package query must not look like a machine without packages.
func TestScanReportsFailedChecks(t *testing.T) {
	previous := platform.Current
	platform.Current = brokenPlatform{previous}
	t.Cleanup(func() { platform.Current = previous })

	var body map[string]json.RawMessage
	status := http.StatusOK
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/agent/scan" {
			json.NewDecoder(r.Body).Decode(&body)
			w.WriteHeader(status)
		}
	}))
	t.Cleanup(srv.Close)
	a := &Agent{config: Config{ServerURL: "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws/agent"}, httpClient: &http.Client{}}
	a.setMachineID("m1")

	if err := a.runScan(); err != nil {
		t.Fatal(err)
	}
	if _, sent := body["packages"]; sent {
		t.Fatalf("an empty package list was sent: %s", body["packages"])
	}
	var checks map[string]platform.CheckStatus
	json.Unmarshal(body["checks"], &checks)
	for name, want := range map[string]string{"packages": "error", "integrity": "error", "config": "ok", "logins": "unavailable"} {
		if checks[name].Status != want {
			t.Errorf("%s: %+v, want %s", name, checks[name], want)
		}
	}
	status = http.StatusInternalServerError
	if a.runScan() == nil {
		t.Fatal("a refused scan must be an error")
	}
}

func TestOnlyOneScanAtATime(t *testing.T) {
	var s scanState
	if !s.begin(true) {
		t.Fatal("the first scan is due")
	}
	if s.begin(true) || s.begin(false) {
		t.Fatal("two scans at the same time")
	}
	s.end(true)
	if s.begin(true) {
		t.Fatal("not due yet")
	}
	if !s.begin(false) {
		t.Fatal("a requested scan does not wait")
	}
	s.end(false)
	if wait := time.Until(s.next); wait > scanRetry {
		t.Fatalf("retried only after %v", wait)
	}
}
