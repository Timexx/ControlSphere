# Scripts

- `build-agents-if-needed.sh`: builds the agents for Linux and Windows into `public/downloads/` if `agent/` has changed, `--force` builds always. Needs git, Go 1.24+ and Node. Called by `scripts/deploy.sh` and `setup-server.sh`.
- `write-agent-manifest.mjs`: writes `manifest.json` with version and checksums next to them. The server only offers agents that match it. Also used by the `Dockerfile`, which builds the agents itself.
- `build-server.mjs`: bundles the server into the build output. Part of `npm run build`.
