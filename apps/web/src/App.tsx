import type { Idea } from "@idea-manager/shared";
import { useCallback, useEffect, useState } from "react";
import { AddIdeaForm } from "./AddIdeaForm.tsx";
import styles from "./App.module.css";
import { api } from "./api.ts";
import { Header } from "./Header.tsx";
import { IdeaIndex } from "./IdeaIndex.tsx";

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
			<Header onAddIdea={adding ? undefined : () => setAdding(true)} />
			<main className={styles.main}>
				{adding && (
					<AddIdeaForm
						onAdded={() => {
							setAdding(false);
							void load();
						}}
						onCancel={() => setAdding(false)}
					/>
				)}
				{loadError && (
					<p role="alert" className={styles.notice}>
						{loadError}
					</p>
				)}
				{ideas?.length === 0 && !adding && <p className={styles.notice}>No ideas yet. Add your first one.</p>}
				{ideas && ideas.length > 0 && <IdeaIndex ideas={ideas} />}
			</main>
		</>
	);
}
