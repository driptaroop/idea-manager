import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import type { Idea, IdeaCreate, Kind, Status } from "@idea-manager/shared";
import { v7 as uuidv7 } from "uuid";
import type { Logger } from "../log.ts";
import type { Storage } from "./storage.ts";

export const DB_FILE = "idea-manager.sqlite";

/** Applied in order; PRAGMA user_version records how many have run. Never edit one that has shipped. */
const MIGRATIONS: string[] = [
	`CREATE TABLE ideas (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		short_description TEXT NOT NULL,
		kind TEXT NOT NULL,
		status TEXT NOT NULL,
		source TEXT NOT NULL,
		archived INTEGER NOT NULL DEFAULT 0,
		version INTEGER NOT NULL,
		created_at TEXT NOT NULL,
		updated_at TEXT NOT NULL
	) STRICT`,
];

type IdeaRow = {
	id: string;
	title: string;
	short_description: string;
	kind: string;
	status: string;
	source: string;
	archived: number;
	version: number;
	created_at: string;
	updated_at: string;
};

const toIdea = (r: IdeaRow): Idea => ({
	id: r.id,
	title: r.title,
	shortDescription: r.short_description,
	kind: r.kind as Kind,
	status: r.status as Status,
	source: r.source,
	archived: r.archived === 1,
	version: r.version,
	createdAt: r.created_at,
	updatedAt: r.updated_at,
});

/** Writes a consistent snapshot of a live database (safe while WAL writes are in flight). */
export async function snapshot(db: DatabaseSync, path: string): Promise<void> {
	await backup(db, path);
}

export async function openSqliteStorage(dataDir: string, log: Logger, migrations = MIGRATIONS): Promise<Storage> {
	mkdirSync(dataDir, { recursive: true });
	const path = join(dataDir, DB_FILE);
	const existed = existsSync(path);
	const db = new DatabaseSync(path);
	db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

	const current = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
	if (current > migrations.length) {
		db.close();
		throw new Error(`Database is at schema version ${current}, newer than this server knows (${migrations.length}).`);
	}
	if (current < migrations.length) {
		if (existed) {
			const stamp = new Date().toISOString().replace(/[:.]/g, "-");
			const copy = join(dataDir, `${DB_FILE}.pre-migration-v${current}-${stamp}`);
			await snapshot(db, copy);
			log.info("database backed up before migration", { backup: copy, from: current, to: migrations.length });
		}
		for (let v = current; v < migrations.length; v++) {
			db.exec("BEGIN");
			try {
				db.exec(migrations[v] as string);
				db.exec(`PRAGMA user_version = ${v + 1}`);
				db.exec("COMMIT");
			} catch (err) {
				db.exec("ROLLBACK");
				db.close();
				throw err;
			}
		}
		log.info("database migrated", { to: migrations.length });
	}

	const insert = db.prepare(
		`INSERT INTO ideas (id, title, short_description, kind, status, source, archived, version, created_at, updated_at)
		 VALUES (?, ?, ?, ?, 'raw', ?, 0, 1, ?, ?) RETURNING *`,
	);
	const list = db.prepare("SELECT * FROM ideas ORDER BY created_at, id");

	return {
		async listIdeas() {
			const items = (list.all() as IdeaRow[]).map(toIdea);
			return { items, total: items.length };
		},
		async createIdea(input: IdeaCreate) {
			const now = new Date().toISOString();
			const row = insert.get(
				uuidv7(),
				input.title,
				input.shortDescription,
				input.kind,
				input.source ?? "manual",
				now,
				now,
			) as IdeaRow;
			return toIdea(row);
		},
		close() {
			db.close();
		},
	};
}
