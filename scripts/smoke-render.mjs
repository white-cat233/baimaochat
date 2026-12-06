#!/usr/bin/env node
/**
 * smoke-render.mjs —— 渲染冒烟测试
 * 用 esbuild 把 App 打包成 node 可跑的形式，再 renderToString，
 * 确认组件树能挂载、没有运行时错误。不依赖浏览器。
 *
 * 用法：node scripts/smoke-render.mjs
 */

import * as esbuild from "esbuild";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "node_modules/.cache/baomao-chat-smoke.mjs");

// 服务端没有 localStorage，补一个最小实现
globalThis.localStorage = {
  _d: new Map(),
  getItem(k) {
    return this._d.has(k) ? this._d.get(k) : null;
  },
  setItem(k, v) {
    this._d.set(k, String(v));
  },
  removeItem(k) {
    this._d.delete(k);
  },
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });

await esbuild.build({
  entryPoints: [path.join(ROOT, "src/App.tsx")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  outfile: OUT,
  external: ["react", "react-dom", "react/jsx-runtime", "react-dom/server"],
  logLevel: "silent",
});

const { default: App } = await import(`file://${OUT.replace(/\\/g, "/")}`);

let html = "";
try {
  html = renderToString(createElement(App));
} catch (e) {
  console.error("渲染失败：", e);
  process.exit(1);
}

// renderToString 会在动态文本之间插 <!-- --> 分隔符，比对前先去掉
const text = html.replace(/<!--[\s\S]*?-->/g, "");

const checks = [
  ["有根布局", text.includes('class="app"')],
  ["有侧栏", text.includes('class="sidebar"')],
  ["三个导航项", (text.match(/nav-item/g) || []).length >= 3],
  ["有「世界」入口", text.includes('nav-text">世界')],
  ["有「设置」入口", text.includes('nav-text">设置')],
  ["写作台没有副标题", !text.includes("你写一句")],
  ["回合流容器", text.includes('class="beats"')],
  ["世界选择器在顶部", text.includes('class="select world-picker"')],
  ["侧栏显示当前世界", text.includes("sidebar-foot")],
  ["没有「AI 演谁」设置", !text.includes("AI 演谁")],
  ["没有「你写一句」副标题", !text.includes("你写一句")],
  ["括号台词已染色", (await import("node:fs")).readFileSync(path.join(ROOT, "src/views/WriteView.tsx"), "utf8").includes('className="said"')],
  ["按钮：发送", text.includes(">发送<")],
  ["按钮：重新回复", text.includes("重新回复")],
  ["按钮：主动接话", text.includes("主动接话")],
  ["按钮：只记录", text.includes("只记录")],
  ["只记录的提示是「只发送，没有回复」", text.includes("只发送，没有回复")],
  ["面板改名为「回复」", text.includes(">回复<")],
  ["没有旧的「出场」面板", !text.includes(">出场<")],
  ["没有旧的「节奏」面板", !text.includes(">节奏<")],
  ["没有「+ 新章」", !text.includes("+ 新章")],
  ["输入框没有占位文字", !text.includes("做了什么")],
];

console.log(`\n渲染输出长度：${html.length} 字符\n`);
let bad = 0;
for (const [label, ok] of checks) {
  console.log(`  ${ok ? "✓" : "✗"} ${label}`);
  if (!ok) bad++;
}

if (bad > 0) {
  console.error(`\n${bad} 项检查未通过`);
  process.exit(1);
}
console.log("\n全部通过。");
