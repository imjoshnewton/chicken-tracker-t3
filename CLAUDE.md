@AGENTS.md

# Claude Code

Repo-wide instructions are in `AGENTS.md`. Read `docs/ROADMAP.md` before starting work.

Two details from the previous notes that are still true:

- Calendar days are `YYYY-MM-DD` strings. "Today" comes from the client. Do not parse a date-only string with `new Date("YYYY-MM-DD")`.
- Home Assistant reads `/api/eggs`, `/api/eggs/stats`, and `/api/eggs/history`.
