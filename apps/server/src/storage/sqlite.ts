import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import {
	type Idea,
	type IdeaCreate,
	type IdeaUpdate,
	type Kind,
	LONG_FIELDS,
	type LongField,
	type Status,
} from "@idea-manager/shared";
import { v7 as uuidv7 } from "uuid";
import type { Logger } from "../log.ts";
import type { Storage, UpdateResult } from "./storage.ts";

export const DB_FILE = "idea-manager.sqlite";

/** Applied in order; PRAGMA user_version records how many have run. Never edit one that has shipped. */
export const MIGRATIONS: readonly string[] = [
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
	`ALTER TABLE ideas ADD COLUMN pitch TEXT;
	ALTER TABLE ideas ADD COLUMN target_audience TEXT;
	ALTER TABLE ideas ADD COLUMN gap TEXT;
	ALTER TABLE ideas ADD COLUMN risks TEXT;
	ALTER TABLE ideas ADD COLUMN why_build TEXT;
	ALTER TABLE ideas ADD COLUMN why_not_build TEXT;
	ALTER TABLE ideas ADD COLUMN usp TEXT;`,
];

/** Idea field → column, for every field an update may change. Also the allowlist for building SET clauses. */
const COLUMNS = {
	title: "title",
	shortDescription: "short_description",
	kind: "kind",
	status: "status",
	pitch: "pitch",
	targetAudience: "target_audience",
	gap: "gap",
	risks: "risks",
	whyBuild: "why_build",
	whyNotBuild: "why_not_build",
	usp: "usp",
} as const satisfies Record<Exclude<keyof IdeaUpdate, "version">, string>;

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
} & Record<(typeof COLUMNS)[LongField], string | null>;

const toIdea = (r: IdeaRow): Idea => ({
	id: r.id,
	title: r.title,
	shortDescription: r.short_description,
	kind: r.kind as Kind,
	status: r.status as Status,
	source: r.source,
	...(Object.fromEntries(LONG_FIELDS.map((f) => [f, r[COLUMNS[f]]])) as Record<LongField, string | null>),
	archived: r.archived === 1,
	version: r.version,
	createdAt: r.created_at,
	updatedAt: r.updated_at,
});

/** Writes a consistent snapshot of a live database (safe while WAL writes are in flight). */
export async function snapshot(db: DatabaseSync, path: string): Promise<void> {
	await backup(db, path);
}

export async function openSqliteStorage(dataDir: string, log: Logger): Promise<Storage> {
	const migrations = MIGRATIONS;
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

	const longColumns = LONG_FIELDS.map((f) => COLUMNS[f]);
	const insert = db.prepare(
		`INSERT INTO ideas (id, title, short_description, kind, status, source, archived, version, created_at, updated_at,
		   ${longColumns.join(", ")})
		 VALUES (?, ?, ?, ?, 'raw', ?, 0, 1, ?, ?, ${longColumns.map(() => "?").join(", ")}) RETURNING *`,
	);
	const list = db.prepare("SELECT * FROM ideas ORDER BY created_at, id");
	const get = db.prepare("SELECT * FROM ideas WHERE id = ?");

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
				...LONG_FIELDS.map((f) => input[f] ?? null),
			) as IdeaRow;
			return toIdea(row);
		},
		async getIdea(id) {
			const row = get.get(id) as IdeaRow | undefined;
			return row ? toIdea(row) : null;
		},
		async updateIdea(id, { version, ...changes }): Promise<UpdateResult> {
			const fields = (Object.keys(changes) as (keyof typeof COLUMNS)[]).filter(
				(f) => changes[f] !== undefined && f in COLUMNS,
			);
			const current = get.get(id) as IdeaRow | undefined;
			if (!current) return { outcome: "not_found" };
			if (current.version !== version) return { outcome: "conflict", currentVersion: current.version };
			if (fields.length === 0) return { outcome: "updated", idea: toIdea(current) };

			// The version check is repeated in the WHERE clause, so a write that lands in between still loses.
			const sets = fields.map((f) => `${COLUMNS[f]} = ?`).join(", ");
			const row = db
				.prepare(
					`UPDATE ideas SET ${sets}, version = version + 1, updated_at = ?
					 WHERE id = ? AND version = ? RETURNING *`,
				)
				.get(...fields.map((f) => changes[f] ?? null), new Date().toISOString(), id, version) as IdeaRow | undefined;
			if (!row) {
				const now = get.get(id) as IdeaRow | undefined;
				return now ? { outcome: "conflict", currentVersion: now.version } : { outcome: "not_found" };
			}
			return { outcome: "updated", idea: toIdea(row) };
		},
		close() {
			db.close();
		},
	};
}
