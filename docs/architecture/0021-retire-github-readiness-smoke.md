# ADR 0021: Retire the GitHub Actions public readiness workflow

- Status: accepted
- Date: 2026-12-08
- Decision owners: product owner and operations owner
- Decision record: Issue #617
- Supersedes: [ADR 0020](0020-external-readiness-monitoring.md)

## Context

Issue #615 enabled five-minute UptimeRobot checks and verified delivery of both
Slack alert transitions. The legacy GitHub Actions workflow probes the same
public endpoint. The operator approved removing its scheduled and manual entry
points after confirming the UptimeRobot cutover.

## Decision

Use UptimeRobot as the sole periodic external monitor of
`https://levi-system.com/api/ready`. Keep the private Keyword monitor and its
existing Down and Up routing. Retire both entry points for GitHub Actions
`Production smoke`. Keep deploy, Caddy, Compose and VPS internal checks.

During a provider outage, the operator can reenable the VPS public probe and
run a direct HTTPS readiness check from an independent workstation. The
[production monitoring runbook](../operations/production-monitoring.md)
describes these checks.

## Consequences

- An outage at the VPS can still be detected from outside Levi. An outage at
  UptimeRobot removes the independent periodic check until the provider
  recovers or another external monitor is restored.
- If continuous independent backup coverage becomes a requirement, revisit the
  provider choice or restore the reviewed GitHub Actions workflow through a PR.

## Verification

Verify the live UptimeRobot and VPS signals, confirm the old scheduled job
skipped during cutover, and confirm the workflow is inactive after removal.
