import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { suburbContent } from "../src/core/contracts";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

describe("shared fixtures", () => {
  it("fixtures/carlton.json matches the suburb content contract", () => {
    const carlton = JSON.parse(read("../fixtures/carlton.json"));
    const parsed = suburbContent.safeParse(carlton);
    if (!parsed.success) console.error(parsed.error.issues);
    expect(parsed.success).toBe(true);
  });
});
