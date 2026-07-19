<template>
  <header class="top-system-bar">
    <div class="bar-brand">
      <div class="brand-mark">
        <i class="fa-solid fa-route"></i>
      </div>
      <div class="brand-copy">
        <strong>{{ title }}</strong>
        <span>{{ projectName }}</span>
      </div>
    </div>

    <div class="bar-context">
      <span class="context-pill">
        <i class="fa-solid fa-layer-group"></i>
        {{ modeLabel }}
      </span>
      <span class="context-pill">
        <i class="fa-solid fa-diagram-project"></i>
        {{ routeCount }} 条航线
      </span>
      <span class="context-pill" :class="`tone-${gridTone}`">
        <i class="fa-solid fa-border-all"></i>
        {{ gridLabel }}
      </span>
    </div>

    <div class="bar-status">
      <span class="status-pill" :class="tilesLoaded ? 'tone-success' : 'tone-pending'">
        <i class="fa-solid fa-cube"></i>
        {{ tilesLoaded ? '3D Tiles 已就绪' : '3D Tiles 预设加载' }}
      </span>
      <span class="status-pill tone-info">
        <i class="fa-solid fa-wave-square"></i>
        {{ planningStatusLabel }}
      </span>
      <button class="user-pill" type="button" title="系统设置">
        <i class="fa-solid fa-gear"></i>
      </button>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  title: {
    type: String,
    default: '低空航线规划平台',
  },
  projectName: {
    type: String,
    default: '当前实验区域',
  },
  modeLabel: {
    type: String,
    default: '航线规划',
  },
  routeCount: {
    type: Number,
    default: 0,
  },
  tilesLoaded: {
    type: Boolean,
    default: false,
  },
  planningStatusLabel: {
    type: String,
    default: '等待操作',
  },
  gridModelProgress: {
    type: Object,
    default: () => ({
      percent: 0,
      stage: '等待建模',
      type: 'info',
    }),
  },
});

const gridLabel = computed(() => {
  const percent = Number(props.gridModelProgress?.percent || 0);
  const stage = props.gridModelProgress?.stage || '等待建模';

  if (percent > 0 && percent < 100) {
    return `${stage} ${percent}%`;
  }

  if (percent >= 100) {
    return '栅格建模完成';
  }

  return stage;
});

const gridTone = computed(() => props.gridModelProgress?.type || 'info');
</script>

<style scoped>
.top-system-bar {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 0 16px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.12);
  background:
    linear-gradient(180deg, rgba(12, 18, 32, 0.96), rgba(12, 18, 32, 0.88)),
    radial-gradient(circle at top left, rgba(47, 123, 255, 0.16), transparent 38%);
  backdrop-filter: blur(18px);
}

.bar-brand,
.bar-context,
.bar-status {
  display: flex;
  align-items: center;
}

.bar-brand {
  gap: 10px;
  min-width: 220px;
}

.brand-mark {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  color: #dbeafe;
  background: linear-gradient(135deg, rgba(47, 123, 255, 0.28), rgba(37, 99, 235, 0.16));
  border: 1px solid rgba(96, 165, 250, 0.22);
}

.brand-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.brand-copy strong {
  font-size: 16px;
  color: #f8fbff;
  letter-spacing: 0.02em;
}

.brand-copy span {
  font-size: 12px;
  color: #8ea3bd;
}

.bar-context {
  flex: 1;
  gap: 8px;
  min-width: 0;
  justify-content: center;
}

.context-pill,
.status-pill,
.user-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(15, 23, 42, 0.62);
  color: #d7e3f5;
  font-size: 11px;
}

.context-pill i,
.status-pill i,
.user-pill i {
  color: #74a8ff;
}

.bar-status {
  gap: 8px;
}

.tone-success {
  border-color: rgba(34, 197, 94, 0.24);
  color: #ccf8dc;
}

.tone-success i {
  color: #4ade80;
}

.tone-pending {
  border-color: rgba(245, 158, 11, 0.24);
  color: #ffe6a6;
}

.tone-pending i {
  color: #fbbf24;
}

.tone-info {
  border-color: rgba(47, 123, 255, 0.24);
}

.user-pill {
  width: 32px;
  justify-content: center;
  padding: 0;
  cursor: pointer;
  transition: all 0.2s ease;
}

.user-pill:hover {
  border-color: rgba(96, 165, 250, 0.28);
  background: rgba(19, 35, 62, 0.78);
}
</style>
