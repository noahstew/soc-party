## Change
Describe the concrete problem and resulting behavior. Link one docs/PLAN.md task.

## Validation
List checks run and their real results; explain any blocked checks.

## Definition of Done
- [ ] Meaningful behavior/regression tests included in this commit.
- [ ] `make check` passes; relevant integration tests pass.
- [ ] Docs/PLAN.md updated; discoveries added to Backlog.
- [ ] Decisions and dependency reasons documented.
- [ ] No unlogged TODOs, secrets, generated junk, or unrelated changes.
- [ ] This PR targets `dev` (only release PRs target `master`, which deploys to production); migrations are backward compatible with the running backend.
