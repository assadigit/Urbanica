import { lazy, Suspense } from "react";
import type { SuburbMediaProps } from "./SuburbMediaBlock";

/**
 * Quick facts and photo for one suburb, as D's files import it: one line
 * each, `<SuburbMedia suburbId={meta.suburbId} compact={compact} />` in
 * SuburbPreview and `<SuburbMedia suburbId={suburbId} page />` on the
 * suburb page.
 *
 * This wrapper is all the critical bundle carries of the feature. The
 * implementation, its data loading and media.css are one lazy chunk that
 * loads only when a suburb preview or page first shows media — never when a
 * page opens. It renders nothing while the chunk arrives.
 */
const Block = lazy(() => import("./SuburbMediaBlock"));

export function SuburbMedia({
	suburbId,
	compact = false,
	page = false,
}: SuburbMediaProps) {
	return (
		<Suspense fallback={null}>
			<Block suburbId={suburbId} compact={compact} page={page} />
		</Suspense>
	);
}
