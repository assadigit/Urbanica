/**
 * Number formatting for the measuring tools, following the table in SPEC §4.
 * Thousands grouping is done by hand so the output never depends on the
 * browser's locale or ICU data.
 */

/** Round to a whole number and group the digits with commas: 8450 → "8,450". */
export function groupThousands(n: number): string {
	const rounded = Number.isFinite(n) ? Math.round(n) : 0;
	const sign = rounded < 0 ? "-" : "";
	const digits = Math.abs(rounded).toString();
	const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	return `${sign}${grouped}`;
}

/** Negative, zero, NaN and infinite inputs all read as 0. */
const positive = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);

/**
 * Distance for the result card and segment labels.
 * Under 1,000 m: whole metres ("850 m"). 1 km to under 10 km: 2 decimals
 * ("1.24 km"). 10 km and over: 1 decimal ("12.4 km"). When rounding reaches
 * the next band, the next band is used (999.7 → "1.00 km").
 */
export function formatDistance(metres: number): string {
	const m = positive(metres);
	if (m < 1000 && Math.round(m) < 1000) return `${groupThousands(m)} m`;
	const km = m / 1000;
	if (km < 10 && Number(km.toFixed(2)) < 10) return `${km.toFixed(2)} km`;
	return `${km.toFixed(1)} km`;
}

/**
 * Distance for a circle label: under 1 km in whole metres ("500 m"), from 1 km
 * in kilometres with up to two decimals and trailing zeros trimmed
 * (1000 → "1 km", 1500 → "1.5 km", 1250 → "1.25 km").
 */
export function formatCircleLabel(metres: number): string {
	const m = positive(metres);
	if (m < 1000 && Math.round(m) < 1000) return `${groupThousands(m)} m`;
	const km = Number((m / 1000).toFixed(2));
	return `${km} km`;
}

/**
 * Area for the result card. Under 10,000 m²: whole m² ("8,450 m²"). 1 ha to
 * under 1 km²: hectares with 1 decimal ("97.7 ha"). 1 km² and over: 2 decimals
 * ("12.40 km²"). Rounding that reaches the next band moves up to it
 * (9,999.7 m² → "1.0 ha", 99.96 ha → "1.00 km²").
 */
export function formatArea(squareMetres: number): string {
	const m2 = positive(squareMetres);
	if (m2 < 10000 && Math.round(m2) < 10000) {
		return `${groupThousands(m2)} m²`;
	}
	const ha = m2 / 10000;
	if (ha < 100 && Number(ha.toFixed(1)) < 100) return `${ha.toFixed(1)} ha`;
	return `${(m2 / 1000000).toFixed(2)} km²`;
}
