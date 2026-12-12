# 10: Backup and Export

**What to build:** The user can download a consistent snapshot of all their data from the UI (Export), and agents can do the same through the API. The README explains how to restore one. See ADR 0002.

**Blocked by:** 02

**Status:** done

- [x] `GET /api/v1/backup` returns a consistent SQLite snapshot (online backup or equivalent; never a copy of the live file) as an attachment named `idea-manager-<UTC timestamp>.sqlite`. It sits behind the API token when one is set
- [x] Temporary snapshot files are cleaned up after the download
- [x] Header menu has an Export action that downloads the snapshot
- [x] README: manual restore steps (stop the server, put the snapshot in the data directory as the database file, start the server)
- [x] API test: the downloaded file opens as a valid SQLite database containing the Ideas created before the call, including ones written moments before

## Comments

- **Snapshot:** `Storage.writeSnapshot(path)` uses `node:sqlite`'s online `backup()`, the same one used before migrations, so WAL content is included and writes can go on meanwhile. `GET /api/v1/backup` writes it into a fresh `mkdtemp` folder in the OS temp directory, reads it whole, deletes the folder in `finally`, then sends the bytes. That keeps cleanup certain however the download ends; the `shortcut:` comment notes it holds the snapshot in memory, which suits an idea list's few MB. Headers: `application/vnd.sqlite3`, `attachment; filename="idea-manager-20261212T201530Z.sqlite"` (UTC, ISO 8601 basic), `no-store`. It's behind the API token like every other route.
- **Web:** "Export data" in the header menu fetches through the same client as everything else (so the token prompt works), then saves the blob under the server's file name. A note under the header says "Preparing export…", then "Exported <file>." (cleared after 8 s) or "Couldn't export: <reason>" (kept). The note is a live region kept in the accessibility tree while empty, so the first message is announced; e2e locators that took any `role=status` are now scoped to `main`.
- **README:** created, with running locally, every environment variable, the open-API warning (from ticket 09), Export, `curl` for the API, and the manual restore steps. Restore also says to delete leftover `-wal`/`-shm` files, since an old write-ahead log must not be applied to the restored file. Ticket 12 adds Docker. I rehearsed the steps against a real server: download with `curl -OJ`, add an Idea, stop, restore, start; only the Ideas from before the backup were there.
- **Tests:** `apps/server/test/backup.test.ts` (valid database passing `integrity_check` with every Idea including the one written just before; consistent under concurrent writes; no temp folders left, checked to fail without the cleanup; token; OpenAPI; file name stamp). `e2e/export.spec.ts` (download opens as SQLite holding the Idea; failure message).
