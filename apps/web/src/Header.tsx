import { Check, Menu } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import styles from "./Header.module.css";
import menu from "./Menu.module.css";
import { linkClick } from "./router.ts";
import { SearchBox } from "./SearchBox.tsx";
import { getTheme, setTheme, THEMES, type Theme } from "./theme.ts";
import { forgetToken, getToken } from "./token.ts";

const THEME_LABELS: Record<Theme, string> = { system: "Match system", light: "Light", dark: "Dark" };

type Props = { onAddIdea?: () => void };

export function Header({ onAddIdea }: Props) {
	const [theme, setThemeState] = useState<Theme>(getTheme);
	const [hasToken, setHasToken] = useState(false);

	return (
		<header className={styles.header}>
			<a href="/" className={styles.name} onClick={linkClick("/")}>
				Idea Manager
			</a>
			<SearchBox />
			<div className={styles.actions}>
				{onAddIdea && (
					<button type="button" className="button" data-variant="primary" onClick={onAddIdea}>
						Add idea
					</button>
				)}
				<DropdownMenu.Root onOpenChange={(open) => open && setHasToken(getToken() !== null)}>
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
		</header>
	);
}
