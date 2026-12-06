import { useRef, useState } from "react";
import type { Store } from "../store";
import type { CharacterCard, World, WorldbookEntry } from "../types";
import { worldLabel } from "../world";
import { Button, Empty, Panel, Tag } from "../ui";

type Kind = "world" | "character" | "worldbook-entry" | "unknown";

interface Parsed {
  fileName: string;
  kind: Kind;
  label: string;
  payload: unknown;
}

function classify(fileName: string, raw: unknown): Parsed {
  const d = raw as Record<string, unknown> | null;
  if (!d || typeof d !== "object") {
    return { fileName, kind: "unknown", label: "不是 JSON 对象", payload: raw };
  }
  if (d.type === "world" && d.world) {
    const w = d.world as World;
    return { fileName, kind: "world", label: `世界：${w.name}`, payload: w };
  }
  if (d.type === "character" && d.card) {
    const c = d.card as CharacterCard;
    return { fileName, kind: "character", label: `人物卡：${c.data?.name ?? "?"}`, payload: c };
  }
  if (d.type === "worldbook-entry" && d.entry) {
    const e = d.entry as WorldbookEntry;
    return {
      fileName,
      kind: "worldbook-entry",
      label: `世界书：${e.comment || e.id}`,
      payload: e,
    };
  }
  // 兼容：直接丢进来一张 charX 卡
  if (d.data && typeof d.data === "object" && (d.data as { name?: string }).name) {
    return {
      fileName,
      kind: "character",
      label: `人物卡：${(d.data as { name: string }).name}`,
      payload: d as unknown as CharacterCard,
    };
  }
  return { fileName, kind: "unknown", label: "无法识别（不是本应用导出的格式）", payload: raw };
}

export function ImportView({ store }: { store: Store }) {
  const { state, patch } = store;
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<Parsed[]>([]);
  const [targetId, setTargetId] = useState(state.worlds[0]?.id ?? "");
  const [log, setLog] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const usable = items.filter((i) => i.kind !== "unknown");
  const hasWorldFile = usable.some((i) => i.kind === "world");

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    setErr(null);
    setLog([]);
    if (files.length === 0) {
      setItems([]);
      return;
    }
    const parsed: Parsed[] = [];
    for (const f of files) {
      try {
        const text = await f.text();
        parsed.push(classify(f.name, JSON.parse(text)));
      } catch {
        parsed.push({
          fileName: f.name,
          kind: "unknown",
          label: "读不出来（不是合法 JSON）",
          payload: null,
        });
      }
    }
    setItems(parsed);
    if (fileRef.current) fileRef.current.value = "";
  }

  function doImport() {
    setErr(null);
    const next: World[] = state.worlds.map((w) => ({
      ...w,
      cards: [...w.cards],
      worldbook: { ...w.worldbook, entries: [...w.worldbook.entries] },
    }));
    const notes: string[] = [];
    let target = next.find((w) => w.id === targetId) ?? next[0];

    if (!hasWorldFile && !target) {
      setErr("还没有世界可以导入进去。先建一个世界，或者导入一个世界文件。");
      return;
    }

    for (const item of usable) {
      if (item.kind === "world") {
        const w = item.payload as World;
        const id = `world-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const copy: World = {
          ...w,
          id,
          name: next.some((x) => x.name === w.name) ? `${w.name}（导入）` : w.name,
        };
        next.push(copy);
        notes.push(`新增世界：${copy.name}`);
        if (!target) target = copy;
        continue;
      }

      if (!target) continue;
      const idx = next.findIndex((w) => w.id === target!.id);
      const cur = next[idx];

      if (item.kind === "character") {
        const card = item.payload as CharacterCard;
        const name = card.data?.name;
        if (!name) {
          notes.push(`${item.fileName}：没有名字，跳过`);
          continue;
        }
        if (cur.cards.some((c) => c.data.name === name)) {
          notes.push(`「${name}」已存在于 ${cur.name}，跳过`);
          continue;
        }
        next[idx] = { ...cur, cards: [...cur.cards, card] };
        notes.push(`人物卡「${name}」→ ${cur.name}`);
        target = next[idx];
        continue;
      }

      if (item.kind === "worldbook-entry") {
        const e = item.payload as WorldbookEntry;
        const copy: WorldbookEntry = {
          ...e,
          id: `wb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        };
        next[idx] = {
          ...cur,
          worldbook: { ...cur.worldbook, entries: [...cur.worldbook.entries, copy] },
        };
        notes.push(`世界书「${copy.comment || copy.id}」→ ${cur.name}`);
        target = next[idx];
      }
    }

    if (notes.length === 0) {
      setErr("没有任何东西被导入。");
      return;
    }

    patch({ worlds: next });
    setLog(notes);
    setItems([]);
  }

  return (
    <div>
      <Panel
        title="选文件"
        actions={
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            选择 .json
          </Button>
        }
      >
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          multiple
          style={{ display: "none" }}
          onChange={onPick}
        />

        <p className="note" style={{ marginTop: 0 }}>
          可以一次选多个。支持三种文件：整个世界、单张人物卡、单条世界书条目，JSON 文件由导出页面生成
        </p>

        {items.length === 0 ? (
          <Empty icon="⤓" title="还没选文件" desc="点右上角「选择 .json」" />
        ) : (
          <div className="list">
            {items.map((it) => (
              <div key={it.fileName} className="list-item" style={{ cursor: "default" }}>
                <span className="list-main">
                  <span className="list-title">{it.label}</span>
                  <span className="list-desc">{it.fileName}</span>
                </span>
                <span className="list-end">
                  {it.kind === "unknown" ? (
                    <Tag tone="danger">跳过</Tag>
                  ) : (
                    <Tag tone="ok">
                      {it.kind === "world"
                        ? "世界"
                        : it.kind === "character"
                          ? "人物卡"
                          : "世界书"}
                    </Tag>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="导入到哪">
        <div className="row" style={{ alignItems: "center", gap: 8 }}>
          <select
            className="select"
            style={{ width: "auto", minHeight: 36, fontSize: 14, padding: "4px 10px" }}
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            disabled={hasWorldFile && state.worlds.length === 0}
          >
            {state.worlds.map((w) => (
              <option key={w.id} value={w.id}>
                {worldLabel(w)}
              </option>
            ))}
          </select>
          <Button
            variant="primary"
            disabled={usable.length === 0}
            onClick={doImport}
          >
            导入 {usable.length} 个文件
          </Button>
        </div>
        <p className="note" style={{ marginBottom: 0 }}>
          人物卡和世界书会加进上面选中的世界；世界文件（非世界书条目）会作为一个新世界加进来。
          重名的人物卡会被跳过，不会覆盖
        </p>

        {err ? (
          <p className="note" style={{ color: "#e79b9b", marginBottom: 0 }}>
            {err}
          </p>
        ) : null}

        {log.length > 0 ? (
          <div style={{ marginTop: 12 }}>
            <div className="alert-line" style={{ marginBottom: 8 }}>
              <span className="alert-tag">完成</span>
              <span>导入了 {log.length} 项</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.8 }}>
              {log.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
