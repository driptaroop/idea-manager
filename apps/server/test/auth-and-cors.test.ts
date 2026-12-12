import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ProblemDetails } from "@idea-manager/shared";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";
import { startTestServer, type TestServer, tempDir } from "./helpers.ts";

const TOKEN = "s3cret-test-token";
const idea = { title: "t", shortDescription: "d", kind: "tool" };

let server: TestServer | undefined;
afterEach(async () => {
	await server?.stop();
	server = undefined;
});

const call = (path: string, init: RequestInit = {}) => fetch(`${(server as TestServer).url}${path}`, init);
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

describe("API token", () => {
	it("isn't needed when none is set", async () => {
		server = await startTestServer();
		expect((await call("/api/v1/ideas")).status).toBe(200);
		expect((await server.post("/api/v1/ideas", idea)).status).toBe(201);
	});

	it("is needed for every API request when set, with a 401 Problem Details", async () => {
		server = await startTestServer({ env: { IDEA_MANAGER_API_TOKEN: TOKEN } });
		for (const [method, path] of [
			["GET", "/api/v1/ideas"],
			["POST", "/api/v1/ideas"],
			["GET", "/api/v1/tags"],
			["GET", "/api/v1/openapi.json"],
			["DELETE", "/api/v1/ideas/01900000-0000-7000-8000-000000000000"],
			["GET", "/api/v1/no-such-route"],
		]) {
			const res = await call(path as string, { method });
			expect(res.status, `${method} ${path}`).toBe(401);
			expect(res.headers.get("content-type")).toContain("application/problem+json");
			expect(res.headers.get("www-authenticate")).toBe('Bearer realm="idea-manager"');
			expect(ProblemDetails.parse(await res.json())).toMatchObject({ status: 401, title: "API token required" });
		}
	});

	it("accepts the right token", async () => {
		server = await startTestServer({ env: { IDEA_MANAGER_API_TOKEN: TOKEN } });
		const created = await call("/api/v1/ideas", {
			method: "POST",
			headers: { ...bearer(TOKEN), "content-type": "application/json" },
			body: JSON.stringify(idea),
		});
		expect(created.status).toBe(201);
		expect((await call("/api/v1/ideas", { headers: bearer(TOKEN) })).status).toBe(200);
		expect((await call("/api/v1/ideas", { headers: { authorization: `bearer ${TOKEN}` } })).status).toBe(200);
	});

	it("rejects a wrong token, a prefix of it, and other schemes", async () => {
		server = await startTestServer({ env: { IDEA_MANAGER_API_TOKEN: TOKEN } });
		for (const authorization of [
			`Bearer ${TOKEN}x`,
			`Bearer ${TOKEN.slice(0, -1)}`,
			"Bearer wrong",
			`Basic ${btoa(`u:${TOKEN}`)}`,
			TOKEN,
		]) {
			const res = await call("/api/v1/ideas", { headers: { authorization } });
			expect(res.status, authorization).toBe(401);
			const body = ProblemDetails.parse(await res.json());
			const wrongBearer = authorization.startsWith("Bearer ");
			expect(body.title).toBe(wrongBearer ? "API token not accepted" : "API token required");
			if (wrongBearer) expect(res.headers.get("www-authenticate")).toContain('error="invalid_token"');
		}
	});

	it("never protects /health or the web app", async () => {
		const web = tempDir();
		mkdirSync(web.path, { recursive: true });
		writeFileSync(join(web.path, "index.html"), "<!doctype html><title>app</title>");
		server = await startTestServer({ env: { IDEA_MANAGER_API_TOKEN: TOKEN }, webDir: web.path });
		expect((await call("/api/v1/health")).status).toBe(200);
		expect((await call("/")).status).toBe(200);
		expect((await call("/ideas/some-id")).status).toBe(200);
		expect((await call("/api/v1/ideas")).status).toBe(401);
		web.remove();
	});

	it("is declared in the OpenAPI document", async () => {
		server = await startTestServer();
		// biome-ignore lint/suspicious/noExplicitAny: walking an untyped JSON document
		const spec: any = await (await call("/api/v1/openapi.json")).json();
		expect(spec.components.securitySchemes.bearerAuth).toMatchObject({ type: "http", scheme: "bearer" });
		expect(spec.security).toEqual([{ bearerAuth: [] }, {}]);
		expect(spec.paths["/health"].get.security).toEqual([]);
		expect(spec.paths["/health"].get.responses["401"]).toBeUndefined();
		expect(spec.paths["/ideas"].get.responses["401"]).toBeDefined();
		expect(spec.paths["/ideas/{id}/move"].post.responses["401"]).toBeDefined();
	});
});

