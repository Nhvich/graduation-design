<template>
  <div class="grid-progress-card" :class="statusClass">
    <div class="grid-progress-header">
      <span class="grid-progress-title">栅格建模进度</span>
      <strong class="grid-progress-percent">{{ progressPercent }}%</strong>
    </div>
    <div class="grid-progress-track" aria-hidden="true">
      <div 
        class="grid-progress-bar" 
        :style="{ width: `${progressPercent}%` }"
      ></div>
    </div>
    <div class="grid-progress-stage">{{ stage }}</div>
    <div class="grid-progress-meta" v-html="meta"></div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  percent: {
    type: Number,
    default: 0,
    validator: (value) => value >= 0 && value <= 100
  },
  stage: {
    type: String,
    default: '等待模型加载'
  },
  meta: {
    type: String,
    default: '系统会在三维模型就绪后自动执行二维栅格建模。'
  },
  type: {
    type: String,
    default: 'info',
    validator: (value) => ['info', 'pending', 'success', 'error'].includes(value)
  }
});

const progressPercent = computed(() => {
  return Math.min(100, Math.max(0, props.percent));
});

const statusClass = computed(() => {
  return `status-${props.type}`;
});
</script>

<style scoped>
.grid-progress-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 14px;
  background: rgba(7, 11, 17, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s ease;
}

.grid-progress-card.status-info {
  border-color: rgba(45, 140, 240, 0.18);
  background: rgba(45, 140, 240, 0.08);
}

.grid-progress-card.status-pending {
  border-color: rgba(255, 208, 102, 0.18);
  background: rgba(255, 208, 102, 0.08);
}

.grid-progress-card.status-success {
  border-color: rgba(54, 201, 107, 0.18);
  background: rgba(54, 201, 107, 0.08);
}

.grid-progress-card.status-error {
  border-color: rgba(255, 77, 79, 0.18);
  background: rgba(255, 77, 79, 0.08);
}

.grid-progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.grid-progress-title {
  font-size: 13px;
  color: #a8b5c7;
  font-weight: 500;
  letter-spacing: 0.03em;
}

.grid-progress-percent {
  font-size: 16px;
  color: #fff;
  font-weight: 700;
}

.grid-progress-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  overflow: hidden;
}

.grid-progress-bar {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #4fa8ff, #2d8cf0);
  transition: width 0.3s ease;
}

.status-pending .grid-progress-bar {
  background: linear-gradient(90deg, #ffd466, #ffa940);
}

.status-success .grid-progress-bar {
  background: linear-gradient(90deg, #52c41a, #73d13d);
}

.status-error .grid-progress-bar {
  background: linear-gradient(90deg, #ff4d4f, #ff7875);
}

.grid-progress-stage {
  font-size: 15px;
  font-weight: 600;
  color: #f6f8fb;
  line-height: 1.4;
}

.grid-progress-meta {
  font-size: 12px;
  color: #8b92a5;
  line-height: 1.6;
}

.grid-progress-meta :deep(br) {
  margin-bottom: 4px;
}
</style>
