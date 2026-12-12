import type { Idea, IdeaCreate, IdeaUpdate, TagCount } from "@idea-manager/shared";

export type UpdateResult =
	| { outcome: "updated"; idea: Idea }
	| { outcome: "not_found" }
	| { outcome: "conflict"; currentVersion: number };

/**
 * The only way the rest of the server touches the database (ADR 0002).
 * v1 has one implementation (SQLite); Postgres in v2 is a second one.
 */
export interface Storage {
	listIdeas(): Promise<{ items: Idea[]; total: number }>;
	getIdea(id: string): Promise<Idea | null>;
	/** Every Tag on at least one Idea, most used first. */
	listTags(): Promise<TagCount[]>;
	createIdea(input: IdeaCreate): Promise<Idea>;
	/** Applies `changes` only if the Idea is still at `changes.version` (optimistic concurrency, ADR 0003). */
	updateIdea(id: string, changes: IdeaUpdate): Promise<UpdateResult>;
	close(): void;
}
