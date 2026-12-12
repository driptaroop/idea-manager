# 10: Backup and Export

**What to build:** The user can download a consistent snapshot of all their data from the UI (Export), and agents can do the same through the API. The README explains how to restore one. See ADR 0002.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] `GET /api/v1/backup` returns a consistent SQLite snapshot (online backup or equivalent; never a copy of the live file) as an attachment named `idea-manager-<UTC timestamp>.sqlite`. It sits behind the API token when one is set
- [ ] Temporary snapshot files are cleaned up after the download
- [ ] Header menu has an Export action that downloads the snapshot
- [ ] README: manual restore steps (stop the server, put the snapshot in the data directory as the database file, start the server)
- [ ] API test: the downloaded file opens as a valid SQLite database containing the Ideas created before the call, including ones written moments before
