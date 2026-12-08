# ADR 0020: Check public production readiness with UptimeRobot

- Status: superseded by [ADR 0021](0021-retire-github-readiness-smoke.md)
- Date: 2026-12-08
- Decision owners: product owner and operations owner
- Decision record: Issue #615

## Context

The VPS checks public readiness every minute and sends internal Slack alerts.
When the VPS is down or cannot reach Slack, the hourly GitHub Actions workflow
is the independent source of public readiness checks. Issue #615 selects
UptimeRobot to run periodic public checks from outside Levi's infrastructure.
[ADR 0005](0005-deployment-selection-gate.md) defines the existing monitoring
and data boundary.

## Decision

Use a private UptimeRobot Keyword monitor against the existing public
`https://levi-system.com/api/ready` endpoint. Check for the readiness marker in
its response. Keep the monitor outside Deploy and the VPS, with failure and
recovery alerts routed to the approved operator destination. UptimeRobot only
needs the public URL and the expected marker.

After verifying the provider and the actual alert receipt, an operator can
disable the previous periodic public probes using explicit flags. The VPS
continues to check PostgreSQL, backups, capacity, rolling proxy errors and
container lifecycle every minute. Preserve manual GitHub smoke, deploy checks,
and Caddy and Compose readiness. The [production monitoring runbook](../operations/production-monitoring.md)
defines overlap and rollback.

## Consequences

- External monitoring can signal an outage when the VPS itself cannot send an
  alert, and can report recovery.
- UptimeRobot and the selected alert destination become external operational
  dependencies. The operator can restore the previous periodic checks without
  deploying application code.
- Alert routes depend on the existing account plan. Any paid enrollment or
  access grant requires approval. There is no new public status page.

## Alternatives considered

- Keep scheduled GitHub Actions as the primary external probe. Its execution
  can be delayed, and it has no recovery alert. Retain it as a rollback option.
- Monitor `/api/health`. It can succeed while PostgreSQL is unavailable. Using
  `/api/ready` covers the database-dependent user path.

## Verification and reconsideration

Verify both alert transitions with simulated provider notifications before
cutover. Verify UptimeRobot history and retained host signals after cutover.
Revisit the design if the probe contract, available plans, or the required
alert delivery time changes.

## References

- [UptimeRobot monitor types](https://help.uptimerobot.com/en/articles/11358441-understanding-uptimerobot-monitor-types-a-guide-to-essential-services)
- [UptimeRobot test notifications](https://help.uptimerobot.com/en/articles/11602913-how-to-test-notifications-in-uptimerobot-quick-guide)
