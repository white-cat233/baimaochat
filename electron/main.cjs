/**
 * Electron 主进程
 *
 * 为什么不用 loadFile：file:// 下的 IndexedDB 行为不可靠。
 * 这里在进程内起一个只监听 127.0.0.1 的静态服务器，用 http:// 载入，
 * 这样存储、fetch、CORS 都跟浏览器里一模一样。
 */

const { app, BrowserWindow, shell, ipcMain, dialog } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const DIST = path.join(__dirname, "..", "dist");

/**
 * 固定端口。IndexedDB 按 origin 隔离，origin 变了数据就读不到，
 * 所以不能每次启动换端口。万一被占用，才退回随机端口（并提示）。
 */
const PREFERRED_PORT = 38471;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve(server.address().port);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "127.0.0.1");
  });
}

/** 内置转发代理：前端请求 /__proxy?url=<真实地址>，由主进程发出去。
 *  主进程不受 CORS 限制，所以第三方 API 不需要再单独跑代理脚本。 */
const PROXY_PATH = "/__proxy";

async function handleProxy(req, res, targetUrl) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);

  const headers = {};
  const skip = new Set(["host", "connection", "content-length", "origin", "referer", "sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest"]);
  for (const [k, v] of Object.entries(req.headers)) {
    if (skip.has(k.toLowerCase()) || v === undefined) continue;
    headers[k] = v;
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method === "GET" ? "GET" : "POST",
      headers,
      body: req.method === "GET" ? undefined : body,
      redirect: "follow",
    });

    res.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-cache",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();

    if (upstream.body) {
      for await (const chunk of upstream.body) res.write(chunk);
    }
    res.end();
  } catch (e) {
    const msg = String((e && e.message) || e);
    console.warn("[baomao] proxy failed:", msg);
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: { message: msg } }));
    } else {
      res.end();
    }
  }
}

function startServer() {
  const server = http.createServer(async (req, res) => {
    let parsed;
    try {
      parsed = new URL(req.url, "http://127.0.0.1");
    } catch {
      res.writeHead(400);
      res.end("bad request");
      return;
    }

    // 代理分支
    if (parsed.pathname === PROXY_PATH) {
      const target = parsed.searchParams.get("url");
      if (!target) {
        res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("missing ?url=");
        return;
      }
      await handleProxy(req, res, target);
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      res.writeHead(400);
      res.end("bad request");
      return;
    }
    if (pathname === "/") pathname = "/index.html";

    const file = path.join(DIST, pathname);
    // 防目录穿越
    if (!path.resolve(file).startsWith(path.resolve(DIST))) {
      res.writeHead(403);
      res.end("forbidden");
      return;
    }

    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("not found: " + pathname);
        return;
      }
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(file)] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(data);
    });
  });

  return listen(server, PREFERRED_PORT)
    .then((port) => ({ server, port, fixed: true }))
    .catch(() => {
      // 端口被占，退回随机端口；下次启动会换 origin，数据会读不到
      console.warn(`[baomao] 端口 ${PREFERRED_PORT} 被占用，改用随机端口`);
      return listen(server, 0).then((port) => ({ server, port, fixed: false }));
    });
}

ipcMain.on("app:fullscreen", (event, on) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.setFullScreen(!!on);
});

ipcMain.handle("app:get-fullscreen", (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  return win ? win.isFullScreen() : false;
});

/* ── 导出：由主进程真正写盘 ─────────────────────────────── */

function defaultExportDir() {
  try {
    return path.join(app.getPath("documents"), "白茆chat导出");
  } catch {
    return path.join(app.getPath("userData"), "exports");
  }
}

function safeName(name) {
  return String(name)
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

ipcMain.handle("app:default-export-dir", () => defaultExportDir());

ipcMain.handle("app:pick-directory", async (event, current) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const res = await dialog.showOpenDialog(win, {
    title: "选择导出目录",
    defaultPath: current || defaultExportDir(),
    properties: ["openDirectory", "createDirectory"],
  });
  return res.canceled ? null : res.filePaths[0];
});

ipcMain.handle("app:export-files", async (_event, payload) => {
  const target = payload?.dir?.trim() ? payload.dir.trim() : defaultExportDir();
  const files = Array.isArray(payload?.files) ? payload.files : [];
  if (files.length === 0) throw new Error("没有要导出的文件");

  await fs.promises.mkdir(target, { recursive: true });

  const written = [];
  for (const f of files) {
    const name = safeName(f.name);
    if (!name) continue;
    const full = path.join(target, name);
    // 只写文本，覆盖同名文件
    await fs.promises.writeFile(full, String(f.content ?? ""), "utf8");
    written.push(full);
  }
  return { dir: target, files: written };
});

async function main() {
  const { port, fixed } = await startServer();
  if (!fixed) {
    console.warn("[baomao] 当前不是固定端口，历史数据可能读不到");
  }

  const win = new BrowserWindow({
    width: 1120,
    height: 800,
    minWidth: 720,
    minHeight: 520,
    title: "白茆chat",
    backgroundColor: "#12100f",
    autoHideMenuBar: true,
    show: false,
    // 任务栏 / Alt+Tab 用的图标
    icon: path.join(__dirname, "icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  win.once("ready-to-show", () => win.show());
  win.loadURL(`http://127.0.0.1:${port}/`);

  // F11 切换全屏（跟设置里的开关互不干扰，两个入口）
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F11") {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });

  // 全屏状态变化时告诉页面，让设置里的开关跟着变
  const notify = () => {
    if (!win.isDestroyed()) {
      win.webContents.send("app:fullscreen-changed", win.isFullScreen());
    }
  };
  win.on("enter-full-screen", notify);
  win.on("leave-full-screen", notify);

  // 外部链接交给系统浏览器，不在应用内打开
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) main();
  });
}

app.whenReady().then(main);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
