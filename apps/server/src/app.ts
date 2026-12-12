import { existsSync } from "node:fs";
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { buildOpenApi, IdeaCreate, toFieldErrors } from "@idea-manager/shared";
import { Hono } from "hono";
import type { Logger } from "./log.ts";
import { problem } from "./problem.ts";
import type { Storage } from "./storage/storage.ts";

export const API_VERSION = "0.1.0";

export type AppDeps = {
	storage: Storage;
	log: Logger;
	/** Built web app to serve; omitted in API-only tests. */
	webDir?: string;
};

export function createApp({ storage, log, webDir }: AppDeps) {
	const app = new Hono();

	app.use(async (c, next) => {
		const start = performance.now();
		await next();
		log.info("request", {
			method: c.req.method,
			path: c.req.path,
			status: c.res.status,
			ms: Math.round(performance.now() - start),
		});
	});

	const api = new Hono();

	api.get("/health", (c) => c.json({ status: "ok" }));

	const openapi = buildOpenApi(API_VERSION);
	api.get("/openapi.json", (c) => c.json(openapi));

	api.get("/ideas", async (c) => c.json(await storage.listIdeas()));

	api.post("/ideas", async (c) => {
		let body: unknown;
		try {
			body = await c.req.json();
		} catch {
			return problem(400, "Body is not valid JSON");
		}
		const parsed = IdeaCreate.safeParse(body);
		if (!parsed.success) {
			return problem(422, "Validation failed", { errors: toFieldErrors(parsed.error) });
		}
		return c.json(await storage.createIdea(parsed.data), 201);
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
