# Restore the dependency audit with MySQL2 3.25.0

## Issue

- Issue #534
- Branch `codex/issue-534`
- Base `313030982d82634940a977aecfba57145d441f81`
- Blocks #632 and #633

## Outcome and scope

Remove MySQL2 versions affected by the high-severity advisory from the
production dependency inventory and restore the existing Security gate.
Keep the current testing stack, the PostgreSQL configuration, and all
audit and branch protections. The separate Vitest findings in #534 remain
open. No production action or migration is involved.

## Context and decision

Both Dependabot runs and a fresh local audit on main report
`OSV_AUDIT_HIGH_OR_UNKNOWN_SEVERITY: mysql2@3.22.0:GHSA-f763-mv98-7rv9`.
The coverage includes MySQL2 via the installed Better Auth and Prisma peer
graph. The official advisory specifies 3.25.0 as the first fixed release.
Pin that exact version in the existing override. The audit continues to reject
affected versions. [Upstream tag](https://github.com/sidorares/node-mysql2/releases/tag/v3.25.0)
and npm metadata agree on commit `d0d85347a77ac19e4d26bc4f65f0ae1d58f3e390`.
The registry supplies a SHA-512 integrity value and SLSA provenance.

## Plan and verification

1. [x] Confirm the exact failing jobs and reproduce the audit on main with
       `pnpm install --frozen-lockfile` and `pnpm security:check`.
2. Update the override and regenerate the lockfile with pinned pnpm.
3. Verify the frozen graph, license/audit results, canonical checks, and
   the separate lockfile and source diff review.
4. Require all four protected checks on the exact head. Merge before
   updating #632 and #633 against latest main.
