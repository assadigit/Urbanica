import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import "../design/tokens.css";
import "../design/ui.css";
import { TILES, type SuburbContent } from "../core/contracts";
import { useSelection } from "../core/store";
import { Icon } from "../design/icons/Icon";
import { LogoMark } from "../design/LogoMark";
import { Tile } from "../design/Tile";
import { t, tileLabels } from "../i18n";
import { SuburbMedia } from "../media/SuburbMedia";
import { Credits } from "./Credits";
import { formatDate, loadContent, placeholderContent, sourceHost } from "./content";
import { fieldText } from "./fields";
import { rentView, useRent } from "./rent";
import { LandUseCharacter } from "./LandUseCharacter";
import { SocioEconomicProfile } from "./SocioEconomicProfile";
import { Walkability } from "./Walkability";
import { FULL_PAGE_IDS, loadSuburbIndex, type SuburbMeta } from "./suburbs";

/**
 * The full guide page — the CBD and Carlton only (SPEC). Every other
 * suburb redirects home with it selected, so the preview panel shows it.
 */
export default function SuburbPage() {
	const { suburbId = "" } = useParams();
	const navigate = useNavigate();
	const select = useSelection((s) => s.select);
	const fullPage = FULL_PAGE_IDS.has(suburbId);
	const [suburbs, setSuburbs] = useState<SuburbMeta[] | null>(null);
	const [content, setContent] = useState<SuburbContent | null>(null);
	/* Official rent figure (PLAN 4.1) — loaded when the tiles show, never
	   at startup; the full page shows the source and date like other tiles. */
	const rent = useRent();
	const officialRent = rentView(rent, suburbId);

	useEffect(() => {
		let live = true;
		loadSuburbIndex().then((list) => {
			if (live) setSuburbs(list);
		});
		return () => {
			live = false;
		};
	}, []);

	/* Full pages exist only for the CBD and Carlton. */
	useEffect(() => {
		if (suburbs === null || fullPage) return;
		if (suburbs.some((s) => s.suburbId === suburbId)) select(suburbId);
		navigate("/", { replace: true });
	}, [suburbs, fullPage, suburbId, navigate, select]);

	useEffect(() => {
		if (!fullPage) return;
		setContent(null);
		let live = true;
		loadContent(suburbId).then((loaded) => {
			if (live) setContent(loaded);
		});
		return () => {
			live = false;
		};
	}, [suburbId, fullPage]);

	if (!fullPage || suburbs === null) {
		return (
			<main className="u-page" data-testid="suburb-page">
				<div className="u-page-inner u-loading">{t("page.loading")}</div>
			</main>
		);
	}

	const meta = suburbs.find((s) => s.suburbId === suburbId);
	const view = content ?? placeholderContent(suburbId);
	const guide = fieldText(view.guideLine);
	const back = () => select(suburbId);

	return (
		<main className="u-page" data-testid="suburb-page">
			<div className="u-page-inner">
				<div className="u-page-top">
					<Link to="/" className="u-back" onClick={back}>
						<Icon name="back" size="sm" />
						{t("page.back")}
					</Link>
					<Link to="/" className="u-logo">
						<LogoMark />
						{t("app.name")}
					</Link>
				</div>
				<h1 className="u-page-title">{meta?.name ?? suburbId}</h1>
				<SuburbMedia suburbId={suburbId} page />
				<p className={guide.faint ? "u-lede u-faint" : "u-lede"}>
					{guide.text}
					{view.guideLine.status === "draft" && (
						<>
							{" "}
							<span className="u-chip">{t("content.draftNote")}</span>
						</>
					)}
				</p>
				<SocioEconomicProfile suburbId={suburbId} />
				<LandUseCharacter suburbId={suburbId} />
				<Walkability suburbId={suburbId} />
				<div className="u-tile-grid u-tile-grid-wide">
					{TILES.map((tile) => {
						if (tile === "affordability" && officialRent !== null) {
							return (
								<Tile
									key={tile}
									label={tileLabels[tile]}
									icon={tile}
									value={officialRent.value}
									badge={officialRent.badge}
									meta={
										<>
											<span>
												{t("content.sourceLabel")}:{" "}
												<a href={officialRent.source} rel="noreferrer" target="_blank">
													{officialRent.host}
												</a>
												, {officialRent.dateLine}
											</span>
											{officialRent.indexLine !== undefined && (
												<span className="u-tile-meta-row">{officialRent.indexLine}</span>
											)}
										</>
									}
								/>
							);
						}
						const field = view.tiles[tile];
						const value = fieldText(field);
						return (
							<Tile
								key={tile}
								label={tileLabels[tile]}
								icon={tile}
								value={value.text}
								faint={value.faint}
								badge={field.status === "draft" ? t("content.draftNote") : undefined}
								meta={
									field.status !== "placeholder" ? (
										<span>
											{t("content.sourceLabel")}:{" "}
											<a href={field.source} rel="noreferrer" target="_blank">
												{sourceHost(field.source)}
											</a>
											, {formatDate(field.date)}
										</span>
									) : undefined
								}
							/>
						);
					})}
				</div>
				<Credits titled />
			</div>
		</main>
	);
}
