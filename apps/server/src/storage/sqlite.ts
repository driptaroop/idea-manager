import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { backup, DatabaseSync, type StatementSync } from "node:sqlite";
import {
	type Competitor,
	type Idea,
	type IdeaCreate,
	type IdeaQuery,
	type IdeaUpdate,
	type Kind,
	type Link,
	LONG_FIELDS,
	type LongField,
	STATUSES,
	type Status,
	type TagCount,
} from "@idea-manager/shared";
import { v7 as uuidv7 } from "uuid";
import type { Logger } from "../log.ts";
import { keyBetween, keysInOrder } from "./position.ts";
import type { DeleteResult, MoveResult, Storage, UpdateResult } from "./storage.ts";

export const DB_FILE = "idea-manager.sqlite";

/** SQL, or code for a step SQL can't do on its own. */
export type Migration = string | ((db: DatabaseSync) => void);

export function applyMigration(db: DatabaseSync, migration: Migration): void {
	if (typeof migration === "string") db.exec(migration);
	else migration(db);
}

/** Applied in order; PRAGMA user_version records how many have run. Never edit one that has shipped. */
export const MIGRATIONS: readonly Migration[] = [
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
	`CREATE TABLE competitors (
		idea_id TEXT NOT NULL REFERENCES ideas (id) ON DELETE CASCADE,
		position INTEGER NOT NULL,
		name TEXT NOT NULL,
		url TEXT,
		notes TEXT,
		PRIMARY KEY (idea_id, position)
	) STRICT;
	CREATE TABLE links (
		idea_id TEXT NOT NULL REFERENCES ideas (id) ON DELETE CASCADE,
		position INTEGER NOT NULL,
		label TEXT NOT NULL,
		url TEXT NOT NULL,
		PRIMARY KEY (idea_id, position)
	) STRICT;`,
	`CREATE TABLE idea_tags (
		idea_id TEXT NOT NULL REFERENCES ideas (id) ON DELETE CASCADE,
		tag TEXT NOT NULL,
		PRIMARY KEY (idea_id, tag)
	) STRICT;
	CREATE INDEX idea_tags_by_tag ON idea_tags (tag);`,
	// Priority order: existing Ideas keep the order they were shown in until now, creation order.
	(db) => {
		db.exec("ALTER TABLE ideas ADD COLUMN position TEXT NOT NULL DEFAULT ''");
		const ids = db.prepare("SELECT id FROM ideas ORDER BY created_at, id").all() as { id: string }[];
		const setPosition = db.prepare("UPDATE ideas SET position = ? WHERE id = ?");
		keysInOrder(ids.length).forEach((key, i) => {
			setPosition.run(key, (ids[i] as { id: string }).id);
		});
		db.exec("CREATE UNIQUE INDEX ideas_by_position ON ideas (position)");
	},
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
} as const satisfies Record<Exclude<keyof IdeaUpdate, "version" | "competitors" | "links" | "tags">, string>;

type IdeaRow = {
	id: string;
	title: string;
	short_description: string;
	kind: string;
	status: string;
	source: string;
	archived: number;
	/** Priority order key; see position.ts. */
	position: string;
	version: number;
	created_at: string;
	updated_at: string;
} & Record<(typeof COLUMNS)[LongField], string | null>;

type Lists = { tags: string[]; competitors: Competitor[]; links: Link[] };

const toIdea = (r: IdeaRow, lists: Lists): Idea => ({
	id: r.id,
	title: r.title,
	shortDescription: r.short_description,
	kind: r.kind as Kind,
	status: r.status as Status,
	source: r.source,
	...(Object.fromEntries(LONG_FIELDS.map((f) => [f, r[COLUMNS[f]]])) as Record<LongField, string | null>),
	tags: lists.tags,
	competitors: lists.competitors,
	links: lists.links,
	archived: r.archived === 1,
	version: r.version,
	createdAt: r.created_at,
	updatedAt: r.updated_at,
});

/**
 * The WHERE clause for a list query. Values of one filter are OR-ed, different filters AND-ed, and every
 * listed Tag is required. Only placeholders carry user input; column names come from this code.
 */
