# ControlSphere

[![Beta](https://img.shields.io/badge/status-beta-orange)](https://github.com/timexx/controlsphere)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue)](http://www.apache.org/licenses/LICENSE-2.0)
[![GitHub stars](https://img.shields.io/github/stars/timexx/controlsphere?style=social)](https://github.com/timexx/controlsphere/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/timexx/controlsphere)](https://github.com/timexx/controlsphere/commits/main)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/timexx/controlsphere/pulls)

**Your entire infrastructure. One dashboard. Zero complexity.**

Monitor, control, and secure all your **Linux and Windows servers** from a single open-source web interface. Live metrics, browser terminal, CVE scanning, fleet management — no SaaS, no vendor lock-in, runs entirely on your own hardware.

> ⭐ If ControlSphere saves you money, a star helps more people find it.

---

## What it looks like

### Live System Monitoring
![Live Telemetry Dashboard](docs/img/Live_Telemetry.png)
*Real-time CPU, RAM, disk usage, and uptime across all connected systems*

### System Details & Remote Terminal
![System Details](docs/img/System_Details.png)
*Full system info, live metrics, interactive terminal, and one-click actions — in one view*

### Security & CVE Overview
![Security Dashboard](docs/img/Security_Details.png)
*CVE matches, security events, package health, and audit logs across your entire fleet*

### Secure Login
![Login Screen](docs/img/Login.png)
*JWT-based authentication with a clean, modern interface*

---

## Why ControlSphere

| | ControlSphere | Typical SaaS tools |
|---|---|---|
| Cost | ✅ Free, self-hosted | ❌ $50–$500 / month |
| Data ownership | ✅ 100% yours | ❌ Vendor's servers |
| CVE scanning | ✅ Built-in, offline | ⚠️ Add-on or missing |
| Agent footprint | ✅ Single Go binary | ❌ Heavy daemons |
| **Setup time** | ✅ **~2 minutes** | ❌ Hours of config |
| Open source | ✅ Apache 2.0 | ❌ Rarely |

---

## Get started in 2 minutes

### 🐳 Option A — Docker (recommended for testing & production)

Truly zero-config. No `.env` file, no passwords, no prerequisites.

> **[→ docker-compose.yml](docker-compose.yml)** — open, copy, deploy. That's it.

```bash
docker compose up -d
```

Open **http://localhost:3000** — done.

All secrets (`POSTGRES_PASSWORD`, `JWT_SECRET`, `SESSION_TOKEN_SECRET`) are generated automatically on first startup and persisted in a Docker volume. PostgreSQL is included and runs internally — never exposed to the network. The server image is pulled directly from GitHub Container Registry — no clone or build required.

> **TrueNAS / Portainer / Unraid**: Just paste the `docker-compose.yml` content into your custom app YAML editor and deploy. The image is pulled automatically from `ghcr.io/timexx/controlsphere:latest`. Nothing else needed.

> **Synology / QNAP / NAS with slow connections**: If `docker compose up` fails with a registry timeout, see the [NAS Deployment Guide](docs/deployment/NAS-DOCKER-GUIDE.md) for a pre-optimised local-build setup.

**Useful Docker commands:**
```bash
docker compose logs -f server       # follow server logs
docker compose logs -f postgres     # follow database logs
docker compose down                 # stop
docker compose down -v              # stop + delete all data (resets secrets)
docker compose up -d --build        # rebuild after a code change
```

**Want to override secrets?** Set any of these as environment variables in a `.env` file or in your container platform:
- `POSTGRES_PASSWORD` — database password
- `JWT_SECRET` — JWT signing key
- `SESSION_TOKEN_SECRET` — session HMAC key
- `PORT` — host port (default: 3000)

---

### ⚙️ Capacity & resource configuration

Pick the profile that matches your fleet size and run `docker compose` with the matching file — everything is pre-configured, nothing to edit.

| Profile | Agents | Server CPU | Server RAM | Postgres RAM | Disk | Metrics growth/day | Config file |
|---------|-------:|:----------:|:----------:|:------------:|:----:|:-----------------:|:-----------:|
| **Micro** | 1 – 10 | 0.5 vCPU | 512 MB | 256 MB | 20 GB | ~6 MB | [→ Deploy](deploy/docker-compose.micro.yml) |
| **Small** | 10 – 50 | 1 vCPU | 1 GB | 512 MB | 50 GB | ~56 MB | [→ Deploy](deploy/docker-compose.small.yml) |
| **Medium** | 50 – 200 | 2 vCPU | 2 GB | 1 GB | 200 GB | ~225 MB | [→ Deploy](deploy/docker-compose.medium.yml) |
| **Large** | 200 – 500 | 4 vCPU | 4 GB | 2 GB | 500 GB | ~560 MB | [→ Deploy](deploy/docker-compose.large.yml) |

Each file is a full, standalone `docker-compose.yml` replacement — resource limits, DB pool size, and heartbeat intervals are all pre-tuned for the profile. Just download and deploy:

```bash
# Example: Small profile
docker compose -f deploy/docker-compose.small.yml up -d
```

> **Note on disk:** The `Metric` table has no automatic pruning. Disk consumption grows indefinitely — plan for at least 6 months of the listed daily rate, or add a cron job:
> ```sql
> DELETE FROM "Metric" WHERE "createdAt" < NOW() - INTERVAL '90 days';
> ```

---

### 🖥️ Option B — Native install (Linux: Debian/Ubuntu, RHEL, Alpine · Server only)

One script — fully automated setup including systemd service.

```bash
git clone https://github.com/timexx/controlsphere.git
cd controlsphere
sudo ./setup-server.sh
```

The script automatically:
- ✅ Installs Node.js 20 LTS and PostgreSQL (if missing)
- ✅ Creates database user, database, and secure credentials
- ✅ Generates `JWT_SECRET` and `SESSION_TOKEN_SECRET`
- ✅ Installs dependencies and runs database migrations
- ✅ Builds the production server
- ✅ **Creates and starts a systemd service** — server runs immediately and starts on boot
- ✅ Sets up a second service for updates from the web UI, and a sudo rule that lets the owner of the directory start, stop and restart ControlSphere (nothing else)

After setup completes, the server is **already running** at `http://your-server-ip:3000`.

> **Important:** You must clone the full repository first. Running `setup-server.sh` alone will fail because it needs the `server/` directory and all source files.

**Manage the service:**
```bash
sudo systemctl status controlsphere    # check status
sudo systemctl restart controlsphere   # restart
sudo systemctl stop controlsphere      # stop
sudo journalctl -u controlsphere -f    # view logs
```

**Update:** open *System → Update* in the web UI, or run `./update-system.sh` as the owner of the directory. Both follow the checked out branch:
- The new version is built next to the running one. The server only goes down for the restart; if the new version does not start, the previous one is put back.
- Commits and changed files that are not on GitHub are never discarded. If they are in the way, the update stops and changes nothing.

Installations from before December 2026 need this once, the web UI shows the command too:
```bash
sudo bash scripts/install-service.sh --update-only
```

---

### 🤖 Adding systems (agents)

Once the server is running, open the dashboard and click **"+ Agent"** in the top bar. You'll see a ready-to-run install command — copy it and paste it into any Linux or Windows system you want to monitor:

**Linux:**
```bash
curl -sSL https://your-server/install-agent.sh | sudo bash
```

**Windows (PowerShell as Administrator):**
```powershell
iwr https://your-server/install-agent.ps1 | iex
```

The agent installs itself as a system service and the system appears in your dashboard automatically. Nothing else to configure.

**What the agent installer does:**
- Downloads the compiled binary for your architecture (amd64 / arm64)
- Writes config file (`/etc/maintainer-agent/config.json` on Linux, `C:\ProgramData\maintainer-agent\config.json` on Windows)
- Registers and starts the system service (systemd on Linux, Windows Service on Windows)
- Connects to your server — and reconnects automatically after every reboot

---

## Features

**Monitoring & Visibility**
- Real-time CPU, RAM, disk, and uptime metrics across all systems
- Live status indicators (online / offline / error)
- Historical metric charts
- **Multi-platform support: Linux and Windows**

**Fleet Management**
- Bulk operations: update all systems, run commands on multiple servers at once
- One-click quick actions: system update, reboot, custom commands
- Full command history per system

**Remote Access**
- Web-based interactive terminal with PTY support (SSH-like, directly in the browser)
- Copy & paste, dynamic resizing, coloured output
- Encrypted connection with fingerprint verification and full audit logging
- **Works on both Linux (bash/zsh) and Windows (PowerShell/cmd)**

**Security & Compliance**
- Automatic CVE database download — all packages matched against known vulnerabilities
- **Windows package scanning: Chocolatey, winget, and NuGet ecosystem**
- **Linux package scanning: apt, yum, dnf, apk, pacman, and more**
- CSV export for audit reports and compliance documentation
- Port scanning — monitors all open ports across your fleet
- Package security scanner — highlights outdated packages that need updates
- Security event dashboard with OS-specific monitoring (auth.log on Linux, Event Log on Windows)

**System & Access**
- JWT-based authentication
- Auto-discovery — agents register themselves on first connect
- Zero-config agent — single static binary, no external dependencies
- **One-click server updates** — check and apply new versions directly from the web UI, no SSH required
- German and English UI

---

## Security model

- Every agent has a unique secret key — no shared credentials
- Agents connect **outbound only** — no inbound firewall rules needed
- All WebSocket connections are authenticated via JWT
- PTY sessions are encrypted and fingerprinted; every command is audit-logged
- Root access on agents is used only for system management operations

---

## Troubleshooting

**Agent does not appear in the dashboard**
```bash
sudo journalctl -u maintainer-agent -f       # live logs
sudo systemctl status maintainer-agent       # service status

# Test connection manually
/usr/local/bin/maintainer-agent -server ws://your-server:3000/ws/agent -key your-key
```

**Server does not start**
```bash
./setup-server.sh        # re-running the script fixes most issues
lsof -i :3000            # check if port is in use
cd server && npm run dev # shows detailed startup errors
```

---

## Development

**Server**
```bash
cd server
npm run dev            # start dev server with hot reload
npm run prisma:studio  # open database GUI
npm run lint           # lint
npm run test           # run tests
```

**Agent**
```bash
cd agent
go run main.go -server ws://localhost:3000/ws/agent -key test-key
go build               # build binary
```

**Cross-compile agent**
```bash
GOOS=linux GOARCH=amd64 go build -o maintainer-agent-linux-amd64
GOOS=linux GOARCH=arm64 go build -o maintainer-agent-linux-arm64
```

---

## Architecture

```
Browser  ──WebSocket──►  Next.js Server (Node.js)  ◄──WebSocket──  Go Agent (per system)
                               │
                         PostgreSQL (Prisma)
```

- **Server**: Next.js 14 App Router · Tailwind CSS · PostgreSQL via Prisma · Socket.io · WebSocket
- **Agent**: Single Go binary · gopsutil (metrics) · creack/pty (terminal) · gorilla/websocket

---

## Roadmap

- [x] Real-time monitoring dashboard *(Feb 2026)*
- [x] Remote terminal — PTY, encrypted, audit-logged *(Feb 2026)*
- [x] CVE scanning with CSV export *(Feb 2026)*
- [x] Linux & Windows package scanning *(Feb 2026)*
- [x] Port monitoring across fleet *(Feb 2026)*
- [x] Historical metric charts *(Feb 2026)*
- [x] Bulk operations — update / run commands on multiple servers at once *(Feb 2026)*
- [x] Multi-user support with roles *(Feb 2026)*
- [x] Audit logging *(Feb 2026)*
- [x] One-click server updates from the web UI *(Mar 2026)*
- [ ] Alert system — email / Slack / webhook on threshold events
- [ ] File manager
- [ ] Custom scripts library

---

## License

ControlSphere is licensed under the **Apache License, Version 2.0** (SPDX: `Apache-2.0`).

**Copyright © 2025 Tim Klement**

```
http://www.apache.org/licenses/LICENSE-2.0
```

Distributed on an **"AS IS"** basis, without warranties or conditions of any kind.  
By contributing to this repository, you agree your contributions are licensed under the same Apache-2.0 licence.

---

*Built and maintained by **Tim Klement** · Contributions welcome · [Apache 2.0](http://www.apache.org/licenses/LICENSE-2.0)*
