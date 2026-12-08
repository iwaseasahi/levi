# Production monitoring, logs, and incident routing

## Signals and thresholds

`levi-health.timer` runs every minute on the VPS and fails closed when any signal is unhealthy:

- before cutover, public `/api/ready` does not report `status=ready` within 10 seconds;
- PostgreSQL `pg_isready` fails;
- no encrypted weekly backup is newer than eight days;
- no successful isolated restore proof exists;
- root disk or backup filesystem use reaches 80%;
- any church's Slide image bytes reach 80% of its configured quota;
- host memory use reaches 90%;
- Caddy records at least five 5xx responses in five minutes.

Before cutover, GitHub's `Production smoke` workflow checks public readiness at
minute zero of every hour when `PRODUCTION_BASE_URL` is configured. Scheduled
Actions may be delayed. A failed check posts a fixed message and the Actions run
URL to Slack when `SLACK_MONITORING_WEBHOOK_URL` is configured. After cutover,
scheduled runs skip the readiness job and the same workflow is available for
manual checks.

The VPS-side check remains every minute. `run-production-health-monitor.sh`
records only whether an incident is active in `/var/lib/levi-monitoring`. It
posts one Slack message on the first failed check, suppresses repeated alerts
while the failure continues, and posts one recovery message after the first
successful check. The message never contains check output, request data, or a
secret. When no webhook is configured, health checks and their systemd result
continue to work without Slack.

`SLIDE_IMAGE_BYTES_PER_CHURCH` is read from the protected production environment
and is the hard transactional write limit. `LEVI_SLIDE_IMAGE_CAPACITY_PERCENT`
in `monitoring.env` defaults to 80 and is the earlier warning threshold. Health
output reports only the maximum percentage across churches, never church IDs,
titles, image metadata, checksums, or bytes. The operator must approve the exact
production quota before deploying the image migration/application.

Every successful minute also records `slide_image_table_bytes`, total
`database_bytes`, and the newest `weekly_backup_bytes` in the bounded system
journal. Compare these aggregate samples to assess 14-day growth without
querying church content. The hard alerts remain the 80% per-church quota,
root-disk, and backup-filesystem thresholds; abnormal growth below those limits
requires an operations Issue and quota/S3 review under ADR 0016.

## UptimeRobot cutover

Follow [ADR 0020](../architecture/0020-external-readiness-monitoring.md). The
application's deploy, Caddy and Compose probes continue on their own paths.

1. Keep `LEVI_UPTIMEROBOT_PRIMARY` unset or `false` in both GitHub Actions
   repository variables and the VPS's `/etc/levi/monitoring.env`. Confirm
   `Production smoke` and `levi-health.timer` are running normally.
