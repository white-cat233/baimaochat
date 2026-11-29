#!/usr/bin/env node
/**
 * pack.mjs —— 把当前代码组装成一个可以双击运行的独立应用
 *
 * 做三件事：
 *   1. 复制 Electron 运行时到 release/白茆chat/
 *   2. 把 dist（前端）和 electron（主进程）放进 resources/app/
 *   3. 写一份精简 package.json 给 Electron 认
 *
 * 用法：node scripts/pack.mjs
 * 产物：release/白茆chat/白茆chat.exe
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const ELECTRON = path.join(ROOT, "node_modules", "electron", "dist");
// 成品放在源码目录之外，这样打开的是干净的软件目录，不是一堆源码
const OUT = path.resolve(ROOT, "..", "白茆chat");
const APP = path.join(OUT, "resources", "app");

function die(msg) {
  console.error("✗ " + msg);
  process.exit(1);
}

if (!fs.existsSync(ELECTRON)) die("找不到 Electron 运行时，先跑 npm install");

// 一定要先构建，否则打进去的是上一次的旧 dist
console.log("1/5  构建前端");
const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
if (!fs.existsSync(viteBin)) die("找不到 vite，先跑 npm install");
execFileSync(process.execPath, [viteBin, "build"], { cwd: ROOT, stdio: "inherit" });
if (!fs.existsSync(path.join(DIST, "index.html"))) die("构建没有产出 dist/index.html");

console.log("2/5  清理旧产物");
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

console.log("3/5  复制 Electron 运行时（约 300 MB，稍等）");
// 用 robocopy：fs.cpSync 复制几百 MB 会让 Node 直接崩掉
try {
  execFileSync(
    "robocopy",
    [ELECTRON, OUT, "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/nc", "/ns", "/np"],
    { stdio: "ignore" }
  );
} catch (e) {
  // robocopy 的退出码 0-7 都算成功
  if (typeof e.status !== "number" || e.status > 7) {
    die("复制运行时失败（robocopy 退出码 " + e.status + "）");
  }
}

console.log("4/5  改名并放入应用代码");
const exe = path.join(OUT, "electron.exe");
if (fs.existsSync(exe)) fs.renameSync(exe, path.join(OUT, "白茆chat.exe"));

fs.mkdirSync(APP, { recursive: true });
fs.cpSync(DIST, path.join(APP, "dist"), { recursive: true });
fs.cpSync(path.join(ROOT, "electron"), path.join(APP, "electron"), { recursive: true });

// 不写 productName：让 userData 目录保持 %APPDATA%\baomao-chat，跟开发版共用数据
fs.writeFileSync(
  path.join(APP, "package.json"),
  JSON.stringify(
    { name: "baomao-chat", version: "0.1.0", main: "electron/main.cjs", private: true },
    null,
    2
  ),
  "utf8"
);

// Electron 自带的默认 app 用不上
const defaultApp = path.join(OUT, "resources", "default_app.asar");
if (fs.existsSync(defaultApp)) fs.rmSync(defaultApp);

const exePath = path.join(OUT, "白茆chat.exe");

// 换图标：rcedit 直接改 exe 的 PE 资源；没有就跳过，不影响运行
const rcedit = path.join(ROOT, "node_modules", "rcedit", "bin", "rcedit-x64.exe");
const icon = path.join(ROOT, "electron", "icon.ico");
if (fs.existsSync(rcedit) && fs.existsSync(icon) && fs.existsSync(exePath)) {
  try {
    execFileSync(rcedit, [exePath, "--set-icon", icon], { stdio: "pipe" });
    console.log("      图标已写入 exe");
  } catch {
    console.log("      图标写入失败（不影响启动）");
  }
}

console.log("5/5  检查产物");

// 普通用户用不上的东西设成隐藏，让目录看起来清爽点
const hideList = [
  "LICENSE",
  "LICENSES.chromium.html",
  "version",
  "electron_wer.dll",
  "vk_swiftshader.dll",
  "vk_swiftshader_icd.json",
];
let hidden = 0;
for (const name of hideList) {
  const p = path.join(OUT, name);
  if (!fs.existsSync(p)) continue;
  try {
    execFileSync("attrib", ["+H", p], { stdio: "ignore" });
    hidden++;
  } catch {
    /* 设不上也无所谓 */
  }
}
if (hidden > 0) console.log("      已隐藏 " + hidden + " 个辅助文件");
const size = (dir) => {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? size(p) : fs.statSync(p).size;
  }
  return total;
};

if (!fs.existsSync(exePath)) die("没有生成 白茆chat.exe");
if (!fs.existsSync(path.join(APP, "dist", "index.html"))) die("resources/app/dist 不完整");

console.log("");
console.log("  产物：" + exePath);
console.log("  体积：" + (size(OUT) / 1024 / 1024).toFixed(1) + " MB");
console.log("  数据：%APPDATA%\\baomao-chat（跟开发版共用）");
console.log("");
