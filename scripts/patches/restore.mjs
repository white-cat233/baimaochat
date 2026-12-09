/** 恢复清空前导出的完整数据 */
import fs from "node:fs";

export function patch() {
  const raw = fs.readFileSync("D:/白茆chat-dev/state-farm.json", "utf8");
  return JSON.parse(raw);
}

export function summary(state) {
  return state.worlds
    .map((w) => `  ${w.name || "(空)"}: 角色 ${w.cards.length} · 条目 ${w.worldbook.entries.length}`)
    .join("\n");
}
