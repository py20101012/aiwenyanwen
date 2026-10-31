/**
 * 稳定打乱选项顺序。
 *
 * 目的：原先把正确答案固定放在第一项，学习者会养成“选 A”的习惯。
 * 这里用「题目标识」作种子，得到每次渲染、每个客户端都一致的顺序，
 * 因此静态导出（构建时预渲染）与浏览器端计算结果相同，不会出现水合不一致。
 * 不用 Math.random：静态导出的 HTML 与客户端随机数不同，会造成顺序跳动。
 */

export type OrderedOptions = {
  options: string[];
  correctIndex: number;
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function orderOptions(options: string[], correctIndex: number, seed: string): OrderedOptions {
  const items = options.map((text, index) => ({ text, index }));
  let state = hashString(seed) || 1;
  for (let cursor = items.length - 1; cursor > 0; cursor -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const swapWith = state % (cursor + 1);
    const held = items[cursor];
    items[cursor] = items[swapWith];
    items[swapWith] = held;
  }
  return {
    options: items.map((item) => item.text),
    correctIndex: Math.max(0, items.findIndex((item) => item.index === correctIndex)),
  };
}
