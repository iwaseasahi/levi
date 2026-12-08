# Keep manual sidebar selection when the first load completes

## Issue

- Issue: #517, required before merging #619
- Branch: `codex/issue-517`
- Base commit: `82015c1b2ae4bddb3894f7d85f88c1f04d0fecca`

## Outcome

The saved-content sidebar completes one active initial load under React
Strict Mode and respects a user's choice to close the selected folder.

## Evidence and constraints

The failed #619 E2E trace had two initial folder requests. The folder became
collapsed on the user's first click, then reopened before the second click.
The second click therefore initiated no folder read. Keep the existing
initial-selection behavior, timeout and zero-retry settings.

## Plan and verification

1. [x] Read the E2E trace and the initial-load controller.
2. [x] Reproduce late folder reopening in a component test under Strict Mode.
3. [x] Cancel the discarded initial effect and rerun the regression.
4. [ ] Run the local Chromium suite and the required four protected checks.
5. [ ] Merge this PR, update #619 with the new main and verify its checks.

## Risk

The sidebar is shared by Scripture and Slides. Cover initial selection and
confirm that choosing or closing folders still works through the normal UI.

Before the fix, the component regression changed `aria-expanded` back to
`true` after the delayed request. With the cleanup guard, all tests in
`saved-content-panel.component.test.tsx` pass. The related E2E failure was
recorded in #517 from CI run 47970715225.