describe("CORS", () => {
	const ALLOWED = "https://ideas.example.com";

	it("sends no CORS headers when no origins are set", async () => {
		server = await startTestServer();
		const res = await call("/api/v1/ideas", { headers: { origin: ALLOWED } });
		expect(res.status).toBe(200);
		expect(res.headers.get("access-control-allow-origin")).toBeNull();
		const preflight = await call("/api/v1/ideas", {
			method: "OPTIONS",
			headers: { origin: ALLOWED, "access-control-request-method": "POST" },
		});
		expect(preflight.headers.get("access-control-allow-origin")).toBeNull();
	});

	it("allows the listed origins, preflight included, and no others", async () => {
		server = await startTestServer({
			env: { IDEA_MANAGER_CORS_ORIGINS: ` ${ALLOWED}, http://localhost:5173 `, IDEA_MANAGER_API_TOKEN: TOKEN },
		});
		const preflight = await call("/api/v1/ideas", {
			method: "OPTIONS",
			headers: {
				origin: ALLOWED,
				"access-control-request-method": "POST",
				"access-control-request-headers": "authorization, content-type",
			},
		});
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get("access-control-allow-origin")).toBe(ALLOWED);
		expect(preflight.headers.get("access-control-allow-headers")?.toLowerCase()).toBe("authorization,content-type");
		expect(preflight.headers.get("access-control-allow-methods")).toContain("DELETE");

		const ok = await call("/api/v1/ideas", { headers: { origin: "http://localhost:5173", ...bearer(TOKEN) } });
		expect(ok.status).toBe(200);
		expect(ok.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
		expect(ok.headers.get("vary")).toContain("Origin");

		// A 401 still carries the header, so the allowed site can read why it failed.
		const denied = await call("/api/v1/ideas", { headers: { origin: ALLOWED } });
		expect(denied.status).toBe(401);
		expect(denied.headers.get("access-control-allow-origin")).toBe(ALLOWED);

		const other = await call("/api/v1/ideas", { headers: { origin: "https://evil.example", ...bearer(TOKEN) } });
		expect(other.headers.get("access-control-allow-origin")).toBeNull();
		const otherPreflight = await call("/api/v1/ideas", {
			method: "OPTIONS",
			headers: { origin: "https://evil.example", "access-control-request-method": "DELETE" },
		});
		expect(otherPreflight.headers.get("access-control-allow-origin")).toBeNull();
	});
});

describe("config", () => {
	it("reads the token and origins", () => {
		expect(loadConfig({})).toMatchObject({ apiToken: undefined, corsOrigins: [] });
		expect(
			loadConfig({ IDEA_MANAGER_API_TOKEN: TOKEN, IDEA_MANAGER_CORS_ORIGINS: "https://a.example,http://b.test:8080" }),
		).toMatchObject({ apiToken: TOKEN, corsOrigins: ["https://a.example", "http://b.test:8080"] });
	});

	it("refuses a blank token and anything that isn't an origin", () => {
		expect(() => loadConfig({ IDEA_MANAGER_API_TOKEN: "  " })).toThrow(/blank/);
		for (const bad of ["https://a.example/", "a.example", "https://a.example/path", "*"]) {
			expect(() => loadConfig({ IDEA_MANAGER_CORS_ORIGINS: bad }), bad).toThrow(/IDEA_MANAGER_CORS_ORIGINS/);
		}
	});
});
