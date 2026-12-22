package main

import (
	"crypto/md5"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/maintainer/agent/platform"
)

const (
	// Even if size and time are unchanged, a file is hashed again when its
	// last real hash is older than this (detects a forged time).
	integrityRehashInterval = 24 * time.Hour

	// So many paths are named in the summary of a package update.
	maxPackagePaths = 200
)

// Overridable for tests.
var (
	// Larger files are compared by size and time only.
	integrityMaxFileSize int64 = 512 << 20
	integrityHashFunc          = computeFileHash
	integrityNow               = time.Now
)

// fileHashEntry is what is known about one file.
type fileHashEntry struct {
	Size     int64     `json:"s"`
	ModTime  time.Time `json:"m"`
	Hash     string    `json:"h"`
	HashedAt time.Time `json:"t"`
	Package  string    `json:"p,omitempty"`
}

// integrityBaseline is the state the files are compared with. It is stored on
// disk, so changes made while the agent was not running are found as well.
type integrityBaseline struct {
	Roots []string                 `json:"roots"`
	Files map[string]fileHashEntry `json:"files"`
}

const integrityBaselineFile = "integrity.json"

func integrityBaselinePath() string { return filepath.Join(markerDir(), integrityBaselineFile) }

// loadIntegrityBaseline returns nil if there is none yet.
func loadIntegrityBaseline(path string) (*integrityBaseline, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var b integrityBaseline
	if err := json.Unmarshal(data, &b); err != nil || b.Files == nil {
		return nil, fmt.Errorf("damaged baseline: %v", err)
	}
	return &b, nil
}

func (b *integrityBaseline) save(path string) error {
	data, err := json.Marshal(b)
	if err != nil {
		return err
	}
	return platform.WriteFileAtomic(path, data)
}

// acceptUpdatedFile makes a file that the agent has replaced itself part of the
// baseline, but only if it is exactly the verified download.
func acceptUpdatedFile(baselinePath, file, sha256 string) error {
	b, err := loadIntegrityBaseline(baselinePath)
	if err != nil || b == nil {
		return err
	}
	if _, watched := b.Files[file]; !watched {
		return nil
	}
	info, err := os.Stat(file)
	if err != nil {
		return err
	}
	hash, err := computeFileHash(file)
	if err != nil {
		return err
	}
	if !strings.EqualFold(hash, sha256) {
		return errors.New("it does not match the verified download")
	}
	b.Files[file] = fileHashEntry{Size: info.Size(), ModTime: info.ModTime(), Hash: hash, HashedAt: integrityNow()}
	return b.save(baselinePath)
}

// covered reports whether the baseline would have contained the file.
func (b *integrityBaseline) covered(path string) bool {
	return slices.ContainsFunc(b.Roots, func(root string) bool {
		return path == root || strings.HasPrefix(path, strings.TrimSuffix(root, string(filepath.Separator))+string(filepath.Separator))
	})
}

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

// fileMD5 is only compared with the checksums of the package manager.
func fileMD5(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	h := md5.New()
	if _, err := io.Copy(h, f); err != nil {
		return ""
	}
	return fmt.Sprintf("%x", h.Sum(nil))
}

// collectIntegrityPaths walks the given roots (without the skipped
// directories) and always adds the critical files.
func collectIntegrityPaths(roots []string, skipDirs map[string]bool, criticalFiles []string) []string {
	var paths []string
	seen := make(map[string]bool)

	for _, root := range roots {
		filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return nil
			}
			if d.IsDir() {
				if skipDirs[path] {
					return filepath.SkipDir
				}
				return nil
			}
			if d.Type().IsRegular() && !seen[path] {
				seen[path] = true
				paths = append(paths, path)
			}
			return nil
		})
	}

	for _, p := range criticalFiles {
		if !seen[p] {
			seen[p] = true
			paths = append(paths, p)
		}
	}
	return paths
}

type integrityResult struct {
	findings   []SecurityFinding
	next       *integrityBaseline
	unreadable int
}

