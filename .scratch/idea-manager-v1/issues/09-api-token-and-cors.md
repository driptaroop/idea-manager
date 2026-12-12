# 09: API token and CORS

**What to build:** A self-hoster can protect the API with a token. The bundled UI asks for it once and remembers it. Cross-origin browser access stays blocked unless origins are allowed. See ADR 0003.

**Blocked by:** 01

**Status:** done

- [x] When `IDEA_MANAGER_API_TOKEN` is set, every `/api/v1/*` request except `/health` needs `Authorization: Bearer <token>` (constant-time comparison), or gets 401 Problem Details. When it's unset, nothing is required
- [x] Static web assets are never protected
- [x] `IDEA_MANAGER_CORS_ORIGINS` (comma-separated) allows those origins. With nothing set, no CORS headers are sent
- [x] The OpenAPI spec declares the bearer scheme
- [x] Web: on a 401 it shows a token prompt, stores the token in local storage, retries, and has a way to forget the token from the header menu
- [x] API tests: auth on/off, wrong token, health unauthenticated, CORS allowed/blocked. Playwright: token prompt flow

## Comments

- **Auth:** a Hono middleware on the `/api/v1` router compares SHA-256 digests of the sent and configured tokens with `timingSafeEqual`, so neither length nor content leaks through timing. The `Bearer` scheme name is case-insensitive. 401s are Problem Details with `WWW-Authenticate: Bearer realm="idea-manager"` (plus `error="invalid_token"` when a wrong token was sent), titled "API token required" or "API token not accepted". `/health` and everything outside `/api/v1` (the web app) are never checked. Unknown API routes also answer 401 when a token is set, so the API's shape isn't probed without it.
- **Config:** a blank `IDEA_MANAGER_API_TOKEN` is refused at startup, since it would look like protection while leaving the API open. `IDEA_MANAGER_CORS_ORIGINS` entries must be bare origins (`https://a.example`, no path or trailing slash, no `*`), or startup fails with a message. The startup log says whether the token is required, and warns when the host isn't loopback and no token is set. The README warning itself lands with ticket 12's docs.
- **CORS:** Hono's `cors` middleware, registered only when origins are set and before auth, so preflights (which carry no token) are answered. Unlisted origins get no `Access-Control-Allow-Origin`. A 401 to an allowed origin still carries the header, so that site can read why.
- **OpenAPI:** a `bearerAuth` HTTP scheme, top-level `security: [{ bearerAuth: [] }, {}]` (needed only when the server has a token), `security: []` on `/health`, and a 401 response on every other operation.
- **Web:** `token.ts` keeps the token in local storage (`idea-manager.api-token`). On a 401 the API client asks through one shared question, so several failing requests open one prompt, then retries. A rejected token is dropped and the prompt says "That token wasn't accepted". Cancelling makes the failed request say "This server needs an API token. Reload the page to enter it." The header menu shows "Forget API token" only when one is stored; it clears it and reloads. Dialog styles moved to a shared `Dialog.module.css`.
- **Tests:** `apps/server/test/auth-and-cors.test.ts`; `e2e/api-token.spec.ts` runs against a second Playwright web server on port 18182 with a token set. Also fixed a race in `e2e/add-idea.spec.ts`, where a fresh database's empty state showed a second "Add idea" button.
