import type { CharacterCard, World } from "./types";

/** 造一张空白人物卡 */
export function makeCard(name: string, description = ""): CharacterCard {
  return {
    data: {
      name: name.trim(),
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
