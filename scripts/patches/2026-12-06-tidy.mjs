/** 一次性数据修补：把几个世界的条目和角色整理好 */

function uuid() {
  return "card-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

function card(name, gender, description, personality, postHistory) {
  return {
    id: uuid(),
    data: {
      name,
      gender,
      description,
      personality,
      postHistoryInstructions: postHistory || "",
    },
  };
}

const NEW_CARDS = [
  card(
    "沈桐",
    "female",
    "25岁，住在安随隔壁的邻居。短发，戴细框眼镜，常穿宽松的居家服。\n白天在附近的书店上班，晚上回家做饭、看书，生活规律得像钟表。\n说话轻声细语，不紧不慢，但对陌生人有明显的边界感——不会主动搭话，被搭话也只用短句回应。",
    "温和、克制、讲道理。\n习惯先观察再开口，遇到突兀的话题会先愣一下，然后用「怎么了？」把球推回来。\n不擅长拒绝别人，被逼急了会用沉默代替回答。",
    "短句为主，语气平。不主动评价别人。用「嗯」「这样啊」接话。"
  ),
  card(
    "陈叙",
    "male",
    "22岁，安随的大学同学，同一届不同专业。\n个子高，偏瘦，总背着一个磨旧的双肩包，头发有点长，会用手往后拨。\n爱较真，讨论什么都要争到有结论为止。",
    "嘴硬，逻辑强，不服输。\n嘴上说「随你」，实际会盯着看结果。\n被说服时不会直接承认，会说「行吧，你说得也有点道理」然后立刻转移话题。",
    "说话带反问句，喜欢用「你不觉得……吗」。辩论时语速会变快。"
  ),
  card(
    "罗晓",
    "female",
    "20岁，小区门口便利店夜班店员。\n扎马尾，穿店里的蓝色工作服，袖子挽到小臂。指甲剪得很短。\n每天重复扫码、找零、说「欢迎光临」，已经熟练到不用看键盘。",
    "有点困倦，有点敷衍，但不刻薄。\n对熟客会多聊两句，对陌生人只做本分。\n心里有一套自己的评判标准，只是懒得说出来。",
    "口语化，句子短促，带「嗯」「好的」「一共X块」。困的时候会拖长音。"
  ),
];

export function patch(state) {
  const log = [];

  for (const w of state.worlds) {
    const name = (w.name || "").trim();

    // ── 长冬：城区改常驻 ──
    if (name === "长冬") {
      const e = w.worldbook.entries.find((x) => x.comment === "城区");
      if (e && !e.constant) {
        e.constant = true;
        log.push("长冬 · 城区 → 常驻");
      }
    }

    // ── 休闲农场主：补触发词 ──
    if (name === "休闲农场主") {
      const boat = w.worldbook.entries.find((x) => x.comment === "河边小屋");
      if (boat) {
        boat.keys = ["河边", "小屋", "木屋", "约翰"];
        log.push("河边小屋 → 触发词 4 个");
      }
      const shop = w.worldbook.entries.find((x) => x.comment === "杂货铺");
      if (shop) {
        shop.keys = ["杂货铺", "杂货店", "铺子", "买东西"];
        log.push("杂货铺 → 触发词 4 个");
      }
    }

    // ── 测试、瞎玩：补内容、删空条目、加角色 ──
    if (name.includes("测试")) {
      const range = w.worldbook.entries.find((x) => x.comment === "范围催眠");
      if (range && range.content.trim().length < 20) {
        range.content =
          "范围催眠指的是同时对一片区域内的所有目标生效的催眠。范围内的人会同时进入被催眠状态，但范围越大，单个目标的效果越弱、维持时间越短，也越容易被意志强的人挣脱。";
        log.push("范围催眠 → 补全内容");
      }

      const common = w.worldbook.entries.find((x) => x.comment === "常识修改");
      if (common) {
        common.content =
          "常识修改指的是改变一个人从小到大的基本认知。命令只改变被指定的那一条常识，其余没被修改的常识保持不变；被改掉的部分，本人不会觉得有任何异常。";
        log.push("常识修改 → 理顺表述");
      }

      const before = w.worldbook.entries.length;
      w.worldbook.entries = w.worldbook.entries.filter(
        (e) => e.comment.trim() !== "" || e.content.trim() !== ""
      );
      if (w.worldbook.entries.length !== before) {
        log.push(`删掉 ${before - w.worldbook.entries.length} 条空条目`);
      }

      if (w.cards.length === 0) {
        w.cards.push(...NEW_CARDS);
        log.push(`加了 ${NEW_CARDS.length} 个角色`);
      }
    }
  }

  state.updatedAt = new Date().toISOString();
  return state;
}

export function summary(state) {
  return state.worlds
    .map(
      (w) =>
        `  ${w.name || "(空)"}: 角色 ${w.cards.length} · 条目 ${w.worldbook.entries.length}`
    )
    .join("\n");
}
