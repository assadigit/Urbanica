import { Link } from "react-router";
import { TILES, type SuburbContent } from "../core/contracts";
import { Icon } from "../design/icons/Icon";
import { Tile } from "../design/Tile";
import { t, tileLabels } from "../i18n";
import { SuburbMedia } from "../media/SuburbMedia";
import { fieldText } from "./fields";
import { rentView, useRent } from "./rent";
import { LandUseCharacter } from "./LandUseCharacter";
import { SocioEconomicProfile } from "./SocioEconomicProfile";
import { Walkability } from "./Walkability";
import { FULL_PAGE_IDS, type SuburbMeta } from "./suburbs";

/** Guide line and six tiles for one suburb; used by panel and bottom sheet. */
export function SuburbPreview({
	meta,
	content,
	onClose,
	compact = false,
}: {
	meta: SuburbMeta;
	content: SuburbContent;
	/** Shown only when the suburb is locked (selected), not while hovered. */
	onClose?: () => void;
	/** Tighter rhythm for the panel on short desktop windows. */
	compact?: boolean;
}) {
	const guide = fieldText(content.guideLine);
	/* Official rent figure (PLAN 4.1): when the report lists this suburb
	   it replaces the hand-written affordability value. Calling useRent
	   here means the file loads when a tile is first shown, never at
	   startup. Previews show the "Year to …" line under the value; the
	   full page shows the source and date. */
	const rent = useRent();
	const officialRent = rentView(rent, meta.suburbId);
	return (
		<div className={compact ? "u-preview u-preview-compact" : "u-preview"}>
			<div className="u-preview-top">
				{meta.inner && <span className="u-chip">{t("preview.inner")}</span>}
				{onClose !== undefined && (
					<button type="button" className="u-iconbtn" aria-label={t("preview.close")} onClick={onClose}>
						<Icon name="close" size="lg" />
					</button>
				)}
			</div>
			<h2 className="u-display">{meta.name}</h2>
			<SuburbMedia suburbId={meta.suburbId} compact={compact} />
			<p className={guide.faint ? "u-lede u-faint" : "u-lede"}>
				{guide.text}
				{content.guideLine.status === "draft" && <>{" "}<span className="u-chip">{t("content.draftNote")}</span></>}
			</p>
			<SocioEconomicProfile suburbId={meta.suburbId} />
			<LandUseCharacter suburbId={meta.suburbId} />
			<Walkability suburbId={meta.suburbId} />
			<div className="u-tile-grid">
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
										{officialRent.yearLine}
										{officialRent.indexLine !== undefined && (
											<span className="u-tile-meta-row">{officialRent.indexLine}</span>
										)}
									</>
								}
							/>
						);
					}
					const value = fieldText(content.tiles[tile]);
					return (
						<Tile
							key={tile}
							label={tileLabels[tile]}
							icon={tile}
							value={value.text}
							faint={value.faint}
							badge={content.tiles[tile].status === "draft" ? t("content.draftNote") : undefined}
						/>
					);
				})}
			</div>
			{FULL_PAGE_IDS.has(meta.suburbId) && (
				<Link className="u-btn u-btn-primary u-preview-more" to={`/suburbs/${meta.suburbId}`}>
					{t("preview.readMore")}
				</Link>
			)}
		</div>
	);
}
