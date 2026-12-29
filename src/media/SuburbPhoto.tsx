import type { SuburbPhoto as SuburbPhotoEntry } from "./schema";
import { mt } from "./strings";

/** The variants that show a photo (the compact one has room for none). */
export type PhotoVariant = "thumb" | "banner" | "page";

/**
 * The suburb's freely licensed photo in three sizes: a 52 px rounded
 * thumbnail for the desktop panel, a 2.2 / 1 banner for the phone sheet
 * (lazy) and the same box for the full page (eager — it is the page's main
 * image). `width`/`height` from the file reserve the box before load; the
 * alt text is the file's description; the srcSet offers the two shipped
 * sizes. Credit lives in the line under it (SuburbMedia).
 */
export function SuburbPhoto({
	photo,
	variant,
}: {
	photo: SuburbPhotoEntry;
	variant: PhotoVariant;
}) {
	if (variant === "thumb") {
		return (
			<img
				className="u-media-thumb"
				src={photo.variants["480"]}
				alt={photo.description}
				width={photo.width}
				height={photo.height}
				decoding="async"
				loading="lazy"
			/>
		);
	}
	const page = variant === "page";
	/* The contract keys are historical: Wikimedia renders only certain
	   widths (480 px URLs return HTTP 400), so build-photos.mjs keeps the
	   keys but ships files of other sizes — 500 and 960 px since 29 December
	   2026 (session 1 shipped tiers 1–2 at 1280 px), and an original narrower
	   than the requested width at its own width. The srcSet descriptors must
	   state the real widths or the browser picks the wrong candidate, so they
	   come from `variantWidths`; absent means 500 and 960. */
	const [small, large] = [photo.variants["480"], photo.variants["1280"]];
	const [smallWidth, largeWidth] = [
		photo.variantWidths?.["480"] ?? 500,
		photo.variantWidths?.["1280"] ?? 960,
	];
	return (
		<img
			className="u-media-image"
			src={large}
			srcSet={`${small} ${smallWidth}w, ${large} ${largeWidth}w`}
			sizes={
				page
					? "(max-width: 900px) 100vw, 740px"
					: "(max-width: 768px) 100vw, 350px"
			}
			alt={photo.description}
			width={photo.width}
			height={photo.height}
			decoding="async"
			loading={page ? "eager" : "lazy"}
		/>
	);
}

/** The calm band a full page shows when the suburb has no usable free photo. */
export function PhotoPlaceholder() {
	return (
		<div className="u-media-band" data-testid="photo-placeholder">
			<p className="u-media-band-text">{mt("photo.placeholder")}</p>
		</div>
	);
}
