/** 给「测试、瞎玩」建一个网状引用组，把三条催眠条目绑在一起 */

export function patch(state) {
  const log = [];

  for (const w of state.worlds) {
    if (!(w.name || "").includes("测试")) continue;

    if (w.groups.length > 0) {
      log.push("已经有引用组，跳过");
      continue;
    }

    const wanted = ["催眠行为", "常识修改", "范围催眠"];
    const ids = w.worldbook.entries
      .filter((e) => wanted.includes(e.comment))
      .map((e) => e.id);

    if (ids.length < 2) {
      log.push("条目不够，跳过");
      continue;
    }

    w.groups.push({
      id: `grp-${Date.now()}`,
      name: "催眠系统",
      entryIds: ids,
    });
    log.push(`建组「催眠系统」，包含 ${ids.length} 条`);
  }

  state.updatedAt = new Date().toISOString();
  return state;
}

export function summary() {
  return "done";
}
