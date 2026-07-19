<template>
  <section class="legend-card">
    <div class="legend-head">
      <div>
        <span class="eyebrow">图例与图层</span>
        <h3>地图状态</h3>
      </div>
    </div>

    <div class="legend-list">
      <div v-for="item in legendItems" :key="item.label" class="legend-item">
        <span class="legend-swatch" :style="{ background: item.color }"></span>
        <span>{{ item.label }}</span>
      </div>
    </div>

    <div class="layer-state-grid">
      <div
        v-for="state in layerStates"
        :key="state.label"
        class="layer-state-item"
        :class="{ active: state.active }"
      >
        <span class="state-dot"></span>
        <span>{{ state.label }}</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  tilesLoaded: {
    type: Boolean,
    default: false,
  },
  gridVisible: {
    type: Boolean,
    default: false,
  },
  riskVisible: {
    type: Boolean,
    default: false,
  },
  slopeVisible: {
    type: Boolean,
    default: false,
  },
  pathVisible: {
    type: Boolean,
    default: true,
  },
  waypointsVisible: {
    type: Boolean,
    default: true,
  },
});

const legendItems = [
  { label: '起飞点', color: '#fbbf24' },
  { label: '起点', color: '#22c55e' },
  { label: '规划路径', color: '#2f7bff' },
  { label: '终点', color: '#ef4444' },
];

const layerStates = computed(() => [
  { label: '3D Tiles', active: props.tilesLoaded },
  { label: '栅格', active: props.gridVisible },
  { label: '风险层', active: props.riskVisible },
  { label: '坡度层', active: props.slopeVisible },
  { label: '路径', active: props.pathVisible },
  { label: '航点', active: props.waypointsVisible },
]);
</script>

<style scoped>
.legend-card {
  position: absolute;
  left: 14px;
  bottom: 14px;
  width: 236px;
  padding: 12px;
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(15, 23, 42, 0.88), rgba(15, 23, 42, 0.72));
  border: 1px solid rgba(148, 163, 184, 0.14);
  box-shadow: 0 18px 32px rgba(2, 6, 23, 0.24);
  backdrop-filter: blur(18px);
  z-index: 12;
}

.legend-head {
  margin-bottom: 10px;
}

.eyebrow {
  font-size: 11px;
  color: #7fb1ff;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.legend-head h3 {
  margin: 4px 0 0;
  font-size: 14px;
  color: #f8fbff;
}

.legend-list,
.layer-state-grid {
  display: grid;
  gap: 6px;
}

.legend-list {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-bottom: 10px;
}

.legend-item,
.layer-state-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #dbe6f7;
}

.legend-swatch,
.state-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  flex-shrink: 0;
}

.layer-state-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.layer-state-item {
  padding: 7px 8px;
  border-radius: 10px;
  background: rgba(6, 10, 18, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.05);
  color: #8ea3bd;
}

.layer-state-item .state-dot {
  background: #475569;
}

.layer-state-item.active {
  color: #e8f1ff;
  border-color: rgba(47, 123, 255, 0.16);
  background: rgba(47, 123, 255, 0.12);
}

.layer-state-item.active .state-dot {
  background: #2f7bff;
  box-shadow: 0 0 12px rgba(47, 123, 255, 0.5);
}
</style>
