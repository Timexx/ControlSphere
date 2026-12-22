package main

import (
	"crypto/md5"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/maintainer/agent/platform"
)

// integrityRun is a watched directory with its baseline.
type integrityRun struct {
	t     *testing.T
	dir   string
	extra []string
	base  *integrityBaseline
	calls int
	pkgs  *platform.PackageFiles
}

func newIntegrityRun(t *testing.T) *integrityRun {
	r := &integrityRun{t: t, dir: t.TempDir()}
	oldMax, oldHash, oldNow := integrityMaxFileSize, integrityHashFunc, integrityNow
	integrityHashFunc = func(p string) (string, error) {
		r.calls++
		return computeFileHash(p)
	}
	t.Cleanup(func() { integrityMaxFileSize, integrityHashFunc, integrityNow = oldMax, oldHash, oldNow })
	return r
}

// check runs one scan the way checkIntegrity does, including the way to disk.
func (r *integrityRun) check() []SecurityFinding {
	r.t.Helper()
	paths := collectIntegrityPaths([]string{r.dir}, nil, r.extra)
	result := compareIntegrity(paths, append([]string{r.dir}, r.extra...), r.base,
		func() *platform.PackageFiles { return r.pkgs })
	file := filepath.Join(r.t.TempDir(), "integrity.json")
	if err := result.next.save(file); err != nil {
		r.t.Fatal(err)
	}
	loaded, err := loadIntegrityBaseline(file)
	if err != nil {
		r.t.Fatal(err)
	}
	r.base = loaded
	return result.findings
}

func (r *integrityRun) write(name, content string, mtime time.Time) string {
	r.t.Helper()
	path := filepath.Join(r.dir, name)
	writeAt(r.t, path, content, mtime)
	return path
}

func writeAt(t *testing.T, path, content string, mtime time.Time) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(path, mtime, mtime); err != nil {
		t.Fatal(err)
	}
}

func expectOne(t *testing.T, got []SecurityFinding, kind, path, message string) {
	t.Helper()
	if len(got) != 1 || got[0].Kind != kind || got[0].TargetPath != path || got[0].Message != message || got[0].Severity != "high" {
		t.Fatalf("expected %q, got %+v", message, got)
	}
}

func TestIntegrityModifiedAddedRemoved(t *testing.T) {
	r := newIntegrityRun(t)
	past := time.Now().Add(-time.Hour)
	conf := r.write("conf", "one", past)

	if got := r.check(); len(got) != 0 {
		t.Fatalf("the first run must not report anything, got %v", got)
	}
	if got := r.check(); len(got) != 0 || r.calls != 1 {
		t.Fatalf("unchanged: findings=%v hash calls=%d", got, r.calls)
	}

	r.write("conf", "two", past.Add(time.Minute))
	expectOne(t, r.check(), "modified", conf, "File modified: "+conf)
	if got := r.check(); len(got) != 0 {
		t.Fatalf("reported twice: %v", got)
	}

	added := r.write("sub dir/new file", "x", past)
	expectOne(t, r.check(), "added", added, "File added: "+added)

	os.Remove(added)
	expectOne(t, r.check(), "removed", added, "File removed: "+added)
	if got := r.check(); len(got) != 0 {
		t.Fatalf("reported twice: %v", got)
	}
}

func TestIntegrityNewCriticalFile(t *testing.T) {
	r := newIntegrityRun(t)
	keys := filepath.Join(t.TempDir(), "authorized_keys")
	r.extra = []string{keys}
	r.write("conf", "one", time.Now())
	r.check()
	writeAt(t, keys, "ssh-ed25519 AAAA", time.Now())
	expectOne(t, r.check(), "added", keys, "File added: "+keys)
}

// A new agent version may watch more directories; their content is not new.
func TestIntegrityNewRootIsNotReported(t *testing.T) {
	r := newIntegrityRun(t)
	r.write("conf", "one", time.Now())
	r.check()
	other := t.TempDir()
	writeAt(t, filepath.Join(other, "tool"), "x", time.Now())
	paths := collectIntegrityPaths([]string{r.dir, other}, nil, nil)
	got := compareIntegrity(paths, []string{r.dir, other}, r.base, func() *platform.PackageFiles { return nil })
	if len(got.findings) != 0 {
		t.Fatalf("got %+v", got.findings)
	}
}

func TestIntegrityRehashFindsForgedTime(t *testing.T) {
	r := newIntegrityRun(t)
	mtime := time.Now().Add(-time.Hour)
	f := r.write("conf", "aaa", mtime)
	r.check()

	r.write("conf", "bbb", mtime)
	if got := r.check(); len(got) != 0 {
		t.Fatalf("the hash is trusted for a day, got %v", got)
	}
	integrityNow = func() time.Time { return time.Now().Add(25 * time.Hour) }
	expectOne(t, r.check(), "modified", f, "File modified: "+f)
}

