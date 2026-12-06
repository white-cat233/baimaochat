import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, buildMessages, streamChat } from "../api";
import { parseBeat, tidyDialogue } from "../format";
import type { Store } from "../store";
import type { Beat, Chapter } from "../types";
import { worldLabel } from "../world";
import { Button, Empty, Field, Panel, Slider, Tag } from "../ui";

function BeatBody({ text, highlight }: { text: string; highlight: boolean }) {
  const segs = useMemo(() => parseBeat(text), [text]);
  if (!highlight) return <>{text}</>;
  return (
    <>
      {segs.map((s, i) =>
        s.type === "say" ? (
          <span key={i} className="said">
            {s.text}
          </span>
        ) : (
          <span key={i}>{s.text}</span>
        )
      )}
    </>
  );
}

export function WriteView({ store }: { store: Store }) {
  const {
    state,
    world,
    setParams,
    setActiveWorld,
    addBeat,
    appendBeat,
    updateBeat,
    dropBeat,
    addCharacter,
  } = store;

  const [chapterId, setChapterId] = useState<string>(world.chapters[0]?.id ?? "");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ beatId: string; text: string } | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openerText, setOpenerText] = useState("");
  const [openerSpeaker, setOpenerSpeaker] = useState("__me__");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const aborter = useRef<AbortController | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const style = state.settings.format.dialogueStyle;
  const highlight = state.settings.format.highlightDialogue;
  const provider = state.settings.providers.find((p) => p.id === state.settings.activeProviderId);
  const apiReady = Boolean(provider?.baseUrl.trim() && provider?.model.trim());
  const ready = apiReady;

  const chapter: Chapter | undefined =
    world.chapters.find((c) => c.id === chapterId) ?? world.chapters[0];

  // 换世界时重置
  useEffect(() => {
    setChapterId(world.chapters[0]?.id ?? "");
    setDraft("");
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world.id]);

  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chapter?.beats.length, streaming]);

  useEffect(() => {
    return () => aborter.current?.abort();
  }, []);

  function stop() {
    aborter.current?.abort();
    aborter.current = null;
    setStreaming(false);
  }

  function visible(b: Beat) {
    return b.text;
  }

  async function continueAi() {
    if (!chapter || streaming) return;
    setError(null);
    const chap = chapter;
    const beatId = addBeat(chap.id, "ai", "");
    setStreaming(true);

    if (!ready || !provider) {
      setTimeout(() => {
        updateBeat(chap.id, beatId, {
          text: "（还没配接口。去「设置 → 接口」填一个。）",
        });
        setStreaming(false);
      }, 300);
      return;
    }

    const ctrl = new AbortController();
    aborter.current = ctrl;
    try {
      const messages = buildMessages({
        settings: state.settings,
        world,
        chapter: chap,
        params: world.params,
      });
      await streamChat({
        provider,
        proxyUrl: state.settings.proxyUrl,
        messages,
        params: world.params,
        signal: ctrl.signal,
        onDelta: (d) => appendBeat(chap.id, beatId, d),
      });
    } catch (e) {
      const err = e as ApiError;
      if (err.kind !== "aborted") {
        setError([err.message, err.detail].filter(Boolean).join("\n"));
        updateBeat(chap.id, beatId, { text: "（这一条没接上，见下方提示）" });
      }
      if (err.kind === "aborted") {
        // 中止后如果没写出任何东西，就把空回合撤掉
        const now = store.world.chapters.find((c) => c.id === chap.id);
        const beat = now?.beats.find((b) => b.id === beatId);
        if (beat && !beat.text.trim()) dropBeat(chap.id, beatId);
      }
    } finally {
      aborter.current = null;
      setStreaming(false);
    }
  }

  function submit(send: boolean) {
    const text = draft.trim();
    if (!chapter || !text) return;
    addBeat(chapter.id, "user", text);
    setDraft("");
    inputRef.current?.focus();
    if (send) void continueAi();
  }

  /** 重新回复：删掉最后一条 AI 回复，重新扮演 */
  function regenerate() {
    if (!chapter || streaming) return;
    const last = [...chapter.beats].reverse().find((b) => b.author === "ai");
    if (!last) {
      void continueAi();
      return;
    }
    dropBeat(chapter.id, last.id);
    setTimeout(() => void continueAi(), 60);
  }

  /** 开场：谁来写第一句，由写的人自己定 */
  function startOpener() {
    const text = openerText.trim();
    if (!chapter || !text) return;
    let author: "user" | "ai" = "user";
    let speaker = world.persona.name;
    if (openerSpeaker === "__scene__") {
      author = "ai";
      speaker = "旁白";
    } else if (openerSpeaker !== "__me__") {
      author = "ai";
      speaker = openerSpeaker;
    }
    const id = addBeat(chapter.id, author, text);
    updateBeat(chapter.id, id, { speaker });
    setOpenerText("");
  }

  const lastBeatIsAi = chapter?.beats[chapter.beats.length - 1]?.author === "ai";
  const hasText = Boolean(draft.trim());

  return (
    <div className="writer">
      <div>
        <section className="panel">
          <header className="panel-head">
            <select
              className="select world-picker"
              value={world.id}
              onChange={(e) => setActiveWorld(e.target.value)}
              title="更换世界"
            >
              {state.worlds.map((w) => (
                <option key={w.id} value={w.id}>
                  {worldLabel(w)}
                </option>
              ))}
            </select>
            <span className="spacer" />
            <Tag tone="accent">你 {world.persona.name || "—"}</Tag>
          </header>

          <div className="panel-body">
            {chapter ? (
              <>
                <div className="beats" ref={feedRef}>
                  {chapter.beats.length === 0 ? (
                    <div className="opener">
                      <p className="note" style={{ marginTop: 0 }}>
                        写第一句。选一下这句是谁说的——它决定故事从谁开始。
                      </p>
                      <textarea
                        className="textarea prose"
                        style={{ minHeight: 110 }}
                        value={openerText}
                        onChange={(e) => setOpenerText(e.target.value)}
                        autoFocus
                      />
                      <div className="row" style={{ marginTop: 8, gap: 8 }}>
                        <select
                          className="select"
                          style={{ width: "auto", minHeight: 38, fontSize: 14, padding: "4px 10px" }}
                          value={openerSpeaker}
                          onChange={(e) => setOpenerSpeaker(e.target.value)}
                        >
                          <option value="__me__">{world.persona.name || "我"}（我）</option>
                          {world.cards
                            .filter((c) => c.data.name !== world.persona.name)
                            .map((c) => (
                              <option key={c.data.name} value={c.data.name}>
                                {c.data.name}
                              </option>
                            ))}
                          <option value="__scene__">旁白 / 场景</option>
                        </select>
                        <Button variant="primary" onClick={startOpener} disabled={!openerText.trim()}>
                          从这句开始
                        </Button>
                      </div>
                    </div>
                  ) : (
                    chapter.beats.map((b) => (
                      <article key={b.id} className={`beat ${b.author}`}>
                        <div className="beat-who">
                          {b.speaker || (b.author === "user" ? world.persona.name : "AI")}
                          <span className="beat-time">
                            {new Date(b.createdAt).toLocaleTimeString("zh-CN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          {!streaming && editing?.beatId !== b.id ? (
                            <>
                              <button
                                className="beat-edit"
                                onClick={() => setEditing({ beatId: b.id, text: b.text })}
                                title="改这一段"
                              >
                                ✎
                              </button>
                              <button
                                className="beat-edit"
                                onClick={() => chapter && dropBeat(chapter.id, b.id)}
                                title="删这一条"
                              >
                                ✕
                              </button>
                            </>
                          ) : null}
                        </div>

                        {editing?.beatId === b.id ? (
                          <>
                            <textarea
                              className="textarea prose"
                              style={{ minHeight: 130 }}
                              value={editing.text}
                              autoFocus
                              onChange={(e) => setEditing({ beatId: b.id, text: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                                  e.preventDefault();
                                  updateBeat(chapter.id, b.id, { text: editing.text });
                                  setEditing(null);
                                }
                                if (e.key === "Escape") setEditing(null);
                              }}
                            />
                            <div className="row tight" style={{ marginTop: 8 }}>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  updateBeat(chapter.id, b.id, { text: editing.text });
                                  setEditing(null);
                                }}
                              >
                                保存
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  setEditing({
                                    beatId: b.id,
                                    text: tidyDialogue(editing.text, style),
                                  })
                                }
                                title="给括号补句末标点"
                              >
                                补标点
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                                取消
                              </Button>
                            </div>
                          </>
                        ) : (
                          <div
                            className="beat-text"
                            onDoubleClick={() => setEditing({ beatId: b.id, text: b.text })}
                            title="双击改这段"
                          >
                            <BeatBody text={visible(b)} highlight={highlight} />
                            {!b.text && b.author === "ai" && streaming ? "…" : null}
                          </div>
                        )}
                      </article>
                    ))
                  )}
                </div>

                <div className="composer">
                  <textarea
                    ref={inputRef}
                    className="textarea prose"
                    style={{ minHeight: 92 }}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        submit(true);
                      }
                    }}
                  />

                  <div className="composer-actions">
                    <Button
                      variant="primary"
                      onClick={() => (streaming ? stop() : submit(true))}
                      disabled={streaming ? false : !hasText}
                    >
                      {streaming ? "停止" : "发送"}
                    </Button>
                    <Button
                      onClick={regenerate}
                      disabled={streaming || !lastBeatIsAi || !ready}
                      title="删掉最后一条回复，重新生成"
                    >
                      重新回复
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => void continueAi()}
                      disabled={streaming || !ready}
                      title="不写，让它自己往下演"
                    >
                      主动接话
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => submit(false)}
                      disabled={!hasText}
                      title="只发送，没有回复"
                    >
                      只记录
                    </Button>
                  </div>

                  {error ? (
                    <p className="note" style={{ color: "#e79b9b", whiteSpace: "pre-wrap" }}>
                      {error}
                    </p>
                  ) : null}
                </div>
              </>
            ) : (
              <Empty icon="✎" title="还没有对话" />
            )}
          </div>
        </section>
      </div>

      <div>
        <Panel title="回复">
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Slider
              label="露骨度"
              value={world.params.explicitness}
              hint={
                "亲密场景有多敢写\n\n" +
                "0~3：只写气氛和距离\n" +
                "4~6：写到接触、脱衣\n" +
                "7~9：过程、身体反应、动作\n" +
                "10：没有修饰的情况下写器官\n\n" +
                "推荐 4~8。\n" +
                "拉到 10 容易被服务端拦截 —— 本地软件做不到干扰服务端。"
              }
              onChange={(v) => setParams({ explicitness: v })}
            />
            <Slider
              label="文学性"
              value={world.params.literaryDensity}
              hint={
                "控制用词的密度和句子节奏\n\n" +
                "低：白描、短句、动作\n" +
                "高：长句、比喻、气氛\n\n" +
                "推荐 5~7。"
              }
              onChange={(v) => setParams({ literaryDensity: v })}
            />
            <Slider
              label="篇幅"
              value={world.params.targetLength}
              min={80}
              max={500}
              step={20}
              suffix=" 字"
              hint={"推荐 250~350 字。\n多了会水字数，看需求调。"}
              onChange={(v) => setParams({ targetLength: v })}
            />
            <Slider
              label="温度"
              value={world.params.temperature}
              min={0}
              max={2}
              step={0.05}
              hint={
                "越低就越平稳，越高就越发散。\n\n" +
                "推荐 0.8~1.0。\n" +
                "就故事而言，不建议低于 0.5 或是高于 1.7。"
              }
              onChange={(v) => setParams({ temperature: v })}
            />

            <Field
              label={
                <>
                  语气关键词
                  <span className="q" title="故事的整体风格，例如冰冷、潮湿、温暖等">
                    ?
                  </span>
                </>
              }
              hint="逗号分隔，跟世界绑定"
            >
              <input
                className="input"
                value={world.params.tone.join(", ")}
                onChange={(e) =>
                  setParams({
                    tone: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </Field>
          </div>
        </Panel>

        <Panel title={`加角色 · ${world.name}`}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input
              className="input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="名字"
              onKeyDown={(e) => {
                if (e.key === "Enter" && newName.trim()) {
                  addCharacter(newName, newDesc);
                  setNewName("");
                  setNewDesc("");
                }
              }}
            />
            <textarea
              className="textarea"
              style={{ minHeight: 64 }}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="一句话设定，可以留空，之后再补"
            />
            <Button
              block
              variant="primary"
              disabled={!newName.trim()}
              onClick={() => {
                addCharacter(newName, newDesc);
                setNewName("");
                setNewDesc("");
              }}
            >
              加到「{world.name}」
            </Button>
            <p className="note" style={{ margin: 0 }}>
              只加到正在玩的这个世界，别的世界不受影响。
            </p>
            {world.cards.filter((c) => c.data.name !== world.persona.name).length > 0 ? (
              <div className="row tight">
                {world.cards
                  .filter((c) => c.data.name !== world.persona.name)
                  .map((c) => (
                    <Tag key={c.data.name}>{c.data.name}</Tag>
                  ))}
              </div>
            ) : null}
          </div>
        </Panel>
      </div>
    </div>
  );
}
