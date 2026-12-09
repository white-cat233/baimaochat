import { useState } from "react";
import { confirmSkip } from "../confirm-state";
import type { Store } from "../store";
import type { World } from "../types";
import { splitList } from "../format";
import { worldLabel } from "../world";
import { Button, ConfirmDialog, Empty, Field, Panel, Tag } from "../ui";
import { CardsView, GenderPick } from "./CardsView";
import { GroupsView } from "./GroupsView";
import { WorldbookView } from "./WorldbookView";

type Inner = "persona" | "worldbook" | "cards" | "groups";
type Danger = "delete" | "clear";

export function WorldView({ store }: { store: Store }) {
  const { state, world, patch, addWorld, removeWorld, setActiveWorld, updateActive, clearChats } = store;
  const [inner, setInner] = useState<Inner>("persona");
  const [dialog, setDialog] = useState<Danger | null>(null);
  const [skip, setSkip] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  // 世界书名额：常驻 / 触发
  const constCount = world.worldbook.entries.filter((e) => e.constant && e.enabled).length;
  const trigCount = world.worldbook.entries.filter((e) => !e.constant && e.enabled).length;

  function patchWorld(next: Partial<World>) {
    updateActive((w) => ({ ...w, ...next }));
  }

  /** 打开确认窗；已经勾过「本次启动不再提示」就直接执行 */
  function ask(kind: Danger) {
    if (kind === "delete" && confirmSkip.deleteWorld) {
      removeWorld(world.id);
      return;
    }
    if (kind === "clear" && confirmSkip.clearChats) {
      clearChats();
      return;
    }
    setSkip(false);
    setDialog(kind);
  }

  function confirmNow() {
    if (!dialog) return;
    if (dialog === "delete") {
      if (skip) confirmSkip.deleteWorld = true;
      removeWorld(world.id);
    } else {
      if (skip) confirmSkip.clearChats = true;
      clearChats();
    }
    setDialog(null);
  }

  return (
    <>
      <div className="grid2" style={{ alignItems: "start" }}>
      {/* 左：世界列表 */}
      <Panel
        title="所有世界"
        flush
        actions={
          <Button size="sm" onClick={() => addWorld()}>
            + 世界
          </Button>
        }
      >
        <div className="list">
          {state.worlds.map((w) => {
            const cardCount = w.cards.filter((c) => c.data.name !== w.persona.name).length;
            return (
              <button
                key={w.id}
                draggable
                onDragStart={() => setDragId(w.id)}
                onDragEnd={() => setDragId(null)}
                onDragOver={(ev) => ev.preventDefault()}
                onDrop={() => {
                  if (!dragId || dragId === w.id) return;
                  const list = [...state.worlds];
                  const from = list.findIndex((x) => x.id === dragId);
                  const to = list.findIndex((x) => x.id === w.id);
                  if (from < 0 || to < 0) return;
                  const [moved] = list.splice(from, 1);
                  list.splice(to, 0, moved);
                  patch({ worlds: list });
                  setDragId(null);
                }}
                className={[
                  "list-item",
                  w.id === world.id ? "active" : "",
                  dragId === w.id ? "dragging" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => setActiveWorld(w.id)}
                title="拖动可调整顺序"
              >
                <span className="drag-handle">⋮⋮</span>
                <span className="list-main">
                  <span className="list-title">{worldLabel(w)}</span>
                  <span className="list-desc">
                    {w.note || `${cardCount} 个人物 · ${w.chapters.length} 段对话`}
                  </span>
                </span>
                <span className="list-end">
                  {w.id === world.id ? <Tag tone="accent">在玩</Tag> : null}
                </span>
              </button>
            );
          })}
        </div>
      </Panel>

      {/* 右：当前世界 */}
      <div>
        <Panel
          title={`世界 · ${worldLabel(world)}`}
          actions={
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => ask("clear")}
                title="清空这个世界里的全部对话，人物和世界书不动"
              >
                清除所有对话
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => ask("delete")}
                disabled={state.worlds.length <= 1}
                title={state.worlds.length <= 1 ? "至少要留一个世界" : "删掉整个世界"}
              >
                删世界
              </Button>
            </>
          }
        >
          <Field label="世界名">
            <input
              className="input"
              value={world.name}
              onChange={(e) => patchWorld({ name: e.target.value })}
            />
          </Field>
          <Field
              label={
                <>
                  语气关键词
                  <span className="q" title="故事的整体风格，例如冰冷、潮湿、温暖等">
                    ?
                  </span>
                </>
              }
              hint="逗号分隔，写进模型上下文"
            >
              <input
                key={world.id}
                className="input"
                defaultValue={world.params.tone.join(", ")}
                onChange={(e) =>
                  patchWorld({ params: { ...world.params, tone: splitList(e.target.value) } })
                }
              />
          </Field>

          <Field label="简介" hint="AI 不可见">
            <input
              className="input"
              value={world.note}
              placeholder="这是什么世界，写给自己看"
              onChange={(e) => patchWorld({ note: e.target.value })}
            />
          </Field>
        </Panel>

        <div className="row" style={{ gap: 8, margin: "14px 0" }}>
          <Button size="sm" variant={inner === "persona" ? "primary" : "default"} onClick={() => setInner("persona")}>
            你演的人
          </Button>
          <Button size="sm" variant={inner === "worldbook" ? "primary" : "default"} onClick={() => setInner("worldbook")}>
            <>
              <span
                title={`目前常驻占 ${constCount} 个名额，触发占用 ${trigCount} 个名额`}
              >
                世界书 {constCount}/{trigCount}
              </span>
              <span
                className="q"
                title="常驻条目每次都会发给 AI，尽量一句话写完定义，其余设定用其他条目引用这个基础条目来实现"
              >
                ?
              </span>
            </>
          </Button>
          <Button size="sm" variant={inner === "cards" ? "primary" : "default"} onClick={() => setInner("cards")}>
            人物卡 {world.cards.filter((c) => c.data.name !== world.persona.name).length}
          </Button>
          <Button size="sm" variant={inner === "groups" ? "primary" : "default"} onClick={() => setInner("groups")}>
            网状引用 {world.groups.length}
          </Button>
        </div>

        {inner === "persona" ? (
          <Panel title="你的 Persona">
            {world.cards.length === 0 && world.persona.name === "我" ? (
              <p className="note" style={{ marginTop: 0 }}>
                先填一下你是谁——AI 靠这个知道对面坐着什么人。
              </p>
            ) : null}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Field label="名字">
                <input
                  className="input"
                  value={world.persona.name}
                  onChange={(e) =>
                    patchWorld({ persona: { ...world.persona, name: e.target.value } })
                  }
                />
              </Field>
              <Field
                label={
                  <>
                    性别
                    <span className="q" title="留空 AI 将不知道您的性别">
                      ?
                    </span>
                  </>
                }
              >
                <GenderPick
                  value={world.persona.gender}
                  onChange={(g) => patchWorld({ persona: { ...world.persona, gender: g } })}
                />
              </Field>

              <Field label="身份" hint="角色故事/角色设定">
                <textarea
                  className="textarea"
                  style={{ minHeight: 90 }}
                  value={world.persona.identity}
                  onChange={(e) =>
                    patchWorld({ persona: { ...world.persona, identity: e.target.value } })
                  }
                />
              </Field>
              <Field label="外貌">
                <textarea
                  className="textarea"
                  style={{ minHeight: 80 }}
                  value={world.persona.appearance}
                  onChange={(e) =>
                    patchWorld({ persona: { ...world.persona, appearance: e.target.value } })
                  }
                />
              </Field>
            </div>
          </Panel>
        ) : null}

        {inner === "worldbook" ? (
          <WorldbookView
            world={world}
            onChange={(fn) => updateActive(fn)}
          />
        ) : null}

        {inner === "cards" ? (
          <CardsView world={world} onChange={(fn) => updateActive(fn)} />
        ) : null}
        {inner === "groups" ? (
          <GroupsView world={world} onChange={(fn) => updateActive(fn)} />
        ) : null}

        {world.cards.length === 0 && inner === "cards" ? (
          <Empty icon="☗" title="还没有人物" />
        ) : null}
      </div>
    </div>

      {dialog ? (
        <ConfirmDialog
          title={dialog === "delete" ? `删除世界「${world.name}」` : "清除所有对话"}
          desc={
            dialog === "delete"
              ? "这个世界里的全部对话、人物卡、世界书都会一起删掉，无法恢复。"
              : `「${world.name}」里的对话会被全部清空，人物卡和世界书保留。`
          }
          confirmLabel={dialog === "delete" ? "删除世界" : "清除对话"}
          skip={skip}
          onSkipChange={setSkip}
          onConfirm={confirmNow}
          onCancel={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
