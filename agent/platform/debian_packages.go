package platform

// Package inventory. The parsers for the other Linux package managers live
// here too, so that they can be tested on every OS.

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	dpkgQueryTimeout    = time.Minute
	aptSimulateTimeout  = 2 * time.Minute
	aptUpdateTimeout    = 5 * time.Minute
	aptListsMaxAge      = 12 * time.Hour
	aptUpdateRetryDelay = time.Hour

	aptUpdateMarker = "/var/lib/maintainer-agent/apt-lists-updated"
)

// The last failed `apt-get update`; the mutex also prevents parallel updates.
var aptUpdate struct {
	sync.Mutex
	failedAt time.Time
	warning  string // empty after a success
}

func collectDebPackages() ([]PackageInfo, PackageSummary, error) {
	warning := refreshAptLists()

	output, stderr, err := runPackageTool(dpkgQueryTimeout, "dpkg-query", "-W",
		"-f=${db:Status-Abbrev}\t${Package}\t${Version}\t${source:Package}\t${source:Version}\t${Architecture}\n")
	if err != nil {
		return nil, PackageSummary{}, fmt.Errorf("dpkg-query: %w: %s", err, truncateDetail(strings.TrimSpace(stderr)))
	}
	packages := parseDpkgList(output)
	if len(packages) == 0 {
		return nil, PackageSummary{}, errors.New("dpkg-query: no installed packages")
	}

	output, stderr, err = runPackageTool(aptSimulateTimeout, "apt-get", "-s", "dist-upgrade")
	if err != nil {
		detail := strings.TrimSpace(stderr)
		if detail == "" {
			detail = err.Error()
		}
		// A failed simulation may have printed a partial list, so ignore it
		summary := applyUpgrades(packages, nil)
		summary.Warning = "update status unknown: " + truncateDetail(detail)
		return packages, summary, nil
	}
	summary := applyUpgrades(packages, parseAptUpgrades(output))
	summary.Warning = warning
	return packages, summary, nil
}

// runPackageTool runs a command with untranslated output and a time limit.
func runPackageTool(timeout time.Duration, name string, args ...string) (string, string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	var stdout, stderr bytes.Buffer
	cmd := exec.CommandContext(ctx, name, args...)
	cmd.Env = append(os.Environ(), "LC_ALL=C")
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	// apt's download helpers can keep the pipes open after apt-get was killed
	cmd.WaitDelay = 5 * time.Second
	err := cmd.Run()
	return stdout.String(), stderr.String(), err
}

// refreshAptLists updates outdated package lists and returns a warning if
// that failed.
func refreshAptLists() string {
	aptUpdate.Lock()
	defer aptUpdate.Unlock()

	if aptUpdate.warning != "" {
		if time.Since(aptUpdate.failedAt) < aptUpdateRetryDelay {
			return aptUpdate.warning
		}
	} else if time.Since(aptListsUpdatedAt()) < aptListsMaxAge {
		return ""
	}

	// Not -qq: that hides the "Err:" lines, and failed downloads exit with 0
	stdout, stderr, err := runPackageTool(aptUpdateTimeout, "apt-get", "update", "-q")
	line := aptFailureLine(stderr + "\n" + stdout)
	if line == "" && err != nil {
		line = err.Error()
	}
	if line != "" {
		aptUpdate.failedAt = time.Now()
		aptUpdate.warning = "apt-get update failed: " + truncateDetail(line)
		return aptUpdate.warning
	}
	aptUpdate.warning = ""
	touchAptUpdateMarker()
	return ""
}

// aptListsUpdatedAt looks at directories and stamps only: the list files
// carry the modification time of the mirror.
func aptListsUpdatedAt() time.Time {
	var newest time.Time
	for _, path := range []string{
		"/var/lib/apt/lists",
		"/var/lib/apt/lists/partial",
		"/var/lib/apt/periodic/update-success-stamp",
		aptUpdateMarker,
	} {
		if fi, err := os.Stat(path); err == nil && fi.ModTime().After(newest) {
			newest = fi.ModTime()
		}
	}
	return newest
}

// touchAptUpdateMarker is best effort; without it the next scan updates again.
func touchAptUpdateMarker() {
	now := time.Now()
	if err := os.Chtimes(aptUpdateMarker, now, now); errors.Is(err, fs.ErrNotExist) {
		if os.MkdirAll(filepath.Dir(aptUpdateMarker), 0755) == nil {
			os.WriteFile(aptUpdateMarker, nil, 0644)
		}
	}
}

// aptFailureLine returns the most telling error line of `apt-get update`.
func aptFailureLine(output string) string {
	fallback := ""
	for _, line := range strings.Split(output, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "E:") || strings.HasPrefix(line, "W: Failed to fetch") {
			return line
		}
		if fallback == "" && strings.HasPrefix(line, "Err:") {
			fallback = line
		}
	}
	return fallback
}

