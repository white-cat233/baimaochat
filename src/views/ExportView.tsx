import { useEffect, useMemo, useState } from "react";
import {
  exportFiles,
  getDefaultExportDir,
  isDesktop,
  pickDirectory,
  type ExportResult,
} from "../desktop";
import type { Store } from "../store";
import type { World } from "../types";
import { worldLabel } from "../world";
import { Button, Empty, Panel, Tag } from "../ui";

type Picked = Record<string, { cards: string[]; entries: string[] }>;

function worldFile(w: World) {
  return {
    name: `${worldLabel(w)}-世界.json`,
    content: JSON.stringify({ type: "world", version: 1, world: w }, null, 2),
  };
}

function cardFile(w: World, name: string) {
  const card = w.cards.find((c) => c.data.name === name);
  if (!card) return null;
  return {
    name: `${worldLabel(w)}-人物卡-${name}.json`,
    content: JSON.stringify({ type: "character", version: 1, world: w.name, card }, null, 2),
  };
}

function entryFile(w: World, id: string) {
  const entry = w.worldbook.entries.find((e) => e.id === id);
  if (!entry) return null;
  return {
    name: `${worldLabel(w)}-世界书-${entry.comment || entry.id}.json`,
    content: JSON.stringify(
      { type: "worldbook-entry", version: 1, world: w.name, entry },
      null,
      2
    ),
  };
}

