package main

import "testing"

// Only the classification is tested; none of these commands is ever run.
func TestIsPowerCommand(t *testing.T) {
	for _, tc := range []struct {
		command string
		want    bool
	}{
		{"reboot", true},
		{"sudo reboot", true},
		{"/sbin/reboot", true},
		{"systemctl reboot", true},
		{"sudo systemctl poweroff", true},
		{"shutdown -r now", true},
		{"shutdown /r /t 0", true},
		{"apt update && reboot", true},
		{"FOO=1 reboot", true},
		{"init 6", true},
		{"Restart-Computer -Force", true},

		{"cat /var/run/reboot-required", false},
		{"echo reboot", false},
		{"echo 'x; reboot'", false},
		{"shutdown -c", false},
		{"shutdown /a", false},
		{"systemctl status reboot.target", false},
		{"init 3", false},
		{"grep shutdown /var/log/syslog", false},
		{"", false},
		{"last reboot", false},
	} {
		if got := isPowerCommand(tc.command); got != tc.want {
			t.Errorf("isPowerCommand(%q) = %t, want %t", tc.command, got, tc.want)
		}
	}
}
