# Incident Response Runbook

Covers hardening item **0964**. Severity definitions and SLAs live in
`INCIDENT-SEVERITY.md`. Post-incident reviews follow `POSTMORTEM-PROCESS.md`.

## 0. Roles

- **Reporter** — anyone who notices the problem.
- **Incident commander (IC)** — owns the timeline and decisions; on-call
  maintainer until the team is larger.
- **Scribe** — records timestamps/actions (the IC can do this solo).
- **Fabrication reviewer** — joins for any SEV-1 involving manufacturing output.

## 1. Declare

1. Choose the severity from `INCIDENT-SEVERITY.md`.
2. Open a private GitHub Security Advisory for anything security-related;
   otherwise open an issue titled `[SEV-N] <symptom>`.
3. Assign the IC and start a timeline. Record the app version
   (`package.json`), commit, and session ID from the Support Bundle.

## 2. Triage (first 30 minutes)

1. Reproduce on the reported version and on `main`.
2. Ask for a Support Bundle (**File → Export Diagnostics**), never a proprietary
   project file, unless the user explicitly shares one privately.
3. Classify: bad release / corrupt export / security advisory / data recovery.
4. Decide: mitigate now or roll back now.

## 3. Playbooks

### A. Bad release

1. Stop the rollout (do not deploy further).
2. Redeploy the previous known-good tag/artifact. Verify the deployed SHA.
3. Confirm the symptom disappears with a smoke test (`npm test`, open Studio,
   run one simulation, export one Gerber ZIP).
4. Mark the release **withdrawn** in the release notes and archive manifest.
5. Open a cherry-pick fix with a regression test.

### B. Corrupt export (Gerber / Excellon / CPL / BOM)

1. Treat as **SEV-1** if it could reach fabrication.
2. Ask the user to pause the order and share only the generated archive (not the
   schematic) plus the board dimensions.
3. Compare layers against the expected stack (copper, mask, silk, drill, CPL,
   BOM) and parse the drill file for tool counts.
4. Reproduce from a minimal example; capture the exact commit and input hash.
5. If a fix will take time, publish a warning and provide a known-good export
   from the previous version.
6. Add the failing case to the export regression suite.

### C. Security advisory

1. Follow `SECURITY.md`; use a private GitHub advisory.
2. Assess: exploitability, data exposure, CVSS estimate.
3. Patch, add a regression test, and request a CVE if appropriate.
4. Notify affected users after the fix ships; never include exploit details in
   public notes before then.

### D. Data recovery

1. Never overwrite the user's IndexedDB/localStorage data. Ask them to stop.
2. Ask for an export of the project (JSON) if the app still opens.
3. If the app cannot open it, guide them to the browser devtools copy of the
   IndexedDB `schemarick` database and an autosave snapshot.
4. Reproduce offline with the copy; attempt a JSON repair or schema migration.
5. Return the repaired JSON; document what was recovered/lost.

## 4. Communicate

Post an update at the cadence in the severity table containing: impact, affected
versions, workaround, next update time. Use plain language; never include
proprietary user content.

## 5. Close

1. Confirm the fix with the reporter.
2. Update the timeline with the root cause and mitigation.
3. Schedule the post-mortem (SEV-1/SEV-2 mandatory).
4. File preventive hardening items and link them from the post-mortem.
