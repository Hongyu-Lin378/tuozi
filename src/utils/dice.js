export const DICE_COUNT = 5
export const DOUBLE_CLICK_INTERVAL = 300

/** 生成单个 1～6 的整数点数。 */
export function randomDieValue() {
  return Math.floor(Math.random() * 6) + 1
}

/**
 * 生成一局骰子结果。
 * 豹子时先随机一个点数，再让五颗骰子共同使用该点数。
 */
export function createDiceResult(isLeopard = false) {
  if (isLeopard) {
    const value = randomDieValue()
    return Array(DICE_COUNT).fill(value)
  }

  return Array.from({ length: DICE_COUNT }, randomDieValue)
}
