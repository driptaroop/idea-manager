import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createLogger, type Logger } from "./log.ts";
import { openSqliteStorage } from "./storage/sqlite.ts";

export type RunningServer = { url: string; close: () => Promise<void> };

/** Boots storage + HTTP server. Used by main.ts and by the API tests (with a temp data dir and port 0). */
export async function startServer(
	opts: { env?: NodeJS.ProcessEnv; webDir?: string; log?: Logger } = {},
): Promise<RunningServer> {
	const config = loadConfig(opts.env);
	const log = opts.log ?? createLogger(config.logLevel);
	const storage = await openSqliteStorage(config.dataDir, log);
	const app = createApp({ storage, log, webDir: opts.webDir });

	const server = await new Promise<ReturnType<typeof serve>>((ready) => {
		const s = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, () => ready(s));
	});
	const { port } = server.address() as AddressInfo;
	const url = `http://${config.host.includes(":") ? `[${config.host}]` : config.host}:${port}`;
	log.info("listening", { url, dataDir: config.dataDir });

	let closed = false;
	const close = () =>
		new Promise<void>((done) => {
			if (closed) return done();
			closed = true;
			server.close(() => {
				storage.close();
				done();
			});
		});

	return { url, close };
}
