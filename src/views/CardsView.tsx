import { useState } from "react";
import type { Gender, World } from "../types";
import { makeCard } from "../world";
import { Button, Empty, Field, Panel, Tag } from "../ui";

/** 性别选择：两个按钮，再点一次取消 */
export function GenderPick({
  value,
  onChange,
}: {
  value: Gender;
  onChange: (g: Gender) => void;
}) {
  return (
    <div className="row tight">
      <button
        className={value === "male" ? "pick on" : "pick"}
        onClick={() => onChange(value === "male" ? "" : "male")}
      >
        男
      </button>
      <button
        className={value === "female" ? "pick on" : "pick"}
        onClick={() => onChange(value === "female" ? "" : "female")}
      >
        女
      </button>
    </div>
  );
}

export function CardsView({
  world,
  onChange,
}: {
  world: World;
  onChange: (fn: (w: World) => World) => void;
}) {
  // 你演的那个人是特殊的：他是 Persona，不是「人物卡」
  const cards = world.cards.filter(
    (c) => !world.persona.name || c.data.name !== world.persona.name
  );
  const [activeId, setActiveId] = useState<string>(cards[0]?.id ?? "");
  const [dragId, setDragId] = useState<string | null>(null);
  const card = cards.find((c) => c.id === activeId) ?? cards[0];

  function update(next: Partial<typeof card.data>) {
    if (!card) return;
    onChange((w) => ({
      ...w,
      cards: w.cards.map((c) =>
        c.id === card.id ? { ...c, data: { ...c.data, ...next } } : c
      ),
    }));
  }

  function add() {
    const c = makeCard("", "");
    onChange((w) => ({ ...w, cards: [...w.cards, c] }));
    setActiveId(c.id);
  }

  function remove(id: string) {
    onChange((w) => ({ ...w, cards: w.cards.filter((c) => c.id !== id) }));
    setActiveId("");
  }

  function onDrop(targetId: string) {
    if (!dragId || dragId === targetId) return;
    onChange((w) => {
      const list = [...w.cards];
      const from = list.findIndex((c) => c.id === dragId);
      const to = list.findIndex((c) => c.id === targetId);
      if (from < 0 || to < 0) return w;
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      return { ...w, cards: list };
    });
    setDragId(null);
  }

  return (
    <div className="grid2" style={{ alignItems: "start" }}>
      <Panel
        title="人物"
        flush
        actions={
          <>
            <Tag>{cards.length}</Tag>
            <Button size="sm" onClick={add}>
              + 人物
            </Button>
          </>
        }
      >
        <div className="list">
          {cards.length === 0 ? (
            <Empty icon="☗" title="还没有人物" desc="人物卡决定 AI 怎么演。" />
          ) : (
            cards.map((c) => (
              <button
                key={c.id}
                draggable
                onDragStart={() => setDragId(c.id)}
                onDragEnd={() => setDragId(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => onDrop(c.id)}
                className={[
                  "list-item",
                  c.id === card?.id ? "active" : "",
                  dragId === c.id ? "dragging" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => setActiveId(c.id)}
                title="拖动可调整顺序"
              >
                <span className="drag-handle">⋮⋮</span>
                <span className="list-main">
                  <span className="list-title">{c.data.name || "（未命名）"}</span>
                  <span className="list-desc">{c.data.personality || "还没有填写"}</span>
                </span>
                <span className="list-end">
                  {c.data.gender === "male" ? <Tag>男</Tag> : null}
                  {c.data.gender === "female" ? <Tag>女</Tag> : null}
                </span>
              </button>
            ))
          )}
        </div>
      </Panel>

      <div>
        {card ? (
          <Panel
            title={`编辑 · ${card.data.name || "未命名"}`}
            actions={
              <Button size="sm" variant="danger" onClick={() => remove(card.id)}>
                删除
              </Button>
            }
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Field label="名字">
                <input
                  className="input"
                  value={card.data.name}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </Field>

              <Field label="性别" hint="留空则由 AI 从描述里自行判断">
                <GenderPick
                  value={card.data.gender}
                  onChange={(g) => update({ gender: g })}
                />
              </Field>

              <Field label="设定" hint="身份、背景、外貌、说话习惯">
                <textarea
                  className="textarea"
                  style={{ minHeight: 130 }}
                  value={card.data.description}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </Field>

              <Field label="性格">
                <textarea
                  className="textarea"
                  style={{ minHeight: 70 }}
                  value={card.data.personality}
                  onChange={(e) => update({ personality: e.target.value })}
                />
              </Field>

              <Field label="写法要求">
                <textarea
                  className="textarea"
                  style={{ minHeight: 70 }}
                  value={card.data.postHistoryInstructions}
                  onChange={(e) => update({ postHistoryInstructions: e.target.value })}
                />
                <span className="note">
                  例如：短句，少用形容词，不写内心独白，称呼对方时用名字
                </span>
              </Field>
            </div>
          </Panel>
        ) : (
          <Panel title="编辑">
            <Empty icon="☗" title="选一个人物" desc="或点左边「+ 人物」新建。" />
          </Panel>
        )}
      </div>
    </div>
  );
}
