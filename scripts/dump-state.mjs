#!/usr/bin/env node
/**
 * dump-state.mjs —— 通过 CDP 读出应用里当前保存的全部数据
 *
 * 前提：应用以 --remote-debugging-port=9222 启动
 * 用法：node scripts/dump-state.mjs [输出文件]
 */

const OUT = process.argv[2] || "state-dump.json";

async function main() {
  const list = await (await fetch("http://127.0.0.1:9222/json")).json();
  const page = list.find((t) => t.type === "page" && t.url.includes("127.0.0.1"));
  if (!page) throw new Error("没找到页面 target，应用起了吗？");

  const ws = new WebSocket(page.webSocketDebuggerUrl);

  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });

  const expr = `
    new Promise((resolve) => {
      const req = indexedDB.open("baomao-chat");
      req.onerror = () => resolve(JSON.stringify({ error: "open failed" }));
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("kv")) {
          resolve(JSON.stringify({ error: "no kv store" }));
          return;
        }
        const tx = db.transaction("kv", "readonly");
        const g = tx.objectStore("kv").get("app");
        g.onsuccess = () => resolve(JSON.stringify(g.result ?? null));
        g.onerror = () => resolve(JSON.stringify({ error: "get failed" }));
      };
    })
  `;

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
        params: { expression: expr, awaitPromise: true, returnByValue: true },
      })
    );
    setTimeout(() => reject(new Error("超时")), 15000);
  });

  ws.close();

  const raw = result?.result?.value;
  if (!raw) throw new Error("没拿到数据：" + JSON.stringify(result).slice(0, 300));

  const data = JSON.parse(raw);
  const fs = await import("node:fs");
  fs.writeFileSync(OUT, JSON.stringify(data, null, 2), "utf8");

  const worlds = data?.worlds ?? [];
  console.log("已写入 " + OUT);
  console.log("世界数量: " + worlds.length);
  for (const w of worlds) {
    console.log(
      `  · ${w.name || "（未命名）"}  人物卡 ${w.cards?.length ?? 0}  世界书 ${w.worldbook?.entries?.length ?? 0}  对话 ${w.chapters?.reduce((n, c) => n + (c.beats?.length ?? 0), 0) ?? 0} 条`
    );
  }
}

main().catch((e) => {
  console.error("失败: " + e.message);
  process.exit(1);
});
