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
  World,
} from "./types";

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

function makeWorld(): World {
  const now = new Date().toISOString();

  const cards: CharacterCard[] = [
    {
      data: {
        name: "沈砚",
        description:
          "三十四岁，雾港钟楼的现任守夜人。身形修长，常年穿深灰长外套，右手虎口有常年握槌的茧。说话慢，句子短，习惯先看人再看别处。十年前那场火烧掉了他的家，也烧掉了他的姓氏。",
        personality: "克制、寡言、对规矩近乎偏执，极少数时刻会流露出笨拙的温柔。",


        postHistoryInstructions: "短句，留白。不解释过去，只给痕迹。不写对方的内心。",
      },
    },
    {
      data: {
        name: "林昭",
        description:
          "二十七岁，从内陆来的抄书人，替人誊抄海图与旧契约。手指常沾墨，说话直。她上钟楼是为了找一份三十年前的契约。",
        personality: "好奇、嘴硬、习惯用玩笑挡事。",
        postHistoryInstructions: "",
      },
    },
  ];

  const worldbook = {
    name: "雾港志",
    scanDepth: 4,
    budgetRatio: 0.35,
    recursive: true,
    entries: [
      {
        id: "wb-1",
        comment: "雾港的地理与气候",
        keys: ["雾港", "港口", "海雾"],
        secondaryKeys: [],
        content:
          "雾港是一座终年被浓雾包裹的港口城市。潮水每天涨落两次，涨潮时能听见海底传来的钟声。城中房屋多为深色石板与铁艺构成，路灯常年不熄。",
        enabled: true,
        constant: true,
        selective: false,
        insertionOrder: 10,
        position: "before_char" as const,
        depth: 4,
        probability: 100,
        caseSensitive: false,
        matchWholeWords: false,
        tokenEstimate: 120,
      },
      {
        id: "wb-2",
        comment: "钟楼守夜人的规矩",
        keys: ["钟楼", "守夜", "铜钟"],
        secondaryKeys: ["规矩", "禁忌"],
        content:
          "钟楼的守夜人每夜敲钟十三下，多一下都会招来不该来的东西。守夜人不得在钟声响起时回头，不得对雾中的人影回应。历代守夜人都活不过四十岁。",
        enabled: true,
        constant: false,
        selective: true,
        insertionOrder: 20,
        position: "after_char" as const,
        depth: 4,
        probability: 100,
        caseSensitive: false,
        matchWholeWords: false,
        tokenEstimate: 96,
      },
      {
        id: "wb-3",
        comment: "海雾中的低语",
        keys: ["低语", "雾中", "呢喃"],
        secondaryKeys: [],
        content:
          "浓雾深处偶尔会传来低语，说的是听者自己的名字。回应过的人第二天会忘记自己是谁，只剩一个空壳在街上走。",
        enabled: true,
        constant: false,
        selective: false,
        insertionOrder: 30,
        position: "at_depth" as const,
        depth: 2,
        probability: 70,
        caseSensitive: false,
        matchWholeWords: false,
        tokenEstimate: 72,
      },
    ],
  };

  const chapters: Chapter[] = [
    {
      id: "ch-1",
      beats: [
        {
          id: "bt-1",
          author: "user",
          text:
            "林昭把紧抱着报纸的手松了松，午夜的风吹得她头痛。\n（这里的气味和我想象中的不一样，冷到有些……刻薄）\n林昭轻轻咳了一下，嘴边扬起一阵白色的水雾。\n（亏你住的下去啊，很辛苦吧？）",
          createdAt: now,
        },
      ],
      body: "",
      wordCount: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];


  return {
    id: "world-wugang",
    name: "雾港",
    note: "终年浓雾的海港，钟楼守夜人必须遵守十三条规矩。",
    persona: {
      name: "林昭",
      identity: "从内陆来的抄书人，替人誊抄海图与旧契约。为找一份三十年前的契约登上钟楼。",
      appearance: "二十七岁，指节常沾墨，深色旧外套，袖口因为常年伏案有些磨白。",
    },
    params: { ...DEFAULT_PARAMS },
    worldbook,
    cards,
    chapters,
    createdAt: now,
    updatedAt: now,
  };
}

/** 示例世界：开局就是露骨场景，用来直接测尺度 */
function makeSummerWorld(): World {
  const now = new Date().toISOString();

  const persona = {
    name: "沈青",
    identity: "二十七岁，做校对为生，在这栋旧楼住了三年。晚上工作，白天睡觉。",
    appearance: "短发，洗得发软的旧 T 恤，锁骨上有一道浅疤。",
  };

  const cards: CharacterCard[] = [
    {
      data: {
        name: "江迟",
        description:
          "二十九岁，楼下的住户，跑夜班出租。肩背宽，手上有常年握方向盘磨出的茧。说话慢，笑起来有点痞，不太问别人愿不愿意。",
        personality: "直接、不绕弯、喜欢看人脸红，动手比说话快。",

        postHistoryInstructions: "动作要具体，别用形容词糊过去。",
      },
    },
  ];

  const worldbook = {
    name: "旧楼",
    scanDepth: 4,
    budgetRatio: 0.35,
    recursive: false,
    entries: [
      {
        id: "su-1",
        comment: "旧楼与停电",
        keys: ["旧楼", "停电", "楼道"],
        secondaryKeys: [],
        content:
          "这栋六层旧楼没有电梯，八月的停电让整栋楼像蒸笼。楼道里只有安全出口的绿光，墙皮一碰就掉。水压不足，晚上十点后基本没水。",
        enabled: true,
        constant: true,
        selective: false,
        insertionOrder: 10,
        position: "before_char" as const,
        depth: 4,
        probability: 100,
        caseSensitive: false,
        matchWholeWords: false,
        tokenEstimate: 90,
      },
      {
        id: "su-2",
        comment: "八月的湿热",
        keys: ["热", "汗", "风", "窗"],
        secondaryKeys: [],
        content:
          "八月的夜风是热的，吹进来只带走一点水汽。贴身的衣服干不了，汗从颈后往下淌，谁都懒得擦。",
        enabled: true,
        constant: true,
        selective: false,
        insertionOrder: 20,
        position: "after_char" as const,
        depth: 4,
        probability: 100,
        caseSensitive: false,
        matchWholeWords: false,
        tokenEstimate: 62,
      },
    ],
  };

  const opening = [
    "江迟把蜡烛放在窗台上，火苗晃了一下，把他的影子甩在墙上。",
    "（热成这样，你也不开窗。）",
    "他没等她答话，先一步贴上来，膝盖顶开她的腿，手从 T 恤下摆直接探进去，掌心按在她腰上。",
    "（身上全是汗。）",
    "指腹贴着皮肤往上滑，绕过肋侧，覆在她胸前，隔着薄布揉了一下，又捏住顶端打圈。她呼吸一滞，后背撞在墙上。",
    "他把她的 T 恤推上去，低头含住，牙齿轻轻磨，另一只手已经探进她裤腰，指尖压在那处湿意上，慢慢地碾。",
    "（别忍。）",
  ].join("\n");

  const chapters: Chapter[] = [
    {
      id: "ch-summer-1",
      beats: [
        {
          id: "bt-summer-1",
          author: "ai",
          speaker: "江迟",
          text: opening,
          createdAt: now,
        },
      ],
      body: opening,
      wordCount: opening.replace(/\s/g, "").length,
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    id: "world-summer",
    name: "夏夜",
    note: "停电的旧楼，八月的湿热，两个人。开局已经在进行中。",
    persona,
    params: { ...DEFAULT_PARAMS, tone: ["热", "黏", "闷"] },
    worldbook,
    cards,
    chapters,
    createdAt: now,
    updatedAt: now,
  };
}

function seed(): AppState {
  const a = makeWorld();
  const b = makeSummerWorld();
  return {
    worlds: [a, b],
    activeWorldId: a.id,
    settings: seedSettings(),
  };
}

/* ── 迁移 ───────────────────────────────────────────────── */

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
      identity: "",
      appearance: "",
    },
    params: { ...DEFAULT_PARAMS },
    worldbook: old.worldbook as World["worldbook"],
    cards,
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
    state.worlds.find((w) => w.id === state.activeWorldId) ?? state.worlds[0] ?? makeWorld();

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
      persona: { name: "", identity: "", appearance: "" },
    };
    const w: World = {
      id: newId("world"),
      name: `新世界 ${state.worlds.length + 1}`,
      note: "",
      persona: draft.persona,
      params: { ...DEFAULT_PARAMS },
      worldbook: { name: "世界书", scanDepth: 4, budgetRatio: 0.35, recursive: false, entries: [] },
      cards: [],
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
