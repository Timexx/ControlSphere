package platform

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestReadJournal(t *testing.T) {
	l := &authLog{}
	input := `{"__CURSOR":"c1","__REALTIME_TIMESTAMP":"1797925732126753","MESSAGE":"Failed password for tim from 10.0.0.5 port 1 ssh2"}
not json
{"__CURSOR":"c2","__REALTIME_TIMESTAMP":"1797925732126754","MESSAGE":[70,97,105,108,101,100,32,112,97,115,115,119,111,114,100,32,102,111,114,32,255,32,102,114,111,109,32,49,48,46,48,46,48,46,53,32,112,111,114,116,32,49,32,115,115,104,50]}
{"__CURSOR":"unfinished"`
	if n := l.readJournal(strings.NewReader(input)); n != 2 {
		t.Fatalf("read %d entries", n)
	}
	if l.pos.Cursor != "c2" {
		t.Fatalf("position %+v", l.pos)
	}
	s := l.tracker.sources["10.0.0.5"]
	if s == nil || len(s.attempts) != 2 || s.attempts[0].Unix() != 1797925732 {
		t.Fatalf("got %+v", s)
	}
}

func TestReadAuthFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "auth.log")
	line := "Dec 22 09:00:00 host sshd[1]: Failed password for tim from 10.0.0.5 port 1 ssh2\n"
	write := func(text string, flags int) {
		t.Helper()
		f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|flags, 0o600)
		if err != nil {
			t.Fatal(err)
		}
		f.WriteString(text)
		f.Close()
	}
	l := &authLog{}
	attempts := func() int {
		t.Helper()
		if err := l.readFile(path); err != nil {
			t.Fatal(err)
		}
		if s := l.tracker.sources["10.0.0.5"]; s != nil {
			return len(s.attempts)
		}
		return 0
	}
	write(line, 0)
	if n := attempts(); n != 0 {
		t.Fatalf("old lines were counted: %d", n)
	}
	write(line+"Dec 22 09:00:01 host sshd-session[2]: Failed password for tim from 10.0.0.5", os.O_APPEND)
	if n := attempts(); n != 1 {
		t.Fatalf("got %d", n)
	}
	write(" port 2 ssh2\n", os.O_APPEND)
	if n := attempts(); n != 2 {
		t.Fatalf("the unfinished line is missing: %d", n)
	}
	os.Remove(path)
	write(line, 0) // rotated
	if n := attempts(); n != 3 {
		t.Fatalf("after rotation: %d", n)
	}
}

func TestDpkgFiles(t *testing.T) {
	root := t.TempDir()
	put := func(name, content string) {
		path := filepath.Join(root, name)
		os.MkdirAll(filepath.Dir(path), 0o755)
		if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if dpkgFiles(root) != nil {
		t.Fatal("no dpkg, no answer")
	}
	put("var/lib/dpkg/info/coreutils.md5sums", "aa  bin/ls\nbb  usr/bin/with space\n")
	put("var/lib/dpkg/info/libc6:amd64.md5sums", "cc  usr/bin/ldd\n")
	put("var/lib/dpkg/status", "Package: ssh\nStatus: install ok installed\nConffiles:\n /etc/ssh/moduli dd\n /etc/old ee obsolete\nDescription: x\n y z\n\nPackage: other\n")
	put("var/log/dpkg.log", "2026-12-22 08:00:00 upgrade libc6:amd64 1 2\n")
	p := dpkgFiles(root)
	for path, owner := range map[string]string{"/usr/bin/ls": "coreutils", "/bin/ls": "coreutils", "/usr/bin/with space": "coreutils",
		"/usr/bin/ldd": "libc6", "/etc/ssh/moduli": "ssh", "/etc/passwd": ""} {
		if got := p.Owner(path); got != owner {
			t.Errorf("%s belongs to %q, want %q", path, got, owner)
		}
	}
	if !p.Shipped("/usr/bin/ls", "aa") || p.Shipped("/usr/bin/ls", "ab") || p.Shipped("/usr/bin/ls", "") || p.Shipped("/etc/passwd", "") {
		t.Error("checksums are not compared correctly")
	}
	during := time.Date(2026, 12, 22, 8, 3, 0, 0, time.Local)
	if !p.Generated("/boot/initrd.img-6.12", during) || p.Generated("/boot/initrd.img-6.12", during.Add(time.Hour)) || p.Generated("/etc/passwd", during) {
		t.Error("generated files are not recognised correctly")
	}
}
