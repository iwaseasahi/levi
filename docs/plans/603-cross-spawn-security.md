# Remove the critical cross-spawn audit blocker

## Issue and outcome

- Issue: #603; shared prerequisite for #602 / Dependabot #601 and #600.
- Branch: `codex/issue-603`.
- Base: `f215f8f9f40e72ca065b394f700ec81b4c9c63de`.
- Resolve existing cross-spawn7 to fixed7.1.0 without weakening any audit,
  license, type, test, coverage or protected-CI control. No production operation.

## Context and constraints

Fresh audit after #601's graph-preserving formatter repair rejects
cross-spawn7.0.6 / GHSA-ghv9-86vm-4v8m / OSV9.2. Prior Nov30 Security success
is diagnostic history, not current merge evidence. Production pnpm inventory
reaches the package through foreground-child3.3.1 / @prisma/dev0.24.17 /
Prisma7.10.1, including the migration workspace. Main locks only major7.

Official advisory identifies Windows batch argument injection and fixes7.1.0
and6.0.7. Levi uses macOS/Linux; preserve the global production audit rather
than create a platform exception. The release heading calls it high while the
published advisory/OSV score is critical; keep the stricter gate unchanged.

Package review: official moxystudio/node-cross-spawn repository; MIT; Node>=8
compatible with pinned24.22.1; npm SHA512 integrity matches the reviewed release.
No provenance attestation was advertised in the queried metadata. Source review
confirms the non-Windows parser returns before Windows escaping; exports and
shell-option contract remain. Windows handling now handles batch files outside
node_modules/.bin, disables delayed expansion and rejects line breaks. A shebang
read failure closes its descriptor. No Levi shell/API behavior change is needed.

Use an exact workspace override, following ADR0003 and #592's security-floor
precedent. No direct dependency or Prisma version change. No broad regeneration,
force push, access/credential/billing change, production deployment or data use.

## Plan

1. [x] Inspect actual PRs, current docs/Issues and fresh audit/production graph.
2. [x] Review official advisory, registry metadata and upstream parser changes.
3. [x] Isolate writer/worktree and acquire shared lease after #602 checkpoint.
4. [x] Reproduce on unchanged main; add exact override/documentation/lock update.
5. [ ] Verify frozen graph, audit/licenses/canonical checks and separate diff.
6. [ ] Require all4 exact-head protected jobs, merge, record and release lease.
7. [ ] Resume #602 from verified checkpoint and actual bot heads sequentially.

## Verification and risk

Before/after production audit is the meaningful regression gate. Canonical CLI,
Prisma/build and protected Database/E2E additionally exercise existing consumers.
The expected Windows-only behavior changes do not alter Levi's supported Unix
execution path. No migration or new license expression. Final command results,
head/run/merge are recorded in the Issue/PR; no prior-head success is reused.

## Local verification snapshot

- Unchanged-main `pnpm security:check`: FAILED cross-spawn7.0.6 / OSV9.2.
- `pnpm install --frozen-lockfile`: PASS before/after the minimal lock update.
- `pnpm why --prod cross-spawn`: only fixed7.1.0 on the existing graph.
- `pnpm security:check`: PASS;7 existing moderate/low groups,348 approved licenses.
- Lock diff replaces only cross-spawn integrity/version and its two consumers;
  no new child dependency, direct package or threshold change.
- `git diff --check`: PASS. Canonical check running; full results in Issue/PR.