function whereClause(query: IdeaQuery): { where: string; params: string[] } {
	const parts: string[] = [];
	const params: string[] = [];
	const anyOf = (column: string, values: string[]) => {
		if (values.length === 0) return;
		parts.push(`${column} IN (${values.map(() => "?").join(", ")})`);
		params.push(...values);
	};
	anyOf("kind", query.kind);
	anyOf("status", query.status);
	anyOf("source", query.source);
	if (query.archived !== "all") parts.push(query.archived === "true" ? "archived = 1" : "archived = 0");
	for (const tag of query.tag) {
		parts.push("EXISTS (SELECT 1 FROM idea_tags t WHERE t.idea_id = ideas.id AND t.tag = ?)");
		params.push(tag);
	}
	if (query.q) {
		const needle = query.q.normalize("NFC").toLowerCase();
		parts.push(
			"(instr(fold(title), ?) > 0 OR instr(fold(short_description), ?) > 0 OR instr(fold(coalesce(pitch, '')), ?) > 0)",
		);
		params.push(needle, needle, needle);
	}
	return { where: parts.length ? `WHERE ${parts.join(" AND ")}` : "", params };
}

/** Lifecycle order, for sort=status (alphabetical would put Building before Raw). */
const STATUS_RANK = `CASE status ${STATUSES.map((s, i) => `WHEN '${s}' THEN ${i}`).join(" ")} END`;

const PRIORITY = ["position"];

function orderBy({ sort, order }: IdeaQuery): string {
	const dir = order === "desc" ? "DESC" : "ASC";
	const primary: Record<IdeaQuery["sort"], string[]> = {
		priority: [],
		created: ["created_at"],
		updated: ["updated_at"],
		title: ["fold(title)"],
		status: [STATUS_RANK],
	};
	// The sort runs in the chosen direction; ties always fall back to Priority order, top first.
	const tieBreak = sort === "priority" ? PRIORITY.map((c) => `${c} ${dir}`) : PRIORITY.map((c) => `${c} ASC`);
	return [...primary[sort].map((c) => `${c} ${dir}`), ...tieBreak].join(", ");
}