export function ExportView({ store }: { store: Store }) {
  const { state, patchSettings } = store;
  const dir = state.settings.exportDir;

  const [wholeId, setWholeId] = useState(state.worlds[0]?.id ?? "");
  const [picked, setPicked] = useState<Picked>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ExportResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // 第一次进来把默认目录填上
  useEffect(() => {
    if (dir) return;
    let alive = true;
    getDefaultExportDir().then((d) => {
      if (alive && d) patchSettings({ exportDir: d });
    });
    return () => {
      alive = false;
    };
  }, [dir, patchSettings]);

  const whole = state.worlds.find((w) => w.id === wholeId) ?? state.worlds[0];

  /** 勾选状态下会生成的文件总数 */
  const pickedFiles = useMemo(() => {
    const out: { name: string; content: string }[] = [];
    for (const w of state.worlds) {
      const sel = picked[w.id];
      if (!sel) continue;
      for (const n of sel.cards) {
        const f = cardFile(w, n);
        if (f) out.push(f);
      }
      for (const id of sel.entries) {
        const f = entryFile(w, id);
        if (f) out.push(f);
      }
    }
    return out;
  }, [picked, state.worlds]);

  function toggle(worldId: string, kind: "cards" | "entries", key: string) {
    setPicked((prev) => {
      const cur = prev[worldId] ?? { cards: [], entries: [] };
      const list = cur[kind];
      const next = list.includes(key) ? list.filter((x) => x !== key) : [...list, key];
      return { ...prev, [worldId]: { ...cur, [kind]: next } };
    });
  }

  async function run(files: { name: string; content: string }[]) {
    if (!isDesktop) {
      setErr("写文件需要在桌面版里操作（浏览器打不开这个能力）。");
      return;
    }
    if (files.length === 0) {
      setErr("没有勾选任何东西。");
      return;
    }
    setBusy(true);
    setErr(null);
    setDone(null);
    try {
      const res = await exportFiles({ dir, files });
      if (res) setDone(res);
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function changeDir() {
    const next = await pickDirectory(dir);
    if (next) patchSettings({ exportDir: next });
  }

  return (
    <div>
      <Panel
        title="导出到哪"
        actions={
          <Button size="sm" variant="ghost" onClick={changeDir} disabled={!isDesktop}>
            更改目录
          </Button>
        }
      >
        <p className="note" style={{ marginTop: 0, wordBreak: "break-all" }}>
          {dir || "（还没设置，导出时用默认的「文档\\白茆chat导出」）"}
        </p>
        {!isDesktop ? (
          <p className="note" style={{ margin: 0, color: "#e79b9b" }}>
            浏览器模式没法写文件，请用桌面版。
          </p>
        ) : null}
      </Panel>

      <Panel title="导出整个世界">
        <div className="row" style={{ alignItems: "center", gap: 8 }}>
          <select
            className="select"
            style={{ width: "auto", minHeight: 36, fontSize: 14, padding: "4px 10px" }}
            value={whole?.id ?? ""}
            onChange={(e) => setWholeId(e.target.value)}
          >
            {state.worlds.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <Button
            variant="primary"
            disabled={busy || !whole}
            onClick={() => whole && run([worldFile(whole)])}
          >
            导出整个「{whole ? worldLabel(whole) : "—"}」
          </Button>
        </div>
        <p className="note" style={{ marginBottom: 0 }}>
          Persona、参数、世界书、人物卡、对话都会被保存
        </p>
      </Panel>

      <Panel title="自选导出">
        <p className="note" style={{ marginTop: 0 }}>
          按世界分组，勾你要的人物卡和世界书条目，最后一次性导出。
        </p>

        {state.worlds.length === 0 ? (
          <Empty icon="⤒" title="还没有世界" />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {state.worlds.map((w) => {
              const sel = picked[w.id] ?? { cards: [], entries: [] };
              const cards = w.cards.filter((c) => c.data.name !== w.persona.name);
              const entries = w.worldbook.entries;
              const total = sel.cards.length + sel.entries.length;

              return (
                <div
                  key={w.id}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: "1px solid var(--line-soft)",
                    background: "var(--bg-soft)",
                  }}
                >
                  <div className="row" style={{ alignItems: "center", marginBottom: 8 }}>
                    <b style={{ fontSize: 14 }}>{worldLabel(w)}</b>
                    {total > 0 ? <Tag tone="accent">选中 {total}</Tag> : null}
                  </div>

                  <div className="note" style={{ margin: "0 0 4px" }}>
                    人物卡
                  </div>
                  <div className="row tight" style={{ marginBottom: 10 }}>
                    {cards.length === 0 ? (
                      <span className="note">（没有）</span>
                    ) : (
                      cards.map((c) => {
                        const on = sel.cards.includes(c.data.name);
                        return (
                          <button
                            key={c.data.name}
                            className={on ? "pick on" : "pick"}
                            onClick={() => toggle(w.id, "cards", c.data.name)}
                          >
                            {on ? "☑" : "☐"} {c.data.name}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="note" style={{ margin: "0 0 4px" }}>
                    世界书
                  </div>
                  <div className="row tight">
                    {entries.length === 0 ? (
                      <span className="note">（没有）</span>
                    ) : (
                      entries.map((e) => {
                        const on = sel.entries.includes(e.id);
                        return (
                          <button
                            key={e.id}
                            className={on ? "pick on" : "pick"}
                            onClick={() => toggle(w.id, "entries", e.id)}
                          >
                            {on ? "☑" : "☐"} {e.comment || "（未命名）"}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="divider" />

        <div className="row" style={{ alignItems: "center", gap: 8 }}>
          <Button
            variant="primary"
            disabled={busy || pickedFiles.length === 0}
            onClick={() => run(pickedFiles)}
          >
            {busy ? "导出中…" : `导出选中的 ${pickedFiles.length} 个文件`}
          </Button>
          <Button
            variant="ghost"
            onClick={() => setPicked({})}
            disabled={pickedFiles.length === 0}
          >
            清空勾选
          </Button>
        </div>

        {err ? (
          <p className="note" style={{ color: "#e79b9b", marginBottom: 0 }}>
            {err}
          </p>
        ) : null}

        {done ? (
          <div className="alert-line" style={{ marginTop: 12, marginBottom: 0 }}>
            <span className="alert-tag">已导出</span>
            <span>
              {done.files.length} 个文件 → <b>{done.dir}</b>
            </span>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
