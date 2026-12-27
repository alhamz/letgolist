# letgolist: agent entry point (pointer, maintained from /home/alhamz/opsDevCore)

You are an agent on `opsDevCore` working in the sovereign project `letgolist`. Claude Code and Antigravity share this project; continue exactly where the other agent stopped.

Canonical rules, read them (not repeated here):
- `/home/alhamz/opsDevCore/UNIVERSAL_AGENTS.md` (governance, 5-phase cycle, sovereignty, commit thresholds)
- `/home/alhamz/opsDevCore/engCore/NETWORK_CONTEXT.md`; `/home/alhamz/opsDevCore/engCore/INVENTORY.md` wins over its historical tables

Every session:
1. Start: run `/home/alhamz/opsDevCore/scripts/handover.sh read` from this folder (or read `HANDOVER.md` here, the tail of `SESSION_LOG.md`, `PROJECT_STATE.md`, `FEEDBACK.md`).
2. End: `/home/alhamz/opsDevCore/scripts/handover.sh write --agent agy` (or `claude`) with `--task --last --verify --next`, and append a `SESSION_LOG.md` entry tagged `[agent: agy]` / `[agent: claude]`. No secrets.

Format: `/home/alhamz/opsDevCore/agents/HANDOVER_FORMAT.md`.
