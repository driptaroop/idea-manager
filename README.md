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

## Run with Docker

The image runs on `linux/amd64` and `linux/arm64`. Keep the data in a volume mounted at `/data`:

```bash
docker run -d --name idea-manager --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -v idea-manager-data:/data \
  ghcr.io/driptaroop/idea-manager:latest
```

Then open <http://127.0.0.1:8080>. The `127.0.0.1:` in `-p` keeps the port on this machine. To reach it from other machines, publish it more widely (`-p 8080:8080`) **and** set a token (see the warning below). Make one and keep it somewhere safe, since the web app will ask for it:

```bash
export IDEA_MANAGER_API_TOKEN="$(openssl rand -base64 32)" && echo "$IDEA_MANAGER_API_TOKEN"
```

```bash
docker run -d --name idea-manager --restart unless-stopped \
  -p 8080:8080 \
  -v idea-manager-data:/data \
  -e IDEA_MANAGER_API_TOKEN \
  ghcr.io/driptaroop/idea-manager:latest
```

Images are tagged with each release's version (`1.2.0`, `1.2`) and `latest`. The container runs as a non-root user (`node`, uid 1000), listens on `0.0.0.0:8080` inside the container, and has a healthcheck on `/api/v1/health`, so `docker ps` shows when it's healthy. To build the image yourself: `docker build -t idea-manager .`

## Configuration

Everything is set through environment variables. There's no config file.

| Variable | Default | What it does |
|---|---|---|
| `IDEA_MANAGER_HOST` | `127.0.0.1` (`0.0.0.0` in the Docker image) | Address to listen on. |
| `IDEA_MANAGER_PORT` | `8080` | Port to listen on. |
| `IDEA_MANAGER_DATA_DIR` | `data` (`/data` in the Docker image) | Folder for the database (`idea-manager.sqlite`) and the backups made before migrations. |
| `IDEA_MANAGER_API_TOKEN` | unset | When set, every API request except `/api/v1/health` must send `Authorization: Bearer <token>`. The web app asks for it once and remembers it in the browser. |
| `IDEA_MANAGER_CORS_ORIGINS` | unset | Comma-separated origins (like `https://tools.example.com`) allowed to call the API from a browser on another site. Unset, no other site can. |
| `IDEA_MANAGER_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. Logs are JSON lines on stdout. |

> [!WARNING]
> Without `IDEA_MANAGER_API_TOKEN`, anyone who can reach the server can read, change and delete every Idea. That's fine while only this machine can reach it (`127.0.0.1`, or Docker's `-p 127.0.0.1:8080:8080`). Before listening on another address or publishing the port beyond localhost, set a long random token, for example from `openssl rand -base64 32`. The server logs a warning at startup when it listens beyond localhost without one; inside Docker it always listens on `0.0.0.0`, so the warning shows there too, and it's the `-p` mapping that decides who can reach it.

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

With Docker, do the same inside the volume. For a snapshot `idea-manager-20261212T215511Z.sqlite` in the current folder:

```bash
docker stop idea-manager
```

```bash
docker run --rm -v idea-manager-data:/data -v "$PWD":/restore alpine sh -c '
  mkdir -p /data/replaced && mv /data/idea-manager.sqlite /data/replaced/ &&
  rm -f /data/idea-manager.sqlite-wal /data/idea-manager.sqlite-shm &&
  cp /restore/idea-manager-20261212T215511Z.sqlite /data/idea-manager.sqlite &&
  chown 1000:1000 /data/idea-manager.sqlite'
```

```bash
docker start idea-manager
```

The old database stays in the volume under `replaced/` until you delete it.

## License

MIT. The bundled fonts (Atkinson Hyperlegible Next, Literata) are under the SIL Open Font License 1.1; their licences ship in the built app under `licenses/`.
