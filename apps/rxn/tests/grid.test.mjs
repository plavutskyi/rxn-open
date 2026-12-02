import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { sourceFiles, specifiersOf } from "./guard.mjs";

/**
 * The live grid comes with its own build flag only: the ticket reaches its panel through one condition written
 * out in place — `RXN_GRID` on, as `next.config.ts` writes it (`buildEnv`) — so a build without it, rxn.gg's among them,
 * carries none of the live grid's code; practice's grid needs no flag and no trading code.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const rel = (file) => relative(ROOT, file).split(sep).join("/");

function target(file, spec) {
  if (spec.startsWith("@/")) return rel(resolve(ROOT, spec.slice(2))).replace(/\.tsx?$/, "");
  if (spec.startsWith(".")) return rel(resolve(dirname(join(ROOT, file)), spec)).replace(/\.tsx?$/, "");
  return null;
}

test("the ticket's one way to the live grid is RXN_GRID on, written out as a constant, and a chunk loaded only behind it", () => {
  const ticket = read("components/trading/Ticket.tsx");
  assert.match(ticket, /^const LiveGrid = process\.env\.NEXT_PUBLIC_RXN_GRID === 'on' \? dynamic\(\(\) => import\('\.\/LiveGrid'\)\.then\(\(m\) => m\.LiveGrid\), \{ ssr: false \}\) : null;$/m);
  const reach = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    for (const spec of specifiersOf(readFileSync(path, "utf8"))) {
      const to = target(file, spec);
      if (to === "components/trading/LiveGrid" || to === "lib/trading/algo/grid-store") reach.push(`${file} → ${spec}`);
    }
  }
  /* Only the live panel reaches the live store — and the store's own test, and the plan's (a grid's start hears the
     person's rules); the panel is reached by the ticket's dynamic
     import alone. The Bots page's grid parts are one more module behind the same flag, written out the same. */
  assert.match(read("components/trading/BotsLive.tsx"), /^const GridCards = process\.env\.NEXT_PUBLIC_RXN_GRID === 'on' \? dynamic\(\(\) => import\('\.\/BotsGrid'\)\.then\(\(m\) => m\.GridCards\), \{ ssr: false \}\) : null;$/m);
  assert.match(read("components/trading/BotsLive.tsx"), /^const GridStart = process\.env\.NEXT_PUBLIC_RXN_GRID === 'on' \? dynamic\(\(\) => import\('\.\/BotsGrid'\)\.then\(\(m\) => m\.GridStart\), \{ ssr: false \}\) : null;$/m);
  assert.doesNotMatch(read("components/trading/BotsLive.tsx"), /grid-store|from '\.\/LiveGrid'|from '\.\/BotsGrid'/, "the Bots page reaches the grid through its flagged chunk alone");
  /* The new grid's start window is that chunk's too: `BotsGrid` hands it out, `BotsLive` loads it behind the flag. */
  assert.match(read("components/trading/BotsLive.tsx"), /^const GridLiveStart = process\.env\.NEXT_PUBLIC_RXN_GRID === 'on' \? dynamic\(\(\) => import\('\.\/BotsGrid'\)\.then\(\(m\) => m\.GridLiveStart\), \{ ssr: false \}\) : null;$/m);
  assert.match(read("components/trading/BotsGrid.tsx"), /^export \{ GridLiveStart \} from '\.\/GridLiveStart';$/m);
  assert.deepEqual(reach.sort(), ["components/trading/BotsGrid.tsx → ./LiveGrid", "components/trading/BotsGrid.tsx → @/lib/trading/algo/grid-store", "components/trading/GridLiveStart.tsx → @/lib/trading/algo/grid-store", "components/trading/LiveGrid.tsx → @/lib/trading/algo/grid-store", "components/trading/Ticket.tsx → ./LiveGrid", "lib/plan/gate.test.mjs → ../trading/algo/grid-store.ts", "lib/trading/algo/grid-store.test.mjs → ./grid-store.ts"]);
});

test("practice's grid reaches no live grid code: its runner and panel stand on the pure grid and practice alone", () => {
  for (const file of ["lib/practice/grid.ts", "lib/practice/grid-store.ts", "components/practice/PracticeGrid.tsx", "components/grid/GridPanel.tsx", "components/grid/form.ts", "components/grid/picture.ts"]) {
    for (const spec of specifiersOf(read(file))) {
      const to = target(file, spec);
      if (!to || !to.startsWith("lib/trading/")) continue;
      assert.equal(to, "lib/trading/algo/grid", `${file} → ${spec}`);
    }
  }
});

test("the grid stops for want of margin only once the margin may decide: stopping cancels every order and leaves the position", () => {
  const store = read("lib/trading/algo/grid-store.ts");
  const stop = store.indexOf("gridStopReason({");
  const ask = store.indexOf("if (stop === 'MARGIN' && !(await useTrading.getState().marginSure())) return;");
  const finish = store.indexOf("if (stop) return finish(coin, stop);");
  assert.ok(stop > 0 && stop < ask && ask < finish, "the mode is asked between the reading and the stop");
});
