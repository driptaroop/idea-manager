const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
export type LogLevel = keyof typeof LEVELS;
export const LOG_LEVELS = Object.keys(LEVELS) as LogLevel[];

export type Logger = Record<LogLevel, (msg: string, fields?: Record<string, unknown>) => void>;

/** Structured JSON lines on stdout. */
export function createLogger(
	min: LogLevel,
	write: (line: string) => void = (l) => process.stdout.write(`${l}\n`),
): Logger {
	const at = (level: LogLevel) => (msg: string, fields?: Record<string, unknown>) => {
		if (LEVELS[level] < LEVELS[min]) return;
		write(JSON.stringify({ time: new Date().toISOString(), level, msg, ...fields }));
	};
	return { debug: at("debug"), info: at("info"), warn: at("warn"), error: at("error") };
}
