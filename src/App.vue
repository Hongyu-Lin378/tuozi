<script setup>
import { computed, onUnmounted, ref } from 'vue'
import DiceScene from './components/DiceScene.vue'
import ShakeButton from './components/ShakeButton.vue'
import TopDecoration from './components/TopDecoration.vue'
import { createDiceResult, DOUBLE_CLICK_INTERVAL } from './utils/dice.js'

const diceScene = ref(null)
const rolling = ref(false)
const covered = ref(false)
const resultValues = ref([])
const pendingValues = ref([])
const lastRollWasLeopard = ref(false)

let clickTimer = null
let lastClickTime = 0

// 使用固定分布的星星，避免组件更新时背景跳动。
const stars = Array.from({ length: 34 }, (_, index) => ({
  left: `${(index * 37 + 11) % 98}%`,
  top: `${(index * 53 + 17) % 91}%`,
  size: `${index % 7 === 0 ? 3 : index % 3 === 0 ? 2 : 1}px`,
  delay: `${-((index * 0.37) % 3.8)}s`,
  duration: `${2.4 + (index % 5) * 0.55}s`,
}))

const statusText = computed(() => {
  if (rolling.value) {
    return lastRollWasLeopard.value ? '豹子局 · 好运正在汇聚' : '骰子翻滚中，好运即将揭晓'
  }
  if (covered.value) {
    return '点击盅体，揭开结果'
  }
  if (resultValues.value.length) {
    const values = resultValues.value.join(' · ')
    return lastRollWasLeopard.value ? `豹子  ${values}` : values
  }
  return '轻点摇骰，试试今晚手气'
})

async function startRoll(isLeopard) {
  if (rolling.value || !diceScene.value) return

  rolling.value = true
  covered.value = false
  resultValues.value = []
  lastRollWasLeopard.value = isLeopard
  const values = createDiceResult(isLeopard)
  pendingValues.value = values

  try {
    const completed = await diceScene.value.rollDice(values)
    // 摇完盅保持盖住，结果暂存，等用户点击盅体后再展示。
    if (completed) covered.value = true
  } finally {
    rolling.value = false
  }
}

/** 盅体被点击、抬盅动画完成后展示结果。 */
function onRevealed() {
  covered.value = false
  resultValues.value = pendingValues.value
}

function handleShakePress() {
  // 动画期间直接锁定入口，避免连点造成多个时间线叠加。
  if (rolling.value) return

  const now = performance.now()
  const isDoubleClick = clickTimer !== null && now - lastClickTime <= DOUBLE_CLICK_INTERVAL

  if (isDoubleClick) {
    clearTimeout(clickTimer)
    clickTimer = null
    lastClickTime = 0
    // 取消第一次单击的延迟任务，只启动这一局豹子动画。
    startRoll(true)
    return
  }

  lastClickTime = now
  // 单击稍作等待，用于区分 300ms 内的第二次点击。
  clickTimer = setTimeout(() => {
    clickTimer = null
    lastClickTime = 0
    startRoll(false)
  }, DOUBLE_CLICK_INTERVAL)
}

onUnmounted(() => {
  clearTimeout(clickTimer)
})
</script>

<template>
  <div class="app-shell">
    <div class="night-glow" aria-hidden="true" />
    <div class="star-field" aria-hidden="true">
      <i
        v-for="(star, index) in stars"
        :key="index"
        class="star"
        :style="{
          left: star.left,
          top: star.top,
          width: star.size,
          height: star.size,
          animationDelay: star.delay,
          animationDuration: star.duration,
        }"
      />
    </div>

    <TopDecoration />

    <main class="game-main">
      <DiceScene ref="diceScene" @revealed="onRevealed" />
    </main>

    <footer class="control-area">
      <div class="scene-status" :class="{ 'is-active': rolling || resultValues.length }" aria-live="polite">
        <span class="status-spark" aria-hidden="true">✦</span>
        <span>{{ statusText }}</span>
        <span class="status-spark" aria-hidden="true">✦</span>
      </div>

      <div class="control-row">
        <span class="side-control" role="img" aria-label="骰盅装饰图标">
          <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <path d="M14 18h20l-2 18a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4l-2-18Z" fill="currentColor"/>
            <path d="M12 17h24v4H12zM20 10h8l2 7H18l2-7Z" fill="currentColor"/>
            <path d="M17 24h14" stroke="#778092" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </span>

        <ShakeButton :rolling="rolling" @press="handleShakePress" />

        <span class="side-control" role="img" aria-label="设置装饰图标">
          <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <path
              d="m20 8 8 0 .7 4a14 14 0 0 1 2.8 1.6l3.7-1.6 4 6.9-3 2.7a15 15 0 0 1 0 3.3l3 2.7-4 6.9-3.7-1.6a14 14 0 0 1-2.8 1.6L28 40h-8l-.7-4a14 14 0 0 1-2.8-1.6l-3.7 1.6-4-6.9 3-2.7a15 15 0 0 1 0-3.3l-3-2.7 4-6.9 3.7 1.6a14 14 0 0 1 2.8-1.6L20 8Z"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linejoin="round"
            />
            <circle cx="24" cy="23" r="5.2" stroke="currentColor" stroke-width="2.4"/>
          </svg>
        </span>
      </div>
    </footer>
  </div>
</template>
