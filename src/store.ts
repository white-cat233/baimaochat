import { useCallback, useEffect, useMemo, useState } from "react";
import { idbDel, idbGet, idbSet, STATE_KEY } from "./db";
import { appendCharacter } from "./world";
import type {
  AppSettings,
  AppState,
  Beat,
  Chapter,
  CharacterCard,
  GenerationParams,
  Persona,
  World,
} from "./types";
import SEED_EXAMPLE from "./seed-example.json";

const STORAGE_KEY = "baomao-chat:v2";
/** 旧版本用过的 key，按顺序尝试；读到就搬到新 key 下 */
const LEGACY_KEYS = ["story-forge:v2", "story-forge:v1", "baomao-chat:v1"];

/* ── 默认值 ─────────────────────────────────────────────── */

const DEFAULT_PARAMS: GenerationParams = {
  explicitness: 5,
  literaryDensity: 6,
  targetLength: 260,
  tone: ["潮湿", "克制", "暗涌"],
  temperature: 0.9,
  topP: 0.95,
};

function seedSettings(): AppSettings {
  return {
    providers: [
      {
        id: "p-deepseek",
        label: "DeepSeek 官方",
        baseUrl: "https://api.deepseek.com/v1",
        model: "deepseek-chat",
        apiKey: "",
        enabled: true,
      },
      {
        id: "p-ollama",
        label: "本地 Ollama",
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "qwen2.5:14b",
        apiKey: "",
        enabled: false,
      },
    ],
    activeProviderId: "p-deepseek",
    proxyUrl: "",
    format: { dialogueStyle: "（）", highlightDialogue: true },
    contextBeats: 40,
    fullscreen: false,
    exportDir: "",
  };
}

/* ── 示例世界 ───────────────────────────────────────────── */


/** 一个空白世界：没有任何预置人物、世界书或对话 */
function makeBlankWorld(): World {
  const now = new Date().toISOString();
  return {
    id: newId("world"),
    name: "新世界",
    note: "",
    persona: { name: "", gender: "", identity: "", appearance: "" },
    params: { ...DEFAULT_PARAMS },
    worldbook: { name: "世界书", scanDepth: 4, budgetRatio: 0.35, recursive: false, maxEntries: 8, maxConstant: 3, entries: [] },
    cards: [],
    groups: [],
    chapters: [],
    createdAt: now,
    updatedAt: now,
  };
}

function seed(): AppState {
  const now = new Date().toISOString();
  const s = SEED_EXAMPLE as unknown as {
    name: string;
    note: string;
    persona: Persona;
    params: GenerationParams;
    worldbook: World["worldbook"];
    cards: CharacterCard[];
    groups: World["groups"];
  };

  const w: World = {
    id: newId("world"),
    name: s.name,
    note: s.note ?? "",
    persona: s.persona,
    params: clampParams(s.params),
    worldbook: {
      ...s.worldbook,
      maxEntries: s.worldbook.maxEntries ?? 8,
      maxConstant: s.worldbook.maxConstant ?? 3,
      entries: s.worldbook.entries,
    },
    cards: s.cards,
    groups: s.groups ?? [],
    chapters: [makeChapter()],
    createdAt: now,
    updatedAt: now,
  };
  return {
    worlds: [w],
    activeWorldId: w.id,
    settings: seedSettings(),
  };
}
/** 老版本把 worldbook / cards / chapters 放在顶层，这里包成一个世界 */
function migrateLegacy(raw: unknown): AppState | null {
  if (!raw || typeof raw !== "object") return null;
  const old = raw as Record<string, unknown>;
  if (!old.worldbook) return null;

  const now = new Date().toISOString();
  const chapters = Array.isArray(old.chapters)
    ? (old.chapters as Chapter[]).map((c) =>
        Array.isArray(c.beats) && c.beats.length > 0
          ? c
          : {
              ...c,
              beats: c.body
                ? [
                    {
                      id: `bt-legacy-${c.id}`,
                      author: "user" as const,
                      text: c.body,
                      createdAt: c.createdAt,
                    },
                  ]
                : [],
            }
      )
    : [];

  const cards = (Array.isArray(old.cards) ? old.cards : []) as CharacterCard[];

  const world: World = {
    id: `world-${Date.now()}`,
    name: (old.worldbook as { name?: string })?.name || "旧世界",
    note: "从旧数据迁移",
    persona: {
      name: cards[1]?.data.name ?? "我",
      gender: "",
      identity: "",
      appearance: "",
    },
    params: { ...DEFAULT_PARAMS },
    worldbook: old.worldbook as World["worldbook"],
    cards,
    groups: [],
    chapters,
    createdAt: now,
    updatedAt: now,
  };

  const base = seed();
  return {
    ...base,
    worlds: [
      { ...world, params: clampParams((old.params as Partial<GenerationParams>) ?? undefined) },
    ],
    activeWorldId: world.id,
    settings: {
      ...base.settings,
      ...((old.settings as Partial<AppSettings>) ?? {}),
      format: { ...base.settings.format, ...((old.settings as AppSettings)?.format ?? {}) },
      contextBeats: num(
        (old.settings as AppSettings)?.contextBeats,
        base.settings.contextBeats,
        6,
        120
      ),
    },
  };
}

