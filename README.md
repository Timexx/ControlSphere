<div align="center">

<img src="server/public/android-chrome-192x192.png" width="72" alt="">

# ControlSphere

**See what your servers need. Fix it from the browser.**

Open source, self-hosted overview for Linux and Windows machines: missing updates, known vulnerabilities,<br>
a real terminal and commands for many machines at once. In one place, on your own hardware.

[![CI](https://github.com/Timexx/ControlSphere/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Timexx/ControlSphere/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE)

[Quick start](#quick-start) · [What you get](#what-you-get) · [Security](#an-agent-with-root-rights-can-i-trust-that) · [Linux and Windows](#what-works-where)

</div>

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/overview-dark.png">
  <img src="docs/img/overview.png" alt="Overview: two machines need updates, eight are running quietly, one is offline. Below, the load of 13 machines over the last 24 hours.">
</picture>
</p>

Most dashboards show you graphs and leave the thinking to you. ControlSphere starts with a sentence: *Two machines need updates.* Below it is what to do next, most important first, and the button that does it.

## Who it is for

- **Homelab and self-hosting.** A Proxmox host, a file server, a few VMs and a Raspberry Pi, and you no longer want to log in to each of them to see what is outdated.
- **The one person who runs IT** in a small company, a school or a club. You need to know which machine is vulnerable, patch it, and be able to show later who did what.
- **Small teams with a handful of servers** who share access without sharing SSH keys and root passwords.

## Quick start

You need Docker. Passwords and keys are generated on the first start.

```bash
curl -O https://raw.githubusercontent.com/Timexx/ControlSphere/main/docker-compose.yml
docker compose up -d
```

1. Open `http://<your-server>:3000`, create your account and enter the address under which other machines reach the server.
2. Open the menu at the top right, choose **Add machine** and run the command it shows on the machine. It appears by itself.

<p align="center"><img src="docs/img/add-machine.png" width="560" alt="Dialog Add machine: choose Linux or Windows, copy one command, wait for the machine."></p>

To update: `docker compose pull && docker compose up -d`. For Portainer, TrueNAS or Unraid, paste the [docker-compose.yml](docker-compose.yml). For a Synology or QNAP with a slow connection there is a [NAS guide](docs/deployment/NAS-DOCKER-GUIDE.md).

<details>
<summary><b>Install without Docker</b> (Debian, Ubuntu, RHEL family)</summary>

```bash
git clone https://github.com/Timexx/ControlSphere.git
cd ControlSphere
sudo ./setup-server.sh
```

The script installs Node.js, PostgreSQL and Go if they are missing, creates the database and sets up a systemd service. It also adds a sudo rule that lets the owner of the directory start, stop and restart ControlSphere, and nothing else.

**Update:** open *System → Update* in the web interface, or run `./update-system.sh` as the owner of the directory.

- The new version is built next to the running one, so the server is only down for the restart. If it does not start, the previous one is put back.
- Your own commits and changed files are never discarded. If they are in the way, the update stops and changes nothing.

Installations from before December 2026 need this once:

```bash
sudo bash scripts/install-service.sh --update-only
```

**Service and logs:** `systemctl status controlsphere`, `journalctl -u controlsphere -f`

</details>

## What you get

### Updates that tell you what they fix

Installed packages are compared with the [OSV](https://osv.dev) database, using the version numbers of your distribution. You see which update closes the most critical vulnerabilities, and which ones have no fix yet.

![Security: 9 critical vulnerabilities on 2 machines, sorted by the package whose update helps most. Beside it, which checks ran on which machine.](docs/img/security.png)

The table on the right shows what was really checked. If a check could not run on a machine, it says so instead of showing green.

### Install them and watch

One click installs the updates, for one machine or for many. The output runs live in the terminal at the bottom, and you can carry on in the same window.

![A machine with 24 updates. The terminal at the bottom shows the installation, finished successfully.](docs/img/update.png)

### A terminal in the browser

A real shell with tabs, on Linux and Windows. Dock it at the bottom or on the right, or use the full screen. No inbound SSH port is needed, because the agent opens the connection.

![Terminal of a machine in dark mode with the output of df and systemctl.](docs/img/terminal.png)

### And the rest of the day

- **One command, many machines.** All at once, or one after another. With the result of each machine.
- **Changes you did not make.** Reports modified system files, weak SSH settings and series of failed logins.
- **Mail when it matters.** Immediately for critical things, everything else in one report, by day and time you choose.
- **Three roles.** Administrators, users and viewers. Users and viewers only see the machines assigned to them.
- **Audit log.** Who logged in, opened a terminal, ran a command or installed updates. Searchable, with CSV export.
- **History up to a year** for CPU, memory and disk, without a database that grows out of hand.
- **Notes and links per machine**, light and dark mode, English and German.

<p align="center"><img src="docs/img/phone.png" width="560" alt="Overview and a machine on a phone."></p>

## An agent with root rights, can I trust that?

A fair question for anything that can run commands on your servers. This is how it works:

- **Outbound only.** The agent connects to your server. No port is opened on your machines.
- **Every machine has its own key.** Commands and terminal input are signed with it (HMAC-SHA256) and accepted only once.
- **Your password again before anything risky.** Opening a terminal, installing updates or running a destructive command needs it, and the approval ends after five minutes.
- **Checked downloads.** The agent only installs an update of itself if size and checksum match, and only when an administrator starts it.
- **No telemetry.** The server contacts two places: `api.osv.dev` with the names and versions of installed packages, and `api.github.com` to see whether there is a new version. Your browser loads nothing from third parties.

What you should do yourself:

- **Use HTTPS**, with a reverse proxy such as Caddy, Nginx Proxy Manager or Traefik that also passes WebSockets on. Without it, the connection is not encrypted.
- **Keep it in your network or behind a VPN.** Whoever is an administrator here controls all connected machines. New machines register themselves, so the port should not be open to the internet.

Found a security problem? Please report it [privately](https://github.com/Timexx/ControlSphere/security/advisories/new) instead of in an issue.

## What works where

| | Linux | Windows |
|---|:---:|:---:|
| CPU, memory, disks, open ports | ✓ | ✓ |
| Terminal and commands | ✓ | ✓ |
| Installed packages and updates | apt, dnf, yum, apk, pacman | winget, Chocolatey |
| Known vulnerabilities (CVE) | Debian, Raspberry Pi OS, Ubuntu, Alpine, Rocky, AlmaLinux | – |
| Changed system files, failed logins | ✓ | ✓ |
| SSH configuration | ✓ | – |

The agent runs on `amd64` and `arm64`. Its installer for Linux needs systemd, so on Alpine you set up the service yourself.

## What it needs

The agent is a single file of about 7 MB and used 27 MB of memory on the author's server. The server process there needs about 180 MB for 13 machines, plus PostgreSQL.

For larger installations there are ready-made Compose files with matching limits. The numbers are estimates, not benchmarks:

| Machines | Server | PostgreSQL | File |
|---|---|---|---|
| up to 10 | 0.5 CPU, 512 MB | 256 MB | [micro](deploy/docker-compose.micro.yml) |
| 10 to 50 | 1 CPU, 1 GB | 512 MB | [small](deploy/docker-compose.small.yml) |
| 50 to 200 | 2 CPU, 2 GB | 1 GB | [medium](deploy/docker-compose.medium.yml) |
| 200 to 500 | 4 CPU, 4 GB | 2 GB | [large](deploy/docker-compose.large.yml) |

## When something else fits better

- You want alert rules on any metric, or deep performance analysis: Prometheus with Grafana, or Netdata.
- You want to describe the desired state of your servers as code: Ansible.
- You want to know whether your websites are up: Uptime Kuma.
- You run Kubernetes: ControlSphere looks at machines, not at clusters.

They all get along with ControlSphere on the same machines.

## Status and roadmap

ControlSphere is a young project by one person and is used every day in the author's own network. Bug reports and ideas are welcome as [issues](https://github.com/Timexx/ControlSphere/issues), pull requests too.

Planned: notifications by webhook, a file manager, a library for your own scripts.

## Development

```
Browser  ──WebSocket──  Server (Next.js, Node.js)  ──WebSocket──  Agent (Go), one per machine
                                  │
                              PostgreSQL
```

```bash
cd server && npm ci && npm run dev      # needs PostgreSQL, see server/.env.example
npx tsc --noEmit && npx vitest run      # type check and tests
cd ../agent && go test ./...
```

The same checks run on GitHub for every push.

## License

[Apache License 2.0](LICENSE), © 2025 Tim Klement. The data in the screenshots is invented.
