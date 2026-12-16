### 2026-10-20 — The 0.4.0 notes tell a project what the release does for it (Release notes)

- **Change:** `main` at `7708e13`, `RELEASES.md`, section `[Unreleased]`, read on GitHub: https://github.com/fcapurso/tropis/blob/main/RELEASES.md#unreleased
- **Pre-conditions:** none. Read it as someone who runs a project with the framework and has not followed this week's work.

| # | Step | Expected |
|---|---|---|
| 1 | Read only the summary under `## [Unreleased]`. | You can say in a sentence what this release does for a project. |
| 2 | Read only "After updating: what to do by hand". | You know every step to take after updating, in which file or command, and could do them without reading further. |
| 3 | Read the remaining sections. | Each heading says what you get; no paragraph needs the framework's source or backlog open to understand. |
| 4 | Look for anything you would have to act on that is not under step 2. | None. |
| 5 | Read "Smaller corrections". | Each bullet is a one-line fix you would not need explained. |

- **Result:** pass
- **Notes:** observed by the developer, 2026-10-20. The notes were rewritten by hand to the shape `/release` now asks for; they were not produced by a `/release` run on the new wording.
- **Closes:** none. The outstanding criterion of `release-notes-read-as-the-reader-would` needs a `/release` run on the installed new wording, which happens after 0.4.0.
