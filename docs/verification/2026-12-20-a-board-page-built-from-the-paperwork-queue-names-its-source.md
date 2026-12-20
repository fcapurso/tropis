### 2026-12-20 — A board page built from the paperwork queue names its source (page look)

- **Change:** `plan/board-shows-what-main-holds` at `aec3303`, the page built by the
  branch's builder and template with `--from queue`
- **Pre-conditions:** a scratch clone of this repository whose origin is a local bare
  copy holding the main branch and a paperwork queue with one waiting step, an idea no
  other branch has. Opened in Chromium through Playwright on Linux x86_64 by the
  reviewing session, as the plan asks; the screenshot is attached in the project thread.

| # | Step | Expected |
|---|---|---|
| 1 | Run the builder with `--from queue` and open the page it prints | Under the build date a line reads `Built from the paperwork queue at <short hash>: the main branch and 1 waiting step.`, in the same small type as the lines around it |
| 2 | Look for the idea that only the queue holds | It is on the page, while the checkout's own backlog does not have it |

- **Result:** pass
- **Notes:** observed by the reviewing session on 2026-12-20; the line read `Built from the paperwork queue at a7d180d: the main branch and 1 waiting step.`, the queued idea was on the page and the console printed nothing. The plan gives this look to the team member, not the developer: the line is one sentence in a block whose look the developer passed the same day.
- **Closes:** `board-shows-what-main-holds` — "`--from queue` builds it the same way from the paperwork queue, origin's tropis/paperwork, which holds the main branch plus every step still waiting, and says how many steps that is; with no queue on origin it builds from the main branch and says the queue is empty."
