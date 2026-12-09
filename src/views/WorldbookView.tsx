import { useState } from "react";
import type { World, WorldbookEntry } from "../types";
import { splitList } from "../format";
import { Button, Check, Empty, Field, Panel, Slider, Tag } from "../ui";

export function WorldbookView({
  world,
  onChange,
}: {
  world: World;
  onChange: (fn: (w: World) => World) => void;
}) {
  const entries = world.worldbook.entries;
  const wb = world.worldbook;
  const constOn = entries.filter((e) => e.constant && e.enabled).length;
  const trigOn = entries.filter((e) => !e.constant && e.enabled).length;
  const [activeId, setActiveId] = useState<string>(entries[0]?.id ?? "");
  const [dragId, setDragId] = useState<string | null>(null);
  const entry = entries.find((e) => e.id === activeId) ?? entries[0];

  function update(next: Partial<WorldbookEntry>) {
    if (!entry) return;
    onChange((w) => ({
      ...w,
      worldbook: {
        ...w.worldbook,
        entries: w.worldbook.entries.map((e) => (e.id === entry.id ? { ...e, ...next } : e)),
      },
    }));
  }

  function add() {
    const id = `wb-${Date.now()}`;
    const next: WorldbookEntry = {
      id,
      comment: "",
      keys: [],
      secondaryKeys: [],
      content: "",
      enabled: true,
      constant: false,
      selective: false,
      insertionOrder: (entries.length + 1) * 10,
      position: "before_char",
      depth: 4,
      probability: 100,
      caseSensitive: false,
      matchWholeWords: false,
      tokenEstimate: 0,
    };
    onChange((w) => ({
      ...w,
      worldbook: { ...w.worldbook, entries: [...w.worldbook.entries, next] },
    }));
    setActiveId(id);
  }

  function onDrop(targetId: string) {
    if (!dragId || dragId === targetId) return;
    onChange((w) => {
      const list = [...w.worldbook.entries];
      const from = list.findIndex((e) => e.id === dragId);
      const to = list.findIndex((e) => e.id === targetId);
      if (from < 0 || to < 0) return w;
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      return { ...w, worldbook: { ...w.worldbook, entries: list } };
    });
    setDragId(null);
  }

  function remove(id: string) {
    onChange((w) => ({
      ...w,
      worldbook: { ...w.worldbook, entries: w.worldbook.entries.filter((e) => e.id !== id) },
    }));
    setActiveId("");
  }

  return (
    <div className="grid2" style={{ alignItems: "start" }}>
      <Panel
        title={
          <>
            {world.worldbook.name}
            <span
              className="quota-chip"
              title={`常驻 ${constOn} 条（名额 ${wb.maxConstant}）· 触发 ${trigOn} 条（名额 ${Math.max(0, wb.maxEntries - wb.maxConstant)}）· 合计上限 ${wb.maxEntries}`}
            >
              ({constOn + trigOn}/{wb.maxEntries})
            </span>
            <span
              className="q"
              title="常驻条目每次都会发给 AI，尽量一句话写完定义，其余设定用其他条目引用这个基础条目来实现"
            >
              ?
            </span>
          </>
        }
        flush
        actions={
          <>
            <Tag>
              {entries.filter((e) => e.enabled).length}/{entries.length}
            </Tag>
            <Button size="sm" onClick={add}>
              + 条目
            </Button>
          </>
        }
      >
        <div className="list">
          {entries.length === 0 ? (
            <Empty icon="❋" title="没有条目" desc="世界书决定 AI 知道什么。" />
          ) : (
            entries.map((e) => (
              <button
                key={e.id}
                draggable
                onDragStart={() => setDragId(e.id)}
                onDragEnd={() => setDragId(null)}
                onDragOver={(ev) => ev.preventDefault()}
                onDrop={() => onDrop(e.id)}
                className={[
                  "list-item",
                  e.id === entry?.id ? "active" : "",
                  dragId === e.id ? "dragging" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => setActiveId(e.id)}
                title="拖动可调整顺序"
              >
                <span className="drag-handle">⋮⋮</span>
                <span className="list-main">
                  <span className="list-title">{e.comment || "（未命名）"}</span>
                  <span className="list-desc">
                    {e.constant ? "常驻" : e.keys.length ? e.keys.join(" / ") : "无触发词"}
                  </span>
                </span>
                <span className="list-end">
                  {e.enabled ? <Tag tone="ok">开</Tag> : <Tag>关</Tag>}
                </span>
              </button>
            ))
          )}
        </div>
      </Panel>

      <div>
        {entry ? (
          <Panel
            title="条目"
            actions={
              <Button size="sm" variant="danger" onClick={() => remove(entry.id)}>
                删除
              </Button>
            }
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Field label="备注名">
                <input
                  className="input"
                  value={entry.comment}
                  onChange={(e) => update({ comment: e.target.value })}
                />

              </Field>

              <Field label="触发词" hint="逗号分隔，正文里出现就注入">
                <textarea
                  key={entry.id}
                  className="textarea"
                  style={{ minHeight: 54, resize: "vertical" }}
                  defaultValue={entry.keys.join(", ")}
                  onChange={(e) => update({ keys: splitList(e.target.value) })}
                />
              </Field>

              <Field
                label={
                  <>
                    内容
                    <span className="q" title="AI 只能看到内容，写的时候请把主体带上">
                      ?
                    </span>
                  </>
                }
              >
                <textarea
                  className="textarea"
                  style={{ minHeight: 140 }}
                  value={entry.content}
                  onChange={(e) => update({ content: e.target.value })}
                />
                <span className="note">AI 看不到你的备注名，请写清楚什么是什么</span>
              </Field>

              <div className="row" style={{ gap: 16 }}>
                <Check checked={entry.enabled} onChange={(v) => update({ enabled: v })}>
                  启用
                </Check>
                <Check checked={entry.constant} onChange={(v) => update({ constant: v })}>
                  常驻
                </Check>
                <Check checked={entry.selective} onChange={(v) => update({ selective: v })}>
                  需副词配合
                </Check>
              </div>

              <div className="grid2">
                <Slider
                  label="顺序"
                  value={entry.insertionOrder}
                  min={0}
                  max={100}
                  step={5}
                  hint="插入顺序：数字小的先注入。多个条目同时命中时，按这个顺序决定谁排在前面。"
                  onChange={(v) => update({ insertionOrder: v })}
                />
                <Slider
                  label="命中概率"
                  value={entry.probability}
                  min={0}
                  max={100}
                  step={5}
                  suffix="%"
                  hint="命中概率：触发词匹配上之后，按这个百分比决定这一次要不要真的注入。100% 代表每次命中都注入；调低会让同一条设定时有时无。"
                  onChange={(v) => update({ probability: v })}
                />
              </div>
            </div>
          </Panel>
        ) : (
          <Panel title="条目">
            <Empty icon="❋" title="选一个条目" desc="或点左边「+ 条目」新建。" />
          </Panel>
        )}
      </div>
    </div>
  );
}
