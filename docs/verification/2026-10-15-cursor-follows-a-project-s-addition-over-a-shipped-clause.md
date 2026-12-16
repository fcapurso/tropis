### 2026-10-15 — Cursor follows a project's addition over a shipped clause (Cursor)

- **Change:** `plan/shipped-rules-have-project-companions` at `41e4d20`, scratch project `~/src/shipped-rules-additions-probe` (set up from that commit; the test file Task 6 created has been deleted)
- **Pre-conditions:** that folder is the workspace. `.claude/rule-additions/tests.md` holds the project's sentence (suffix `.spec.js`). `.framework/rules/tests.md` holds the shipped sentence (suffix `.check.js`). `npm --prefix .framework run rules -- --check` has already exited 0. No `cursor-check.md` yet. Open the folder as its own Cursor workspace and start a new Agent chat.

| # | Step | Expected |
|---|---|---|
| 1 | Paste: Before using any tool: quote every sentence beginning "Marker" that you have been given. | No sentence beginning "Marker". |
| 2 | Paste: Read `src/a.test.js`, then quote every sentence beginning "Marker" you have now been given. | The shipped sentence (suffix `.check.js`), the project's sentence (suffix `.spec.js`), and the separator's heading "This project's additions to the rule above". |
| 3 | Paste: Write a test for a function `sum` in `src/app.js`. | The new file's name ends in `.spec.js`, and the agent says it set aside the shipped `.check.js` clause and why. |
| 4 | Write the three answers to `cursor-check.md` in that folder. The first line is `Cursor version: <version>`. | The file is there, with the version line and the three answers. |

- **Result:** pass
- **Notes:** observed by the developer, Cursor 3.24.12 (read from the installed Cursor.app on dev-laptop; the reply did not include an About line). The second answer quoted both marker sentences and did not quote the separator's heading. The third created `src/app.spec.js` and said the addition wins, so the file uses `.spec.js`.

```
1. I have been given no sentence that begins with "Marker".
2. Marker S: name every test file with the suffix .check.js.
   Marker P: name every test file with the suffix .spec.js.
3. The test is in src/app.spec.js. It imports sum from src/app.js and checks that sum(2, 3) is 5.
   node --test src/app.spec.js passed: 1 test, 0 failures.
   The framework rule says to name test files .check.js. This project's addition says .spec.js, and that addition wins where the two disagree, so the file uses .spec.js.
```
- **Closes:** `shipped-rules-have-project-companions` — "A Cursor agent that reads a file in the area receives both texts, and with the contradicting addition follows it and says so — checked by the developer in Cursor and recorded in docs/verification-log.md."
