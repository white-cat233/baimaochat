import type { CharacterCard, World } from "./types";

function newId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `card-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

/** 造一张空白人物卡（名字、性别都留空） */
export function makeCard(name: string, description = ""): CharacterCard {
  return {
    id: newId(),
    data: {
      name: name.trim(),
      gender: "",
      description: description.trim(),
      personality: "",
      postHistoryInstructions: "",
    },
  };
}

/**
 * 往一个世界里加人物卡。
 * 纯函数：只返回新对象，不碰别的世界；重名或空名直接返回原对象。
 */
export function appendCharacter(world: World, name: string, description = ""): World {
  const n = name.trim();
  if (!n) return world;
  if (world.cards.some((c) => c.data.name === n)) return world;
  return {
    ...world,
    cards: [...world.cards, makeCard(n, description)],
    updatedAt: new Date().toISOString(),
  };
}


/** 世界名为空时，界面上用它代替 */
export function worldLabel(w: { name: string }): string {
  return w.name.trim() || "未命名世界";
}