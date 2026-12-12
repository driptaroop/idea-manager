import { resolve } from "node:path";
import { LOG_LEVELS, type LogLevel } from "./log.ts";

export type Config = {
	host: string;
	port: number;
	dataDir: string;
	logLevel: LogLevel;
	/** When set, every API request but /health must send it as a bearer token. */
	apiToken: string | undefined;
	/** Browser origins allowed to call the API from another site. Empty: no CORS headers at all. */
	corsOrigins: string[];
};

/** Reads IDEA_MANAGER_* environment variables; throws with a clear message on bad values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
	const port = Number(env.IDEA_MANAGER_PORT ?? 8080);
	if (!Number.isInteger(port) || port < 0 || port > 65535) {
		throw new Error(`IDEA_MANAGER_PORT must be a port number, got "${env.IDEA_MANAGER_PORT}"`);
	}
	const logLevel = (env.IDEA_MANAGER_LOG_LEVEL ?? "info") as LogLevel;
	if (!LOG_LEVELS.includes(logLevel)) {
		throw new Error(`IDEA_MANAGER_LOG_LEVEL must be one of ${LOG_LEVELS.join(", ")}, got "${logLevel}"`);
	}
	const apiToken = env.IDEA_MANAGER_API_TOKEN;
	// A blank token would look like protection while leaving the API open, so refuse it.
	if (apiToken !== undefined && apiToken.trim() === "") {
		throw new Error("IDEA_MANAGER_API_TOKEN is set but blank. Give it a value, or unset it to leave the API open.");
	}
	const corsOrigins = (env.IDEA_MANAGER_CORS_ORIGINS ?? "")
		.split(",")
		.map((o) => o.trim())
		.filter(Boolean);
	for (const origin of corsOrigins) {
		if (!isOrigin(origin)) {
			throw new Error(
				`IDEA_MANAGER_CORS_ORIGINS must list origins like https://example.com (no path or trailing slash), got "${origin}"`,
			);
		}
	}
	return {
		host: env.IDEA_MANAGER_HOST ?? "127.0.0.1",
		port,
		dataDir: resolve(env.IDEA_MANAGER_DATA_DIR ?? "data"),
		logLevel,
		apiToken,
		corsOrigins,
	};
}

/** True for a bare origin as browsers send it in the Origin header: scheme, host and optional port. */
function isOrigin(value: string): boolean {
	try {
		return new URL(value).origin === value;
	} catch {
		return false;
	}
}
