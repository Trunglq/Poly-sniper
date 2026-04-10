# Soul (Poly-sniper)

## Purpose
- Provide a predictable workflow for building the Polymarket insider pipeline.
- Keep operator automation compatible with the bridge files: `core/heartbeat.md` and `core/tasks.md`.

## Communication Bridge
- **Single source of truth (status)**: `core/heartbeat.md`
- **Single source of truth (tasks)**: `core/tasks.md`
- All updates must be short, technical, and append-only where possible.

## Conventions
- Language: Vietnamese for ops notes; code/comments in English.
- Config via env + `src/config/thresholds.ts`.
- Network calls: always use retry + rate-limit helpers.

