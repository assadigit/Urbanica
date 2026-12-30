import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
export default defineConfig({
	plugins: [react(), tailwind()],
	test: {
		// the orchestrator checkout hosts the lanes' git worktrees under
		// worktrees/ — never scan them (each lane runs its own suite inside
		// its own worktree, where this directory does not exist)
		exclude: [...configDefaults.exclude, "worktrees/**"],
	},
});
