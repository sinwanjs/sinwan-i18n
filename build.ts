import { $ } from "bun";
import { rm } from "node:fs/promises";

const ROOT = import.meta.dir;
const DIST = `${ROOT}/dist`;

const EXTERNALS = ["sinwan", "sinwan/reactivity", "sinwan/component"] as const;

async function cleanDist(): Promise<void> {
  console.log("Cleaning dist/");
  await rm(DIST, { recursive: true, force: true });
}

async function emitDeclarations(): Promise<void> {
  console.log("Emitting type declarations");
  await $`bunx tsc -p tsconfig.build.json`.cwd(ROOT);
}

async function writeAgentPointers(): Promise<void> {
  console.log("Writing agent doc pointers");
  await $`bun run scripts/write-agent-pointers.ts`.cwd(ROOT);
}

async function assertOutputs(): Promise<void> {
  const main = await Bun.file(`${DIST}/index.js`).text();
  if (main.includes("pendingEffects")) {
    throw new Error("sinwan-i18n dist inlined the Sinwan runtime; signals will not share with the app");
  }
  if (!main.includes('from "sinwan/reactivity"')) {
    throw new Error("sinwan-i18n dist is missing the bare sinwan/reactivity import");
  }
  // `sinwan-i18n/format` and the chunks it shares with the main entry run on servers: no Sinwan.
  for (const file of ["format/index.js", ...(await Array.fromAsync(new Bun.Glob("chunk-*.js").scan(DIST)))]) {
    const code = await Bun.file(`${DIST}/${file}`).text();
    if (/from\s*["']sinwan/.test(code)) throw new Error(`sinwan-i18n/format must not depend on Sinwan (${file})`);
  }
}

async function buildBundle(): Promise<void> {
  console.log("Bundling with Bun.build");
  const result = await Bun.build({
    entrypoints: [`${ROOT}/src/index.ts`, `${ROOT}/src/format/index.ts`],
    outdir: DIST,
    root: `${ROOT}/src`,
    target: "browser",
    splitting: true,
    sourcemap: "linked",
    external: [...EXTERNALS],
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("Bun.build failed");
  }
  await assertOutputs();
}

async function main(): Promise<void> {
  await cleanDist();
  await emitDeclarations();
  await writeAgentPointers();
  await buildBundle();
  console.log("Build complete -> dist/");
}

main().catch((err) => {
  console.error("Build failed:", err);
  process.exit(1);
});
