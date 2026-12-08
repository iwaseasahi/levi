# Retire routine restore verification as a release prerequisite

## Issue

- Issue: #619
- Branch: `codex/issue-619`
- Base commit: `82015c1b2ae4bddb3894f7d85f88c1f04d0fecca`

## Outcome

Backup health depends on recent encrypted archives and sufficient storage.
Routine releases and operations have no scheduled restore rehearsal or success
record requirement. An actual restore still requires reconciliation and
approval before the restored database can receive production traffic.

## Context and decision

- #598 documents the release hold caused by an old isolated restore record.
- #609 and #610 removed the continuous age check. The backup checker still
  requires a proof file, and the operations guide still includes a 90-day
  release hold and a recurring rehearsal.
- The owner withdrew both routine requirements. ADR 0022 records the decision.

## Plan and progress

1. [x] Read the release and monitoring paths and open #619.
2. [x] Remove the proof check and verify backup health with synthetic archives.
3. [x] Align the runbooks and checked cutover plan with the new policy.
4. [ ] Run canonical local checks and protected CI, then merge.

## Verification

- [x] `pnpm backup:config:check` — a current archive is sufficient without a
      restore proof. Missing and stale archives and high disk usage still fail.
- [x] `pnpm release:checklist:dry-run` — required pre-change backup and release
      approvals are present, with no restore-proof gate.
- [ ] `pnpm check` and `git diff --check`.
- [ ] Quality, Database, E2E and Security pass on the exact PR head.

The previous checker rejected a fresh synthetic archive with a missing proof.
The updated backup and monitoring configuration checks passed.

## Rollout

The normal approved release path installs the amended checker in `/opt/levi`.
Both health units invoke it on their next run. Existing archives and proofs
remain available for incident recovery.

## Risk

An archive that exists and is recent can still encounter a restore failure.
After this change routine backup health measures presence, age and storage.
The incident recovery procedure checks the selected archive and restored data
before any promotion.
