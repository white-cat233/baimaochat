import { useState } from "react";
import type { EntryGroup, World } from "../types";
import { Button, Empty, Field, Panel, Tag } from "../ui";

function newGroupId() {
  return `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function GroupsView({
  world,
  onChange,
}: {
  world: World;
  onChange: (fn: (w: World) => World) => void;
}) {
  const groups = world.groups;
  const entries = world.worldbook.entries;
  const [activeId, setActiveId] = useState<string>(groups[0]?.id ?? "");
  const group = groups.find((g) => g.id === activeId) ?? groups[0];

  function add() {
    const g: EntryGroup = {
      id: newGroupId(),
      name: `引用组 ${groups.length + 1}`,
      entryIds: [],
    };
    onChange((w) => ({ ...w, groups: [...w.groups, g] }));
    setActiveId(g.id);
  }

  function update(next: Partial<EntryGroup>) {
    if (!group) return;
    onChange((w) => ({
      ...w,
      groups: w.groups.map((g) => (g.id === group.id ? { ...g, ...next } : g)),
    }));
  }

  function remove(id: string) {
    onChange((w) => ({ ...w, groups: w.groups.filter((g) => g.id !== id) }));
    setActiveId("");
  }

  function toggleEntry(entryId: string) {
    if (!group) return;
    const has = group.entryIds.includes(entryId);
    update({
      entryIds: has
        ? group.entryIds.filter((x) => x !== entryId)
        : [...group.entryIds, entryId],
    });
  }

  return (
    <div className="grid2" style={{ alignItems: "start" }}>
      <Panel
        title={
          <>
            网状引用
            <span
              className="q"
              title="特殊条目依靠常驻条目就能理解时，不需要网状引用；只有一个定义不常驻、AI 理解时可能找不到触发词时，才需要网状引用"
            >
              ?
            </span>
          </>
        }
        flush
        actions={
          <>
            <Tag>{groups.length}</Tag>
            <Button size="sm" onClick={add}>
              + 组
            </Button>
          </>
        }
      >
        <div className="list">
          {groups.length === 0 ? (
            <Empty
              icon="⬡"
              title="还没有引用组"
              desc="把互相依赖的几条世界书绑在一起"
            />
          ) : (
            groups.map((g) => (
              <button
                key={g.id}
                className={g.id === group?.id ? "list-item active" : "list-item"}
                onClick={() => setActiveId(g.id)}
              >
                <span className="list-main">
                  <span className="list-title">{g.name || "（未命名组）"}</span>
                  <span className="list-desc">
                    {g.entryIds.length > 0
                      ? `${g.entryIds.length} 条`
                      : "还没选条目"}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </Panel>

      <div>
        {group ? (
          <Panel
            title={`编辑 · ${group.name || "未命名组"}`}
            actions={
              <Button size="sm" variant="danger" onClick={() => remove(group.id)}>
                删除
              </Button>
            }
          >
            <Field label="组名" hint="只给你自己看">
              <input
                className="input"
                value={group.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </Field>

            <div className="divider" />

            <div className="note" style={{ marginBottom: 8 }}>
              勾上的条目算作一组：正文里命中其中任意一条，**整组一起**塞进上下文。
            </div>

            {entries.length === 0 ? (
              <Empty icon="⬡" title="世界书里还没有条目" />
            ) : (
              <div className="list">
                {entries.map((e) => {
                  const on = group.entryIds.includes(e.id);
                  return (
                    <button
                      key={e.id}
                      className={on ? "list-item active" : "list-item"}
                      onClick={() => toggleEntry(e.id)}
                    >
                      <span className="list-main">
                        <span className="list-title">
                          {on ? "☑" : "☐"} {e.comment || "（未命名）"}
                        </span>
                        <span className="list-desc">
                          {e.constant
                            ? "常驻"
                            : e.keys.length
                              ? e.keys.join(" / ")
                              : "无触发词"}
                        </span>
                      </span>
                      {!e.enabled ? (
                        <span className="list-end">
                          <Tag>已停用</Tag>
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </Panel>
        ) : (
          <Panel title="编辑">
            <Empty icon="⬡" title="选一个组" desc="或点左边「+ 组」新建。" />
          </Panel>
        )}
      </div>
    </div>
  );
}
