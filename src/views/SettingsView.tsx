import { useState } from "react";
import { testProvider } from "../api";
import { idbSet, STATE_KEY } from "../db";
import { STYLE_SAMPLE, normalizeDialogue } from "../format";
import type { Store } from "../store";
import type { DialogueStyle, ProviderCfg } from "../types";
import { Button, Check, ConfirmDialog, Empty, Field, Panel, Slider, Tag } from "../ui";

const STYLES: { id: DialogueStyle; label: string; hint: string }[] = [
  { id: "「」", label: "「」", hint: "直角引号，中文小说常用" },
  { id: "[]", label: "[ ]", hint: "方括号，输入最快" },
  { id: "（）", label: "（ ）", hint: "全角括号" },
];

export function SettingsView({ store }: { store: Store }) {
  const { state, world, patchSettings, resetAll, updateActive } = store;
  const s = state.settings;
  const [testing, setTesting] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, string>>({});
  const [importText, setImportText] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [quotaWarn, setQuotaWarn] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  function saveProvider(next: ProviderCfg) {
    patchSettings({
      providers: s.providers.map((p) => (p.id === next.id ? next : p)),
    });
  }

  function addProvider() {
    const id = `p-${Date.now()}`;
    const next: ProviderCfg = {
      id,
      label: "新接口",
      baseUrl: "",
      model: "",
      apiKey: "",
      enabled: true,
    };
    patchSettings({ providers: [...s.providers, next] });
  }

  function removeProvider(id: string) {
    const rest = s.providers.filter((p) => p.id !== id);
    patchSettings({
      providers: rest,
      activeProviderId: s.activeProviderId === id ? (rest[0]?.id ?? "") : s.activeProviderId,
    });
  }

  async function runTest(p: ProviderCfg) {
    setTesting(p.id);
    setTestResult((r) => ({ ...r, [p.id]: "测试中…" }));
    const res = await testProvider(p, s.proxyUrl);
    setTestResult((r) => ({
      ...r,
      [p.id]: res.ok ? `通 ✅ ${res.ms.toFixed(0)}ms · ${res.note}` : `失败 ❌ ${res.note}`,
    }));
    setTesting(null);
  }

  function exportAll() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `baomao-chat-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importAll() {
    try {
      const parsed = JSON.parse(importText);
      if (!parsed?.worlds?.length) throw new Error("结构不对：没有 worlds");
      // 真正在用的是 IndexedDB，localStorage 那条路早就废弃了
      await idbSet(STATE_KEY, parsed);
      try {
        localStorage.removeItem("baomao-chat:v2");
      } catch {
        /* ignore */
      }
      location.reload();
    } catch (e) {
      alert("导入失败：" + (e as Error).message);
    }
  }

  return (
    <>
    <div className="grid2" style={{ alignItems: "start" }}>
      <div>
        {/* ── 接口 ── */}
        <Panel
          title="接口 · API"
          actions={
            <Button size="sm" onClick={addProvider}>
              + 接口
            </Button>
          }
        >
          <p className="note" style={{ marginTop: 0 }}>
            填 OpenAI 兼容端点。<b>写作台</b>点「AI 接」时用这里选中的接口。key 明文存在本机浏览器里，别把导出的数据发人。
          </p>

          <Field label="本地代理前缀" hint="选填，用来绕开 CORS">
            <input
              className="input"
              value={s.proxyUrl}
              placeholder="留空则直连；例：http://127.0.0.1:3000/proxy"
              onChange={(e) => patchSettings({ proxyUrl: e.target.value })}
            />
          </Field>

          <div className="divider" />

          {s.providers.length === 0 ? (
            <Empty icon="⇄" title="还没有接口" desc="点右上角「+ 接口」加一个。" />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {s.providers.map((p) => {
                const active = p.id === s.activeProviderId;
                return (
                  <div
                    key={p.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: `1px solid ${active ? "rgba(217,139,95,.45)" : "var(--line-soft)"}`,
                      background: active ? "rgba(217,139,95,.06)" : "transparent",
                    }}
                  >
                    <div className="row" style={{ alignItems: "center", marginBottom: 8 }}>
                      <Tag tone={active ? "accent" : undefined}>{active ? "使用中" : "待用"}</Tag>
                      {!active ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => patchSettings({ activeProviderId: p.id })}
                        >
                          设为当前
                        </Button>
                      ) : null}
                      <span className="spacer" />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => runTest(p)}
                        disabled={testing === p.id}
                      >
                        {testing === p.id ? "测试中…" : "测一下"}
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => removeProvider(p.id)}>
                        删
                      </Button>
                    </div>

                    <div className="grid2" style={{ gap: 10 }}>
                      <Field label="名称">
                        <input
                          className="input"
                          value={p.label}
                          onChange={(e) => saveProvider({ ...p, label: e.target.value })}
                        />
                      </Field>
                      <Field label="模型">
                        <input
                          className="input"
                          value={p.model}
                          placeholder="deepseek-chat / gpt-4o-mini / qwen2.5:14b"
                          onChange={(e) => saveProvider({ ...p, model: e.target.value })}
                        />
                      </Field>
                    </div>
                    <Field label="Base URL" hint="通常以 /v1 结尾">
                      <input
                        className="input"
                        value={p.baseUrl}
                        placeholder="https://api.deepseek.com/v1"
                        onChange={(e) => saveProvider({ ...p, baseUrl: e.target.value })}
                      />
                    </Field>
                    <Field
                      label="API Key"
                      hint={p.apiKey.trim() ? "已保存（本机明文）" : "未填"}
                    >
                      <input
                        className="input"
                        type="password"
                        value={p.apiKey}
                        placeholder="sk-…"
                        onChange={(e) => saveProvider({ ...p, apiKey: e.target.value })}
                      />
                    </Field>
                    {testResult[p.id] ? (
                      <p className="note" style={{ marginBottom: 0 }}>
                        {testResult[p.id]}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* ── 格式 ── */}
        <Panel title="写作格式">
          <p className="note" style={{ marginTop: 0 }}>
            规矩：<b>动作直接写</b>，<b>说的话用标记框起来</b>。标记外的都是叙述。
          </p>

          <div className="row" style={{ gap: 8, marginBottom: 12 }}>
            {STYLES.map((st) => (
              <Button
                key={st.id}
                size="sm"
                variant={s.format.dialogueStyle === st.id ? "primary" : "default"}
                onClick={() => patchSettings({ format: { ...s.format, dialogueStyle: st.id } })}
                title={st.hint}
              >
                {st.label}
              </Button>
            ))}
          </div>

          <div
            className="prose-output"
            style={{ minHeight: 0, maxHeight: "none", fontSize: 15, lineHeight: 1.9 }}
          >
            {STYLE_SAMPLE[s.format.dialogueStyle]}
          </div>

          <div className="row" style={{ marginTop: 12, gap: 8 }}>
            <Check
              checked={s.format.highlightDialogue}
              onChange={(v) => patchSettings({ format: { ...s.format, highlightDialogue: v } })}
            >
              渲染时给对话染色
            </Check>
          </div>

          <div className="divider" />
          <Field label="统一现有章节的标记" hint="把三种标记都换成当前选中的">
            <select
              className="select"
              value=""
              onChange={(e) => {
                const target = e.target.value as DialogueStyle;
                if (!target) return;
                const chapters = world.chapters.map((c) => ({
                  ...c,
                  beats: c.beats.map((b) => ({
                    ...b,
                    text: normalizeDialogue(b.text, target),
                  })),
                }));
                updateActive((w) => ({ ...w, chapters }));
                patchSettings({ format: { ...s.format, dialogueStyle: target } });
              }}
            >
              <option value="">选一个目标格式…</option>
              <option value="「」">全部换成 「」</option>
              <option value="[]">全部换成 [ ]</option>
              <option value="（）">全部换成 （ ）</option>
            </select>
          </Field>
        </Panel>
      </div>

      <div>
        {/* ── 窗口 ── */}
        <Panel title="窗口">
          <Check
            checked={s.fullscreen}
            onChange={(v) => patchSettings({ fullscreen: v })}
          >
            全屏
          </Check>
          <p className="note" style={{ marginBottom: 0 }}>
            调完立即生效；下次启动会记住。也可以随时按 <b>F11</b> 切换。
          </p>
        </Panel>

        {/* ── 默认参数 ── */}
        <Panel
          title="上下文"
          actions={<Tag>{world.chapters[0]?.beats.length ?? 0} 条记录</Tag>}
        >
          <p className="note" style={{ marginTop: 0 }}>
            每次请求带多少条历史。一条 = 你的一次发言 或 它的一次回复。
            <br />
            超出的部分<b>不会</b>发给模型，也就是它会忘掉。
          </p>
          <Slider
            label="带多少条"
            value={s.contextBeats}
            min={6}
            max={120}
            step={2}
            suffix=" 条"
            onChange={(v) => patchSettings({ contextBeats: v })}
          />
          <p className="note" style={{ marginBottom: 0 }}>
            约 {(s.contextBeats / 2).toFixed(0)} 轮对话。数字越大越贵，40 条约 4000 token。
          </p>

          <div className="divider" />

          <p className="note" style={{ marginTop: 0 }}>
            世界书每轮最多塞几条。常驻条目每轮必发，触发的按命中来。
          </p>
          <Field label="总占用名额" hint="常驻 + 触发 的上限">
            <input
              className="input"
              type="number"
              min={1}
              max={30}
              value={world.worldbook.maxEntries}
              onChange={(e) => {
                setQuotaWarn(true);
                const v = Math.max(1, Math.min(30, Number(e.target.value) || 8));
                updateActive((w) => ({
                  ...w,
                  worldbook: { ...w.worldbook, maxEntries: v },
                }));
              }}
              onFocus={() => setQuotaWarn(true)}
            />
          </Field>
          <Field label="常驻名额" hint="其中留几条给常驻">
            <input
              className="input"
              type="number"
              min={0}
              max={30}
              value={world.worldbook.maxConstant}
              onChange={(e) => {
                setQuotaWarn(true);
                const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
                updateActive((w) => ({
                  ...w,
                  worldbook: { ...w.worldbook, maxConstant: v },
                }));
              }}
              onFocus={() => setQuotaWarn(true)}
            />
          </Field>
          <p className="note" style={{ marginBottom: 0 }}>
            触发词名额 = 总占用名额 − 常驻名额 = 
            <b>
              {Math.max(0, world.worldbook.maxEntries - world.worldbook.maxConstant)}
            </b>
            条
          </p>

          {quotaWarn ? (
            <div className="alert-line" style={{ marginTop: 12, marginBottom: 0 }}>
              <span className="alert-tag">警告</span>
              <span>
                请优先压缩可用名额，随意修改上限可能导致 token 花费异常
              </span>
            </div>
          ) : null}
        </Panel>


        {/* ── 数据 ── */}
        <Panel
          title={
            <>
              数据
              <span
                className="q"
                title={
                  "导出：把应用打包成一个 .JSON 文件，你的世界、对话、人物卡、世界书、设置全在里面，还有你 AI 的 API key，所以请不要把导出的 .JSON 文件发给别人\n\n" +
                  "清空重来：数据全部删除，变成刚安装的样子，你 AI 的 API key 也会不见，且无法撤销\n\n" +
                  "导入：导出的 .JSON 文件以粘贴的形式覆盖当前数据，你的所有数据都会变成导入的 .JSON 文件里的样子"
                }
              >
                ?
              </span>
            </>
          }
        >
          <div className="alert-line">
            <span className="alert-tag">警告</span>
            <span>操作不当含有数据泄露风险</span>
          </div>

          <div className="row" style={{ gap: 8 }}>
            <Button size="sm" onClick={() => setExportOpen(true)}>
              导出全部
            </Button>
            <Button size="sm" variant="danger" onClick={() => setResetOpen(true)}>
              清空重来
            </Button>
          </div>
          <div className="divider" />
          <Field label="导入" hint="粘贴之前导出的 JSON">
            <textarea
              className="textarea"
              style={{ minHeight: 70, fontFamily: "monospace", fontSize: 12 }}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='{"worldbook":…}'
            />
          </Field>
          <div style={{ marginTop: 8 }}>
            <Button size="sm" onClick={importAll} disabled={!importText.trim()}>
              导入并覆盖
            </Button>
          </div>
        </Panel>
      </div>
    </div>

      {exportOpen ? (
        <ExportConfirm
          onCancel={() => setExportOpen(false)}
          onConfirm={() => {
            exportAll();
            setExportOpen(false);
          }}
        />
      ) : null}

      {resetOpen ? (
        <ConfirmDialog
          title="清空重来"
          desc={
            "删掉本机全部数据，回到刚安装的样子：所有世界、对话、人物卡、世界书都会消失，API key 也会被清掉。\n无法撤销。想留退路就先导出。"
          }
          confirmLabel="清空所有数据"
          hideSkip
          skip={false}
          onSkipChange={() => {}}
          onConfirm={() => {
            resetAll();
            setResetOpen(false);
          }}
          onCancel={() => setResetOpen(false)}
        />
      ) : null}
    </>
  );
}

/** 导出前的硬确认：必须手打 13975 才能点 */
function ExportConfirm({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [code, setCode] = useState("");
  const ok = code.trim() === "13975";

  return (
    <div className="modal-mask" onClick={onCancel}>
      <div
        className="modal danger"
        role="dialog"
        aria-modal="true"
        aria-label="导出前确认"
        onClick={(e) => e.stopPropagation()}
      >
        <h3>⚠ 导出前确认</h3>
        <div className="modal-desc">
          我明白导出文件会让我 API key 同时导出，所以我不会把文件发给别人，也不会让它暴露在公共环境。
        </div>
        <input
          className="input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="请输入：13975"
          autoFocus
          inputMode="numeric"
          onKeyDown={(e) => {
            if (e.key === "Enter" && ok) onConfirm();
          }}
        />
        <div className="modal-actions">
          <Button variant="ghost" onClick={onCancel}>
            取消
          </Button>
          <Button variant="primary" disabled={!ok} onClick={onConfirm}>
            确认导出
          </Button>
        </div>
      </div>
    </div>
  );
}
