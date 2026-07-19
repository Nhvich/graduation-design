<template>
  <div v-if="visible" class="map-layer-panel">
    <div class="map-layer-panel-header">
      <span>图层控制</span>
      <button class="map-layer-close" type="button" @click="handleClose">
        <i class="fa-solid fa-times"></i>
      </button>
    </div>
    
    <div class="map-layer-panel-body">
      <!-- 底图图层 -->
      <div class="layer-section">
        <h4>底图图层</h4>
        <div class="layer-options">
          <label 
            v-for="layer in imageryLayers" 
            :key="layer.id"
            class="layer-option"
            :class="{ active: activeImagery === layer.id }"
          >
            <input
              type="radio"
              :value="layer.id"
              v-model="activeImagery"
              @change="handleImageryChange(layer.id)"
            />
            <span class="layer-label">{{ layer.name }}</span>
          </label>
        </div>
      </div>

      <!-- 3D Tiles 模型 -->
      <div class="layer-section">
        <h4>3D Tiles 模型</h4>
        <div class="layer-status">
          <span v-if="hasTileset" class="status-loaded">
            <i class="fa-solid fa-check-circle"></i> 已加载
          </span>
          <span v-else class="status-empty">
            <i class="fa-solid fa-times-circle"></i> 未加载
          </span>
        </div>
        <button
          v-if="hasTileset"
          class="btn-remove"
          @click="handleRemoveTileset"
        >
          <i class="fa-solid fa-trash"></i> 移除模型
        </button>
        <button v-else class="btn-add" @click="handleAddTileset">
          <i class="fa-solid fa-plus"></i> 加载模型
        </button>
      </div>

      <!-- 栅格建模图层 -->
      <div class="layer-section">
        <h4>栅格建模图层</h4>
        <div class="layer-toggles">
          <label class="layer-toggle">
            <input
              type="checkbox"
              v-model="showGridModel"
              @change="handleGridModelToggle"
            />
            <span class="toggle-label">栅格可视化</span>
          </label>
          <label class="layer-toggle">
            <input
              type="checkbox"
              v-model="showRiskLayer"
              @change="handleRiskLayerToggle"
            />
            <span class="toggle-label">语义风险图层</span>
          </label>
          <label class="layer-toggle">
            <input
              type="checkbox"
              v-model="showSlopeLayer"
              @change="handleSlopeLayerToggle"
            />
            <span class="toggle-label">坡度图层</span>
          </label>
        </div>

        <div v-if="riskLegendVisible" class="risk-legend">
          <div class="risk-legend-header">
            <span>语义风险图例</span>
            <span class="risk-legend-tag">6级风险</span>
          </div>
          <div class="risk-legend-list risk-legend-list--semantic">
            <div
              v-for="item in riskLegendItems"
              :key="item.level"
              class="risk-legend-item"
            >
              <span class="risk-legend-main">
                <span
                  class="risk-legend-swatch"
                  :style="{ backgroundColor: item.color }"
                ></span>
                <span>{{ item.label }}</span>
              </span>
              <span class="risk-legend-count">{{ formatLegendCount(item.count) }}</span>
            </div>
          </div>
          <p class="risk-legend-summary">{{ riskLegendSummary }}</p>
        </div>

        <div v-if="slopeLegendVisible" class="risk-legend">
          <div class="risk-legend-header">
            <span>坡度图例</span>
            <span class="risk-legend-tag">4档分级</span>
          </div>
          <div class="risk-legend-list risk-legend-list--semantic">
            <div
              v-for="item in slopeLegendItems"
              :key="item.id"
              class="risk-legend-item"
            >
              <span class="risk-legend-main">
                <span
                  class="risk-legend-swatch"
                  :style="{ backgroundColor: item.color }"
                ></span>
                <span>{{ item.label }}</span>
              </span>
              <span class="risk-legend-count">{{ formatLegendCount(item.count) }}</span>
            </div>
          </div>
          <p class="risk-legend-summary">{{ slopeLegendSummary }}</p>
        </div>
      </div>

      <!-- 路径规划图层 -->
      <div class="layer-section">
        <h4>路径规划图层</h4>
        <div class="layer-toggles">
          <label class="layer-toggle">
            <input
              type="checkbox"
              v-model="showPath"
              @change="handlePathToggle"
            />
            <span class="toggle-label">规划路径</span>
          </label>
          <label class="layer-toggle">
            <input
              type="checkbox"
              v-model="showWaypoints"
              @change="handleWaypointsToggle"
            />
            <span class="toggle-label">航点标记</span>
          </label>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useGridModelStore } from '@/stores/gridModelStore';

