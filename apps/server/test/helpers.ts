import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLogger } from "../src/log.ts";
import { type RunningServer, startServer } from "../src/server.ts";

export const silentLog = createLogger("error", () => {});

export function tempDir(): { path: string; remove: () => void } {
	const path = mkdtempSync(join(tmpdir(), "idea-manager-test-"));
	return { path, remove: () => rmSync(path, { recursive: true, force: true }) };
}

export type TestServer = RunningServer & {
	dataDir: string;
	get: (path: string) => Promise<Response>;
	post: (path: string, body: unknown) => Promise<Response>;
	patch: (path: string, body: unknown) => Promise<Response>;
	delete: (path: string) => Promise<Response>;
	stop: () => Promise<void>;
};

/** The real server over real HTTP, on a random port, against a fresh SQLite database. */
export async function startTestServer(
	opts: { webDir?: string; env?: Record<string, string> } = {},
): Promise<TestServer> {
	const dir = tempDir();
	const server = await startServer({
		env: { IDEA_MANAGER_PORT: "0", IDEA_MANAGER_DATA_DIR: dir.path, ...opts.env },
		webDir: opts.webDir,
		log: silentLog,
	});
	return {
		...server,
		dataDir: dir.path,
		get: (path) => fetch(`${server.url}${path}`),
		post: (path, body) => send(server.url, "POST", path, body),
		patch: (path, body) => send(server.url, "PATCH", path, body),
		delete: (path) => fetch(`${server.url}${path}`, { method: "DELETE" }),
		stop: async () => {
			await server.close();
			dir.remove();
		},
	};
}

function send(base: string, method: string, path: string, body: unknown) {
	return fetch(`${base}${path}`, {
		method,
		headers: { "content-type": "application/json" },
		body: typeof body === "string" ? body : JSON.stringify(body),
	});
}
