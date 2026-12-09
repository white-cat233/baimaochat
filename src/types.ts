/**
 * 数据模型 —— 全部对齐已有生态标准，保证导入导出可互通。
 *
 * 世界书 = SillyTavern World Info（world_info 格式）
 * 人物卡 = charX V2 (chara_card_v2)
 * 章节/事实账本 = 本项目自有
 */

// ─────────────────────────────────────────────
// 1. 世界书条目（SillyTavern World Info 兼容）
// ─────────────────────────────────────────────

export type EntryPosition =
  | "before_char"   // 人物卡之前
  | "after_char"    // 人物卡之后
  | "at_depth";     // 按对话深度插入

export interface WorldbookEntry {
  id: string;
  /** 条目备注名，仅给人看 */
  comment: string;
  /** 主触发词，命中即注入 */
  keys: string[];
  /** 副触发词：需与主词同时命中（selective 为真时生效） */
  secondaryKeys: string[];
  content: string;
  enabled: boolean;
  /** 常驻条目：不看触发词，永远注入 */
  constant: boolean;
  /** 是否需要副词配合 */
  selective: boolean;
  /** 注入顺序，数字小的先注入 */
  insertionOrder: number;
  position: EntryPosition;
  /** position=at_depth 时用：插入到倒数第 N 条消息后 */
  depth: number;
  /** 命中概率 0-100，低于此值不注入（用来制造不确定性） */
  probability: number;
  /** 大小写敏感匹配 */
  caseSensitive: boolean;
  /** 仅整词匹配 */
  matchWholeWords: boolean;
  /** 互斥组：同组只注入一个 */
  group?: string;
  /** 预估 token，用于预算分配（离线估算，不必精确） */
  tokenEstimate?: number;
}

export interface Worldbook {
  name: string;
  /** 全局扫描深度：只检查最近 N 条消息里是否出现触发词 */
  scanDepth: number;
  /** 条目预算占上下文的比例上限 0-1 */
  budgetRatio: number;
  /** 递归扫描：注入的条目内容里若含其他条目触发词，继续命中 */
  recursive: boolean;
  /** 每轮最多注入多少条（总名额） */
  maxEntries: number;
  /** 其中常驻条目最多占几条；触发名额 = maxEntries - maxConstant */
  maxConstant: number;
  entries: WorldbookEntry[];
}

// ─────────────────────────────────────────────
// 2. 人物卡（charX V2 兼容）
// ─────────────────────────────────────────────

export interface CharacterCardData {
  name: string;
  gender: Gender;
  /** 人设：身份、背景、外貌、说话习惯 */
  description: string;
  /** 性格摘要，一两句 */
  personality: string;
  /** 写法要求：追加在人设之后，用来压住腔调 */
  postHistoryInstructions: string;
}

export interface CharacterCard {
  /** 名字可以为空，列表靠这个 id 区分 */
  id: string;
  data: CharacterCardData;
}

// ─────────────────────────────────────────────
// 3. 章节与写作参数
// ─────────────────────────────────────────────

/**
 * 回合：一段由人写的，或由 AI 接的。
 * 这是"接力写"的最小单位——真人输入永远排在最前面，AI 只负责往下接。
 */
export interface Beat {
  id: string;
  author: "user" | "ai";
  text: string;
  createdAt: string;
  /** 这一条是谁说的/做的；AI 演多个角色时用它区分 */
  speaker?: string;
}

export interface Chapter {
  id: string;
  /** 回合流：人一段、AI 一段，按时间排 */
  beats: Beat[];
  /** 由 beats 拼出的纯文本，统计用 */
  body: string;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

/** 两个独立旋钮，不要合并成一个"破甲开关" */
export interface GenerationParams {
  /** 露骨度 0-10：0 全年龄，10 直白描写 */
  explicitness: number;
  /** 文学性 0-10：0 极简白描，10 绵密长句 */
  literaryDensity: number;
  /** 目标字数（中文字符） */
  targetLength: number;
  /** 语气关键词，自由填写 */
  tone: string[];
  temperature: number;
  topP: number;
}

// ─────────────────────────────────────────────
// 8. 世界：一切内容的容器
// ─────────────────────────────────────────────

/** 你在这个世界里扮演谁 */
/** 性别：空着就不告诉模型，由它自己从描写里推断 */
export type Gender = "" | "male" | "female";

export interface Persona {
  name: string;
  gender: Gender;
  /** 角色故事 / 角色设定 */
  identity: string;
  /** 外貌 */
  appearance: string;
}

/** 网状引用：把几条世界书绑成一组，其中一条被触发时，整组一起注入 */
export interface EntryGroup {
  id: string;
  /** 组名，可改，只给你自己看 */
  name: string;
  /** 组内条目的 id */
  entryIds: string[];
}

export interface World {
  id: string;
  name: string;
  /** 简介：写给自己看的备注，不会进入模型上下文 */
  note: string;
  /** 你演谁 */
  persona: Persona;
  /** 这个世界的写作参数：每个世界一份，写作台和世界页改的是同一个 */
  params: GenerationParams;
  worldbook: Worldbook;
  cards: CharacterCard[];
  /** 网状引用分组 */
  groups: EntryGroup[];
  chapters: Chapter[];
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  worlds: World[];
  activeWorldId: string;
  settings: AppSettings;
}

// ─────────────────────────────────────────────
// 9. 应用设置（浏览器侧，存在 localStorage）
// ─────────────────────────────────────────────

/** 对话标记风格：三种等价写法，选一个当标准 */
export type DialogueStyle = "[]" | "（）" | "「」";

export interface ProviderCfg {
  id: string;
  label: string;
  /** OpenAI 兼容端点，必须带 /v1 */
  baseUrl: string;
  model: string;
  /** 明文存 localStorage，只在本机用 */
  apiKey: string;
  enabled: boolean;
}

export interface AppSettings {
  providers: ProviderCfg[];
  activeProviderId: string;
  /** 可选的本地代理前缀，用来绕开浏览器 CORS，例如 http://127.0.0.1:3000/proxy */
  proxyUrl: string;
  format: {
    dialogueStyle: DialogueStyle;
    /** 渲染时把对话染色 */
    highlightDialogue: boolean;
  };
  /** 每次请求带多少条历史（一条 = 一次发言或一次回复） */
  contextBeats: number;
  /** 全屏 */
  fullscreen: boolean;
  /** 导出文件放到哪；空 = 用默认目录（文档\白茆chat导出） */
  exportDir: string;
}
