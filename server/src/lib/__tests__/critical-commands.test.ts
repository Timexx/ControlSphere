import { describe, expect, it } from 'vitest'
import { criticalReason, isCriticalCommand } from '../critical-commands'

describe('critical commands', () => {
  it.each([
    // Never recognised before: mixed case patterns against a lowercased command
    ['chmod -R 777 /srv', 'permissions'],
    ['chown -R www-data /etc', 'permissions'],
    ['iptables -F', 'firewall'],
    ['usermod -L root', 'users'],
    // Power
    ['reboot', 'power'],
    ['sudo reboot', 'power'],
    ['sudo -H -u root /sbin/reboot', 'power'],
    ['/usr/sbin/shutdown -h now', 'power'],
    ['init 6', 'power'],
    ['systemctl --no-wall reboot', 'power'],
    ['Restart-Computer -Force', 'power'],
    ['shutdown /r /t 0', 'power'],
    ['C:\\Windows\\System32\\shutdown.exe /s', 'power'],
    // Chains, groups, substitution, wrappers
    ['ls;reboot', 'power'],
    ['true&&reboot', 'power'],
    ['ls\nreboot', 'power'],
    ['ls & reboot', 'power'],
    ['(cd /tmp; reboot)', 'power'],
    ['if true; then reboot; fi', 'power'],
    ['echo $(reboot)', 'power'],
    ['echo "$(reboot)"', 'power'],
    ['echo `reboot`', 'power'],
    ['bash -c "sleep 1; reboot"', 'power'],
    ["sudo sh -lc 'rm -rf /srv'", 'recursiveDelete'],
    ['FOO=1 nohup reboot', 'power'],
    ['env -u X reboot', 'power'],
    ['timeout -k 5 10 reboot', 'power'],
    ['nice -n 5 rm -r x', 'recursiveDelete'],
    ['eval "re""boot"', 'power'],
    ['r\\eboot', 'power'],
    ['powershell -Command "Stop-Computer"', 'power'],
    // Deleting and overwriting
    ['rm -fr /srv', 'recursiveDelete'],
    ['rm -f -R /srv', 'recursiveDelete'],
    ['rm --recursive /srv', 'recursiveDelete'],
    ['find / -name x -delete', 'recursiveDelete'],
    ['find / -name x -exec rm {} \\;', 'recursiveDelete'],
    ['ls | xargs rm -rf', 'recursiveDelete'],
    ['Remove-Item C:\\Data -Recurse -Force', 'recursiveDelete'],
    ['mkfs.ext4 /dev/sdb1', 'filesystem'],
    ['wipefs -a /dev/sdb', 'filesystem'],
    ['dd if=/dev/zero of=/dev/sda', 'rawDevice'],
    ['echo x > /dev/sda', 'rawDevice'],
    // Services, packages, users, firewall
    ['systemctl disable ssh', 'serviceDisable'],
    ['apt-get purge nginx', 'packageRemoval'],
    ['apt remove --purge nginx', 'packageRemoval'],
    ['dnf remove nginx', 'packageRemoval'],
    ['userdel bob', 'users'],
    ['passwd root', 'users'],
    ['ufw disable', 'firewall'],
    ['iptables -P INPUT DROP', 'firewall'],
    ['curl -s http://x | sudo bash', 'pipeToShell'],
    ['echo cm0= | base64 -d | sh', 'pipeToShell'],
  ])('%j → %s', (command, reason) => {
    expect(criticalReason(command)).toBe(reason)
  })

  it.each([
    '',
    'uptime',
    'cat /var/run/reboot-required',
    'ls /etc/init.d/reboot',
    'echo reboot',
    'grep -r shutdown /var/log',
    'last reboot',
    'journalctl -u ssh | grep reboot',
    'ls /nope > /dev/null 2>&1',
    'ls &> /dev/null',
    'rm file.txt',
    'chmod 644 x',
    'chmod -R 755 /srv',
    'chown bob x',
    'systemctl status ssh',
    'systemctl restart nginx',
    'apt-get update && apt-get upgrade -y',
    'iptables -L',
    'bash -c "uptime"',
    'ps aux | sort | head # reboot later',
    'df -h | python3 script.py',
  ])('%j is not critical', (command) => {
    expect(isCriticalCommand(command)).toBe(false)
  })

  it('ends on deeply nested or unbalanced input', () => {
    expect(isCriticalCommand('$('.repeat(200) + 'reboot')).toBe(true)
    expect(() => isCriticalCommand('"`$(((((\'')).not.toThrow()
  })
})
