import { useEffect, useState } from "react";
import { setFullscreen } from "./desktop";
import { useAppStore } from "./store";
import { worldLabel } from "./world";
import { Tag } from "./ui";
import { ExportView } from "./views/ExportView";
import { ImportView } from "./views/ImportView";
import { SettingsView } from "./views/SettingsView";
import { WorldView } from "./views/WorldView";
import { WriteView } from "./views/WriteView";

type Tab = "write" | "world" | "import" | "export" | "settings";

const TABS: { id: Tab; icon: string; label: string; sub: string }[] = [
  { id: "write", icon: "✎", label: "写作台", sub: "" },
  { id: "world", icon: "❋", label: "世界", sub: "世界书 / 人物卡 / 你演的人" },
  { id: "import", icon: "⤓", label: "导入", sub: "人物卡 / 世界书 / 世界" },
  { id: "export", icon: "⤒", label: "导出", sub: "整个世界 或 自选几个" },
  { id: "settings", icon: "⚙", label: "设置", sub: "接口、格式、默认参数" },
];

export default function App() {
  const store = useAppStore();
  const [tab, setTab] = useState<Tab>("write");
  const { state, world, counts } = store;

  const active = TABS.find((t) => t.id === tab)!;
  const provider = state.settings.providers.find((p) => p.id === state.settings.activeProviderId);
  const apiReady = Boolean(provider?.baseUrl.trim() && provider?.model.trim());

  // 设置里的全屏开关：桌面壳里立即生效，浏览器里静默跳过
  useEffect(() => {
    setFullscreen(state.settings.fullscreen);
  }, [state.settings.fullscreen]);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">白茆chat</span>
          <span className="brand-sub">baomao chat</span>
        </div>

        <nav className="nav" aria-label="主导航">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={t.id === tab ? "nav-item active" : "nav-item"}
              onClick={() => setTab(t.id)}
              aria-current={t.id === tab ? "page" : undefined}
            >
              <span className="nav-icon" aria-hidden>
                {t.icon}
              </span>
              <span className="nav-text">{t.label}</span>
              <span className="nav-hint">
                {t.id === "world"
                  ? counts.worlds
                  : t.id === "write"
                    ? counts.chapters
                    : ""}
              </span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">世界：{worldLabel(world)}</div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div style={{ minWidth: 0 }}>
            <h1>{active.label}</h1>
            {active.sub ? <div className="sub">{active.sub}</div> : null}
          </div>
          <div className="topbar-actions">
            <Tag>{world.name}</Tag>
            <Tag tone={apiReady ? "ok" : "warn"}>{apiReady ? provider?.model : "未配接口"}</Tag>
            <Tag tone="accent">露骨度 {world.params.explicitness}</Tag>

          </div>
        </header>

        <div className="content">
          <div className="content-inner">
            {tab === "write" && <WriteView store={store} />}
            {tab === "world" && <WorldView store={store} />}
            {tab === "import" && <ImportView store={store} />}
            {tab === "export" && <ExportView store={store} />}
            {tab === "settings" && <SettingsView store={store} />}
          </div>
        </div>
      </main>
    </div>
  );
}
