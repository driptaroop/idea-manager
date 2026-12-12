import { Check, Download, Keyboard, Menu } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useEffect, useState } from "react";
import { api } from "./api.ts";
import styles from "./Header.module.css";
import menu from "./Menu.module.css";
import { linkClick } from "./router.ts";
import { SearchBox } from "./SearchBox.tsx";
import { getTheme, setTheme, THEMES, type Theme } from "./theme.ts";
import { forgetToken, getToken } from "./token.ts";

const THEME_LABELS: Record<Theme, string> = { system: "Match system", light: "Light", dark: "Dark" };

type Props = { onAddIdea?: () => void; onShowShortcuts: () => void };

export function Header({ onAddIdea, onShowShortcuts }: Props) {
	const [theme, setThemeState] = useState<Theme>(getTheme);
	const [hasToken, setHasToken] = useState(false);
	const [exportNote, setExportNote] = useState<{ text: string; failed?: boolean } | null>(null);

	// A finished export's note goes after a while; a failure stays until the next try.
	useEffect(() => {
		if (!exportNote || exportNote.failed || exportNote.text.startsWith("Preparing")) return;
		const timer = setTimeout(() => setExportNote(null), 8000);
		return () => clearTimeout(timer);
	}, [exportNote]);

	async function exportData() {
		setExportNote({ text: "Preparing export…" });
		try {
			const { blob, name } = await api.downloadBackup();
			const url = URL.createObjectURL(blob);
			const link = Object.assign(document.createElement("a"), { href: url, download: name });
			link.click();
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
			setExportNote({ text: `Exported ${name}.` });
		} catch (err) {
			setExportNote({
				text: `Couldn't export: ${err instanceof Error ? err.message : "the server refused"}`,
				failed: true,
			});
		}
	}

	return (
		<header className={styles.header}>
			<a href="/" className={styles.name} onClick={linkClick("/")}>
				Idea Manager
			</a>
			<SearchBox />
			<div className={styles.actions}>
				{onAddIdea && (
					<button type="button" className="button" data-variant="primary" onClick={onAddIdea} aria-keyshortcuts="n">
						Add idea
					</button>
				)}
				<DropdownMenu.Root modal={false} onOpenChange={(open) => open && setHasToken(getToken() !== null)}>
					<DropdownMenu.Trigger className={`button ${styles.menuButton}`} aria-label="Menu">
						<Menu aria-hidden size={20} />
					</DropdownMenu.Trigger>
					<DropdownMenu.Portal>
						<DropdownMenu.Content className={menu.menu} align="end" sideOffset={6}>
							<DropdownMenu.Label className={menu.label}>Theme</DropdownMenu.Label>
							<DropdownMenu.RadioGroup
								value={theme}
								onValueChange={(value) => {
									setTheme(value as Theme);
									setThemeState(value as Theme);
								}}
							>
								{THEMES.map((t) => (
									<DropdownMenu.RadioItem key={t} value={t} className={menu.item}>
										<span className={menu.indicator}>
											<DropdownMenu.ItemIndicator>
												<Check aria-hidden size={16} />
											</DropdownMenu.ItemIndicator>
										</span>
										{THEME_LABELS[t]}
									</DropdownMenu.RadioItem>
								))}
							</DropdownMenu.RadioGroup>
							<DropdownMenu.Separator className={menu.separator} />
							<DropdownMenu.Item className={menu.item} onSelect={onShowShortcuts} aria-keyshortcuts="?">
								<span className={menu.indicator}>
									<Keyboard aria-hidden size={16} />
								</span>
								Keyboard shortcuts
								<kbd className={menu.aside}>?</kbd>
							</DropdownMenu.Item>
							<DropdownMenu.Item className={menu.item} onSelect={() => void exportData()}>
								<span className={menu.indicator}>
									<Download aria-hidden size={16} />
								</span>
								Export data
								<span className={menu.aside}>.sqlite</span>
							</DropdownMenu.Item>
							{hasToken && (
								<>
									<DropdownMenu.Separator className={menu.separator} />
									<DropdownMenu.Item
										className={menu.item}
										onSelect={() => {
											forgetToken();
											// Start over without it, so the server asks again.
											window.location.reload();
										}}
									>
										<span className={menu.indicator} />
										Forget API token
									</DropdownMenu.Item>
								</>
							)}
						</DropdownMenu.Content>
					</DropdownMenu.Portal>
				</DropdownMenu.Root>
			</div>
			<p role="status" className={styles.note} data-failed={exportNote?.failed || undefined}>
				{exportNote?.text}
			</p>
		</header>
	);
}
