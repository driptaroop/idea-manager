# Single process; the UI uses only the public API

One server process serves both the REST API (`/api/v1`) and the built frontend. The bundled UI uses only that public API and has no private endpoints, so everything the UI can do is also open to external apps and AI agents, which are expected to add and read Ideas. The same process is what every deployment runs: self-hosted, Docker (v1), and a desktop webview wrapper that starts it on a local port (v2).

## Considered Options

- **A separate frontend host or backend-for-frontend:** rejected. It needs a second process in every deployment, and the UI could do things the API can't.
- **Desktop-first (e.g. a native app with an embedded DB):** rejected. It wouldn't give us self-hosting or an API for other apps.

## Consequences

- An API change is also a UI change, and the reverse. The OpenAPI spec at `/api/v1/openapi.json` is the contract for both.
- The UI can't take shortcuts around API rules such as version checks, length limits and archive-before-delete.
