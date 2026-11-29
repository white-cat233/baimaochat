/**
 * preload：给页面暴露极少数主进程能力。
 * 只做白名单，不把 Node 塞进渲染进程。
 */

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("baomao", {
  /** 切换全屏 */
  setFullscreen: (on) => ipcRenderer.send("app:fullscreen", !!on),
  /** 读当前是否全屏 */
  getFullscreen: () => ipcRenderer.invoke("app:get-fullscreen"),
  /** 订阅全屏变化（F11 也会触发），返回取消函数 */
  onFullscreenChanged: (fn) => {
    const handler = (_e, on) => fn(!!on);
    ipcRenderer.on("app:fullscreen-changed", handler);
    return () => ipcRenderer.off("app:fullscreen-changed", handler);
  },

  /** 默认导出目录 */
  getDefaultExportDir: () => ipcRenderer.invoke("app:default-export-dir"),
  /** 弹目录选择框 */
  pickDirectory: (current) => ipcRenderer.invoke("app:pick-directory", current),
  /** 写文件：{ dir, files: [{ name, content }] } → { dir, files[] } */
  exportFiles: (payload) => ipcRenderer.invoke("app:export-files", payload),

  /** 是否跑在桌面壳里 */
  isDesktop: true,
});
