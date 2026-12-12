import type { Idea } from "@idea-manager/shared";
import { useCallback, useEffect, useState } from "react";
import { AddIdeaForm } from "./AddIdeaForm.tsx";
import { api } from "./api.ts";

export function App() {
	const [ideas, setIdeas] = useState<Idea[] | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [adding, setAdding] = useState(false);

	const load = useCallback(async () => {
		try {
			setIdeas((await api.listIdeas()).items);
			setLoadError(null);
		} catch (err) {
			setLoadError(err instanceof Error ? err.message : "Couldn't load ideas");
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	return (
		<>
			<header>
				<h1>Idea Manager</h1>
				{!adding && (
					<button type="button" onClick={() => setAdding(true)}>
						Add idea
					</button>
				)}
			</header>
			<main>
				{adding && (
					<AddIdeaForm
						onAdded={() => {
							setAdding(false);
							void load();
						}}
						onCancel={() => setAdding(false)}
					/>
				)}
				{loadError && <p role="alert">{loadError}</p>}
				{ideas?.length === 0 && <p>No ideas yet. Add your first one.</p>}
				{ideas && ideas.length > 0 && (
					<ul aria-label="Ideas">
						{ideas.map((idea) => (
							<li key={idea.id}>
								<strong>{idea.title}</strong>
								<p>{idea.shortDescription}</p>
							</li>
						))}
					</ul>
				)}
			</main>
		</>
	);
}
