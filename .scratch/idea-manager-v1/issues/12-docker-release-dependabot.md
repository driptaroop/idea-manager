# 12: Docker, release and Dependabot

**What to build:** A self-hoster can run the official image on amd64 or arm64 with a persistent volume. Pushing a `v*` tag publishes it. Dependencies stay up to date.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Multi-stage Dockerfile with a small runtime image, running as a non-root user, listening on `0.0.0.0` inside the container, with the data directory as a declared volume and a healthcheck on `/api/v1/health`
- [ ] GitHub Actions release workflow on `v*` tags: builds `linux/amd64` + `linux/arm64` and pushes to GitHub Container Registry, tagged with the version and `latest`
- [ ] Dependabot config for npm, GitHub Actions and Docker
- [ ] README: run locally, run with Docker (volume, port mapping), every env var with its default, and a prominent warning that publishing the port beyond localhost without `IDEA_MANAGER_API_TOKEN` leaves the API open
- [ ] CI's Docker build step uses this Dockerfile
