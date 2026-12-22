package platform

import (
	"bufio"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

// PackageFiles knows which files belong to installed packages. It tells a
// package update apart from someone replacing a file.
type PackageFiles struct {
	files    map[string]packageFile
	activity map[int64]bool // minutes with package installations
}

type packageFile struct {
	pkg string
	md5 string
}

// NewPackageFiles returns an index of the files of one package.
func NewPackageFiles(pkg string, md5ByPath map[string]string) *PackageFiles {
	p := &PackageFiles{files: map[string]packageFile{}}
	for path, sum := range md5ByPath {
		p.files[mergedUsr(path)] = packageFile{pkg, sum}
	}
	return p
}

// dpkgFiles reads the checksums dpkg recorded for the installed packages.
func dpkgFiles(root string) *PackageFiles {
	lists, _ := filepath.Glob(filepath.Join(root, "var/lib/dpkg/info/*.md5sums"))
	if len(lists) == 0 {
		return nil
	}
	p := &PackageFiles{files: map[string]packageFile{}, activity: map[int64]bool{}}
	for _, list := range lists {
		pkg, _, _ := strings.Cut(strings.TrimSuffix(filepath.Base(list), ".md5sums"), ":")
		eachLine(list, func(line string) {
			if sum, path, ok := strings.Cut(line, "  "); ok {
				p.files[mergedUsr("/"+path)] = packageFile{pkg, sum}
			}
		})
	}
	// Configuration files are listed in the status file instead
	pkg, conffiles := "", false
	eachLine(filepath.Join(root, "var/lib/dpkg/status"), func(line string) {
		if conffiles && strings.HasPrefix(line, " ") {
			if f := strings.Fields(line); len(f) >= 2 {
				p.files[mergedUsr(f[0])] = packageFile{pkg, f[1]}
			}
			return
		}
		conffiles = line == "Conffiles:"
		if name, ok := strings.CutPrefix(line, "Package: "); ok {
			pkg = name
		}
	})
	for _, name := range []string{"var/log/dpkg.log.1", "var/log/dpkg.log"} {
		eachLine(filepath.Join(root, name), func(line string) {
			if len(line) < 19 {
				return
			}
			if at, err := time.ParseInLocation("2006-01-02 15:04:05", line[:19], time.Local); err == nil {
				p.activity[at.Unix()/60] = true
			}
		})
	}
	return p
}

func eachLine(path string, handle func(string)) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	scanner := bufio.NewScanner(f)
	scanner.Buffer(nil, 1<<20)
	for scanner.Scan() {
		handle(scanner.Text())
	}
}

// mergedUsr maps /bin/ls to /usr/bin/ls: packages may still list the old place.
func mergedUsr(path string) string {
	for _, dir := range []string{"/bin/", "/sbin/", "/lib/", "/lib64/"} {
		if strings.HasPrefix(path, dir) {
			return "/usr" + path
		}
	}
	return path
}

// Owner returns the installed package a file belongs to, or "".
func (p *PackageFiles) Owner(path string) string {
	if p == nil {
		return ""
	}
	return p.files[mergedUsr(path)].pkg
}

// Shipped reports whether a file is exactly what its package installed.
func (p *PackageFiles) Shipped(path, md5 string) bool {
	return p != nil && md5 != "" && p.files[mergedUsr(path)].md5 == md5
}

// Written by maintainer scripts, so no package owns them. Account files are
// left out on purpose: packages change them too, but nobody should miss that.
var generatedFiles = regexp.MustCompile(`^(?:/boot/(?:initrd\.img|initramfs|grub/|System\.map|vmlinuz|config-|firmware/)|` +
	`/etc/(?:ld\.so\.cache$|ssl/certs/|mailcap$|shells$|.*\.(?:dpkg|ucf)-(?:old|dist|new|bak)$))`)

// Generated reports whether a file is one that packages create while they are
// installed, and was changed while that happened.
func (p *PackageFiles) Generated(path string, modified time.Time) bool {
	return p != nil && generatedFiles.MatchString(path) && p.active(modified)
}

// active reports whether packages were installed or removed around that time.
func (p *PackageFiles) active(at time.Time) bool {
	minute := at.Unix() / 60
	for d := int64(-5); d <= 5; d++ {
		if p.activity[minute+d] {
			return true
		}
	}
	return false
}
