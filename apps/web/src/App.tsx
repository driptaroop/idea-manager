import { useState } from "react";
import styles from "./App.module.css";
import { Dashboard } from "./Dashboard.tsx";
import { Header } from "./Header.tsx";
import { IdeaPage } from "./IdeaPage.tsx";
import { linkClick, useRoute } from "./router.ts";
import { TokenPrompt } from "./TokenPrompt.tsx";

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
			<TokenPrompt />
		</>
	);
}