/** 把读到的数据补成完整状态（缺字段用 seed 兜底） */
function normalize(parsed: Partial<AppState>): AppState {
  const base = seed();
  return {
    ...base,
    ...parsed,
    // 参数现在挂在世界上：旧存档没有就从默认值补齐
    worlds: (parsed.worlds ?? base.worlds).map((w) => ({
      ...w,
      params: clampParams(w.params),
      groups: Array.isArray(w.groups) ? w.groups : [],
      worldbook: {
        ...w.worldbook,
        maxEntries: num(w.worldbook?.maxEntries, 8, 1, 30),
        maxConstant: num(w.worldbook?.maxConstant, 3, 0, 30),
      },
    })),
    settings: {
      ...base.settings,
      ...(parsed.settings ?? {}),
      format: { ...base.settings.format, ...(parsed.settings?.format ?? {}) },
      contextBeats: num(parsed.settings?.contextBeats, base.settings.contextBeats, 6, 120),
      fullscreen: parsed.settings?.fullscreen === true,
      exportDir: typeof parsed.settings?.exportDir === "string" ? parsed.settings.exportDir : "",
    },
  };
}

function load(): AppState {
  try {
    // 依次试：新 key → 旧 key。读到就顺手搬到新 key 下，下次直接命中。
    const keys = [STORAGE_KEY, ...LEGACY_KEYS];
    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      let parsed: Partial<AppState>;
      try {
        parsed = JSON.parse(raw) as Partial<AppState>;
      } catch {
        continue;
      }
      if (!parsed?.worlds?.length) continue;

      const merged = normalize(parsed);

      if (key !== STORAGE_KEY) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          localStorage.removeItem(key);
        } catch {
          /* 配额满了就先不搬，下次再说 */
        }
      }
      return merged;
    }

    // 更老的结构：worldbook 在顶层，包成一个世界
    for (const key of LEGACY_KEYS) {
      const legacy = localStorage.getItem(key);
      if (!legacy) continue;
      const migrated = migrateLegacy(JSON.parse(legacy));
      if (migrated) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        localStorage.removeItem(key);
        return migrated;
      }
    }
  } catch {
    /* 坏数据就当没有 */
  }
  return seed();
}

/* ── 工具 ───────────────────────────────────────────────── */

