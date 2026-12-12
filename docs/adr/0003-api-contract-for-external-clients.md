# API contract for external clients: optional token, localhost by default, version-checked writes

The UI has no login (single user, v1), but external apps and agents also write to the API. To keep this safe:

- The server listens on **localhost by default**.
- An optional **API token** can be set in config. When it is set, every API request, the bundled UI's included, must send it. When it isn't set, the API is open, which is fine only while it listens on localhost.
- Every Idea has a **version number**. An update that sends a stale version is rejected with **409 Conflict** instead of overwriting. Without this, editing an Idea in the UI while an agent updates it would silently discard one side's changes.
- Only **Archived** Ideas can be permanently deleted, so a client can't destroy an Idea in one call.

## Considered Options

- **No auth at all:** rejected. Once the server is reachable on a network, anyone could create or delete Ideas.
- **Named, revocable tokens for each client:** deferred. It belongs with the future owner and multi-user model.
- **Last write wins:** rejected because it loses work silently.