// parseDpkgList reads the tab separated dpkg-query output and keeps only
// installed packages (second status letter "i").
func parseDpkgList(output string) []PackageInfo {
	var packages []PackageInfo
	for _, line := range strings.Split(output, "\n") {
		fields := strings.Split(line, "\t")
		if len(fields) != 6 || len(fields[0]) < 2 || fields[0][1] != 'i' {
			continue
		}
		name, _, _ := strings.Cut(fields[1], ":")
		packages = append(packages, PackageInfo{
			Name:          name,
			Version:       fields[2],
			Manager:       "apt",
			Status:        "installed",
			SourceName:    fields[3],
			SourceVersion: fields[4],
			Arch:          fields[5],
		})
	}
	return packages
}

// Lines without "[old version]" are new installations, not updates.
var aptInstPattern = regexp.MustCompile(`^Inst (\S+) \[[^\]]*\] \(([^)]*)\)`)

// parseAptUpgrades reads `apt-get -s dist-upgrade`. The keys are "name" or
// "name:arch", as printed by apt.
func parseAptUpgrades(output string) map[string]string {
	upgrades := map[string]string{}
	for _, line := range strings.Split(output, "\n") {
		match := aptInstPattern.FindStringSubmatch(strings.TrimSpace(line))
		if match == nil {
			continue
		}
		status := "update_available"
		if fromSecuritySource(match[2]) {
			status = "security_update"
		}
		upgrades[match[1]] = status
	}
	return upgrades
}

// fromSecuritySource reads "version Origin:release/suite, … [arch]".
func fromSecuritySource(candidate string) bool {
	_, sources, _ := strings.Cut(candidate, " ")
	if i := strings.LastIndex(sources, " ["); i >= 0 {
		sources = sources[:i]
	}
	for _, source := range strings.Split(strings.ToLower(sources), ",") {
		origin, release, _ := strings.Cut(strings.TrimSpace(source), ":")
		suite := release[strings.LastIndex(release, "/")+1:]
		if strings.HasSuffix(origin, "-security") || strings.HasSuffix(suite, "-security") {
			return true
		}
	}
	return false
}

// applyUpgrades sets the status of every package and counts the updates.
func applyUpgrades(packages []PackageInfo, upgrades map[string]string) PackageSummary {
	summary := PackageSummary{Total: len(packages)}
	for i := range packages {
		pkg := &packages[i]
		// apt omits the arch for native packages, so a plain name is meant
		// for whichever entry is not listed with its arch.
		status, ok := upgrades[pkg.Name+":"+pkg.Arch]
		if !ok {
			status, ok = upgrades[pkg.Name]
		}
		if !ok {
			pkg.Status = "installed"
			continue
		}
		pkg.Status = status
		summary.Updates++
		if status == "security_update" {
			summary.SecurityUpdates++
		}
	}
	return summary
}

// parseRpmList reads "name, epoch:version-release, source rpm, arch" lines.
func parseRpmList(output string) []PackageInfo {
	var packages []PackageInfo
	for _, line := range strings.Split(output, "\n") {
		fields := strings.Split(strings.TrimSpace(line), "\t")
		// gpg-pubkey entries are imported signing keys, not packages
		if len(fields) != 4 || fields[0] == "gpg-pubkey" {
			continue
		}
		epoch, version, ok := strings.Cut(fields[1], ":")
		if !ok {
			continue
		}
		pkg := PackageInfo{
			Name:    fields[0],
			Version: version,
			Manager: "rpm",
			Status:  "installed",
			Arch:    fields[3],
		}
		// name-version-release.src.rpm
		parts := strings.Split(strings.TrimSuffix(fields[2], ".src.rpm"), "-")
		if n := len(parts); n >= 3 {
			pkg.SourceName = strings.Join(parts[:n-2], "-")
			pkg.SourceVersion = parts[n-2] + "-" + parts[n-1]
			if epoch != "0" {
				pkg.SourceVersion = epoch + ":" + pkg.SourceVersion
			}
		}
		packages = append(packages, pkg)
	}
	return packages
}

// parseApkInstalled reads /lib/apk/db/installed, one paragraph per package.
func parseApkInstalled(data string) []PackageInfo {
	var packages []PackageInfo
	for _, paragraph := range strings.Split(data, "\n\n") {
		pkg := PackageInfo{Manager: "apk", Status: "installed"}
		for _, line := range strings.Split(paragraph, "\n") {
			key, value, _ := strings.Cut(line, ":")
			switch key {
			case "P":
				pkg.Name = value
			case "V":
				pkg.Version = value
			case "A":
				pkg.Arch = value
			case "o":
				pkg.SourceName = value
			}
		}
		if pkg.Name == "" || pkg.Version == "" {
			continue
		}
		pkg.SourceVersion = pkg.Version
		packages = append(packages, pkg)
	}
	return packages
}

// parseOSRelease reads the KEY=value lines of /etc/os-release.
func parseOSRelease(data string) map[string]string {
	values := map[string]string{}
	for _, line := range strings.Split(data, "\n") {
		line = strings.TrimSpace(line)
		key, value, ok := strings.Cut(line, "=")
		if !ok || strings.HasPrefix(line, "#") {
			continue
		}
		values[key] = strings.Trim(value, `"'`)
	}
	return values
}
