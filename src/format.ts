/**
 * 写作格式：动作直接写，对话用标记框起来。
 *
 * 支持的标记（三者等价，任选其一作为标准）：
 *   [你好]        方括号
 *   （你好）      全角括号
 *   (你好)        半角括号
 *   「你好」      直角引号
 *
 * 规矩只有一条：**标记里面是说的话，标记外面是动作与叙述**。
 * 这样模型和人都能一眼分清谁在说话、谁在动。
 */

import type { DialogueStyle } from "./types";

export type Segment = { type: "action" | "say"; text: string };

/** 四种标记一次扫完，方括号优先（避免嵌套时错位） */
const DIALOGUE_RE = /\[([^[\]\n]+)\]|（([^（）\n]+)）|\(([^()\n]+)\)|「([^「」\n]+)」/g;

const OPEN: Record<DialogueStyle, string> = { "[]": "[", "（）": "（", "「」": "「" };
const CLOSE: Record<DialogueStyle, string> = { "[]": "]", "（）": "）", "「」": "」" };

/** 把一段文字拆成「动作」和「对话」交替的片段 */
export function parseBeat(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  DIALOGUE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DIALOGUE_RE.exec(text)) !== null) {
    if (m.index > last) {
      out.push({ type: "action", text: text.slice(last, m.index) });
    }
    const inner = m[1] ?? m[2] ?? m[3] ?? m[4] ?? "";
    if (inner) out.push({ type: "say", text: inner });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: "action", text: text.slice(last) });
  return out.filter((s) => s.text.length > 0);
}

/** 把任意标记统一成目标风格 */
export function normalizeDialogue(text: string, style: DialogueStyle): string {
  return text.replace(DIALOGUE_RE, (_m, a, b, c, d) => {
    const inner = a ?? b ?? c ?? d ?? "";
    return OPEN[style] + inner + CLOSE[style];
  });
}

/** 给一段话补齐句末标点，只补对话里的，避免把动作句也改了 */
export function tidyDialogue(text: string, style: DialogueStyle): string {
  return text.replace(DIALOGUE_RE, (_m, a, b, c, d) => {
    let inner = (a ?? b ?? c ?? d ?? "").trim();
    if (!inner) return _m;
    if (!/[。！？…～~!?.]$/.test(inner)) inner += "。";
    return OPEN[style] + inner + CLOSE[style];
  });
}

export const STYLE_SAMPLE: Record<DialogueStyle, string> = {
  "[]": "[你回来了。]她把伞靠在门边，没有看他。\n[我以为你不会来。]",
  "（）": "（你回来了。）她把伞靠在门边，没有看他。\n（我以为你不会来。）",
  "「」": "「你回来了。」她把伞靠在门边，没有看他。\n「我以为你不会来。」",
};


/** 把「a, b，c、d」这类输入拆成数组，中英文标点都认 */
export function splitList(s: string): string[] {
  return s
    .split(/[,，、;；\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}