// compareIntegrity compares the files with the baseline, which may be nil on
// the first run. packages is only called if there is a difference.
func compareIntegrity(paths, roots []string, old *integrityBaseline, packages func() *platform.PackageFiles) integrityResult {
	now := integrityNow()
	result := integrityResult{next: &integrityBaseline{Roots: roots, Files: make(map[string]fileHashEntry, len(paths))}}
	if old == nil {
		old = &integrityBaseline{}
	}

	var index *platform.PackageFiles
	loaded := false
	pkgs := func() *platform.PackageFiles {
		if !loaded {
			index, loaded = packages(), true
		}
		return index
	}
	var updated []string // changed by the package manager
	updatedBy := map[string]bool{}
	byPackage := func(path, pkg string) {
		updated = append(updated, path)
		if pkg != "" {
			updatedBy[pkg] = true
		}
	}

	for _, path := range paths {
		previous, known := old.Files[path]
		info, err := os.Stat(path)
		if err != nil || !info.Mode().IsRegular() {
			if known && !errors.Is(err, fs.ErrNotExist) {
				result.next.Files[path] = previous
			}
			continue
		}
		if known && previous.Size == info.Size() && previous.ModTime.Equal(info.ModTime()) &&
			now.Sub(previous.HashedAt) < integrityRehashInterval {
			result.next.Files[path] = previous
			continue
		}

		entry := fileHashEntry{Size: info.Size(), ModTime: info.ModTime(), HashedAt: now, Package: previous.Package}
		if info.Size() > integrityMaxFileSize {
			entry.Hash = fmt.Sprintf("size:%d,modified:%d", info.Size(), info.ModTime().UnixNano())
		} else if entry.Hash, err = integrityHashFunc(path); err != nil {
			result.unreadable++
			if known {
				result.next.Files[path] = previous
			}
			continue
		}
		changed := known && previous.Hash != entry.Hash
		added := !known && old.covered(path)
		if changed || !known {
			entry.Package = pkgs().Owner(path)
		}
		result.next.Files[path] = entry
		if !changed && !added {
			continue
		}

		if (entry.Package != "" && pkgs().Shipped(path, fileMD5(path))) || pkgs().Generated(path, info.ModTime()) {
			byPackage(path, entry.Package)
			continue
		}
		finding := SecurityFinding{
			TargetPath: path,
			Kind:       "added",
			Message:    "File added: " + path,
			Severity:   "high",
			Actual:     shortHash(entry.Hash),
			Hash:       entry.Hash,
		}
		if changed {
			finding.Kind, finding.Message, finding.Expected = "modified", "File modified: "+path, shortHash(previous.Hash)
		}
		result.findings = append(result.findings, finding)
	}

	for path, previous := range old.Files {
		if _, exists := result.next.Files[path]; exists {
			continue
		}
		if _, err := os.Lstat(path); !errors.Is(err, fs.ErrNotExist) {
			continue // no longer watched, or replaced by a link or directory
		}
		// A removed package takes its files along
		if previous.Package != "" && pkgs() != nil && pkgs().Owner(path) == "" {
			byPackage(path, previous.Package)
			continue
		}
		result.findings = append(result.findings, SecurityFinding{
			TargetPath: path,
			Kind:       "removed",
			Message:    "File removed: " + path,
			Severity:   "high",
		})
	}

	slices.SortFunc(result.findings, func(a, b SecurityFinding) int { return strings.Compare(a.TargetPath, b.TargetPath) })
	if len(updated) > 0 {
		result.findings = append(result.findings, packageUpdateFinding(updated, updatedBy, now))
	}
	return result
}

// packageUpdateFinding sums up what may be thousands of files.
func packageUpdateFinding(paths []string, packages map[string]bool, now time.Time) SecurityFinding {
	slices.Sort(paths)
	names := make([]string, 0, len(packages))
	for name := range packages {
		names = append(names, name)
	}
	slices.Sort(names)
	message := fmt.Sprintf("%d files changed by package updates", len(paths))
	if len(names) > 0 {
		shown := names[:min(len(names), 5)]
		message += ": " + strings.Join(shown, ", ")
		if more := len(names) - len(shown); more > 0 {
			message += fmt.Sprintf(" and %d more", more)
		}
	}
	return SecurityFinding{
		TargetPath: "package-update:" + now.UTC().Format(time.RFC3339),
		Kind:       "package",
		Message:    message,
		Severity:   "low",
		Packages:   names[:min(len(names), maxPackagePaths)],
		Paths:      paths[:min(len(paths), maxPackagePaths)],
	}
}

func shortHash(hash string) string {
	if strings.HasPrefix(hash, "size:") || len(hash) <= 16 {
		return hash
	}
	return hash[:16] + "..."
}

// checkIntegrity compares the system files with the stored baseline. commit
// stores the new state; call it once the server knows about the findings.
func checkIntegrity(path string) (findings []SecurityFinding, status CheckStatus, commit func()) {
	status = CheckStatus{Status: platform.CheckOK, At: time.Now()}
	commit = func() {}
	old, err := loadIntegrityBaseline(path)
	if err != nil {
		log.Printf("Integrity baseline cannot be used, starting a new one: %v", err)
		status.Detail = "baseline was unreadable and has been created again"
	} else if old == nil {
		status.Detail = "baseline created"
	}

	p := platform.Current
	roots, critical := p.IntegrityRoots(), p.CriticalFiles()
	paths := collectIntegrityPaths(roots, p.IntegritySkipDirs(), critical)
	// A critical file that did not exist so far is news as well
	result := compareIntegrity(paths, append(roots, critical...), old, p.PackageFiles)
	if len(result.next.Files) == 0 {
		status.Status, status.Detail = platform.CheckError, "no file could be read"
		return nil, status, commit
	}
	if result.unreadable > 0 && status.Detail == "" {
		status.Detail = fmt.Sprintf("%d files could not be read", result.unreadable)
	}
	return result.findings, status, func() {
		if err := result.next.save(path); err != nil {
			log.Printf("Integrity baseline could not be saved: %v", err)
		}
	}
}
