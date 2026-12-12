import {
	type FieldError,
	type Idea,
	type IdeaCreateInput,
	type IdeaList,
	type IdeaMove,
	type IdeaQuery,
	type IdeaUpdateInput,
	type ProblemDetails,
	type TagList,
	writeIdeaQuery,
} from "@idea-manager/shared";

/** A failed API call, carrying the server's Problem Details. */
export class ApiError extends Error {
	readonly problem: ProblemDetails;
	constructor(problem: ProblemDetails) {
		super(problem.detail ?? problem.title);
		this.problem = problem;
	}
	get fieldErrors(): FieldError[] {
		return this.problem.errors ?? [];
	}
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	let res: Response;
	try {
		res = await fetch(`/api/v1${path}`, {
			...init,
			headers: { "content-type": "application/json", ...init?.headers },
		});
	} catch {
		throw new ApiError({ type: "about:blank", title: "Can't reach the server", status: 0 });
	}
	if (!res.ok) {
		const problem = (await res.json().catch(() => null)) as ProblemDetails | null;
		throw new ApiError(
			problem ?? { type: "about:blank", title: res.statusText || "Request failed", status: res.status },
		);
	}
	return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
	listIdeas: (query: Partial<IdeaQuery> = {}) => {
		const search = writeIdeaQuery(query).toString();
		return request<IdeaList>(`/ideas${search ? `?${search}` : ""}`);
	},
	createIdea: (input: IdeaCreateInput) => request<Idea>("/ideas", { method: "POST", body: JSON.stringify(input) }),
	listTags: () => request<TagList>("/tags"),
	/** Same shape as Tags: every Source in use, with counts. */
	listSources: () => request<TagList>("/sources"),
	getIdea: (id: string) => request<Idea>(`/ideas/${encodeURIComponent(id)}`),
	updateIdea: (id: string, changes: IdeaUpdateInput) =>
		request<Idea>(`/ideas/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) }),
	moveIdea: (id: string, move: IdeaMove) =>
		request<Idea>(`/ideas/${encodeURIComponent(id)}/move`, { method: "POST", body: JSON.stringify(move) }),
	archiveIdea: (id: string) => request<Idea>(`/ideas/${encodeURIComponent(id)}/archive`, { method: "POST" }),
	restoreIdea: (id: string) => request<Idea>(`/ideas/${encodeURIComponent(id)}/restore`, { method: "POST" }),
	/** Only an Archived Idea can be deleted; the server answers 409 otherwise. */
	deleteIdea: (id: string) => request<void>(`/ideas/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
