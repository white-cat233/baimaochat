#!/usr/bin/env node
/**
 * check-world-isolation.mjs —— 证明「加角色」不会串到别的世界
 *
 * 直接测 src/world.ts 里的纯函数 appendCharacter：
 *   1. 加到 A 世界，B 世界必须原样不动
 *   2. 重名不重复添加
 *   3. 空名字不添加
 *   4. 新卡片的设定写进去了
 *
 * 用法：node scripts/check-world-isolation.mjs
 */

import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "node_modules/.cache/world-check.mjs");

await esbuild.build({
  entryPoints: [path.join(ROOT, "src/world.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  outfile: OUT,
  logLevel: "silent",
});

const { appendCharacter } = await import(`file://${OUT.replace(/\\/g, "/")}`);

const mkWorld = (id, name, characters) => ({
  id,
  name,
  note: "",
  persona: { name: "我", identity: "", appearance: "" },
  worldbook: { name: "", scanDepth: 4, budgetRatio: 0.35, recursive: false, entries: [] },
  cards: characters.map((n) => ({
    spec: "chara_card_v2",
    specVersion: "2.0",
    data: { name: n, description: `${n}的设定` },
  })),
  chapters: [],
  facts: [],
  createdAt: "",
  updatedAt: "",
});

const A = mkWorld("w-a", "雾港", ["沈砚", "林昭"]);
const B = mkWorld("w-b", "夏夜", ["江迟"]);

const A2 = appendCharacter(A, "巡夜人", "每晚在楼道里巡查的老头");

const checks = [
  ["A 世界多了一个人", A2.cards.length === 3],
  ["新角色在 A 里", A2.cards.some((c) => c.data.name === "巡夜人")],
  ["新角色的设定写对了", A2.cards.find((c) => c.data.name === "巡夜人")?.data.description === "每晚在楼道里巡查的老头"],
  ["B 世界没被碰", B.cards.length === 1 && B.cards[0].data.name === "江迟"],
  ["A 原对象没被改（纯函数）", A.cards.length === 2],
  ["别的字段原样带过来", A2.name === "雾港" && A2.persona.name === "我"],

  ["重名不重复添加", appendCharacter(A, "沈砚").cards.length === 2],
  ["空名字不添加", appendCharacter(A, "   ").cards.length === 2],
  ["首尾空格会被去掉", appendCharacter(A, "  老王  ").cards.some((c) => c.data.name === "老王")],
];

let bad = 0;
for (const [label, ok] of checks) {
  console.log(`  ${ok ? "✓" : "✗"} ${label}`);
  if (!ok) bad++;
}

console.log(`\nA 世界 ${A.cards.length} 人 → ${A2.cards.length} 人；B 世界 ${B.cards.length} 人（未变）`);

if (bad > 0) {
  console.error(`\n${bad} 项未通过`);
  process.exit(1);
}
console.log("\n加角色只影响当前世界，检查通过。");
