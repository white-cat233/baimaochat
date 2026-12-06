#!/usr/bin/env node
/**
 * patch-state.mjs —— 通过 CDP 直接修改应用里的数据
 *
 * 前提：应用以 --remote-debugging-port=9222 启动
 */

const PATCH = process.argv[2];
if (!PATCH) {
  console.error("用法: node scripts/patch-state.mjs <patch.mjs>");
  process.exit(1);
}

async function main() {
  const list = await (await fetch("http://127.0.0.1:9222/json")).json();
  const page = list.find((t) => t.type === "page" && t.url.includes("127.0.0.1"));
  if (!page) throw new Error("没找到页面");

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });

  // 1. 先读出当前状态
  const readExpr = `new Promise((resolve) => {
    const req = indexedDB.open("baomao-chat");
    req.onerror = () => resolve(JSON.stringify({ error: "open failed" }));
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("kv", "readonly");
      const g = tx.objectStore("kv").get("app");
      g.onsuccess = () => resolve(JSON.stringify(g.result ?? null));
    };
  })`;

  const result = await new Promise((resolve, reject) => {
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id === 1) resolve(msg.result);
    };
    ws.onerror = reject;
    ws.send(
      JSON.stringify({
        id: 1,
        method: "Runtime.evaluate",
        params: { expression: readExpr, awaitPromise: true, returnByValue: true },
      })
    );
    setTimeout(() => reject(new Error("读取超时")), 15000);
  });

  const raw = result?.result?.value;
  if (!raw) throw new Error("读不到数据");
  const state = JSON.parse(raw);

  // 2. 载入补丁并应用
  const mod = await import("file://" + PATCH.replace(/\\/g, "/"));
  const next = mod.patch(state);

  // 3. 写回 IndexedDB
  const writeExpr = `new Promise((resolve) => {
    const req = indexedDB.open("baomao-chat");
    req.onerror = () => resolve("open failed");
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(${JSON.stringify(next)}, "app");
      tx.oncomplete = () => resolve("ok");
      tx.onerror = () => resolve("put failed");
    };
  })`;

  const wrote = await new Promise((resolve, reject) => {
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id === 2) resolve(msg.result);
    };
    ws.onerror = reject;
    ws.send(
      JSON.stringify({
        id: 2,
        method: "Runtime.evaluate",
        params: { expression: writeExpr, awaitPromise: true, returnByValue: true },
      })
    );
    setTimeout(() => reject(new Error("写入超时")), 15000);
  });

  ws.close();
  console.log("写入结果: " + JSON.stringify(wrote?.result?.value));
  if (mod.summary) console.log(mod.summary(next));
}

main().catch((e) => {
  console.error("失败: " + e.message);
  process.exit(1);
});