func TestIntegrityLargeFilesAreComparedByTime(t *testing.T) {
	r := newIntegrityRun(t)
	integrityMaxFileSize = 10
	mtime := time.Now().Add(-time.Hour)
	big := r.write("big", "0123456789ABCDEF", mtime)
	r.check()
	if r.calls != 0 {
		t.Fatalf("hashed %d times", r.calls)
	}
	r.write("big", "0123456789ABCDEF", mtime.Add(time.Minute))
	expectOne(t, r.check(), "modified", big, "File modified: "+big)
}

func TestIntegrityPackageUpdatesAreSummedUp(t *testing.T) {
	r := newIntegrityRun(t)
	past := time.Now().Add(-time.Hour)
	names := []string{"a", "b", "gone"}
	for _, name := range names {
		r.write(name, "old "+name, past)
	}
	index := func(content map[string]string) *platform.PackageFiles {
		files := map[string]string{}
		for name, text := range content {
			files[filepath.Join(r.dir, name)] = fmt.Sprintf("%x", md5.Sum([]byte(text)))
		}
		return platform.NewPackageFiles("tool", files)
	}
	r.pkgs = index(map[string]string{"a": "old a", "b": "old b", "gone": "old gone"})
	r.check()

	// a and new come from the update, b was changed by someone else
	r.pkgs = index(map[string]string{"a": "new a", "b": "new b", "new": "new"})
	r.write("a", "new a", time.Now())
	r.write("new", "new", time.Now())
	b := r.write("b", "evil", time.Now())
	os.Remove(filepath.Join(r.dir, "gone"))

	got := r.check()
	if len(got) != 2 {
		t.Fatalf("got %+v", got)
	}
	expectOne(t, got[:1], "modified", b, "File modified: "+b)
	if s := got[1]; s.Kind != "package" || s.Severity != "low" || len(s.Paths) != 3 ||
		s.Message != "3 files changed by package updates: tool" {
		t.Fatalf("summary: %+v", s)
	}
}

// Removing a file that still belongs to a package is not an update.
func TestIntegrityRemovedPackageFile(t *testing.T) {
	r := newIntegrityRun(t)
	f := r.write("a", "x", time.Now())
	r.pkgs = platform.NewPackageFiles("tool", map[string]string{f: "0"})
	r.check()
	os.Remove(f)
	expectOne(t, r.check(), "removed", f, "File removed: "+f)
}

func TestIntegrityDamagedBaseline(t *testing.T) {
	path := filepath.Join(t.TempDir(), "integrity.json")
	if b, err := loadIntegrityBaseline(path); b != nil || err != nil {
		t.Fatalf("missing file: %v %v", b, err)
	}
	os.WriteFile(path, []byte("{"), 0o600)
	if b, err := loadIntegrityBaseline(path); b != nil || err == nil {
		t.Fatalf("damaged file: %v %v", b, err)
	}
}

func TestIntegritySkipDirs(t *testing.T) {
	dir := t.TempDir()
	skip := filepath.Join(dir, "skipme")
	writeAt(t, filepath.Join(skip, "a"), "a", time.Now())
	b := filepath.Join(dir, "b")
	writeAt(t, b, "b", time.Now())
	paths := collectIntegrityPaths([]string{dir, filepath.Join(dir, "missing")}, map[string]bool{skip: true}, []string{b, "/critical"})
	if len(paths) != 2 {
		t.Fatalf("expected b and the critical file once each, got %v", paths)
	}
}

// The agent replaces its own binary, which is no reason for an alarm. Anything
// but the verified download still is.
func TestIntegrityAcceptsOnlyTheVerifiedUpdate(t *testing.T) {
	for name, tampered := range map[string]bool{"update": false, "tampered": true} {
		t.Run(name, func(t *testing.T) {
			p := testPaths(t)
			writeFile(t, p.exe, "old")
			roots := []string{filepath.Dir(p.exe)}
			baseline := filepath.Join(filepath.Dir(p.marker), integrityBaselineFile)
			none := func() *platform.PackageFiles { return nil }
			if err := compareIntegrity([]string{p.exe}, roots, nil, none).next.save(baseline); err != nil {
				t.Fatal(err)
			}

			writeFile(t, p.exe, "new version")
			sha, err := computeFileHash(p.exe)
			if err != nil {
				t.Fatal(err)
			}
			if tampered {
				writeFile(t, p.exe, "new version with a surprise")
			}
			a := &Agent{pending: &pendingUpdate{paths: p, action: startupAwaitConfirm, marker: &updateMarker{SHA256: sha}}}
			a.onRegistered()

			old, err := loadIntegrityBaseline(baseline)
			if err != nil {
				t.Fatal(err)
			}
			findings := compareIntegrity([]string{p.exe}, roots, old, none).findings
			if (len(findings) == 1) != tampered {
				t.Fatalf("findings: %+v", findings)
			}
		})
	}
}
