import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { syncBrandTeal } from "../design/brand";
import { LogoMark } from "../design/LogoMark";
import "../design/tokens.css";
import "../design/ui.css";
import { useSelection } from "../core/store";
import { t } from "../i18n";
import { BottomSheet } from "./BottomSheet";
import { MapLegend } from "./MapLegend";
import { PreviewPanel } from "./PreviewPanel";
import { SearchBox } from "./SearchBox";
import { useScopeData } from "./scope";
import { loadSuburbIndex, type SuburbMeta } from "./suburbs";

/**
 * The map screen chrome (Agent D): logo and search on top, floating left
 * preview panel on desktop, bottom sheet on phone, Escape clears. The
 * scope data behind the legend, the council index and the key-centres
 * list loads once per page, off the opening's critical path (scope.ts).
 * The map legend itself floats at the map's bottom-right (MapLegend) and
 * is rendered here once — never inside the panel or the sheet.
 */
export default function Home() {
	const [suburbs, setSuburbs] = useState<SuburbMeta[]>([]);
	const [sheetExpanded, setSheetExpanded] = useState(false);
	const selectedId = useSelection((s) => s.selectedId);
	const scope = useScopeData();

	useEffect(() => {
		let live = true;
		loadSuburbIndex().then((list) => {
			if (live) setSuburbs(list);
		});
		return () => {
			live = false;
		};
	}, []);

	/* Brand teal: the map theme's accentTeal over the tokens.css literal,
	   once that token exists (design/brand.ts). */
	useEffect(() => {
		syncBrandTeal(document.documentElement);
	}, []);

	/* SPEC: Escape clears. */
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") useSelection.getState().select(null);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	/* Collapse the sheet once nothing is selected, and when a different
	   suburb is picked (search, keyboard, deep link, map tap): the map may
	   fly to the new suburb, and the collapsed peek — not the expanded
	   body — is what keeps the bottom 120 px clear for it (PLAN 4.2).
	   Re-picking the same suburb changes nothing, so the sheet stays. */
	const previousId = useRef(selectedId);
	useEffect(() => {
		if (selectedId !== previousId.current) setSheetExpanded(false);
		previousId.current = selectedId;
	}, [selectedId]);

	return (
		<div data-testid="home">
			<header className="u-header">
				<a className="u-skip" href="#u-search">
					{t("a11y.skipToSearch")}
				</a>
				<Link className="u-logo" to="/">
					<LogoMark />
					{t("app.name")}
				</Link>
				<SearchBox suburbs={suburbs} inputId="u-search" />
			</header>
			<PreviewPanel suburbs={suburbs} scope={scope} />
			<BottomSheet suburbs={suburbs} scope={scope} expanded={sheetExpanded} onToggle={setSheetExpanded} />
			<MapLegend scope={scope} />
		</div>
	);
}
