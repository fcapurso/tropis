# Replay Passes Plan

An executed plan whose File Structure marks a test **changes**, with a complete review
record whose replay shows the test's main-branch version passing on the new code.
Nothing else about it is wrong.

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| example-project | execute here | `git worktree add ../example-project-plan -b plan/example` |

## Global Constraints

None.

## Traps

None.

## File Structure

| File | Change |
|---|---|
| `src/thing.test.js` | **changes** — stops holding: the thing is one; allowed by: criterion 1 |

## Handover report

### Task completion
Done.

## Review record

### Checks re-run
All of them.

### Found
Nothing.

### Outstanding disposition
Nothing was outstanding.

### Learnings routed
No durable change.

### Merged because
Every criterion is met.

### Tests changed
- `src/thing.test.js` **changes**: the thing is one stops holding, allowed by criterion 1.
  replay `src/thing.test.js`: passes — its main-branch version passes on this branch's code; correct the plan or the test

## Delivers

None.
