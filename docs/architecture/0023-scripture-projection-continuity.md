# ADR 0023: Keep the displayed scripture during a connectivity failure

- Status: accepted
- Date: 2026-12-29
- Decision owner: product owner, Issue #636
- Extends ADR 0006 for the scripture audience only

## Context

One interrupted session check previously removed the verse until the operator
reopened the tab. The owner wants an already projected verse to stay on screen.
The scripture corpus is shared. Church-owned slides have a separate access
and deletion lifecycle under ADR 0015.

## Decision

Keep the current in-memory scripture and its presentation unchanged during
transient session check failures. Pause controls and discard pending moves.
Resume controls after the session endpoint confirms access. A denial still
clears the verse and requires a fresh document. Keep server authorization on
every read, periodic and visibility checks, and the existing v2 window protocol.

## Consequences and alternatives

An outage can delay detection of revocation for its duration. This exception
covers only the verse already on the display. No persistent or offline content
store is introduced. Removing checks entirely would also miss revocations
during healthy operation. Clearing and fetching again would interrupt projection
for brief connectivity failures.

## Verification and reconsideration

Exercise recovery, denial, late responses and two-tab controls in the tests for
[the projection protocol](../product/projection-window-protocol.md). Revisit
before applying this behavior to private content or cross-device projection.
