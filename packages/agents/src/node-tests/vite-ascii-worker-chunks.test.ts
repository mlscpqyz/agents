import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { build } from "vite";
import agents from "../vite";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "agents-vite-ascii-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

// U+2192, U+2026, U+2014. Any one of them makes V8 keep the whole
// module source as a two-byte string on the isolate heap.
const SOURCE = `// \u2014 a comment that ships to the Worker
const label = "\u2192 shipped \u2026 ok";
export default label;
`;

const NON_LATIN1 = /[\u0100-\uffff]/;

async function bundle(source: string, ssr: boolean): Promise<string> {
  const entry = join(dir, "entry.js");
  await writeFile(entry, source);
  const result = await build({
    root: dir,
    configFile: false,
    logLevel: "silent",
    plugins: [agents()],
    build: {
      write: false,
      ...(ssr
        ? { ssr: entry }
        : { lib: { entry, formats: ["es"], fileName: "entry" } })
    }
  });
  const outputs = Array.isArray(result) ? result : [result];
  const chunk = outputs
    .flatMap((output) => ("output" in output ? output.output : []))
    .find((file) => file.type === "chunk");
  if (chunk?.type !== "chunk") throw new Error("no chunk in build");
  return chunk.code;
}

describe("agents vite plugin worker chunks", () => {
  it("escapes characters above U+00FF in the worker build", async () => {
    const code = await bundle(SOURCE, true);

    expect(NON_LATIN1.test(code)).toBe(false);
    expect(code).toContain('"\\u2192 shipped \\u2026 ok"');
  });

  it("leaves the browser build alone", async () => {
    const code = await bundle(SOURCE, false);

    expect(code).toContain("\u2192 shipped \u2026 ok");
  });
});
