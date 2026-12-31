# Trigger probes

Each run of `node .github/scripts/trigger-probe.mjs run`, oldest first. It sets a
project up from this checkout, sends every phrasing in the commands' `when_to_use` to a
fresh agent, and records how many started the command they name. `/release` runs it
before its Stage 1.

## 2026-12-13 on 69f6d82

- Ran on: 2.1.300 (Claude Code), Darwin arm64
- Started the command meant: 28 of 28
- Missed: none

## 2026-12-14 on bcdb3cb: skipped

- Why: no command in `commands/` changed since the run on 69f6d82, which started 28 of 28; 0.15.1 only installs 0.15.0 in this repository.

## 2026-12-16 on 70e7696: skipped

- Why: no command's `when_to_use` changed since the run on 69f6d82, which started 28 of 28; the one description that changed, `/manual-check`'s, has no phrasings to probe.

## 2026-12-17 on aa8d9ef: skipped

- Why: no command's `description` or `when_to_use` changed since the run on 69f6d82, which started 28 of 28.

## 2026-12-18 on a62ada7: skipped

- Why: no command's `description` or `when_to_use` changed since the run on 69f6d82, which started 28 of 28.

## 2026-12-22 on 0e4f47b: skipped

- Why: no command's `description` or `when_to_use` changed since the last release, 0.17.0.

## 2026-12-22 on 9c75ee8: skipped

- Why: no command's `description` or `when_to_use` changed since the last release, 0.18.0.

## 2026-12-23 on 7ea936c: skipped

- Why: no command's `description` or `when_to_use` changed since the last release, 0.19.0.

## 2026-12-24 on e919c08: skipped

- Why: no command's `description` or `when_to_use` changed since the last release, 0.20.0.

## 2026-12-31 on c4b0a3b: skipped

- Why: no command's `description` or `when_to_use` changed since the last release, 0.21.0.

## 2026-12-31 on df795e0: skipped

- Why: no command's `description` or `when_to_use` changed since the last release, 0.22.0.
