import { useState } from "react";
import styles from "./App.module.css";
import { Dashboard } from "./Dashboard.tsx";
import { Header } from "./Header.tsx";
import { returnFocusTo } from "./IdeaIndex.tsx";
import { IdeaPage } from "./IdeaPage.tsx";
import { lastDashboardUrl, linkClick, navigate, useRoute } from "./router.ts";
import { ShortcutsHelp } from "./ShortcutsHelp.tsx";
import { useShortcut } from "./shortcuts.ts";
import { TokenPrompt } from "./TokenPrompt.tsx";

export function App() {
	const route = useRoute();
	const [adding, setAdding] = useState(false);
	const [showShortcuts, setShowShortcuts] = useState(false);

	// From an Idea page, `n` goes to the Dashboard first (unless unsaved changes keep you there).
	useShortcut("n", () => {
		if (route.page !== "dashboard") navigate(lastDashboardUrl());
		if (window.location.pathname !== "/") return;
		returnFocusTo(null); // the form's title gets focus, not the row you came from
		setAdding(true);
	});
	useShortcut("?", () => setShowShortcuts(true));

	return (
		<>
			<Header
				onAddIdea={route.page === "dashboard" && !adding ? () => setAdding(true) : undefined}
				onShowShortcuts={() => setShowShortcuts(true)}
			/>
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
			<ShortcutsHelp open={showShortcuts} onOpenChange={setShowShortcuts} />
		</>
	);
}
