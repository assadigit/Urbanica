import { useId, useState } from "react";
import { Chevron } from "../design/Chevron";
import { PinIcon } from "../design/Pin";
import { Skyline } from "../design/Skyline";
import { Swatch } from "../design/Swatch";
import { t } from "../i18n";
import { theme } from "../map/theme";
import { centralCityAnchor, hasExistingCentre, hasFutureCentre, type ScopeData } from "./scope";

/** The phone breakpoint, as everywhere in the shell (the sheet's, 768 px). */
const phoneWidth = (): boolean =>
	typeof window !== "undefined" &&
	window.matchMedia("(max-width: 768px)").matches;

/**
 * The floating map legend (docs/MAP-INTERACTION-AND-LEGEND-SPEC.md §5):
 * the map key that used to sit at the top of the scope card, now a compact
 * card anchored to the map's bottom-right — inside the map shell's chrome
 * (the shell fills the viewport, so a fixed card is anchored to the map),
 * left of the zoom column on desktop, a collapsed trigger above the bottom
 * sheet on phones. Rendered once by the shell (Home); the scope card keeps
 * the councils, key-centres and methodology lists.
 *
 * Every entry, condition and qualification of the old legend is kept
 * verbatim: the coverage count only while the council index holds exactly
 * the 31 metropolitan councils, the central-city entry named from the data
 * and marked official or indicative, the locality-anchor fallback while no
 * central-city outline exists, and the two centre markers only when the
 * data holds a centre of that status. Entries whose data is absent are
 * omitted — the legend never describes a layer the map is not drawing.
 */
export function MapLegend({ scope }: { scope: ScopeData }) {
	// open where it fits (desktop); a compact trigger on phones
	const [open, setOpen] = useState(() => !phoneWidth());
	const bodyId = useId();
	const future = hasFutureCentre(scope.centres);
	/* No central-city geometry → fall back to the central-city centre as an
	   anchor point, with the same accent the outline would use. */
	const anchor = scope.centralCity.length === 0 ? centralCityAnchor(scope.centres) : undefined;

	return (
		<section className="u-legend-card" data-testid="map-legend" data-open={open}>
			{/* The decorative strip and the count pill share one short band, as
			    the scope card's header did; phones drop the strip for space. */}
			<div className="u-skyband">
				<Skyline />
				{scope.covered && (
					<span className="u-pill" data-testid="scope-pill">
						<PinIcon />
						{t("scope.pillCount", { count: scope.councils.length })}
					</span>
				)}
			</div>
			<button
				type="button"
				className="u-disclosure-toggle u-legend-toggle"
				aria-expanded={open}
				aria-controls={bodyId}
				onClick={() => setOpen(!open)}
			>
				<span className="u-eyebrow">{t("scope.legendLabel")}</span>
				<Chevron className="u-chevron" />
			</button>
			{/* role="list" is deliberate: the global `ul { list-style: none }`
			    makes Safari/VoiceOver drop list semantics without it. */}
			<ul
				id={bodyId}
				className="u-legend"
				hidden={!open}
				// biome-ignore lint/a11y/noRedundantRoles: required for VoiceOver once list-style is none
				role="list"
				aria-label={t("scope.legendLabel")}
			>
				<li className="u-legend-row" data-entry="active">
					<Swatch kind="perimeter" color={theme.perimeter} />
					<span>
						{scope.covered
							? t("scope.active", { count: scope.councils.length })
							: t("scope.activeUncounted")}
					</span>
				</li>
				<li className="u-legend-row" data-entry="regional">
					<Swatch kind="regional" color={theme.regionalLand} second={theme.regionalOutline} />
					<span>{t("scope.regional")}</span>
				</li>
				{scope.centralCity.map((entry) => (
					<li className="u-legend-row" key={entry.name} data-entry="central-city" data-geometry-status={entry.geometryStatus}>
						<Swatch kind="central-city" color={theme.centralCity} second={theme.centralCityFill} />
						<span>
							{t("scope.centralCity", { name: entry.name })}
							<span className="u-legend-sub">
								{entry.geometryStatus === "official_source" ? t("scope.geometryOfficial") : t("scope.geometryIndicative")}
							</span>
						</span>
					</li>
				))}
				{anchor !== undefined && (
					<li className="u-legend-row" data-entry="central-city" data-geometry-status="anchor">
						<Swatch kind="centre" color={theme.centralCity} />
						<span>{t("scope.centralCityAnchor", { name: anchor.name })}</span>
					</li>
				)}
				{hasExistingCentre(scope.centres) && (
					<li className="u-legend-row" data-entry="centre">
						<Swatch kind="centre" color={theme.centreDot} />
						<span>{t("scope.centre")}</span>
					</li>
				)}
				{future && (
					<li className="u-legend-row" data-entry="centre-future">
						<Swatch kind="centre-future" color={theme.centreFuture} />
						<span>{t("scope.centreFuture")}</span>
					</li>
				)}
			</ul>
		</section>
	);
}
