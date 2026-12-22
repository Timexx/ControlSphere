package platform

import (
	"reflect"
	"testing"
)

func TestParseDpkgList(t *testing.T) {
	output := "ii \tlibc6\t2.41-12+deb13u4\tglibc\t2.41-12+deb13u4\tamd64\n" +
		"ii \tlibc6:i386\t2.41-12+deb13u4\tglibc\t2.41-12+deb13u4\ti386\n" +
		"hi \tnginx\t1.26.3-3\tnginx\t1.26.3-3\tamd64\n" +
		"rc \told\t1.0\told\t1.0\tamd64\n" +
		"un \tnever\t\tnever\t\t\n" +
		"iU \tunpacked\t1.0\tunpacked\t1.0\tall\n" +
		"iF \tbroken\t1.0\tbroken\t1.0\tall\n"
	pkg := func(name, version, source, arch string) PackageInfo {
		return PackageInfo{Name: name, Version: version, Manager: "apt", Status: "installed",
			SourceName: source, SourceVersion: version, Arch: arch}
	}
	want := []PackageInfo{
		pkg("libc6", "2.41-12+deb13u4", "glibc", "amd64"),
		pkg("libc6", "2.41-12+deb13u4", "glibc", "i386"),
		pkg("nginx", "1.26.3-3", "nginx", "amd64"),
	}
	if got := parseDpkgList(output); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestParseAptUpgrades(t *testing.T) {
	output := `Reading package lists...
Inst libc6-dev [2.41-12+deb13u4] (2.41-12+deb13u6 Debian-Security:13/stable-security [amd64]) []
Inst base-files [13.8+deb13u7] (13.8+deb13u8 Debian:13.8/stable [amd64])
Inst linux-image-6.12.122+deb13-amd64 (6.12.122-1 Debian-Security:13/stable-security [amd64])
Inst libapache2-mod-security2 [2.9.8-1] (2.9.8-2 Debian:13.8/stable [amd64])
Inst openssl [3.0.2-0ubuntu1.1] (3.0.2-0ubuntu1.2 Ubuntu:22.04/jammy-updates, Ubuntu:22.04/jammy-security [amd64])
Inst libssl3:i386 [3.0.2-0ubuntu1.1] (3.0.2-0ubuntu1.2 Ubuntu:22.04/jammy-security [i386])
Conf base-files (13.8+deb13u8 Debian:13.8/stable [amd64])
`
	want := map[string]string{
		"libc6-dev":                "security_update",
		"base-files":               "update_available",
		"libapache2-mod-security2": "update_available",
		"openssl":                  "security_update",
		"libssl3:i386":             "security_update",
	}
	if got := parseAptUpgrades(output); !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

func TestApplyUpgrades(t *testing.T) {
	packages := []PackageInfo{
		{Name: "libssl3", Arch: "amd64"},
		{Name: "libssl3", Arch: "i386"},
		{Name: "bash", Arch: "amd64"},
		{Name: "curl", Arch: "amd64"},
	}
	summary := applyUpgrades(packages, map[string]string{
		"libssl3":      "update_available",
		"libssl3:i386": "security_update",
		"bash":         "security_update",
	})

	if want := (PackageSummary{Total: 4, Updates: 3, SecurityUpdates: 2}); summary != want {
		t.Errorf("summary %+v, want %+v", summary, want)
	}
	var got []string
	for _, p := range packages {
		got = append(got, p.Status)
	}
	want := []string{"update_available", "security_update", "security_update", "installed"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("status %v, want %v", got, want)
	}
}

func TestAptFailureLine(t *testing.T) {
	output := "W: Failed to fetch http://deb.debian.org/debian/dists/trixie/InRelease  Could not resolve\n" +
		"Err:1 http://deb.debian.org/debian trixie InRelease\n"
	want := "W: Failed to fetch http://deb.debian.org/debian/dists/trixie/InRelease  Could not resolve"
	if got := aptFailureLine(output); got != want {
		t.Errorf("got %q, want %q", got, want)
	}
	if got := aptFailureLine("Hit:1 http://deb.debian.org/debian trixie InRelease\n"); got != "" {
		t.Errorf("got %q for a successful update", got)
	}
}

func TestParseRpmList(t *testing.T) {
	output := "bash\t0:5.1.8-9.el9\tbash-5.1.8-9.el9.src.rpm\tx86_64\n" +
		"device-mapper-libs\t9:1.02.198-2.el9\tlvm2-2.03.24-2.el9.src.rpm\tx86_64\n" +
		"perl-libs\t4:5.32.1-481.el9\tperl-interpreter-5.32.1-481.el9.src.rpm\tx86_64\n" +
		"gpg-pubkey\t0:fd431d51-4ae0493b\t(none)\t(none)\n"
	pkg := func(name, version, source, sourceVersion string) PackageInfo {
		return PackageInfo{Name: name, Version: version, Manager: "rpm", Status: "installed",
			SourceName: source, SourceVersion: sourceVersion, Arch: "x86_64"}
	}
	want := []PackageInfo{
		pkg("bash", "5.1.8-9.el9", "bash", "5.1.8-9.el9"),
		pkg("device-mapper-libs", "1.02.198-2.el9", "lvm2", "9:2.03.24-2.el9"),
		pkg("perl-libs", "5.32.1-481.el9", "perl-interpreter", "4:5.32.1-481.el9"),
	}
	if got := parseRpmList(output); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestParseApkInstalled(t *testing.T) {
	data := "C:Q1abc=\nP:libcrypto3\nV:3.3.2-r0\nA:x86_64\no:openssl\nF:lib\n\n" +
		"P:musl\nV:1.2.5-r0\nA:x86_64\no:musl\n\n"
	want := []PackageInfo{
		{Name: "libcrypto3", Version: "3.3.2-r0", Manager: "apk", Status: "installed",
			SourceName: "openssl", SourceVersion: "3.3.2-r0", Arch: "x86_64"},
		{Name: "musl", Version: "1.2.5-r0", Manager: "apk", Status: "installed",
			SourceName: "musl", SourceVersion: "1.2.5-r0", Arch: "x86_64"},
	}
	if got := parseApkInstalled(data); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestParseOSRelease(t *testing.T) {
	data := "PRETTY_NAME=\"Debian GNU/Linux 13 (trixie)\"\n# comment\nID=debian\n" +
		"VERSION_ID=\"13\"\nVERSION_CODENAME=trixie\n"
	want := map[string]string{
		"PRETTY_NAME":      "Debian GNU/Linux 13 (trixie)",
		"ID":               "debian",
		"VERSION_ID":       "13",
		"VERSION_CODENAME": "trixie",
	}
	if got := parseOSRelease(data); !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}
