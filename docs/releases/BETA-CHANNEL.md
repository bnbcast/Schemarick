# Closed-Loop Beta Channel

Covers hardening item **0983** (operational: requires a real distribution channel and participants).

## Purpose

Let power users validate major solver, DRC, and autorouter changes before GA, without putting manufacturing data at risk.

## Entry criteria for a beta

- All CI gates green on the beta commit.
- Release notes list the changed solver/DRC/router behaviour and known limitations.
- A rollback path to the current stable build is documented.
- No open SEV-1; SEV-2s listed.

## Participant criteria

- Uses the feature in a real (or representative) project.
- Agrees to a feedback deadline and to share only non-proprietary repro data.
- Understands that beta output must not be sent to fabrication without independent verification.

## Loop

1. **Invite** (opt-in list; never automatic).
2. **Distribute** beta build with a `beta` badge and a one-click "report beta issue".
3. **Collect** via the bug/wrong-simulation/DRC templates with a `beta` label.
4. **Triage** daily; classify as blocker, must-fix, or known.
5. **Fix** and re-cut the beta.
6. **Exit review**: all blockers fixed, no wrong-manufacturing report, and at least N independent successful validations (N set per release).

## Exit criteria to GA

- [ ] No open beta blocker.
- [ ] DRC/solver regression corpus not worse.
- [ ] Beta participants confirm results.
- [ ] Release notes include the changes and any remaining limitations.

## Anti-goals

- Beta is not a channel for silent changes: every beta build is versioned and archived.
- No user project content is collected; feedback is voluntary and redacted.

## Status

No beta channel currently exists (no distribution channel, no participant list). The checkbox stays open until one is operated end-to-end.
