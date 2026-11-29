#!/usr/bin/env node
/**
 * check-prompt-isolation.mjs —— 换世界后 prompt 里不能残留旧世界的东西
 *
 * 做法：把 api.ts 打包成 node 模块，构造两个完全不同的世界，
 * 分别生成 system prompt，断言第二个世界不含第一个世界的任何人名、地名、物件。
 *
 * 用法：node scripts/check-prompt-isolation.mjs
 */

import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "node_modules/.cache/prompt-check.mjs");

await esbuild.build({
  entryPoints: [path.join(ROOT, "src/api.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  outfile: OUT,
  logLevel: "silent",
});

const { buildSystemPrompt } = await import(`file://${OUT.replace(/\\/g, "/")}`);

const params = {
  explicitness: 5,
  literaryDensity: 6,
  targetLength: 260,
  tone: ["潮湿"],
  temperature: 0.9,
  topP: 0.95,
};

const chapter = { id: "c", index: 1, title: "", beats: [], body: "", summary: "", presentCharacters: [], usedEntries: [], wordCount: 0, createdAt: "", updatedAt: "" };

const card = (name, desc) => ({
  spec: "chara_card_v2",
  specVersion: "2.0",
  data: {
    name,
    description: desc,
    personality: "",
    scenario: "",
    firstMes: "",
    mesExample: "",
    creatorNotes: "",
    systemPrompt: "",
    postHistoryInstructions: "",
    alternateGreetings: [],
    tags: [],
    creator: "",
    characterVersion: "1.0",
    extensions: {},
  },
});

const entry = (content) => ({
  id: "e",
  comment: "",
  keys: [],
  secondaryKeys: [],
  content,
  enabled: true,
  constant: true,
  selective: false,
  insertionOrder: 1,
  position: "before_char",
  depth: 4,
  probability: 100,
  caseSensitive: false,
  matchWholeWords: false,
});

const wugang = {
  id: "w1",
  name: "雾港",
  note: "终年浓雾的海港",
  persona: { name: "林昭", identity: "抄书人", appearance: "二十七岁" },
  aiCharacterName: "沈砚",
  worldbook: { name: "雾港志", scanDepth: 4, budgetRatio: 0.35, recursive: false, entries: [entry("钟楼守夜人每夜敲钟十三下，不得回头。")] },
  cards: [card("沈砚", "钟楼守夜人，寡言"), card("林昭", "抄书人")],
  chapters: [],
  facts: [],
};

const neon = {
  id: "w2",
  name: "霓虹城",
  note: "雨夜的赛博都市",
  persona: { name: "阿岚", identity: "跑数据的黑客", appearance: "短发，颈后有接口" },
  aiCharacterName: "K",
  worldbook: { name: "霓虹志", scanDepth: 4, budgetRatio: 0.35, recursive: false, entries: [entry("全城监控由市政 AI 统管，监控盲区只剩旧地铁。")] },
  cards: [card("K", "义体医生，话少"), card("阿岚", "黑客")],
  chapters: [],
  facts: [],
};

const empty = {
  id: "w3",
  name: "空白世界",
  note: "",
  persona: { name: "", identity: "", appearance: "" },
  aiCharacterName: "",
  worldbook: { name: "", scanDepth: 4, budgetRatio: 0.35, recursive: false, entries: [] },
  cards: [],
  chapters: [],
  facts: [],
};

const p1 = buildSystemPrompt({ world: wugang, chapter, params, recentText: "" });
const p2 = buildSystemPrompt({ world: neon, chapter, params, recentText: "" });
const p3 = buildSystemPrompt({ world: empty, chapter, params, recentText: "" });
const pOver = buildSystemPrompt({
  world: neon,
  chapter,
  params: { ...params, targetLength: 4000, explicitness: 10 },
  recentText: "",
});

const checks = [
  ["雾港 prompt 里有沈砚", p1.includes("沈砚")],
  ["雾港 prompt 里有林昭", p1.includes("林昭")],
  ["雾港 prompt 里有钟楼设定", p1.includes("钟楼")],
  ["霓虹 prompt 里有 K", p2.includes("K")],
  ["霓虹 prompt 里有阿岚", p2.includes("阿岚")],
  ["霓虹 prompt 里有监控设定", p2.includes("监控")],
  ["霓虹 prompt 不残留 沈砚", !p2.includes("沈砚")],
  ["霓虹 prompt 不残留 林昭", !p2.includes("林昭")],
  ["霓虹 prompt 不残留 雾港", !p2.includes("雾港")],
  ["霓虹 prompt 不残留 钟楼", !p2.includes("钟楼")],
  ["霓虹 prompt 不残留 铜槌/守夜", !/铜槌|守夜/.test(p2)],
  ["空白世界不崩，且提示没有人物卡", p3.includes("还没有人物卡")],
  ["空白世界不残留任何旧人名", !/沈砚|林昭|阿岚|钟楼/.test(p3)],
  ["prompt 说明 AI 演所有非我角色", p2.includes("除对方之外的所有人")],
  ["多人场景要求用名字开头", p2.includes("动作句用名字开头")],
  ["不再绑定单一 AI 角色", !p2.includes("你在扮演「K」")],

  // 尺度
  ["prompt 里有内容尺度段", p2.includes("【内容尺度】")],
  ["尺度段把 0-10 分档写清", p2.includes("性行为过程直白描写")],
  ["禁止用省略号跳过", p2.includes("用省略号跳过去")],
  ["禁止切镜头回避", p2.includes("切换到别处回避")],
  ["禁止免责声明", p2.includes("不要在正文里附加任何提醒")],
  ["露骨度 10 时带最高档说明", pOver.includes("不加修饰地写到底")],

  // 字数上限
  ["4000 字被压到 500", pOver.includes("篇幅约 500 字")],
  ["正常字数原样显示", p2.includes(`篇幅约 ${params.targetLength} 字`)],
];

let bad = 0;
for (const [label, ok] of checks) {
  console.log(`  ${ok ? "✓" : "✗"} ${label}`);
  if (!ok) bad++;
}

console.log(`\n雾港 prompt ${p1.length} 字符 / 霓虹 ${p2.length} 字符 / 空白 ${p3.length} 字符`);

if (bad > 0) {
  console.error(`\n${bad} 项未通过`);
  if (process.argv.includes("--dump")) {
    console.log("\n===== 霓虹 prompt =====\n" + p2);
  }
  process.exit(1);
}
console.log("\n世界隔离检查全部通过。");
