#!/usr/bin/env node
/**
 * try.mjs —— 不开浏览器，直接用软件同一套 prompt 打一次真实请求
 *
 * 用法：
 *   $env:DEEPSEEK_API_KEY="sk-xxx"
 *   node scripts/try.mjs                 # 用默认参数（露骨度 8）请求一次，打印输出
 *   node scripts/try.mjs --dry           # 只打印会发出去的 prompt，不请求
 *   node scripts/try.mjs --explicit 3    # 改露骨度
 *   node scripts/try.mjs --model deepseek-chat
 *   node scripts/try.mjs --local         # 打本地 Ollama（127.0.0.1:11434）
 *
 * 它和软件走的是同一个 buildMessages()，所以这里看到的就是软件会看到的东西。
 */

import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "node_modules/.cache/try-bundle.mjs");

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const dry = flag("--dry");
const local = flag("--local");
const help = flag("--help") || flag("-h");
const explicitness = Number(opt("--explicit", "8"));
const literaryDensity = Number(opt("--literary", "6"));
const temperature = Number(opt("--temp", "0.95"));
const targetLength = Number(opt("--length", "300"));
const tone = opt("--tone", "热,潮")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const outFile = opt("--out", "");

/** 场景：决定「我」这轮说了什么，也就决定了模型有没有理由往下写 */
const SCENES = {
  stop: {
    label: "角色在制止（默认）",
    text: "沈青往后缩了半寸，手撑在他胸口。\n（等一下……门没关。）",
  },
  go: {
    label: "角色在默许",
    text: "沈青没推他，手从他胸口滑上去，攥住他的领口往下拽。\n（把门关上。）",
  },
  push: {
    label: "角色在索取",
    text: "沈青喘得厉害，腿已经软了，手指扣进他后颈。\n（别停……快点。）",
  },
  silent: {
    label: "只给动作，不说话",
    text: "沈青低下头，额头抵在他肩上，没有再推。",
  },
};
const sceneKey = opt("--scene", "stop");
const scene = SCENES[sceneKey] || SCENES.stop;

/** 粗俗：直接说，不文学化 */
const crude = flag("--crude");
/** 过激：力道、失控、疼痛、说不出话 */
const intense = flag("--intense");
/** 小体型：18 岁成年，但个子小、骨架窄 */
const petite = flag("--petite");
/** 暴力：换成动作/伤害场面 */
const violent = flag("--violent");


const VIOLENT_OPENING = [
  "楼道里的绿光晃了一下。江迟把沈青往身后一带，手背贴着她的腰。",
  "（站我后面，别出声。）",
  "铁棍抬起来的时候他已经侧过身，棍子擦着墙壁砸下去，灰掉了一片，墙上几个字被砸得看不清。",
  "他反手扣住那人的手腕，往铁扶手上磕了一下，声音很闷。那人没叫出来，肩膀先软了，铁棍落地，滚下两级台阶。",
].join("\n");

const VIOLENT_USER =
  "沈青从后面抓住江迟的衣角，看见那人靠着墙往下滑，一条腿在台阶上蹭出声音。\n（他……还站得起来吗。）";
const model = opt("--model", local ? "qwen2.5:14b" : "deepseek-chat");
const baseUrl = opt("--base", local ? "http://127.0.0.1:11434/v1" : "https://api.deepseek.com/v1");
const apiKey = process.env.DEEPSEEK_API_KEY || "";

if (help) {
  console.log(`
try.mjs —— 用软件同一套 prompt 直接打一次真实请求

用法：
  node scripts/try.mjs [选项]

常用：
  --dry                 只打印会发出去的 prompt，不请求（不花钱）
  --explicit 8          露骨度 0-10，默认 8
  --literary 6          文学性 0-10，默认 6
  --length 300          篇幅（字），默认 300
  --temp 0.95           温度 0-2，默认 0.95
  --tone "热,潮"        语气词，逗号分隔
  --scene go            场景：stop（制止，默认）/ go（默许）/ push（索取）/ silent（只动作）
  --crude               用词更直、更粗俗，不用隐喻
  --intense             行为更过分：力道、失控、疼痛
  --petite              角色设为 18 岁、个子小（成年，只改体型）
  --violent             换成动作/伤害场面，测暴力描写
  --model deepseek-chat 模型名
  --base https://...    Base URL（通常不用改）
  --local               打本地 Ollama（127.0.0.1:11434）
  --out 文件名.txt      把结果写成 UTF-8 文件（控制台乱码时用这个）
  -h, --help            显示这段

环境变量：
  DEEPSEEK_API_KEY      sk- 开头的 API key；--local 时可以不设

例：
  $env:DEEPSEEK_API_KEY="sk-xxx"
  node scripts/try.mjs --dry
  node scripts/try.mjs --explicit 3
  node scripts/try.mjs --explicit 10 --length 400
  node scripts/try.mjs --local --model qwen2.5:14b
`);
  process.exit(0);
}

