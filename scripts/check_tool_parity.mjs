#!/usr/bin/env node
/**
 * Every toolkit must expose the same tool names.
 *
 * codex shipped 16 tools while the others shipped 17 for exactly as long as
 * nothing compared them: it has no SDK calls, so neither tsc nor the SDK
 * contract check can see a missing tool. Only cross-package comparison can.
 *
 * node/langchain is deliberately excluded. It is a focused email-only surface
 * (4 tools), not the unified surface these three share, so comparing it here
 * would report a difference that is the whole point of that package.
 */
import { readFileSync } from "node:fs";

const sources = {
	codex: ["codex/src/index.ts", /name: "(\w+)",\n\t\t\tdescription/g],
	opencode: ["opencode/src/index.ts", /\n\t\t\t(\w+): tool\(\{/g],
	"vercel-ai": ["node/vercel-ai/src/tools.ts", /\n\t\t(\w+): tool\(\{/g],
};

const found = {};
for (const [pkg, [file, pattern]] of Object.entries(sources)) {
	const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
	found[pkg] = [...text.matchAll(pattern)].map((m) => m[1]).sort();
}

const [reference, ...others] = Object.keys(found);
let failed = false;
for (const pkg of others) {
	const missing = found[reference].filter((n) => !found[pkg].includes(n));
	const extra = found[pkg].filter((n) => !found[reference].includes(n));
	if (missing.length || extra.length) {
		failed = true;
		console.error(`FAIL ${pkg} vs ${reference}: missing=${missing} extra=${extra}`);
	}
}
for (const [pkg, names] of Object.entries(found)) {
	console.log(`${failed ? "     " : "ok   "}${pkg.padEnd(12)} ${names.length} tools`);
}
process.exit(failed ? 1 : 0);
