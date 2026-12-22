package platform

import (
	"net"
	"regexp"
	"strconv"
	"time"
)

// The user name in these lines is chosen by the attacker and may itself look
// like " from 1.2.3.4 port 22", so the address is always the last one.
var (
	sshFailed   = regexp.MustCompile(`^(?:message repeated (\d+) times: \[ )?Failed (\S+) for .* from (\S+) port (\d+)(?: ssh2)?(?:: .*)?\]?$`)
	sshInvalid  = regexp.MustCompile(`^Invalid user .* from (\S+) port (\d+)$`)
	sshGivenUp  = regexp.MustCompile(`^(?:Connection (?:closed|reset) by|Disconnected from) (?:authenticating|invalid) user .* (\S+) port (\d+) \[preauth\]$`)
	sshAccepted = regexp.MustCompile(`^Accepted (\S+) for (\S+) from (\S+) port (\d+)(?: ssh2)?(?:: .*)?$`)
)

const sshMaxConnections = 5000

// sshdLog reads the messages of the SSH server. A rejected password is logged
// as "Failed password", but a client that only offers wrong keys or an unknown
// user leaves nothing but "Invalid user" or "Connection closed by
// authenticating user". Those count once per connection.
type sshdLog struct {
	tracker     *loginTracker
	connections map[string]*sshConnection
}

type sshConnection struct {
	implied bool // counted without a "Failed" line so far
	at      time.Time
}

func (l *sshdLog) line(message string, at time.Time) {
	if m := sshFailed.FindStringSubmatch(message); m != nil {
		if m[2] == "none" || net.ParseIP(m[3]) == nil {
			return
		}
		times := 1
		if n, err := strconv.Atoi(m[1]); err == nil && n > 0 {
			times = min(n, loginMaxPerSource)
		}
		c, known := l.connection(m[3], m[4], at)
		if known && c.implied {
			c.implied = false
			times-- // this attempt is already counted
		}
		if times > 0 {
			l.tracker.failed(m[3], at, times)
		}
		return
	}
	for _, pattern := range []*regexp.Regexp{sshInvalid, sshGivenUp} {
		if m := pattern.FindStringSubmatch(message); m != nil {
			if net.ParseIP(m[1]) == nil {
				return
			}
			if c, known := l.connection(m[1], m[2], at); !known {
				c.implied = true
				l.tracker.failed(m[1], at, 1)
			}
			return
		}
	}
	if m := sshAccepted.FindStringSubmatch(message); m != nil && m[2] == "root" && net.ParseIP(m[3]) != nil {
		l.tracker.admin("root_login", "root", m[3], at)
	}
}

func (l *sshdLog) connection(ip, port string, at time.Time) (c *sshConnection, known bool) {
	if l.connections == nil {
		l.connections = map[string]*sshConnection{}
	}
	if len(l.connections) >= sshMaxConnections {
		for key, old := range l.connections {
			if at.Sub(old.at) > 10*time.Minute {
				delete(l.connections, key)
			}
		}
		if len(l.connections) >= sshMaxConnections {
			l.connections = map[string]*sshConnection{}
		}
	}
	key := ip + " " + port
	c, known = l.connections[key]
	// A port can be reused by a later connection
	if !known || at.Sub(c.at) > 10*time.Minute {
		c, known = &sshConnection{}, false
		l.connections[key] = c
	}
	c.at = at
	return c, known
}
