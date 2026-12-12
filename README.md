# Idea Manager

A self-hosted place to capture and weigh project ideas: niche tools, open-source projects, startups. Each Idea gets a short pitch on the Dashboard and a full page for its audience, gap, risks, competitors, and the case for and against building it. Agents can add and update Ideas through the REST API at `/api/v1` (OpenAPI document at `/api/v1/openapi.json`).

## Run locally

Needs Node 26 and pnpm.

```bash
pnpm install
```

```bash
pnpm build
```

```bash
pnpm start
```

Then open <http://127.0.0.1:8080>. Data goes in a `data` folder in the current directory.

For development, `pnpm dev` runs the server with reload and the web app on <http://localhost:5173>, which forwards API calls to the server.

## Configuration

Everything is set through environment variables. There's no config file.

| Variable | Default | What it does |
|---|---|---|
| `IDEA_MANAGER_HOST` | `127.0.0.1` | Address to listen on. |
| `IDEA_MANAGER_PORT` | `8080` | Port to listen on. |
| `IDEA_MANAGER_DATA_DIR` | `data` | Folder for the database (`idea-manager.sqlite`) and the backups made before migrations. |
| `IDEA_MANAGER_API_TOKEN` | unset | When set, every API request except `/api/v1/health` must send `Authorization: Bearer <token>`. The web app asks for it once and remembers it in the browser. |
| `IDEA_MANAGER_CORS_ORIGINS` | unset | Comma-separated origins (like `https://tools.example.com`) allowed to call the API from a browser on another site. Unset, no other site can. |
| `IDEA_MANAGER_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. Logs are JSON lines on stdout. |

> [!WARNING]
> Without `IDEA_MANAGER_API_TOKEN`, anyone who can reach the server can read, change and delete every Idea. That's fine while it listens on `127.0.0.1`. Before listening on another address or publishing the port, set a long random token, for example from `openssl rand -base64 32`.

## Backup and restore

**Export:** in the web app, open the menu (☰) and choose **Export data**. It downloads `idea-manager-<UTC timestamp>.sqlite`, a consistent snapshot of everything, Archived Ideas included, taken while the server keeps running. Scripts and agents can download the same file from `GET /api/v1/backup` (with the token, if one is set):

```bash
curl -fOJ -H "Authorization: Bearer $IDEA_MANAGER_API_TOKEN" http://127.0.0.1:8080/api/v1/backup
```

**Restore** is done by hand, with the server stopped:

1. Stop the server.
2. In the data directory, move the current `idea-manager.sqlite` somewhere safe, and delete `idea-manager.sqlite-wal` and `idea-manager.sqlite-shm` if they exist. A leftover write-ahead log from the old database must not be applied to the restored one.
3. Copy the snapshot into the data directory and rename it to `idea-manager.sqlite`.
4. Start the server. A snapshot from an older version is upgraded on start, after a backup copy is made next to it.

## License

MIT. The bundled fonts (Atkinson Hyperlegible Next, Literata) are under the SIL Open Font License 1.1; their licences ship in the built app under `licenses/`.
