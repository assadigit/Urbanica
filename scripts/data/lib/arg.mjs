// Command-line argument kernel (A5, refactor/a5-pipeline-kernel).
//
// The recon counted five `arg()` copies (inventory §4) in two dialects:
// `--flag value` (build-detail-tiles, build-shopping-sprite — flag passed
// with its dashes; build-media candidates/sheets — flag passed without) and
// `--flag=value` (audit-legacy-coverage). One helper that reads both: pass
// the complete flag token WITH its dashes. `argv` is passed explicitly
// (`process.argv.slice(2)` stays in the caller) so the helper is pure and
// testable.
//
// Bug-compatible on purpose with the `--flag value` copies it replaces: a
// flag in the last position returns `undefined` (not the fallback), and a
// following flag is consumed as the value — today's helpers behave the same
// way, and a kernel that "fixed" this would change what a mistyped command
// does. The space form wins when both are present.
/**
 * Read `--flag value` or `--flag=value` from an argv array (flag with its
 * leading dashes); `fallback` only when the flag is absent.
 */
export function arg(argv, flag, fallback = null) {
	const i = argv.indexOf(flag);
	if (i !== -1) return argv[i + 1];
	const hit = argv.find((a) => a.startsWith(`${flag}=`));
	return hit ? hit.slice(flag.length + 1) : fallback;
}