2. With the operator's approval, create a **Keyword** monitor named
   **Levi production readiness** in the [UptimeRobot dashboard](https://dashboard.uptimerobot.com/monitors).
   Use `https://levi-system.com/api/ready` as the HTTPS target and configure
   the monitor to go Down when the keyword `"status":"ready"` is missing.
   Confirm the monitor stores no credentials, custom headers or query string.
   Keep the monitor private and leave it off status pages. Use a five-minute
   interval if available on the existing plan. See the
   [monitor types and keyword settings](https://help.uptimerobot.com/en/articles/11358441-understanding-uptimerobot-monitor-types-a-guide-to-essential-services)
   and [plan intervals](https://uptimerobot.com/pricing/).
3. Attach the approved operator destination for both Down and Up alerts. Reuse
   an active Slack integration for the private operations channel if available.
   Installing the native Slack app requires a paid plan. If no Slack route is
   available, keep existing probes active until the operator approves a
   different route such as email. See the
   [Slack integration requirements](https://help.uptimerobot.com/en/articles/16954860-how-to-connect-slack-to-uptimerobot-with-the-slack-app).
4. Observe at least two consecutive Up checks. With approval to send a test,
   use **Test Notification** on the monitor and confirm that the destination
   receives both simulated Down and Up alerts. Keep Levi running throughout
   the test. Record the observation times, destination type and test results
   in #615, without recipient addresses or channel identifiers. See the
   [provider's test notification procedure](https://help.uptimerobot.com/en/articles/11602913-how-to-test-notifications-in-uptimerobot-quick-guide).
5. Verify the flag-aware workflow is on `main` and the flag-aware health
   script is installed in `/opt/levi` via the approved production release
   process. After approval, set `LEVI_UPTIMEROBOT_PRIMARY=true` in the VPS
   environment file, preserving the other settings and file permissions. Start
   `levi-health.service` and confirm a successful result, a health line with
   `readiness=delegated database=ready`, capacity and 5xx fields, and three
   lifecycle samples. The environment file is read on each service invocation.
6. With UptimeRobot still Up, set the GitHub Actions repository variable
   `LEVI_UPTIMEROBOT_PRIMARY` to `true`. Confirm the next scheduled readiness
   job skips and a manual `Production smoke` run passes. Record the Actions
   run URLs and VPS verification time in #615.

To roll back, restore both flags to `false` or unset them. Confirm the next VPS
health run reports `readiness=ready` and manually run `Production smoke`, then
confirm the following scheduled readiness job runs. Restore these checks before
pausing the UptimeRobot monitor when possible. Keep the existing GitHub and VPS
Slack settings available during cutover and rollback.

## Container lifecycle evidence

Every `levi-health.service` run records one privacy-safe lifecycle sample for
each fixed production service: `proxy`, `app`, and `postgres`. Collection still
runs when another health signal fails. Failure to identify or inspect exactly
one container, malformed prior state, or a restart counter moving backwards
fails the health service and follows the existing one-incident/one-recovery
Slack route.

Each journal sample contains only the service name, service-local generation,
container start time, restart count, event (`initialized`, `steady`, `restart`,
or `replacement`), coverage-start epoch, and observation epoch. A private
creation time is retained in the root-owned comparison state to distinguish a
replacement from an in-place restart. State is mode `600` below the mode `700`
`/var/lib/levi-monitoring` directory. Neither state nor journal output contains
a container ID, image name or digest, environment value, IP address,
credential, request, or application content.

Summarize a retained interval with UTC Unix seconds. For example, on the VPS:

```bash
start_epoch="$(date --date '2026-09-06 00:00:00 JST' +%s)"
end_epoch="$(date --date '2026-09-07 00:00:00 JST' +%s)"
sudo /opt/levi/scripts/summarize-production-container-lifecycle.sh \
  "$start_epoch" "$end_epoch"
```

The command emits aggregate per-service sample, replacement, and restart
counts plus the first and last generation and restart count. It returns `0`
only when all services have evidence within three minutes of both boundaries,
no interior sample gap exceeds three minutes, and persisted coverage began no
later than the requested start. Exit `1` means coverage is insufficient and
names one of `no_samples`, `coverage_started_after_period`,
`missing_start_boundary`, `missing_end_boundary`, or `sample_gap`. Exit `2`
means the arguments or a lifecycle record are invalid. Invalid input is never
echoed back.

The existing journal limit is the evidence limit: at most 14 days and 200 MB.
An interval before the first lifecycle sample or outside retained history must
be reported as insufficient, never as zero restarts. The current Docker state
also cannot substitute for incomplete history. Counts represent transitions
observed by the one-minute sampler; more than one lifecycle change between two
samples cannot be reconstructed and must remain an explicit coverage limit in
any incident conclusion.

Lifecycle transitions are evidence, not automatic outage claims, because an
approved deploy intentionally replaces containers:

- correlate every `replacement` with an approved deployment, approved recovery,
  or documented host maintenance at the same time; otherwise open an incident
  Issue and investigate immediately;
- correlate every `restart` with a documented host reboot or approved recovery;
  otherwise treat it as an unexpected lifecycle event and open an incident
  Issue, even when readiness and 5xx checks stayed healthy;
- investigate every insufficient interval by checking the timer/service result,
  state initialization time, host availability, and journal retention. Do not
  assert uninterrupted service for that interval;
- record only aggregate output and approved event references in Issues. Do not
  attach raw journal, Docker inspection output, state files, or secrets.

Use `pnpm monitoring:lifecycle:rehearse` to start an isolated three-service
Compose project, record initialized and steady samples, restart the application
container in place, replace it, verify the aggregate summary, and remove all
rehearsal containers and state. It does not inspect or mutate production.

Installing these scripts or restarting/enabling the production health unit is
a production change and requires immediate operator approval under the
governance policy. Repository merge alone does not activate collection. If an
approved rollout must be rolled back, restore the previously reviewed health
unit/script version and verify the timer result; the unused root-only lifecycle
state may remain in place for later investigation. Deleting that evidence or
changing journal retention requires separate approval.

## Slack alert setup

Use a dedicated private Slack channel for Levi production operations. Create a
Slack app, enable Incoming Webhooks, and add a webhook to that channel following
[Slack's Incoming Webhooks documentation](https://api.slack.com/messaging/webhooks).
The generated URL is a secret tied to that channel. Do not paste it into an
Issue, PR, chat, terminal output, or repository file.

For the existing GitHub and VPS routes, store the same URL in these two
protected locations:

1. GitHub repository Actions secret `SLACK_MONITORING_WEBHOOK_URL`, used only by
   the hourly external readiness workflow.
2. Root-owned `/etc/levi/monitoring.env` as `LEVI_SLACK_WEBHOOK_URL`, used only by
   the VPS-side transition notifier.

For GitHub, enter the value in **Settings > Secrets and variables > Actions >
New repository secret**. For the VPS, edit the protected file without printing
its contents and retain mode `600 root:root`. Creating either secret and changing
the running production service require the operator's explicit approval.

After both values are installed in an approved maintenance window, install the
updated script and unit, reload systemd, then run one controlled notification
test. Do not simulate a real outage by stopping production. Instead, use a
separately reviewed test entrypoint that sends a fixed test message and confirm
the expected channel receives exactly one event.

Install `/etc/levi/monitoring.env` from the example, install and enable the service/timer, and check the first result before release:

```bash
sudo install -m 600 -o root -g root \
  deploy/production/monitoring.env.example /etc/levi/monitoring.env
sudo install -m 644 -o root -g root \
  deploy/production/systemd/levi-health.* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now levi-health.timer
sudo systemctl start levi-health.service
sudo systemctl status levi-health.service
```

Useful non-secret diagnostics are:

```bash
sudo systemctl list-timers levi-health.timer
sudo systemctl show --property=Result --value levi-health.service
sudo test -f /var/lib/levi-monitoring/health-failed \
  && echo incident-active \
  || echo healthy
```

Do not print `/etc/levi/monitoring.env` or include its contents in diagnostic
output.

Install the bounded journal retention configuration during the same approved provisioning window:

```bash
sudo install -d -m 755 /etc/systemd/journald.conf.d
sudo install -m 644 -o root -g root \
  deploy/production/journald-levi.conf \
  /etc/systemd/journald.conf.d/90-levi-retention.conf
sudo systemctl restart systemd-journald
```

## Log rotation, retention, and redaction

Compose uses Docker's `json-file` rotation with three 10 MB files per container. Install `journald-levi.conf` as `/etc/systemd/journald.conf.d/90-levi-retention.conf`; journald is compressed, capped at 200 MB, and retained for at most 14 days. Backup archives and restore proofs follow their separate retention policy and are not logs.

Application logs remain structured and must not contain passwords, session tokens, cookies, authorization headers, database URLs, private keys, full request/response bodies, or Bible text. Caddy access logs do not add authentication headers; operators must never place secrets in URLs or query strings. Before attaching logs to an Issue, search for and remove email addresses, IP addresses, cookies, tokens, credentials, and scripture content. Report request IDs, event names, status, counts, commit/digest, and UTC times instead.

## Routing and ownership

- Primary incident owner: Levi platform operator. Acknowledges alerts, opens the incident Issue, chooses rollback/forward recovery, and performs approved production actions.
- Service communication owner: the designated contact for each church. Receives impact, workaround, and recovery updates; never receives credentials or raw logs.
- Sunday target: acknowledge within 15 minutes when an alert is visible, notify affected church contacts within 30 minutes, and update at least every 30 minutes until stable.
- Weekday target: acknowledge within four hours. Low-traffic non-impacting warnings may be handled in the next maintenance window.

After cutover, UptimeRobot sends public readiness outage and recovery alerts to
the approved destination even if the VPS cannot send notifications. In fallback
mode, the hourly GitHub check sends its configured Slack alert on failure and
updates its run result on recovery. If external monitoring or notification
delivery is unavailable, church contacts report projection failure to the Levi
operator through the separately maintained contact channel. Personal contact
details do not belong in the repository.

## Incident minimum record

Record detection time, reporter, affected churches, current commit/digests, readiness/DB/5xx/capacity/backup evidence, last known good time, data-integrity assessment, decision and approver, communication times, recovery action, verification, and follow-up Issues. Do not paste Restricted or Confidential data.

## Production renewal register

The operator owns this register. Review it quarterly and after changing a
provider, certificate, key, or credential. Keep provider account identifiers,
billing details, secret values, recovery codes, IP addresses, and private-key
material outside the repository.

| Item                                    | Current policy or expiry                                                                            | Review or action deadline                                                                                           | Evidence location                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `levi-system.com` registration          | XServer automatic renewal is enabled; current term ends 2028-08-25                                  | Confirm billing and registrant contact by 2028-05-27, then at least 90 days before every later expiry               | XServer Domain console                                                      |
| WebARENA production VPS                 | Continuously billed service; no repository-managed expiry                                           | Confirm payment method, instance state, and console recovery access quarterly; next review 2026-11-26               | WebARENA console                                                            |
| Public TLS certificates                 | Caddy automatic issuance and renewal with persistent certificate storage                            | External domain verification must always show at least 30 days remaining; investigate any renewal error immediately | Caddy data volume and `production:domain:verify`                            |
| PostgreSQL backup recipient certificate | Public certificate expires 2036-08-22; encrypted private key remains offline                        | Replace and prove backup/isolated restore by 2036-05-24                                                             | Operator recovery storage and `/etc/levi/backup-recipient.crt`              |
| Encrypted database backups              | Monday weekly schedule; each archive retained for 30 days; isolated restore proof valid for 90 days | Check archive freshness and proof existence continuously. Record an isolated restore every 90 days.                 | `/var/backups/levi` and restore proof                                       |
| Runtime and database credentials        | Rotate immediately after suspected exposure or operator-access change                               | Annual review by 2027-08-26 if no earlier event requires rotation                                                   | Protected production environment; values are never copied to the repository |
| Admin Basic authentication credential   | Rotate immediately after suspected exposure or administrator change                                 | Annual review by 2027-08-26 if no earlier event requires rotation                                                   | Protected production environment                                            |
| Production SSH key                      | Levi-only operator key; revoke immediately after loss or access change                              | Annual review by 2027-08-26 if no earlier event requires rotation                                                   | Operator-controlled SSH storage and VPS `authorized_keys`                   |

When a date or policy changes, update this table through a reviewed pull request
and record the provider-side confirmation in the operations Issue without
copying sensitive evidence.

## Initial production baseline

The first post-launch baseline was measured on 2026-08-26 JST and recorded in
GitHub Issue #280:

- public readiness returned HTTP 200 with PostgreSQL `ok`;
- root disk use was 14% against the 80% threshold;
- host memory use was 15% against the 90% threshold;
- Caddy recorded zero 5xx responses in the final five-minute window;
- the weekly backup and isolated restore proof passed health checks;
- `levi-health.timer`, `levi-backup-health.timer`, and
  `levi-backup-weekly.timer` were enabled and active;
- a controlled VPS reboot restored SSH, Docker, HTTPS, application readiness,
  PostgreSQL, and all three timers without manual service recovery;
- the first health run during application startup failed closed, and a later
  timer run recovered automatically with a successful result;
- 93 sensitive Caddy header fields were present only with redacted values, and
  no unredacted application credential, database URL, session token, password,
  or private-key value was found.

This is an operational baseline, not an SLA. Record the first real Sunday-use
CPU, memory, disk, latency, and error measurements separately because synthetic
or idle measurements do not represent projection traffic.

## First real Sunday-use baseline

The first real Sunday use occurred on 2026-09-06 JST. The retrospective query
covered the complete local day. Caddy records were present from 00:01 through
23:59 JST, and successful health records were present from 00:00 through 23:59
JST, so the observation window was not truncated by log retention.

Anonymous half-hour request counts identified the main traffic envelope as
08:30–16:00 JST, with concentrated activity from 08:30–13:00 and
14:30–16:00. This is an observed traffic window, not a record of user identity
or church attendance. The before, traffic-envelope, and after measurements
were:

| Window (JST) | Non-readiness requests | Host CPU maximum | Memory maximum | Root disk | Half-hour p95 maximum | HTTP 5xx |
| ------------ | ---------------------: | ---------------: | -------------: | --------: | --------------------: | -------: |
| 00:00–08:30  |                    251 |            1.68% |            22% |        6% |              169.9 ms |        0 |
| 08:30–16:00  |                  1,526 |            2.32% |            23% |        6% |              193.4 ms |        0 |
| 16:00–24:00  |                    218 |            1.65% |            22% |        6% |               92.6 ms |        0 |

Across the full day, Caddy recorded 1,995 non-readiness requests: 1,503 2xx,
343 3xx, 149 4xx, and zero 5xx. End-to-end proxy duration for those requests
was p50 30.0 ms, p95 117.3 ms, and maximum 1,061.7 ms. Host CPU averaged 1.52%
across the retained ten-minute samples. Capacity stayed far below the ADR 0005
75% memory reconsideration signal and the active 80% disk, 90% memory, and five
5xx-in-five-minutes alert thresholds.

The health journal contained 1,224 successful samples and no error-priority
health event during the day. Every successful sample includes public readiness,
PostgreSQL readiness, encrypted weekly-backup freshness, isolated-restore-proof
freshness, disk, memory, and rolling five-minute 5xx checks. The post-use check
also found public readiness and PostgreSQL ready, backup health passing, all
three production timers active, and zero failed systemd units.

The proxy and PostgreSQL containers still had their pre-use start times and zero
restarts. The application container was replaced after this observation window,
so its current restart counter cannot directly prove whether an application
restart occurred during Sunday use. No readiness error, HTTP 5xx, or
server-observed projection failure was present, but durable per-service
container lifecycle history is tracked by follow-up Issue #492 rather than
being inferred from current state. The operator also confirmed that no
client-visible projection interruption, rendering problem, or control failure
occurred during the measured use.

Only aggregate counts, percentages, durations, and health states were retained.
The collection did not output or store IP addresses, credentials, church or user
identifiers, request paths, headers, raw logs, or Bible text. This single-day
baseline is capacity evidence for the current two-church single-VPS scope, not
an SLA or a forecast for materially higher traffic.
