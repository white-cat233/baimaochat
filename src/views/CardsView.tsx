import { useState } from "react";
import type { CharacterCard, World } from "../types";
import { Button, Empty, Field, Panel, Tag } from "../ui";

function emptyCard(name: string): CharacterCard {
  return {
    data: {
      name,
      description: "",
      personality: "",
      postHistoryInstructions: "",
    },
  };
}

export function CardsView({
  world,
  onChange,
}: {
  world: World;
  onChange: (fn: (w: World) => World) => void;
}) {
  // 你演的那个人是特殊的：他是 Persona，不是「人物卡」
  const cards = world.cards.filter((c) => c.data.name !== world.persona.name);
  const [activeName, setActiveName] = useState<string>(cards[0]?.data.name ?? "");
  const card = cards.find((c) => c.data.name === activeName) ?? cards[0];

  function update(next: Partial<CharacterCard["data"]>) {
    if (!card) return;
    onChange((w) => ({
      ...w,
      cards: w.cards.map((c) =>
        c.data.name === card.data.name ? { ...c, data: { ...c.data, ...next } } : c
      ),
    }));
  }

  function add() {
    const name = `新角色 ${cards.length + 1}`;
    onChange((w) => ({ ...w, cards: [...w.cards, emptyCard(name)] }));
    setActiveName(name);
  }

  function remove(name: string) {
    onChange((w) => ({ ...w, cards: w.cards.filter((c) => c.data.name !== name) }));
    setActiveName("");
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
            cards.map((c) => {
              return (
                <button
                  key={c.data.name}
                  className={c.data.name === card?.data.name ? "list-item active" : "list-item"}
                  onClick={() => setActiveName(c.data.name)}
                >
                  <span className="list-main">
                    <span className="list-title">{c.data.name}</span>
                    <span className="list-desc">{c.data.personality || "还没有性格描述"}</span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </Panel>

      <div>
        {card ? (
          <Panel
            title={`编辑 · ${card.data.name}`}
            actions={
              <Button size="sm" variant="danger" onClick={() => remove(card.data.name)}>
                删除
              </Button>
            }
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Field label="名字">
                <input
                  className="input"
                  value={card.data.name}
                  onChange={(e) => {
                    const next = e.target.value;
                    onChange((w) => ({
                      ...w,
                      cards: w.cards.map((c) =>
                        c.data.name === card.data.name ? { ...c, data: { ...c.data, name: next } } : c
                      ),
                      persona:
                        w.persona.name === card.data.name
                          ? { ...w.persona, name: next }
                          : w.persona,
                    }));
                    setActiveName(next);
                  }}
                />
              </Field>

              <Field label="设定" hint="身份 / 外貌 / 背景 / 说话习惯">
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

              <Field label="写法要求" hint="追加在最后，压住腔调">
                <textarea
                  className="textarea"
                  style={{ minHeight: 70 }}
                  value={card.data.postHistoryInstructions}
                  onChange={(e) => update({ postHistoryInstructions: e.target.value })}
                />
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
