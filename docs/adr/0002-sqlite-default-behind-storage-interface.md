# SQLite by default, behind a storage interface so Postgres can be added

v1 stores everything in a single SQLite file in a configurable data directory (a mounted volume in Docker). There's no database server to run, and backup is copying one file. Postgres is planned for v2, with SQLite staying the default. All database access goes through one storage module with a small interface (`listIdeas`, `getIdea`, `createIdea`, `updateIdea`, `reorder`, …). Nothing else touches SQL, and we avoid SQLite-only features such as flexible typing and JSON1-specific queries.

## Considered Options

- **Postgres from day one:** rejected. It's too heavy for a single-user local or desktop app.
- **One markdown file per Idea:** rejected. Sorting, filtering and the Priority order are awkward without a query engine.
- **A dialect-agnostic schema:** not available. Drizzle, for one, declares each table separately for each database (no shared table object). Supporting Postgres therefore means a second implementation of the storage interface rather than config alone.

## Consequences

- IDs are UUIDv7 rather than auto-increment integers, so they can move between databases and be stored by external clients.
- Copying the live SQLite file isn't a safe backup, because recent writes may not be in it yet. Backups instead come from an API endpoint that downloads a consistent snapshot. The UI's Export uses the same endpoint. The snapshot is SQLite-specific, so Postgres support (v2) will need its own backup format.
- Schema migrations run automatically at startup, after a timestamped copy of the database file is made.