/** 数值兜底：旧数据可能存着 4000 字这种超范围值 */
function num(v: unknown, fallback: number, min: number, max: number) {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampParams(p: Partial<GenerationParams> | undefined): GenerationParams {
  const base = DEFAULT_PARAMS;
  return {
    explicitness: num(p?.explicitness, base.explicitness, 0, 10),
    literaryDensity: num(p?.literaryDensity, base.literaryDensity, 0, 10),
    targetLength: num(p?.targetLength, base.targetLength, 60, 500),
    tone: Array.isArray(p?.tone) ? p.tone : base.tone,
    temperature: num(p?.temperature, base.temperature, 0, 2),
    topP: num(p?.topP, base.topP, 0, 1),
  };
}

function withBeats(c: Chapter, beats: Beat[]): Chapter {
  const body = beats.map((b) => b.text.trim()).filter(Boolean).join("\n\n");
  return {
    ...c,
    beats,
    body,
    wordCount: body.replace(/\s/g, "").length,
    updatedAt: new Date().toISOString(),
  };
}

function newId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/** 每个世界天生带一段对话，否则新建世界进去是空的又没有入口 */
function makeChapter(): Chapter {
  const now = new Date().toISOString();
  return {
    id: newId("ch"),
    beats: [],
    body: "",
    wordCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/* ── Store ─────────────────────────────────────────────── */

export function useAppStore() {
  const [state, setState] = useState<AppState>(load);
  const [hydrated, setHydrated] = useState(false);

  // 启动时从 IndexedDB 读；读到就替换掉 localStorage / seed 的初值
  useEffect(() => {
    let cancelled = false;
    idbGet<AppState>(STATE_KEY)
      .then((saved) => {
        if (cancelled) return;
        if (saved && Array.isArray(saved.worlds) && saved.worlds.length > 0) {
          setState(normalize(saved));
        }
        setHydrated(true);
      })
      .catch(() => setHydrated(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // 有变化就写回 IndexedDB；写成功后把旧 localStorage 清掉，完成迁移
  useEffect(() => {
    if (!hydrated) return;
    const id = setTimeout(() => {
      idbSet(STATE_KEY, state)
        .then(() => {
          try {
            localStorage.removeItem(STORAGE_KEY);
            for (const k of LEGACY_KEYS) localStorage.removeItem(k);
          } catch {
            /* 清不掉也无所谓，下次还会再写一遍 */
          }
        })
        .catch(() => {
          /* 写 IDB 失败时不丢数据：内存里还在，下一次变化会重试 */
        });
    }, 400);
    return () => clearTimeout(id);
  }, [state, hydrated]);

  const patch = useCallback((next: Partial<AppState>) => {
    setState((prev) => ({ ...prev, ...next }));
  }, []);

  /** 参数跟着世界走：改的是当前这个世界的那一份 */
  const setParams = useCallback((next: Partial<GenerationParams>) => {
    setState((prev) => ({
      ...prev,
      worlds: prev.worlds.map((w) =>
        w.id === prev.activeWorldId
          ? { ...w, params: { ...w.params, ...next }, updatedAt: new Date().toISOString() }
          : w
      ),
    }));
  }, []);

  const patchSettings = useCallback((next: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...next,
        format: { ...prev.settings.format, ...(next.format ?? {}) },
      },
    }));
  }, []);

  const world: World =
    state.worlds.find((w) => w.id === state.activeWorldId) ?? state.worlds[0] ?? makeBlankWorld();

  const updateWorld = useCallback((id: string, fn: (w: World) => World) => {
    setState((prev) => ({
      ...prev,
      worlds: prev.worlds.map((w) =>
        w.id === id ? { ...fn(w), updatedAt: new Date().toISOString() } : w
      ),
    }));
  }, []);

  const updateActive = useCallback(
    (fn: (w: World) => World) => {
      updateWorld(state.activeWorldId, fn);
    },
    [state.activeWorldId, updateWorld]
  );

  /* 世界 CRUD */
  const addWorld = useCallback(() => {
    const now = new Date().toISOString();
    const draft: Pick<World, "persona"> = {
      persona: { name: "", gender: "", identity: "", appearance: "" },
    };
    const w: World = {
      id: newId("world"),
      name: "",
      note: "",
      persona: draft.persona,
      params: { ...DEFAULT_PARAMS, tone: [] },
      worldbook: { name: "世界书", scanDepth: 4, budgetRatio: 0.35, recursive: false, maxEntries: 8, maxConstant: 3, entries: [] },
      cards: [],
      groups: [],
      chapters: [makeChapter()],
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({ ...prev, worlds: [...prev.worlds, w], activeWorldId: w.id }));
    return w.id;
  }, [state.worlds.length]);

  const removeWorld = useCallback((id: string) => {    setState((prev) => {
      const rest = prev.worlds.filter((w) => w.id !== id);
      if (rest.length === 0) return prev;
      return {
        ...prev,
        worlds: rest,
        activeWorldId: prev.activeWorldId === id ? rest[0].id : prev.activeWorldId,
      };
    });
  }, []);

  const setActiveWorld = useCallback((id: string) => {
    setState((prev) => ({ ...prev, activeWorldId: id }));
  }, []);

  /* 章节与回合（都作用于当前世界） */
  const updateChapter = useCallback(
    (chapterId: string, fn: (c: Chapter) => Chapter) => {
      updateActive((w) => ({
        ...w,
        chapters: w.chapters.map((c) => (c.id === chapterId ? fn(c) : c)),
      }));
    },
    [updateActive]
  );

  const addChapter = useCallback(() => {
    const now = new Date().toISOString();
    const ch: Chapter = {
      id: newId("ch"),
      beats: [],
      body: "",
      wordCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    updateActive((w) => ({ ...w, chapters: [...w.chapters, ch] }));
    return ch.id;
  }, [updateActive, world.chapters.length, world.persona.name]);

  const addBeat = useCallback(
    (chapterId: string, author: Beat["author"], text: string) => {
      const beat: Beat = { id: newId("bt"), author, text, createdAt: new Date().toISOString() };
      updateChapter(chapterId, (c) => withBeats(c, [...c.beats, beat]));
      return beat.id;
    },
    [updateChapter]
  );

  const appendBeat = useCallback(
    (chapterId: string, beatId: string, chunk: string) => {
      updateChapter(chapterId, (c) =>
        withBeats(
          c,
          c.beats.map((b) => (b.id === beatId ? { ...b, text: b.text + chunk } : b))
        )
      );
    },
    [updateChapter]
  );

  const updateBeat = useCallback(
    (chapterId: string, beatId: string, next: Partial<Beat>) => {
      updateChapter(chapterId, (c) =>
        withBeats(
          c,
          c.beats.map((b) => (b.id === beatId ? { ...b, ...next } : b))
        )
      );
    },
    [updateChapter]
  );

  const dropLastBeat = useCallback(
    (chapterId: string) => {
      updateChapter(chapterId, (c) => withBeats(c, c.beats.slice(0, -1)));
    },
    [updateChapter]
  );

  const dropBeat = useCallback(
    (chapterId: string, beatId: string) => {
      updateChapter(chapterId, (c) =>
        withBeats(c, c.beats.filter((b) => b.id !== beatId))
      );
    },
    [updateChapter]
  );

  /** 往当前世界里加一张人物卡；重名直接忽略 */
  const addCharacter = useCallback(
    (name: string, description = "") => {
      updateActive((w) => appendCharacter(w, name, description));
    },
    [updateActive]
  );


  /** 清空当前世界的全部对话，留一个空章节 */
  const clearChats = useCallback(() => {
    updateActive((w) => ({ ...w, chapters: [makeChapter()] }));
  }, [updateActive]);

  const resetAll = useCallback(() => {
    idbDel(STATE_KEY).catch(() => {
      /* 删不掉也不阻塞界面 */
    });
    try {
      localStorage.removeItem(STORAGE_KEY);
      for (const k of LEGACY_KEYS) localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
    setState(seed());
  }, []);

  const counts = useMemo(() => {
    const chapters = world.chapters;
    // 你演的那个人是 Persona，不算人物卡
    const cards = world.cards.filter((c) => c.data.name !== world.persona.name);
    return {
      worlds: state.worlds.length,
      entries: world.worldbook.entries.length,
      entriesOn: world.worldbook.entries.filter((e) => e.enabled).length,
      cards: cards.length,
      chapters: chapters.length,
      totalChars: chapters.reduce((s, c) => s + c.wordCount, 0),
    };
  }, [world, state.worlds.length]);

  return {
    state,
    world,
    patch,
    setParams,
    patchSettings,
    updateWorld,
    updateActive,
    addWorld,
    removeWorld,
    setActiveWorld,
    updateChapter,
    addChapter,
    addBeat,
    appendBeat,
    updateBeat,
    dropLastBeat,
    dropBeat,
    addCharacter,
    clearChats,
    resetAll,
    counts,
  };
}

export type Store = ReturnType<typeof useAppStore>;
