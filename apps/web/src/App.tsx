import type { Idea } from "@idea-manager/shared";
import { useCallback, useEffect, useState } from "react";
import styles from "./App.module.css";
import { api } from "./api.ts";
import { Header } from "./Header.tsx";
import { IdeaForm } from "./IdeaForm.tsx";
import { IdeaIndex } from "./IdeaIndex.tsx";
import { IdeaPage } from "./IdeaPage.tsx";
import { linkClick, useRoute } from "./router.ts";

export function App() {
	const route = useRoute();
	const [adding, setAdding] = useState(false);

	return (
		<>
			<Header onAddIdea={route.page === "dashboard" && !adding ? () => setAdding(true) : undefined} />
			<main className={styles.main}>
				{route.page === "dashboard" && <Dashboard adding={adding} setAdding={setAdding} />}
				{route.page === "idea" && <IdeaPage key={route.id} id={route.id} />}
				{route.page === "not-found" && (
					<p className={styles.notice}>
						There's nothing at this address.{" "}
						<a href="/" onClick={linkClick("/")}>
							Go to all ideas
						</a>
					</p>
				)}
			</main>
		</>
	);
}

function Dashboard({ adding, setAdding }: { adding: boolean; setAdding: (adding: boolean) => void }) {
	const [ideas, setIdeas] = useState<Idea[] | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);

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
			<h1 className="visually-hidden">All ideas</h1>
			{adding && (
				<IdeaForm
					mode="create"
					onSaved={() => {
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
		</>
	);
}
