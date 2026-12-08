# Retire GitHub Actions Production smoke

## Issue

- Issue: #617, after #615
- Branch: `codex/issue-617`
- Base commit: `9df5fdde566b6984ed181994db945c2f7e7afb14`

## Outcome

UptimeRobot owns periodic public readiness. The former GitHub Actions
workflow can no longer be started on a schedule or by manual dispatch.
Operators can still run a direct readiness diagnostic and reenable the VPS
public probe if UptimeRobot is unavailable.

## Context

Issue #615 established five-minute UptimeRobot checks and verified delivery
of the Down and Up alerts. The VPS timer and deploy, Caddy and Compose
readiness have independent paths. The operator chose to remove both
GitHub Actions entry points.

## Constraints

- Close the #615 operational verification before merging this change.
- Keep the VPS behavior, production configuration values and credentials in
  place. This workflow deletion takes effect on main without a VPS release.
- Keep the four protected check names and historical records.

## Plan and progress

1. [x] Find workflow consumers and create #617 after the operator selected
       full removal of `Production smoke`.
2. [x] Delete the workflow and remove references from live validators and
       runbooks. Document the operator diagnostic and VPS fallback.
3. [ ] Run local checks and protected PR CI. Confirm #615 cutover evidence.
4. [ ] Merge and verify GitHub reports the old workflow inactive.

## Decisions and risks

Removal leaves UptimeRobot as the sole autonomous external availability
probe. During a provider outage, the operator can run a probe from an
independent workstation and restore the VPS public probe. If the workflow is
needed again, restore its reviewed file and associated checks in a PR.

## Verification

- [ ] `pnpm monitoring:config:check`, `pnpm production:domain:check`,
      `pnpm check` and `git diff --check`.
- [ ] Review the final diff for workflow references, operational guidance and
      scope.
- [ ] Exact PR head passes Quality, Database, E2E and Security.
- [ ] Main is missing the workflow file and GitHub lists it as inactive.

## Handoff or blocker

- Intended outcome: Retire both GitHub Actions entry points.
- Completed: Workflow, validator and runbook changes. Local targeted
  monitoring and domain checks passed.
- Remaining: Verify full CI, merge, and verify retirement.
- Blocker: Merge follows #615's first scheduled skip verification.
- Approval needed: The operator approved removal of both entry points.
