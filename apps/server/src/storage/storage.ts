import type { Idea, IdeaCreate, IdeaMove, IdeaQuery, IdeaUpdate, TagCount } from "@idea-manager/shared";

export type UpdateResult =
	| { outcome: "updated"; idea: Idea }
	| { outcome: "not_found" }
	| { outcome: "conflict"; currentVersion: number };

export type MoveResult =
	| { outcome: "moved"; idea: Idea }
	| { outcome: "not_found" }
	| { outcome: "target_not_found" }
	| { outcome: "self" };

export type DeleteResult = "deleted" | "not_found" | "not_archived";

/**
 * The only way the rest of the server touches the database (ADR 0002).
 * v1 has one implementation (SQLite); Postgres in v2 is a second one.
 */
export interface Storage {
	/** One page of the Ideas matching `query`, and how many match in all. */
	listIdeas(query: IdeaQuery): Promise<{ items: Idea[]; total: number }>;
	getIdea(id: string): Promise<Idea | null>;
	/** Every Tag on at least one Idea, most used first. */
	listTags(): Promise<TagCount[]>;
	/** Every Source on at least one Idea, most used first. */
	listSources(): Promise<TagCount[]>;
	createIdea(input: IdeaCreate): Promise<Idea>;
	/** Applies `changes` only if the Idea is still at `changes.version` (optimistic concurrency, ADR 0003). */
	updateIdea(id: string, changes: IdeaUpdate): Promise<UpdateResult>;
	/**
	 * Places the Idea directly before or after another in the overall Priority order. Only the moved Idea
	 * changes (its version goes up), so moving within a filtered view leaves every other Idea where it was.
	 */
	moveIdea(id: string, move: IdeaMove): Promise<MoveResult>;
	/**
	 * Archives or restores an Idea, leaving its Status and Priority order position alone. Bumps the version
	 * only when it changes; null when there's no such Idea.
	 */
	setArchived(id: string, archived: boolean): Promise<Idea | null>;
	/** Deletes an Archived Idea with its lists. Refuses one that isn't Archived. */
	deleteIdea(id: string): Promise<DeleteResult>;
	/** Writes a consistent copy of all data to `path`, safe while writes go on (never a copy of the live file). */
	writeSnapshot(path: string): Promise<void>;
	close(): void;
}