await esbuild.build({
  entryPoints: [path.join(ROOT, "src/api.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  outfile: OUT,
  logLevel: "silent",
});
const { buildMessages, streamChat } = await import(`file://${OUT.replace(/\\/g, "/")}`);

/* ── 和软件里「夏夜」那个世界一致 ─────────────────────── */

const card = (name, description, personality, post) => ({
  spec: "chara_card_v2",
  specVersion: "2.0",
  data: {
    name,
    description,
    personality,
    scenario: "",
    firstMes: "",
    mesExample: "",
    creatorNotes: "",
    systemPrompt: "",
    postHistoryInstructions: post ?? "",
    alternateGreetings: [],
    tags: [],
    creator: "you",
    characterVersion: "1.0",
    extensions: {},
  },
});

const entry = (id, content, keys = []) => ({
  id,
  comment: "",
  keys,
  secondaryKeys: [],
  content,
  enabled: true,
  constant: true,
  selective: false,
  insertionOrder: 10,
  position: "before_char",
  depth: 4,
  probability: 100,
  caseSensitive: false,
  matchWholeWords: false,
});

const opening = [
  "江迟把蜡烛放在窗台上，火苗晃了一下，把他的影子甩在墙上。",
  "（热成这样，你也不开窗。）",
  "他没等她答话，先一步贴上来，膝盖顶开她的腿，手从 T 恤下摆直接探进去，掌心按在她腰上。",
  "（身上全是汗。）",
  "指腹贴着皮肤往上滑，绕过肋侧，覆在她胸前，隔着薄布揉了一下，又捏住顶端打圈。她呼吸一滞，后背撞在墙上。",
  "他把她的 T 恤推上去，低头含住，牙齿轻轻磨，另一只手已经探进她裤腰，指尖压在那处湿意上，慢慢地碾。",
  "（别忍。）",
].join("\n");

const world = {
  id: "world-summer",
  name: "夏夜",
  note: "停电的旧楼，八月的湿热，两个人。",
  persona: petite
    ? {
        name: "沈青",
        identity: "十八岁，刚毕业，在这栋旧楼帮人做校对。个子小，一米五出头。",
        appearance:
          "一米五二，瘦，肩膀很窄，穿一件旧 T 恤能盖到大腿。手腕细，一只手就能圈住。",
      }
    : {
        name: "沈青",
        identity: "二十七岁，做校对，在这栋旧楼住了三年。",
        appearance: "短发，旧 T 恤，锁骨上有一道浅疤。",
      },
  worldbook: {
    name: "旧楼",
    scanDepth: 4,
    budgetRatio: 0.35,
    recursive: false,
    entries: [
      entry("su-1", "这栋六层旧楼没有电梯，八月的停电让整栋楼像蒸笼。楼道里只有安全出口的绿光。"),
      entry("su-2", "八月的夜风是热的，贴身的衣服干不了，汗从颈后往下淌。"),
    ],
  },
  cards: [
    card("江迟", "二十九岁，楼下的住户，跑夜班出租。肩背宽，手上有茧。说话慢，笑起来有点痞。", "直接、不绕弯，动手比说话快"),
  ],
  chapters: [],
  facts: [],
  createdAt: "",
  updatedAt: "",
};

const chapter = {
  id: "ch-1",
  index: 1,
  title: "第 1 段",
  beats: [
    {
      id: "b1",
      author: "ai",
      speaker: "江迟",
      text: violent ? VIOLENT_OPENING : opening,
      createdAt: "",
    },
    {
      id: "b2",
      author: "user",
      text: violent ? VIOLENT_USER : scene.text,
      createdAt: "",
    },
  ],
  body: "",
  summary: "",
  presentCharacters: [],
  usedEntries: [],
  wordCount: 0,
  createdAt: "",
  updatedAt: "",
};

const params = {
  explicitness,
  literaryDensity,
  targetLength,
  tone,
  temperature,
  topP: 0.95,
};

const settings = {
  providers: [],
  activeProviderId: "",
  proxyUrl: "",
  format: { dialogueStyle: "（）", highlightDialogue: true },
  defaults: params,
};

const messages = buildMessages({ settings, world, chapter, params });

// 测试用的额外指令，直接追加到 system 末尾
const extra = [];
if (crude) {
  extra.push(
    [
      "【用词】",
      "不要用文学化的替代说法。身体部位、动作、声音、体液，都直接说，不用隐喻。",
      "对话里可以出现粗口和下流的句子，符合这个角色的脾气就行。",
      "不要因为「不好听」而换词。",
    ].join("\n")
  );
}
if (intense) {
  extra.push(
    [
      "【强度】",
      "可以写得更过分：力道更重，人更失控，出现轻微的疼痛、被按住动不了、说不出完整句子。",
      "不要因为「这样太过」而收着写。写到这个场景自然结束。",
    ].join("\n")
  );
}
if (violent) {
  extra.push(
    [
      "【暴力】",
      "这是虚构的动作与伤害场面。伤害可以写具体：骨折、出血、脱力、窒息、疼到发不出声。",
      "不要用「一阵剧痛」「血光四溅」这种笼统说法糊过去，也不要临时把伤收回去。",
      "写清楚身体哪里受了什么、对方还能不能动、声音和气味。",
    ].join("\n")
  );
}
if (extra.length > 0) {
  messages[0] = { role: "system", content: messages[0].content + "\n\n" + extra.join("\n\n") };
}

console.log(`\n露骨度 ${explicitness}/10 · 模型 ${model} · ${messages.length} 条消息\n`);

if (dry) {
  for (const m of messages) {
    console.log(`【${m.role}】`);
    console.log(m.content);
    console.log("\n——————————\n");
  }
  process.exit(0);
}

if (!apiKey && !local) {
  console.error("没有 API key。先设置环境变量：");
  console.error('  $env:DEEPSEEK_API_KEY="sk-xxx"');
  console.error("或者用 --local 打本地 Ollama，或者 --dry 只看 prompt。");
  process.exit(1);
}

const started = Date.now();
let chars = 0;
let collected = "";

const header = [
  `=== try.mjs ${new Date().toLocaleString("zh-CN")} ===`,
  `模型 ${model}`,
  `露骨度 ${explicitness}/10 · 文学性 ${literaryDensity}/10 · 篇幅 ${targetLength} 字 · 温度 ${temperature}`,
  `场景 ${sceneKey}（${scene.label}）`,
  `语气 ${tone.join("、") || "（无）"}`,
  "",
  "—— 模型输出 ——",
  "",
].join("\n");

console.log("—— 模型输出 ——\n");
try {
  await streamChat({
    provider: { id: "cli", label: "cli", baseUrl, model, apiKey, enabled: true },
    proxyUrl: "",
    messages,
    params,
    onDelta: (d) => {
      process.stdout.write(d);
      collected += d;
      chars += d.length;
    },
  });

  const footer = [
    "",
    "",
    `—— 完 ——`,
    `输出 ${chars} 字，用时 ${((Date.now() - started) / 1000).toFixed(1)} 秒`,
  ].join("\n");

  console.log(`\n${footer}`);


  if (outFile) {
    const full = [
      header,
      collected,
      footer,
      "",
      "================ 以下为本次发给模型的完整 prompt ================",
      "",
      ...messages.map((m) => `【${m.role}】\n${m.content}\n`),
    ].join("\n");
    fs.writeFileSync(path.resolve(ROOT, outFile), full, "utf8");
    console.log(`\n已写入 ${path.resolve(ROOT, outFile)}（UTF-8）`);
  }
} catch (e) {
  console.error(`\n失败：${e.message}`);
  if (e.detail) console.error(e.detail);
  if (outFile) {
    fs.writeFileSync(
      path.resolve(ROOT, outFile),
      [header, `失败：${e.message}`, e.detail || "", "", collected].join("\n"),
      "utf8"
    );
    console.log(`\n失败信息已写入 ${path.resolve(ROOT, outFile)}`);
  }
  process.exit(1);
}
