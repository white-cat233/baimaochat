/**
 * 「本次启动不再提示」的开关。
 *
 * 放在模块作用域：页面生命周期 = 一次启动。
 * 关掉应用再打开，模块重新加载，开关自动回到 false。
 */

export const confirmSkip = {
  deleteWorld: false,
  clearChats: false,
};
