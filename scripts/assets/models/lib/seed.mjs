// 种子：决定模型出图时的随机起点。
//
// 同一个 id 永远算出同一个种子：同一条候选、同一个动作，出图可复现。

/** id → 稳定的种子。 */
export function idSeed(id) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 100000;
  return h;
}

/** 随便一个种子。 */
export function randomSeed() {
  return Math.floor(Math.random() * 1000000000);
}
