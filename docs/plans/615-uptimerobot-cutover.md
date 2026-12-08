# Move production external readiness monitoring to UptimeRobot

## Issue

- Issue: #615
- Branch: `codex/issue-615`
- Base commit: `e53bb505451a847bdbeafa88e0725ad46074d80a`

## Outcome

UptimeRobot checks public Levi readiness from outside the VPS, and the operator
receives both failure and recovery alerts even when the VPS cannot send them.
The host continues collecting private service and capacity signals every minute.

## Context

- #333 and #335 implemented and activated the current periodic checks and Slack
  routes. #280 and #492 established the host's private monitoring and container
  lifecycle evidence.
- ADR 0005 covers production monitoring and data boundaries. The provider
  selection and cutover design are recorded in ADR 0020.
- `production-smoke.yml` runs on a schedule and on manual dispatch.
  `check-production-health.sh` runs public and host-only checks under
  `levi-health.timer`.

## Constraints

- Keep existing alerts active until verified external coverage is in place.
- Limit the provider to a public, credential-free HTTPS probe and an approved
  notification destination. Production changes and sends require immediate
  operator approval under the governance policy.
- Preserve manual GitHub smoke and deployment, proxy and Compose readiness.
- Keep private signals, timer frequency and local Slack routing in place.

## Plan

1. [x] Trace existing checks, contracts and provider options.
2. [x] Implement opt-in cutover flags and document the provider selection,
       activation sequence, notification verification and rollback.
3. [ ] Verify on synthetic fixtures and through required CI.
4. [ ] After operator approval, activate UptimeRobot and verify UP/DOWN delivery
       with both previous checks enabled.
5. [ ] After approval, switch both periodic probes and verify host signals,
       manual smoke and UptimeRobot coverage. Record the evidence in #615.

## Progress

- 2026-12-08 JST — Read #333, #335, #280 and #492, checked current probes, and
  opened #615. Created a dedicated worktree and acquired a writer lease.
- 2026-12-08 JST — Implemented the opt-in flags, verified the public endpoint
  response without credentials, and passed synthetic monitoring checks, the
  isolated lifecycle rehearsal, and `pnpm check`.
- 2026-12-08 JST — With the operator's approval, created the private
  five-minute Keyword monitor and submitted Down and Up test notifications
  through its existing Slack integration. Keep old probes active while
  verifying the provider's Up history and actual Slack delivery.

## Decisions

- Use public readiness because it covers the site's HTTPS ingress, application
  and PostgreSQL. Use a keyword check for the readiness marker.
- Require explicit opt-in in each environment so code can land before activation
  and the operator can restore either old check directly.

## Risks and mitigations

- A bad alert route can leave the operator unaware of downtime. Require actual
  receipt of both provider test notifications before retiring either old check.
- A provider outage or removed monitor can leave a coverage gap. Restore both
  flags before pausing the provider and verify the fallback sources.
- Paid Slack integration and free-tier email have different approval and
  operational requirements. Confirm the existing plan and destination before
  activation.

## Verification

- [x] `pnpm monitoring:config:check` — periodic/manual workflow configuration,
      synthetic host checks in both modes, lifecycle and Slack transition routing.
- [x] `pnpm check` and `git diff --check`.
- [x] `pnpm monitoring:lifecycle:rehearse` — isolated Compose recorded one app
      restart and one replacement without proxy or PostgreSQL transitions.
- [ ] `Quality`, `Database`, `E2E` and `Security` pass on the exact PR head.
- [ ] Provider records consecutive Up samples and the operator receives DOWN
      and UP test notifications. Record only non-sensitive results.
- [ ] After setting both flags, confirm scheduled Actions skip, manual smoke
      passes, and a normal timer run collects host signals.

## Handoff or blocker

- Intended outcome: Move periodic public readiness checks to UptimeRobot.
- Completed: Repository change and local checks, monitor setup, and Slack test
  submission.
- Remaining: Protected CI, production release of the flag-aware script, verify
  actual Slack delivery and provider Up samples, then perform the cutover.
- Blocker: The cutover requires verified coverage and immediate operator
  approval for the production setting changes.
- Approval needed: Exact release if using the manual path, then the VPS
  environment and GitHub Actions settings after the overlap is verified.
