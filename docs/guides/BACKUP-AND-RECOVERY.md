# Backup, Recovery & Browser Storage

Schemarick Studio keeps everything on your own machine - there is no account and no server
that holds your projects. That also means the browser is the only copy unless you export one.
This guide covers what is stored where, how automatic recovery works, and how to make durable
backups.

## Where your data lives

| Data | Storage | Notes |
| --- | --- | --- |
| Saved project list and circuit JSON | `localStorage` (`schemarick:projects:v1`) | Checksummed envelope with a write-ahead staging key |
| Large projects, photos, CSV captures, assets | IndexedDB (`schemarick-local-db`, `kv` store) | Schema v2; records are checksummed |
| Recovery snapshots | IndexedDB (`recovery:<project>:<seq>`) | Rolling ring buffer, newest 10 by default |
| Crash marker | IndexedDB (`session:sentinel`) plus the session marker | Detects unclean shutdowns |
| Maker profile, scope captures, build photos, workspace settings | `localStorage` (`schemarick:profile:*`, `schemarick:workspace-settings:v1`) | Kept separate from project data |
| 30-day Trash | `localStorage` (`schemarick:trash:v1`) | Deleted projects are restorable for 30 days |

Clearing the workspace cache removes project data only; profile and workspace settings are
preserved (they live under separate keys).

## Automatic recovery

- **Autosave** writes a crash-safe snapshot while you edit (debounced with a maximum wait, and
  flushed immediately when the tab is hidden or closed).
- **Crash sentinel**: if the previous session did not shut down cleanly, the next launch offers
  to recover the last autosave instead of silently starting blank.
- **Recovery ring buffer**: the last autosaves/checkpoints per project are kept in IndexedDB and
  the newest can be restored. Older entries roll off automatically.
- **Every save is atomic**: a project is staged to a temporary key, checksum-verified, swapped in,
  and verified again. A power cut mid-save leaves the previous good copy in place.
- **Corrupt records never block startup**: records that fail checksum or schema validation are
  quarantined (`quarantine:` keys) and can be inspected or restored later.

## Manual backups

### Workspace backup (.zip)

In the Project sidebar panel choose **Backup (.zip)**. The archive contains a manifest,
`workspace/projects.json`, and (when available) settings and assets. On browsers that support
the File System Access API you can pick the destination file; otherwise the ZIP downloads
normally. Entry names and content are UTF-8, so emoji and CJK project names round-trip exactly.

### Restore a workspace backup

Choose **Restore** in the same panel, pick the `.zip`, and confirm the replacement. Every entry
is CRC32-checked before anything is written; a damaged archive is rejected instead of partially
restoring. Invalid project records are dropped and the count is reported.

### Profile and settings

- **Profile page → Backup ZIP / Export JSON**: maker profile, pinned projects, scope captures,
  build photos and saved projects.
- **Profile page → Restore**: loads a profile JSON backup.
- **Workspace settings → Export JSON / Import JSON**: editor preferences only (theme, font size,
  autosave interval, snap grid, grid visibility, language). Credentials are refused on export,
  import and save.

### Direct disk saves

Where the File System Access API exists, backups are written straight to the file you pick.
Elsewhere the same bytes are downloaded through the browser. Cancelling the file picker cancels
the save; it never silently downloads instead.

## Retention

- **Trash**: deleted projects stay restorable for **30 days**, then are purged.
- **Recovery snapshots**: bounded ring buffer (default 10 per project).
- **Quarantine**: corrupt records are kept until you restore or delete them.
- **Pre-migration backups**: before an IndexedDB schema upgrade, raw records are copied into the
  `meta` store (bounded by a byte budget). They survive the upgrade so an older build's data can
  be recovered manually if needed.

## Browser storage caveats

- **Safari / ITP**: Safari may delete script-writable storage after **7 days without visiting the
  site**, even when persistent storage was granted. Export a backup at least weekly if you use
  Safari. Schemarick warns you on the start page when a backup is overdue.
- **Private browsing / strict enterprise policies**: `localStorage` may be unavailable. The app
  falls back to in-memory storage for the session; export before closing the tab.
- **Quota**: browsers cap local storage. The app monitors usage and warns at 80% and 95%. If a
  save hits `QuotaExceededError`, the in-memory project is kept intact and an instant JSON backup
  is offered - download it, free space (empty the Trash, remove captures/photos), then retry.
- **Persistent storage**: the app asks the browser for persistent storage when available. A
  denial is handled gracefully but makes eviction under disk pressure more likely.
- **Clearing site data** (browser settings, "Clear cookies and site data", uninstalling the
  browser, or a new device) deletes everything. Only an exported backup survives that.

## Troubleshooting

- Open the storage health report (DB version, quota, key counts, corrupt key list) from the
  diagnostics export and attach it to a bug report.
- If a project fails to load, check the quarantine section of the health report - the original
  payload is preserved there.
- If the start page is empty after a crash, use the crash-recovery prompt, then check the Trash
  before assuming data is gone.
- Multi-tab editing: a second tab editing the same project is switched to read-only (or merge
  mode) instead of silently overwriting the first tab's changes.