const gridModelStore = useGridModelStore();

const RISK_LEVEL_META = Object.freeze([
  { level: 1, label: '1级 低风险', color: '#22c55e' },
  { level: 2, label: '2级 较低', color: '#84cc16' },
  { level: 3, label: '3级 中等', color: '#eab308' },
  { level: 4, label: '4级 较高', color: '#f97316' },
  { level: 5, label: '5级 高风险', color: '#ef4444' },
  { level: 6, label: '6级 禁飞', color: '#7c2d12' },
]);

const SLOPE_LEVEL_META = Object.freeze([
  { id: 'safe', label: '< 15° 平缓', color: '#44c4a1' },
  { id: 'moderate', label: '15° - 30° 中坡', color: '#f4c95d' },
  { id: 'dangerous', label: '30° - 45° 陡坡', color: '#ff8c42' },
  { id: 'extreme', label: '≥ 45° 极陡', color: '#ff4d6d' },
]);

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  hasTileset: {
    type: Boolean,
    default: false
  },
  hasGridModel: {
    type: Boolean,
    default: false
  },
  currentImagery: {
    type: String,
    default: 'arcgis'
  }
});

const emit = defineEmits([
  'close',
  'imagery-change',
  'remove-tileset',
  'add-tileset',
  'toggle-grid-model',
  'toggle-risk-layer',
  'toggle-slope-layer',
  'toggle-path',
  'toggle-waypoints'
]);

const activeImagery = ref(props.currentImagery);

const showGridModel = ref(false);
const showRiskLayer = ref(false);
const showSlopeLayer = ref(false);
const showPath = ref(true);
const showWaypoints = ref(true);

const imageryLayers = [
  { id: 'osm', name: 'OpenStreetMap' },
  { id: 'arcgis', name: 'ArcGIS 影像' }
];

watch(
  () => props.currentImagery,
  (value) => {
    activeImagery.value = value;
  },
  { immediate: true }
);

watch(
  () => gridModelStore.isGridLayerVisible,
  (visible) => {
    showGridModel.value = visible;
  },
  { immediate: true }
);

watch(
  () => gridModelStore.isRiskLayerVisible,
  (visible) => {
    showRiskLayer.value = visible;
  },
  { immediate: true }
);

watch(
  () => gridModelStore.isSlopeLayerVisible,
  (visible) => {
    showSlopeLayer.value = visible;
  },
  { immediate: true }
);

function normalizeRiskLevel(value) {
  const level = Number(value);
  if (!Number.isFinite(level)) {
    return null;
  }
  return Math.min(6, Math.max(1, Math.round(level)));
}

function inferRiskLevelFromCell(cell = {}) {
  const directLevel = normalizeRiskLevel(cell?.riskLevel);
  if (directLevel) {
    return directLevel;
  }

  const cost = Number(cell?.semanticRiskCost);
  if (Number.isFinite(cost)) {
    if (cost <= 1.5) return 1;
    if (cost <= 2.5) return 2;
    if (cost <= 3.5) return 3;
    if (cost <= 4.5) return 4;
    if (cost <= 5.5) return 5;
    return 6;
  }

  return cell?.noFlyZone ? 6 : null;
}

function classifySlopeBucket(value) {
  const slope = Number(value);
  if (!Number.isFinite(slope)) {
    return null;
  }

  if (slope < 15) return 'safe';
  if (slope < 30) return 'moderate';
  if (slope < 45) return 'dangerous';
  return 'extreme';
}

