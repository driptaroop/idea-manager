import type {
	FieldError,
	Idea,
	IdeaCreateInput,
	IdeaList,
	IdeaUpdateInput,
	ProblemDetails,
	TagList,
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
	return (await res.json()) as T;
}

export const api = {
	listIdeas: () => request<IdeaList>("/ideas"),
	createIdea: (input: IdeaCreateInput) => request<Idea>("/ideas", { method: "POST", body: JSON.stringify(input) }),
	listTags: () => request<TagList>("/tags"),
	getIdea: (id: string) => request<Idea>(`/ideas/${encodeURIComponent(id)}`),
	updateIdea: (id: string, changes: IdeaUpdateInput) =>
		request<Idea>(`/ideas/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) }),
};
