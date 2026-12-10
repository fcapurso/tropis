# Test Marks Plan

A plan that claims to be dispatchable and is not: it marks an existing test as changed
and says neither what stops holding nor what allows it. Nothing else about it is wrong.

## Delivers

example-building

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| the-app | execute here | `git worktree add ../the-app-plan -b plan/example origin/main` |

## Global Constraints

None.

## Traps

None.

## File Structure

| File | Change |
|---|---|
| `src/thing.js` | edited |
| `src/thing.test.js` | **changes** — the check moved |
