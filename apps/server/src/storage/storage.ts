import type { Idea, IdeaCreate } from "@idea-manager/shared";

/**
 * The only way the rest of the server touches the database (ADR 0002).
 * v1 has one implementation (SQLite); Postgres in v2 is a second one.
 */
export interface Storage {
	listIdeas(): Promise<{ items: Idea[]; total: number }>;
	createIdea(input: IdeaCreate): Promise<Idea>;
	close(): void;
}
