# 12: Docker, release and Dependabot

**What to build:** A self-hoster can run the official image on amd64 or arm64 with a persistent volume. Pushing a `v*` tag publishes it. Dependencies stay up to date.

**Blocked by:** 01

**Status:** done

- [x] Multi-stage Dockerfile with a small runtime image, running as a non-root user, listening on `0.0.0.0` inside the container, with the data directory as a declared volume and a healthcheck on `/api/v1/health`
- [x] GitHub Actions release workflow on `v*` tags: builds `linux/amd64` + `linux/arm64` and pushes to GitHub Container Registry, tagged with the version and `latest`
- [x] Dependabot config for npm, GitHub Actions and Docker
- [x] README: run locally, run with Docker (volume, port mapping), every env var with its default, and a prominent warning that publishing the port beyond localhost without `IDEA_MANAGER_API_TOKEN` leaves the API open
- [x] CI's Docker build step uses this Dockerfile

## Comments

- **Image:** `node:26-alpine` in every stage. A `deps` stage installs only the server's production dependencies; `build` builds the web app with the full toolchain; the runtime stage copies `/app` from `deps` (pnpm's links are relative inside `/app`), the server and shared sources, the built web app and the licence. No pnpm or dev tools at runtime. 654 MB → 266 MB on disk (173 MB → 65 MB compressed). It runs as `node` (uid 1000), listens on `0.0.0.0:8080`, declares `VOLUME /data`, sets `NODE_ENV=production`, and has a `HEALTHCHECK` that calls `/api/v1/health` with Node's `fetch` (no curl or wget needed). The server's own SIGTERM handler gives a clean stop well under a second.
- **Health logs:** request logs for `/api/v1/health` are now at debug level, so a 30-second healthcheck doesn't fill the info log.
- **CI:** the Docker job now starts the built image with a volume, waits for its own healthcheck, writes an Idea, restarts the container, and checks the Idea and the web app are still served.
- **Release:** `.github/workflows/release.yml` on `v*` tags: QEMU + Buildx, `linux/amd64,linux/arm64`, pushed to `ghcr.io/<owner>/<repo>` tagged `1.2.3`, `1.2` and `latest` (metadata-action leaves `latest` off pre-releases), with GitHub Actions cache. It can also be run by hand, which builds both platforms without logging in or pushing.
- **Dependabot:** weekly for npm (reads pnpm's lockfile), GitHub Actions and Docker, minor/patch grouped, with a 3-day cooldown to match pnpm's hold on brand-new releases.
- **README:** Docker run (localhost-only by default, then a networked example with a token you can see and keep), image tags, Docker defaults in the env table, a sharper open-API warning, and restore steps inside a Docker volume. I rehearsed the token run and the volume restore against the image; the `rm` of leftover `-wal`/`-shm` files in that recipe wasn't run (a local safety check blocked it), and after a clean stop there were none to remove.
