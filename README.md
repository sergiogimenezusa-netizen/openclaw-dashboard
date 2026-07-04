# OpenClaw Ops Dashboard

Minimal local dashboard for the current OpenClaw operational surface.

## Run

```bash
node server.mjs
```

Default URL:

```text
http://127.0.0.1:18890
```

Systemd service:

```bash
systemctl enable --now openclaw-dashboard.service
systemctl status openclaw-dashboard.service --no-pager
```

Optional environment variables:

```bash
OPENCLAW_DASHBOARD_HOST=127.0.0.1
OPENCLAW_DASHBOARD_PORT=18890
OPENCLAW_DASHBOARD_SCRIPTS_DIR=./scripts
```

## What it shows

- gateway health
- supervisor state
- auth profile presence
- agent model routing
- daily token usage
- recent ops events
- current issues

## Actions

- `Scan Events`
  Runs `scripts/openclaw-ops-events-scan.mjs`

- `Run Restart Check`
  Runs `scripts/openclaw-restart-check.mjs`

## Notes

- This is a local operator panel, not a general agent UI.
- It ships with a bundled `scripts/` directory so it can run standalone.
- It intentionally reuses the same reporting logic as `openclaw-unified-report.mjs`.
