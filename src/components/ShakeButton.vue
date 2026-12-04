<script setup>
defineProps({
  rolling: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['press'])
</script>

<template>
  <button
    class="shake-button"
    :class="{ 'is-rolling': rolling }"
    type="button"
    aria-label="摇骰子，300 毫秒内双击出豹子"
    :aria-busy="rolling"
    @click="emit('press')"
  >
    <span class="shake-button__rim">
      <span class="shake-button__face">
        <span class="shake-button__shine" />
        <span class="shake-button__text">摇</span>
      </span>
    </span>
  </button>
</template>