const riskLegendStats = computed(() => {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const gridModel = gridModelStore.gridModel;
  const matrix = gridModel?.riskLevelMap || gridModel?.semanticRiskMap;
  let total = 0;

  if (Array.isArray(matrix)) {
    matrix.forEach((column) => {
      if (!Array.isArray(column)) {
        return;
      }

      column.forEach((value) => {
        const level = normalizeRiskLevel(value);
        if (!level) {
          return;
        }
        counts[level] += 1;
        total += 1;
      });
    });
  }

  if (total === 0 && Array.isArray(gridModel?.grid)) {
    gridModel.grid.forEach((column) => {
      if (!Array.isArray(column)) {
        return;
      }

      column.forEach((cell) => {
        if (cell?.insideModelRange === false) {
          return;
        }

        const level = inferRiskLevelFromCell(cell);
        if (!level) {
          return;
        }

        counts[level] += 1;
        total += 1;
      });
    });
  }

  return { counts, total };
});

const riskLegendItems = computed(() =>
  RISK_LEVEL_META.map((item) => ({
    ...item,
    count: riskLegendStats.value.counts[item.level] || 0,
  }))
);

const riskLegendVisible = computed(() =>
  gridModelStore.isRiskLayerVisible && riskLegendStats.value.total > 0
);

const riskLegendSummary = computed(() => {
  const total = riskLegendStats.value.total;
  const noFlyCount = riskLegendStats.value.counts[6] || 0;
  const terrainHint = gridModelStore.gridModel?.semanticTerrainReliable === false
    ? '地形坡度缺失，语义分类已按保守规则估计。'
    : '颜色越深代表风险越高。';

  return `共 ${formatLegendCount(total)} 个有效栅格，禁飞区 ${formatLegendCount(noFlyCount)} 个。${terrainHint}`;
});

const slopeLegendStats = computed(() => {
  const counts = {
    safe: 0,
    moderate: 0,
    dangerous: 0,
    extreme: 0,
  };
  const gridModel = gridModelStore.gridModel;
  const matrix = gridModel?.slopeMap;
  let total = 0;
  let maxSlope = null;

  if (Array.isArray(matrix)) {
    matrix.forEach((column) => {
      if (!Array.isArray(column)) {
        return;
      }

      column.forEach((value) => {
        const bucket = classifySlopeBucket(value);
        if (!bucket) {
          return;
        }

        counts[bucket] += 1;
        total += 1;
        maxSlope = maxSlope === null ? Number(value) : Math.max(maxSlope, Number(value));
      });
    });
  }

  if (total === 0 && Array.isArray(gridModel?.grid)) {
    gridModel.grid.forEach((column) => {
      if (!Array.isArray(column)) {
        return;
      }

      column.forEach((cell) => {
        if (cell?.insideModelRange === false) {
          return;
        }

        const slope = Number(cell?.slopeDegrees);
        const bucket = classifySlopeBucket(slope);
        if (!bucket) {
          return;
        }

        counts[bucket] += 1;
        total += 1;
        maxSlope = maxSlope === null ? slope : Math.max(maxSlope, slope);
      });
    });
  }

  return {
    counts,
    total,
    maxSlope,
  };
});

const slopeLegendItems = computed(() =>
  SLOPE_LEVEL_META.map((item) => ({
    ...item,
    count: slopeLegendStats.value.counts[item.id] || 0,
  }))
);

const slopeLegendVisible = computed(() =>
  gridModelStore.isSlopeLayerVisible && slopeLegendStats.value.total > 0
);

const slopeLegendSummary = computed(() => {
  const total = slopeLegendStats.value.total;
  const maxSlope = slopeLegendStats.value.maxSlope;
  const sampledCount = Number(gridModelStore.gridModel?.slopeSampleCount) || total;
  const maxText = Number.isFinite(maxSlope) ? `，最大坡度 ${maxSlope.toFixed(1)}°` : '';

  return `共 ${formatLegendCount(total)} 个有效坡度栅格，采样点 ${formatLegendCount(sampledCount)} 个${maxText}。`;
});

function formatLegendCount(count) {
  return Number(count || 0).toLocaleString('zh-CN');
}

