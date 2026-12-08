# ADR 0022: Use backup freshness and capacity for routine backup health

- Status: accepted
- Date: 2026-12-08
- Decision owners: product owner and operations owner
- Decision record: Issue #619

## Context

The weekly archive policy protects against logical error while the VPS and
disk remain available. Release guidance required quarterly isolated restores
and blocked a release when the latest restore proof exceeded 90 days. Issue
#610 removed the age check from monitoring. The owner subsequently retired the
routine verification and its release hold.

## Decision

For routine backup health, check that an encrypted weekly archive is younger
than eight days and that filesystem use is below the configured threshold.
Routine releases continue to create an encrypted operational archive before
migrations. The release checklist and health timers have no dependency on a
restore record or periodic restore rehearsal.

Keep the [incident recovery procedure](../operations/backup-restore.md#production-isolated-restore).
A restore intended for production still uses an isolated database, verifies
the restored data and session invalidation, and requires operator approval
before promotion. The optional synthetic rehearsal remains available to test
changes to recovery code.

## Consequences

Routine health confirms retention signals such as archive freshness and
filesystem usage. The selected archive's recoverability and restore time are
verified when the recovery procedure is performed. Existing archives and
restore records retain their current management rules.

## Verification

Exercise the shared health checker with disposable backup files and read-only
capacity stubs. Confirm that a missing or expired archive and a filesystem at
the limit still fail, and that the checked release plan retains the
pre-migration backup step.
