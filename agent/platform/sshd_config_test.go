package platform

import (
	"reflect"
	"testing"
)

func TestEvaluateSSHD(t *testing.T) {
	tests := []struct {
		name   string
		output string
		want   []string // "Actual Severity Message"
	}{
		{
			name: "debian default",
			output: "port 22\naddressfamily any\npermitrootlogin without-password\n" +
				"pubkeyauthentication yes\npasswordauthentication yes\npermitemptypasswords no\n",
			want: []string{
				"without-password low Config drift detected: PermitRootLogin = without-password (expected: no)",
				"yes medium Config drift detected: PasswordAuthentication = yes (expected: no)",
			},
		},
		{
			name:   "hardened",
			output: "port 22\npermitrootlogin no\npasswordauthentication no\npermitemptypasswords no\n",
		},
		{
			name:   "worst case",
			output: "permitemptypasswords yes\npasswordauthentication yes\npermitrootlogin yes\n",
			want: []string{
				"yes critical Config drift detected: PermitRootLogin = yes (expected: no)",
				"yes medium Config drift detected: PasswordAuthentication = yes (expected: no)",
				"yes critical Config drift detected: PermitEmptyPasswords = yes (expected: no)",
			},
		},
		{
			name:   "first value wins",
			output: "permitrootlogin no\npermitrootlogin yes\n",
		},
		{name: "empty output"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var got []string
			for _, f := range EvaluateSSHD(tt.output) {
				if f.TargetPath != "/etc/ssh/sshd_config" || f.Expected != "no" {
					t.Errorf("unexpected finding: %+v", f)
				}
				got = append(got, f.Actual+" "+f.Severity+" "+f.Message)
			}
			if !reflect.DeepEqual(got, tt.want) {
				t.Errorf("got %q, want %q", got, tt.want)
			}
		})
	}
}