function handleClose() {
  emit('close');
}

function handleImageryChange(layerId) {
  emit('imagery-change', layerId);
}

function handleRemoveTileset() {
  emit('remove-tileset');
}

function handleAddTileset() {
  emit('add-tileset');
}

function handleGridModelToggle() {
  emit('toggle-grid-model', showGridModel.value);
}

function handleRiskLayerToggle() {
  emit('toggle-risk-layer', showRiskLayer.value);
}

function handleSlopeLayerToggle() {
  emit('toggle-slope-layer', showSlopeLayer.value);
}

function handlePathToggle() {
  emit('toggle-path', showPath.value);
}

function handleWaypointsToggle() {
  emit('toggle-waypoints', showWaypoints.value);
}

// 暴露方法给父组件
defineExpose({
  setGridModelVisible: (visible) => {
    showGridModel.value = visible;
  },
  setRiskLayerVisible: (visible) => {
    showRiskLayer.value = visible;
  },
  setSlopeLayerVisible: (visible) => {
    showSlopeLayer.value = visible;
  },
  setPathVisible: (visible) => {
    showPath.value = visible;
  },
  setWaypointsVisible: (visible) => {
    showWaypoints.value = visible;
  }
});
</script>

<style scoped>
.map-layer-panel {
  position: absolute;
  top: 80px;
  right: 72px;
  width: 280px;
  max-height: calc(100% - 120px);
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: linear-gradient(180deg, rgba(35, 39, 46, 0.96), rgba(20, 24, 30, 0.96));
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.35);
  z-index: 90;
  overflow: hidden;
  backdrop-filter: blur(10px);
}

.map-layer-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 15px;
  font-weight: 600;
  color: #f6f8fb;
}

.map-layer-close {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  color: #d5e4f6;
  cursor: pointer;
  transition: 0.2s ease;
}

.map-layer-close:hover {
  border-color: rgba(71, 184, 255, 0.36);
  background: rgba(71, 184, 255, 0.12);
  color: #fff;
}

.map-layer-panel-body {
  padding: 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.layer-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.layer-section h4 {
  font-size: 13px;
  font-weight: 600;
  color: #8b92a5;
  margin: 0;
  letter-spacing: 0.05em;
}

.layer-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.layer-option {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(7, 11, 17, 0.26);
  border: 1px solid rgba(255, 255, 255, 0.05);
  cursor: pointer;
  transition: 0.2s ease;
}

.layer-option:hover {
  border-color: rgba(45, 140, 240, 0.25);
  background: rgba(45, 140, 240, 0.08);
}

.layer-option.active {
  border-color: rgba(45, 140, 240, 0.65);
  background: rgba(45, 140, 240, 0.15);
}

.layer-option input {
  display: none;
}

.layer-label {
  font-size: 13px;
  color: #d5e4f6;
  font-weight: 500;
}

.layer-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.status-loaded {
  color: #52c41a;
}

.status-empty {
  color: #8b92a5;
}

.btn-remove,
.btn-add {
  width: 100%;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.05);
  color: #d5e4f6;
  cursor: pointer;
  font-size: 13px;
  transition: 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.btn-remove:hover {
  border-color: rgba(255, 77, 79, 0.65);
  background: rgba(255, 77, 79, 0.18);
  color: #ff9b9c;
}

.btn-add:hover {
  border-color: rgba(45, 140, 240, 0.65);
  background: rgba(45, 140, 240, 0.18);
  color: #9ed0ff;
}

.layer-toggles {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.layer-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(7, 11, 17, 0.26);
  border: 1px solid rgba(255, 255, 255, 0.05);
  cursor: pointer;
  transition: 0.2s ease;
}

.layer-toggle:hover {
  border-color: rgba(45, 140, 240, 0.25);
  background: rgba(45, 140, 240, 0.08);
}

.layer-toggle input {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.toggle-label {
  font-size: 13px;
  color: #d5e4f6;
  font-weight: 500;
}

.risk-legend-list--semantic {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (max-width: 640px) {
  .risk-legend-list--semantic {
    grid-template-columns: 1fr;
  }
}
</style>
