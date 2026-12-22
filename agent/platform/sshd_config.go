package platform

import (
	"bytes"
	"context"
	"fmt"
	"os/exec"
	"strings"
	"time"
)

const (
	sshdConfigPath = "/etc/ssh/sshd_config"
	sshdTimeout    = 15 * time.Second
)

var sshdRules = []struct {
	key, name, expected string
	severity            map[string]string // by insecure value
}{
	{"permitrootlogin", "PermitRootLogin", "no", map[string]string{
		"yes":                  "critical",
		"without-password":     "low",
		"prohibit-password":    "low",
		"forced-commands-only": "low",
	}},
	{"passwordauthentication", "PasswordAuthentication", "no", map[string]string{"yes": "medium"}},
	{"permitemptypasswords", "PermitEmptyPasswords", "no", map[string]string{"yes": "critical"}},
}

// EvaluateSSHD judges the output of `sshd -T`, i.e. the effective settings
// including defaults.
func EvaluateSSHD(output string) []SecurityFinding {
	values := parseSSHDOutput(output)
	var findings []SecurityFinding
	for _, rule := range sshdRules {
		actual := values[rule.key]
		severity, insecure := rule.severity[actual]
		if !insecure {
			continue
		}
		findings = append(findings, SecurityFinding{
			TargetPath: sshdConfigPath,
			Message:    fmt.Sprintf("Config drift detected: %s = %s (expected: %s)", rule.name, actual, rule.expected),
			Severity:   severity,
			Expected:   rule.expected,
			Actual:     actual,
		})
	}
	return findings
}

// parseSSHDOutput keeps the first value of a key, as sshd does.
func parseSSHDOutput(output string) map[string]string {
	values := map[string]string{}
	for _, line := range strings.Split(output, "\n") {
		key, value, ok := strings.Cut(strings.TrimSpace(line), " ")
		if !ok {
			continue
		}
		if _, seen := values[key]; !seen {
			values[key] = strings.TrimSpace(value)
		}
	}
	return values
}

// CheckSSHD asks the installed SSH server for its effective configuration.
func CheckSSHD() ([]SecurityFinding, CheckStatus) {
	status := func(result, detail string) CheckStatus {
		return CheckStatus{Status: result, Detail: detail, At: time.Now()}
	}

	// sbin is not necessarily in the PATH of a service
	var path string
	for _, candidate := range []string{"sshd", "/usr/sbin/sshd", "/usr/local/sbin/sshd"} {
		if found, err := exec.LookPath(candidate); err == nil {
			path = found
			break
		}
	}
	if path == "" {
		return nil, status(CheckOK, "no SSH server installed")
	}

	output, stderr, err := runSSHD(path, "-T")
	if err != nil {
		// Old versions need a connection spec if there are Match blocks
		output, stderr, err = runSSHD(path, "-T", "-C", "user=root,host=localhost,addr=127.0.0.1")
	}
	if err != nil {
		detail := strings.TrimSpace(stderr)
		if detail == "" {
			detail = err.Error()
		}
		return nil, status(CheckError, truncateDetail(detail))
	}
	if _, ok := parseSSHDOutput(output)["permitrootlogin"]; !ok {
		return nil, status(CheckError, "unexpected output")
	}
	return EvaluateSSHD(output), status(CheckOK, "")
}

func runSSHD(path string, args ...string) (string, string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), sshdTimeout)
	defer cancel()
	var stdout, stderr bytes.Buffer
	cmd := exec.CommandContext(ctx, path, args...)
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	cmd.WaitDelay = time.Second
	err := cmd.Run()
	return stdout.String(), stderr.String(), err
}

// truncateDetail limits error texts sent to the server to 200 bytes.
func truncateDetail(s string) string {
	if len(s) > 200 {
		s = strings.ToValidUTF8(s[:200], "")
	}
	return s
}
