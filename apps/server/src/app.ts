import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import {
	buildOpenApi,
	IdeaCreate,
	parseIdeaMove,
	parseIdeaUpdate,
	readIdeaQuery,
	toFieldErrors,
} from "@idea-manager/shared";
import type { Context } from "hono";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Logger } from "./log.ts";
import { problem } from "./problem.ts";
import type { Storage } from "./storage/storage.ts";

export const API_VERSION = "0.1.0";

export type AppDeps = {
	storage: Storage;
	log: Logger;
	/** Built web app to serve; omitted in API-only tests. */
	webDir?: string;
	/** When set, the API (but not /health or the web app) needs `Authorization: Bearer <token>`. */
	apiToken?: string;
	/** Origins allowed to call the API cross-site; none means no CORS headers. */
	corsOrigins?: string[];
};

export function createApp({ storage, log, webDir, apiToken, corsOrigins = [] }: AppDeps) {
	const app = new Hono();

	app.use(async (c, next) => {
		const start = performance.now();
		await next();
		// Container healthchecks call /health every few seconds; keep them out of the normal log.
		const level = c.req.path === "/api/v1/health" ? "debug" : "info";
		log[level]("request", {
			method: c.req.method,
			path: c.req.path,
			status: c.res.status,
			ms: Math.round(performance.now() - start),
		});
	});

	const api = new Hono();

	// Before auth, so a browser's preflight (which carries no token) gets its answer.
	if (corsOrigins.length > 0) {
		api.use(cors({ origin: corsOrigins, allowHeaders: ["Authorization", "Content-Type"], maxAge: 600 }));
	}

	if (apiToken) {
		const expected = digest(apiToken);
		api.use(async (c, next) => {
			if (c.req.path === "/api/v1/health") return next();
			const header = c.req.header("authorization") ?? "";
			const match = /^Bearer (.+)$/i.exec(header);
			if (match?.[1] && timingSafeEqual(digest(match[1]), expected)) return next();
			const res = problem(401, match ? "API token not accepted" : "API token required", {
				detail: match
					? "The bearer token doesn't match this server's API token."
					: "This server has an API token. Send it as `Authorization: Bearer <token>`.",
			});
			res.headers.set("WWW-Authenticate", `Bearer realm="idea-manager"${match ? ', error="invalid_token"' : ""}`);
			return res;
		});
	}

	api.get("/health", (c) => c.json({ status: "ok" }));

	const openapi = buildOpenApi(API_VERSION);
	api.get("/openapi.json", (c) => c.json(openapi));

	api.get("/ideas", async (c) => {
		const { query, errors } = readIdeaQuery(new URL(c.req.url).searchParams);
		if (errors.length > 0) return problem(422, "Invalid query", { errors });
		const { items, total } = await storage.listIdeas(query);
		return c.json({ items, total, limit: query.limit, offset: query.offset });
	});
	api.get("/tags", async (c) => c.json({ items: await storage.listTags() }));
	api.get("/sources", async (c) => c.json({ items: await storage.listSources() }));

	api.post("/ideas", async (c) => {
		const body = await readJson(c);
		if (body instanceof Response) return body;
		const parsed = IdeaCreate.safeParse(body);
		if (!parsed.success) {
			return problem(422, "Validation failed", { errors: toFieldErrors(parsed.error) });
		}
		return c.json(await storage.createIdea(parsed.data), 201);
	});

	api.get("/ideas/:id", async (c) => {
		const idea = await storage.getIdea(c.req.param("id"));
		return idea ? c.json(idea) : problem(404, "Idea not found");
	});

	api.patch("/ideas/:id", async (c) => {
		const body = await readJson(c);
		if (body instanceof Response) return body;
		const parsed = parseIdeaUpdate(body);
		if (!parsed.success) return problem(422, "Validation failed", { errors: parsed.errors });
		const result = await storage.updateIdea(c.req.param("id"), parsed.data);
		switch (result.outcome) {
			case "updated":
				return c.json(result.idea);
			case "not_found":
				return problem(404, "Idea not found");
			case "conflict":
				return problem(409, "Idea changed since you read it", {
					detail: `You sent version ${parsed.data.version}, but the Idea is now at version ${result.currentVersion}. Fetch it again and reapply your changes.`,
					currentVersion: result.currentVersion,
				});
		}
	});

	for (const [action, archived] of [
		["archive", true],
		["restore", false],
	] as const) {
		api.post(`/ideas/:id/${action}`, async (c) => {
			const idea = await storage.setArchived(c.req.param("id"), archived);
			return idea ? c.json(idea) : problem(404, "Idea not found");
		});
	}

	api.delete("/ideas/:id", async (c) => {
		switch (await storage.deleteIdea(c.req.param("id"))) {
			case "deleted":
				return c.body(null, 204);
			case "not_found":
				return problem(404, "Idea not found");
			case "not_archived":
				return problem(409, "Idea isn't archived", {
					detail: "Only an Archived Idea can be deleted. Archive it first, then delete it.",
				});
		}
	});

	api.post("/ideas/:id/move", async (c) => {
		const body = await readJson(c);
		if (body instanceof Response) return body;
		const parsed = parseIdeaMove(body);
		if (!parsed.success) return problem(422, "Validation failed", { errors: parsed.errors });
		const field = "before" in parsed.data ? "before" : "after";
		const result = await storage.moveIdea(c.req.param("id"), parsed.data);
		switch (result.outcome) {
			case "moved":
				return c.json(result.idea);
			case "not_found":
				return problem(404, "Idea not found");
			case "target_not_found":
				return problem(422, "Validation failed", { errors: [{ field, message: "No Idea has this id" }] });
			case "self":
				return problem(422, "Validation failed", {
					errors: [{ field, message: "Can't move an Idea relative to itself" }],
				});
		}
	});

	api.get("/backup", async () => {
		const dir = await mkdtemp(join(tmpdir(), "idea-manager-backup-"));
		try {
			const file = join(dir, "snapshot.sqlite");
			await storage.writeSnapshot(file);
			// Read whole, so the temporary file is gone before the response is sent, however the download ends.
			// shortcut: holds the snapshot in memory, fine for an idea list's few MB; stream it if databases grow large.
			const bytes = await readFile(file);
			const name = `idea-manager-${backupStamp(new Date())}.sqlite`;
			log.info("backup downloaded", { file: name, bytes: bytes.length });
			return new Response(bytes, {
				headers: {
					"content-type": "application/vnd.sqlite3",
					"content-disposition": `attachment; filename="${name}"`,
					"cache-control": "no-store",
				},
			});
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	api.notFound(() => problem(404, "Not found"));
	app.route("/api/v1", api);
	app.all("/api/*", () => problem(404, "Not found"));

	if (webDir && existsSync(join(webDir, "index.html"))) {
		app.use("*", serveStatic({ root: webDir }));
		// Client-side routes (/ideas/:id, …) all load the web app's entry page.
		app.get("*", serveStatic({ path: join(webDir, "index.html") }));
	}

	app.onError((err) => {
		log.error("unhandled error", { error: err instanceof Error ? (err.stack ?? err.message) : String(err) });
		return problem(500, "Internal server error");
	});

	return app;
}

/** The JSON body, or a 400 Problem Details response when it isn't JSON. */
async function readJson(c: Context): Promise<unknown> {
	try {
		return await c.req.json();
	} catch {
		return problem(400, "Body is not valid JSON");
	}
}

/** Fixed-length digests, so comparing tokens takes the same time whatever their length or content. */
const digest = (token: string) => createHash("sha256").update(token).digest();

/** UTC, in ISO 8601 basic format so it's safe in a file name and sorts by time: 20261212T201530Z. */
export const backupStamp = (d: Date) =>
	d
		.toISOString()
		.replace(/[-:]/g, "")
		.replace(/\.\d{3}/, "");
