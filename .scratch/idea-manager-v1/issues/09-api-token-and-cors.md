# 09: API token and CORS

**What to build:** A self-hoster can protect the API with a token. The bundled UI asks for it once and remembers it. Cross-origin browser access stays blocked unless origins are allowed. See ADR 0003.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] When `IDEA_MANAGER_API_TOKEN` is set, every `/api/v1/*` request except `/health` needs `Authorization: Bearer <token>` (constant-time comparison), or gets 401 Problem Details. When it's unset, nothing is required
- [ ] Static web assets are never protected
- [ ] `IDEA_MANAGER_CORS_ORIGINS` (comma-separated) allows those origins. With nothing set, no CORS headers are sent
- [ ] The OpenAPI spec declares the bearer scheme
- [ ] Web: on a 401 it shows a token prompt, stores the token in local storage, retries, and has a way to forget the token from the header menu
- [ ] API tests: auth on/off, wrong token, health unauthenticated, CORS allowed/blocked. Playwright: token prompt flow
