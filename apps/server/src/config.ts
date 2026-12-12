import { resolve } from "node:path";
import { LOG_LEVELS, type LogLevel } from "./log.ts";

export type Config = {
	host: string;
	port: number;
	dataDir: string;
	logLevel: LogLevel;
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
	return {
		host: env.IDEA_MANAGER_HOST ?? "127.0.0.1",
		port,
		dataDir: resolve(env.IDEA_MANAGER_DATA_DIR ?? "data"),
		logLevel,
	};
}