function neighbour(statement: StatementSync, position: string, movingId: string): string | null {
	return (statement.get(position, movingId) as { position: string } | undefined)?.position ?? null;
}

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
	// Case folding for search and title sorting. SQLite's own lower() and LIKE only fold ASCII ("Ü" ≠ "ü").
	db.function("fold", { deterministic: true }, (s) => (typeof s === "string" ? s.normalize("NFC").toLowerCase() : s));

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
				applyMigration(db, migrations[v] as Migration);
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
		`INSERT INTO ideas (id, title, short_description, kind, status, source, archived, position, version, created_at,
		   updated_at, ${longColumns.join(", ")})
		 VALUES (?, ?, ?, ?, 'raw', ?, 0, ?, 1, ?, ?, ${longColumns.map(() => "?").join(", ")}) RETURNING *`,
	);
	const lastPosition = db.prepare("SELECT max(position) AS position FROM ideas");
	// The nearest Idea on either side of a position, leaving out the Idea being moved.
	const nextPosition = db.prepare(
		"SELECT position FROM ideas WHERE position > ? AND id <> ? ORDER BY position LIMIT 1",
	);
	const previousPosition = db.prepare(
		"SELECT position FROM ideas WHERE position < ? AND id <> ? ORDER BY position DESC LIMIT 1",
	);
	const setPosition = db.prepare(
		"UPDATE ideas SET position = ?, version = version + 1, updated_at = ? WHERE id = ? RETURNING *",
	);
	const get = db.prepare("SELECT * FROM ideas WHERE id = ?");
	const setArchived = db.prepare(
		"UPDATE ideas SET archived = ?, version = version + 1, updated_at = ? WHERE id = ? RETURNING *",
	);
	// Tags, Competitors and Links go with it (ON DELETE CASCADE).
	const deleteIdea = db.prepare("DELETE FROM ideas WHERE id = ?");
	const competitorsOf = db.prepare("SELECT name, url, notes FROM competitors WHERE idea_id = ? ORDER BY position");
	const linksOf = db.prepare("SELECT label, url FROM links WHERE idea_id = ? ORDER BY position");
	// The lists for one page of Ideas, given their ids as a JSON array.
	const pageIds = "SELECT value FROM json_each(?)";
	const allCompetitors = db.prepare(
		`SELECT idea_id, name, url, notes FROM competitors WHERE idea_id IN (${pageIds}) ORDER BY idea_id, position`,
	);
	const allLinks = db.prepare(
		`SELECT idea_id, label, url FROM links WHERE idea_id IN (${pageIds}) ORDER BY idea_id, position`,
	);
	const tagsOf = db.prepare("SELECT tag FROM idea_tags WHERE idea_id = ? ORDER BY tag");
	const allTags = db.prepare(`SELECT idea_id, tag FROM idea_tags WHERE idea_id IN (${pageIds}) ORDER BY idea_id, tag`);
	const sourceCounts = db.prepare(
		"SELECT source AS name, COUNT(*) AS count FROM ideas GROUP BY source ORDER BY count DESC, source",
	);
	const deleteTags = db.prepare("DELETE FROM idea_tags WHERE idea_id = ?");
	const insertTag = db.prepare("INSERT INTO idea_tags (idea_id, tag) VALUES (?, ?)");
	const tagCounts = db.prepare(
		"SELECT tag AS name, COUNT(*) AS count FROM idea_tags GROUP BY tag ORDER BY count DESC, tag",
	);
	const deleteCompetitors = db.prepare("DELETE FROM competitors WHERE idea_id = ?");
	const deleteLinks = db.prepare("DELETE FROM links WHERE idea_id = ?");
	const insertCompetitor = db.prepare(
		"INSERT INTO competitors (idea_id, position, name, url, notes) VALUES (?, ?, ?, ?, ?)",
	);
	const insertLink = db.prepare("INSERT INTO links (idea_id, position, label, url) VALUES (?, ?, ?, ?)");

	const listsOf = (id: string): Lists => ({
		tags: (tagsOf.all(id) as { tag: string }[]).map((r) => r.tag),
		competitors: competitorsOf.all(id) as Competitor[],
		links: linksOf.all(id) as Link[],
	});

	function writeLists(id: string, { tags, competitors, links }: Pick<IdeaUpdate, "tags" | "competitors" | "links">) {
		if (tags) {
			deleteTags.run(id);
			for (const tag of tags) insertTag.run(id, tag);
		}
		if (competitors) {
			deleteCompetitors.run(id);
			competitors.forEach((c, i) => {
				insertCompetitor.run(id, i, c.name, c.url ?? null, c.notes ?? null);
			});
		}
		if (links) {
			deleteLinks.run(id);
			links.forEach((l, i) => {
				insertLink.run(id, i, l.label, l.url);
			});
		}
	}

	/** Runs `fn` in one transaction, so an Idea and its lists are never half-written. */
	function transaction<T>(fn: () => T): T {
		db.exec("BEGIN IMMEDIATE");
		try {
			const result = fn();
			db.exec("COMMIT");
			return result;
		} catch (err) {
			db.exec("ROLLBACK");
			throw err;
		}
	}

	return {
		async listIdeas(query) {
			const { where, params } = whereClause(query);
			const total = (db.prepare(`SELECT COUNT(*) AS n FROM ideas ${where}`).get(...params) as { n: number }).n;
			const rows = db
				.prepare(`SELECT * FROM ideas ${where} ORDER BY ${orderBy(query)} LIMIT ? OFFSET ?`)
				.all(...params, query.limit, query.offset) as IdeaRow[];

			const ids = JSON.stringify(rows.map((r) => r.id));
			const byIdea = new Map<string, Lists>();
			const listsFor = (id: string) => {
				const found = byIdea.get(id);
				if (found) return found;
				const made: Lists = { tags: [], competitors: [], links: [] };
				byIdea.set(id, made);
				return made;
			};
			for (const { idea_id, ...c } of allCompetitors.all(ids) as (Competitor & { idea_id: string })[]) {
				listsFor(idea_id).competitors.push(c);
			}
			for (const { idea_id, tag } of allTags.all(ids) as { idea_id: string; tag: string }[]) {
				listsFor(idea_id).tags.push(tag);
			}
			for (const { idea_id, ...l } of allLinks.all(ids) as (Link & { idea_id: string })[]) {
				listsFor(idea_id).links.push(l);
			}
			return { items: rows.map((r) => toIdea(r, listsFor(r.id))), total };
		},
		async createIdea(input: IdeaCreate) {
			const now = new Date().toISOString();
			const id = uuidv7();
			return transaction(() => {
				// New Ideas join the bottom of the Priority order, Archived ones included, so each has to earn its rank.
				const last = (lastPosition.get() as { position: string | null }).position;
				const row = insert.get(
					id,
					input.title,
					input.shortDescription,
					input.kind,
					input.source ?? "manual",
					keyBetween(last, null),
					now,
					now,
					...LONG_FIELDS.map((f) => input[f] ?? null),
				) as IdeaRow;
				writeLists(id, input);
				return toIdea(row, listsOf(id));
			});
		},
		async getIdea(id) {
			const row = get.get(id) as IdeaRow | undefined;
			return row ? toIdea(row, listsOf(id)) : null;
		},
		async listSources() {
			return sourceCounts.all() as TagCount[];
		},
		async listTags() {
			return tagCounts.all() as TagCount[];
		},
		async updateIdea(id, { version, tags, competitors, links, ...changes }): Promise<UpdateResult> {
			const fields = (Object.keys(changes) as (keyof typeof COLUMNS)[]).filter(
				(f) => changes[f] !== undefined && f in COLUMNS,
			);
			return transaction((): UpdateResult => {
				const current = get.get(id) as IdeaRow | undefined;
				if (!current) return { outcome: "not_found" };
				if (current.version !== version) return { outcome: "conflict", currentVersion: current.version };
				if (fields.length === 0 && !tags && !competitors && !links) {
					return { outcome: "updated", idea: toIdea(current, listsOf(id)) };
				}

				// The version check is repeated in the WHERE clause, so a write that lands in between still loses.
				const sets = fields.map((f) => `${COLUMNS[f]} = ?, `).join("");
				const row = db
					.prepare(
						`UPDATE ideas SET ${sets}version = version + 1, updated_at = ?
						 WHERE id = ? AND version = ? RETURNING *`,
					)
					.get(...fields.map((f) => changes[f] ?? null), new Date().toISOString(), id, version) as IdeaRow | undefined;
				if (!row) {
					const now = get.get(id) as IdeaRow | undefined;
					return now ? { outcome: "conflict", currentVersion: now.version } : { outcome: "not_found" };
				}
				writeLists(id, { tags, competitors, links });
				return { outcome: "updated", idea: toIdea(row, listsOf(id)) };
			});
		},
		async moveIdea(id, move): Promise<MoveResult> {
			const targetId = "before" in move ? move.before : move.after;
			return transaction((): MoveResult => {
				if (!get.get(id)) return { outcome: "not_found" };
				if (targetId === id) return { outcome: "self" };
				const target = get.get(targetId) as IdeaRow | undefined;
				if (!target) return { outcome: "target_not_found" };
				// Between the target and its neighbour on the far side, in the order of every Idea (Archived too).
				const position =
					"before" in move
						? keyBetween(neighbour(previousPosition, target.position, id), target.position)
						: keyBetween(target.position, neighbour(nextPosition, target.position, id));
				const row = setPosition.get(position, new Date().toISOString(), id) as IdeaRow;
				return { outcome: "moved", idea: toIdea(row, listsOf(id)) };
			});
		},
		async setArchived(id, archived) {
			return transaction(() => {
				const current = get.get(id) as IdeaRow | undefined;
				if (!current) return null;
				const row =
					(current.archived === 1) === archived
						? current
						: (setArchived.get(archived ? 1 : 0, new Date().toISOString(), id) as IdeaRow);
				return toIdea(row, listsOf(id));
			});
		},
		async deleteIdea(id): Promise<DeleteResult> {
			return transaction((): DeleteResult => {
				const current = get.get(id) as IdeaRow | undefined;
				if (!current) return "not_found";
				if (current.archived !== 1) return "not_archived";
				deleteIdea.run(id);
				return "deleted";
			});
		},
		async writeSnapshot(path) {
			await snapshot(db, path);
		},
		close() {
			db.close();
		},
	};
}
