/**
 * proxy.mjs —— 给浏览器用的转发代理
 *
 * 为什么需要它：浏览器的 fetch 受同源策略限制，很多 API 端点不允许跨域
 * （不发 Access-Control-Allow-Origin），于是前端直接请求会得到 TypeError: Failed to fetch。
 *
 * 这个脚本做的事：
 *   浏览器 → http://127.0.0.1:3000/?url=<真实地址> → 转发 → 真实 API
 * 它只加 CORS 头，不改内容，不记录 key，流式响应原样透传。
 *
 * 用法：node scripts/proxy.mjs      （或双击 代理.cmd）
 * 然后在软件的「设置 → 接口 → 本地代理前缀」填：http://127.0.0.1:3000/
 */

import http from "node:http";

const PORT = Number(process.env.PROXY_PORT || 3000);
const HOST = "127.0.0.1";

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsed = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const target = parsed.searchParams.get("url");
  if (!target) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("缺少 ?url= 参数。用法：http://127.0.0.1:3000/?url=https://api.example.com/v1/chat/completions");
    return;
  }

  let targetUrl;
  try {
    targetUrl = new URL(target);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`url 不是合法地址：${target}`);
    return;
  }
  if (!/^https?:$/.test(targetUrl.protocol)) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("只允许 http / https");
    return;
  }

  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);

  const headers = { "Content-Type": req.headers["content-type"] || "application/json" };
  if (req.headers.authorization) headers.Authorization = req.headers.authorization;
  if (req.headers["accept"]) headers.Accept = req.headers["accept"];

  console.log(`→ ${req.method} ${targetUrl.host}${targetUrl.pathname}  (${body.length} B)`);

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method === "GET" ? "GET" : "POST",
      headers,
      body: req.method === "GET" ? undefined : body,
    });

    res.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-cache",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();

    if (upstream.body) {
      for await (const chunk of upstream.body) {
        res.write(chunk);
      }
    }
    res.end();
    console.log(`← ${upstream.status}`);
  } catch (e) {
    const msg = String((e && e.message) || e);
    console.error(`✗ 转发失败：${msg}`);
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`转发失败：${msg}`);
    } else {
      res.end();
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log("");
  console.log("  代理已启动");
  console.log(`  http://${HOST}:${PORT}/`);
  console.log("");
  console.log("  在软件里：设置 → 接口 → 本地代理前缀 填");
  console.log(`  http://${HOST}:${PORT}/`);
  console.log("");
  console.log("  这个窗口别关，关了就断。Ctrl+C 停止。");
  console.log("");
});
