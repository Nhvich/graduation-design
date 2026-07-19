<template>
  <aside
    v-if="visible"
    ref="panelRef"
    class="planning-panel"
    :class="{ 'auto-mode': isAutoMode, dragging: isDragging }"
    :style="panelStyle"
  >
    <div class="panel-header" @mousedown="startDrag">
      <div class="header-copy">
        <span class="header-eyebrow">规划控制台</span>
        <h3>{{ title }}</h3>
        <p>{{ hint }}</p>
      </div>
      <button class="header-close" type="button" @click="handleClose">
        <i class="fa-solid fa-times"></i>
      </button>
    </div>

    <div class="mode-selector">
      <button class="mode-btn" :class="{ active: mode === 'point' }" @click="setMode('point')">
        <i class="fa-solid fa-map-location-dot"></i>
        <span>航点规划</span>
      </button>
      <button class="mode-btn" :class="{ active: mode === 'auto' }" @click="setMode('auto')">
        <i class="fa-solid fa-wand-magic-sparkles"></i>
        <span>智能规划</span>
      </button>
    </div>

    <div class="panel-body">
      <template v-if="mode === 'point'">
        <section class="section-card">
          <div class="section-head">
            <div>
              <span class="section-kicker">基础参数</span>
              <h4>航点规划设置</h4>
            </div>
          </div>

          <div class="config-row">
            <label>默认高度</label>
            <div class="input-group">
              <input v-model.number="defaultAltitude" type="number" min="0" max="500" @change="handleDefaultAltitudeChange" />
              <span class="unit">m</span>
            </div>
          </div>

          <div v-if="selectedWaypointLabel" class="point-summary-card">
            <div class="point-summary-top">
              <span>{{ selectedWaypointLabel }}</span>
              <div class="waypoint-actions">
                <button class="ghost-icon-btn" type="button" title="上一个" @click="prevWaypoint">
                  <i class="fa-solid fa-chevron-left"></i>
                </button>
                <button class="ghost-icon-btn" type="button" title="下一个" @click="nextWaypoint">
                  <i class="fa-solid fa-chevron-right"></i>
                </button>
                <button class="ghost-icon-btn danger" type="button" title="删除" @click="deleteWaypoint">
                  <i class="fa-solid fa-trash"></i>
                </button>
              </div>
            </div>
            <div class="input-group">
              <input v-model.number="selectedWaypointAltitude" type="number" min="0" max="500" />
              <span class="unit">m</span>
            </div>
          </div>

          <div class="action-buttons">
            <button class="secondary-btn" type="button" @click="handleStart">
              <i class="fa-solid fa-play"></i>
              {{ isDrawing ? '绘制中...' : '开始绘制' }}
            </button>
            <button class="secondary-btn" type="button" @click="handleClear">
              <i class="fa-solid fa-trash"></i>
              清除
            </button>
            <button class="primary-btn" type="button" :disabled="!canSave" @click="handleSave">
              <i class="fa-solid fa-floppy-disk"></i>
              保存
            </button>
          </div>
        </section>
      </template>

      <template v-else-if="mode === 'auto'">
        <section class="section-card">
          <div class="section-head">
            <div>
              <span class="section-kicker">规划参数</span>
              <h4>飞行高度与规则</h4>
            </div>
          </div>

          <div class="config-row">
            <label>规划高程</label>
            <div class="input-group">
              <input
                v-model.number="autoFlightHeight"
                type="number"
                min="20"
                max="300"
                step="5"
                @change="handleAutoAltitudeChange"
              />
              <span class="unit">m</span>
            </div>
          </div>

          <div class="preset-buttons">
            <button
              v-for="preset in autoAltitudePresets"
              :key="preset"
              class="preset-chip"
              :class="{ active: autoFlightHeight === preset }"
              @click="applyAutoAltitudePreset(preset)"
            >
              {{ preset }}m
            </button>
          </div>

          <p class="section-copy">规划高度会影响风险采样与路径平滑结果，建议结合场景高度变化调整。</p>
        </section>

        <section class="section-card">
          <div class="section-head">
            <div>
              <span class="section-kicker">点位输入</span>
              <h4>起飞点、起点与终点</h4>
            </div>
          </div>

          <article class="point-card point-card-takeoff">
            <div class="point-card-head">
              <div>
                <span class="point-title">起飞点</span>
                <span class="point-status" :class="{ ready: hasTakeoffPoint }">{{ hasTakeoffPoint ? '已设置' : '待设置' }}</span>
              </div>
              <button class="pick-btn takeoff" type="button" @click="pickTakeoff">
                <i class="fa-solid fa-location-crosshairs"></i>
                拾取
              </button>
            </div>

            <div class="coord-inputs">
              <input v-model.number="takeoffPoint.lon" type="number" step="0.000001" placeholder="经度" />
              <input v-model.number="takeoffPoint.lat" type="number" step="0.000001" placeholder="纬度" />
            </div>
            <div class="coord-inputs single-row">
              <input v-model.number="takeoffPoint.altitude" type="number" step="0.1" placeholder="起飞高度(m)" />
            </div>
          </article>

          <article class="point-card point-card-start">
            <div class="point-card-head">
              <div>
                <span class="point-title">起点</span>
                <span class="point-status" :class="{ ready: hasStartPoint }">{{ hasStartPoint ? '已设置' : '待设置' }}</span>
              </div>
              <button class="pick-btn" type="button" @click="pickStart">
                <i class="fa-solid fa-location-crosshairs"></i>
                拾取
              </button>
            </div>

            <div class="coord-inputs">
              <input v-model.number="startPoint.lon" type="number" step="0.000001" placeholder="经度" />
              <input v-model.number="startPoint.lat" type="number" step="0.000001" placeholder="纬度" />
            </div>
          </article>

          <article class="point-card point-card-goal">
            <div class="point-card-head">
              <div>
                <span class="point-title">终点</span>
                <span class="point-status" :class="{ ready: hasGoalPoint }">{{ hasGoalPoint ? '已设置' : '待设置' }}</span>
              </div>
              <button class="pick-btn" type="button" @click="pickGoal">
                <i class="fa-solid fa-location-crosshairs"></i>
                拾取
              </button>
            </div>

            <div class="coord-inputs">
              <input v-model.number="goalPoint.lon" type="number" step="0.000001" placeholder="经度" />
              <input v-model.number="goalPoint.lat" type="number" step="0.000001" placeholder="纬度" />
            </div>
          </article>
        </section>

        <section class="section-card">
          <div class="section-head">
            <div>
              <span class="section-kicker">执行操作</span>
              <h4>启动智能规划</h4>
            </div>
          </div>

          <p class="section-copy">{{ canRunPlanning ? '条件已满足，可以开始规划。' : '请先完成起飞点、起点和终点的输入或拾取。' }}</p>

          <div class="action-buttons action-buttons-compact">
            <button class="primary-btn" type="button" :disabled="!canRunPlanning" @click="runPlanning">
              <i class="fa-solid fa-play"></i>
              开始规划
            </button>
            <button class="secondary-btn" type="button" @click="loadExample">
              <i class="fa-solid fa-bolt"></i>
              示例
            </button>
            <button class="secondary-btn" type="button" @click="clearPath">
              <i class="fa-solid fa-trash"></i>
              清除
            </button>
          </div>
        </section>

        <div v-if="statusMessage" class="status-message" :class="statusClass">
          <i class="fa-solid fa-circle-info"></i>
          <span>{{ statusMessage }}</span>
        </div>

        <PlanningResult v-if="planningResult" :visible="mode === 'auto'" :result="planningResult" />

        <GridModelingProgress
          v-if="gridModelProgress.percent > 0"
          :percent="gridModelProgress.percent"
          :stage="gridModelProgress.stage"
          :meta="gridModelProgress.meta"
          :type="gridModelProgress.type"
        />
      </template>

      <template v-else>
        <section class="section-card">
          <div class="section-head">
            <div>
              <span class="section-kicker">倾斜摄影</span>
              <h4>区域采集设置</h4>
            </div>
          </div>

          <div class="config-row">
            <label>飞行高度</label>
            <div class="input-group">
              <input v-model.number="obliqueAltitude" type="number" min="0" max="500" />
              <span class="unit">m</span>
            </div>
          </div>

          <div class="config-row">
            <label>重叠率</label>
            <div class="input-group">
              <input v-model.number="obliqueOverlap" type="number" min="0" max="100" />
              <span class="unit">%</span>
            </div>
          </div>

          <div class="action-buttons">
            <button class="secondary-btn" type="button" @click="handleStart">
              <i class="fa-solid fa-draw-polygon"></i>
              开始绘制
            </button>
            <button class="secondary-btn" type="button" @click="handleClear">
              <i class="fa-solid fa-trash"></i>
              清除
            </button>
            <button class="primary-btn" type="button" :disabled="!canSave" @click="handleSave">
              <i class="fa-solid fa-floppy-disk"></i>
              保存
            </button>
          </div>
        </section>
      </template>
    </div>
  </aside>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useDraggable } from '@/composables/useDraggable.js';
import GridModelingProgress from './GridModelingProgress.vue';
import PlanningResult from './PlanningResult.vue';

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  waypointCount: {
    type: Number,
    default: 0,
  },
  waypoints: {
    type: Array,
    default: () => [],
  },
  selectedIndex: {
    type: Number,
    default: -1,
  },
  gridModelProgress: {
    type: Object,
    default: () => ({
      percent: 0,
      stage: '等待模型加载',
      meta: '系统会在三维模型就绪后自动执行二维栅格建模。',
      type: 'info',
    }),
  },
  planningResult: {
    type: Object,
    default: null,
  },
  isDrawing: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits([
  'close',
  'mode-change',
  'altitude-change',
  'waypoint-update',
  'waypoint-delete',
  'waypoint-nav',
  'pick-takeoff',
  'pick-start',
  'pick-goal',
  'run-planning',
  'load-example',
  'clear-path',
  'start',
  'clear',
  'save',
]);

const panelRef = ref(null);

function getPanelDefaultPosition() {
  const parent = panelRef.value?.parentElement;
  if (!parent) return { x: 0, y: 0 };
  const parentRect = parent.getBoundingClientRect();
  const panelWidth = 316;
  return {
    x: Math.max(12, parentRect.width - panelWidth - 12),
    y: 12,
  };
}

const { isDragging, style: dragStyle, startDrag, initialize: initDrag } = useDraggable({
  elRef: panelRef,
  getDefaultPosition: getPanelDefaultPosition,
  boundaryMargin: 12,
});

const panelStyle = computed(() => ({
  position: 'absolute',
  ...dragStyle.value,
}));

watch(() => props.visible, (visible) => {
  if (visible) initDrag();
});

const mode = ref('point');
const defaultAltitude = ref(80);
const obliqueAltitude = ref(100);
const obliqueOverlap = ref(70);
const autoFlightHeight = ref(50);
const takeoffPoint = ref({ lon: null, lat: null, altitude: null });
const startPoint = ref({ lon: null, lat: null });
const goalPoint = ref({ lon: null, lat: null });
const statusMessage = ref('');
const statusClass = ref('info');
const autoAltitudePresets = [30, 50, 80, 120];

function isValidCoordValue(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

const isAutoMode = computed(() => mode.value === 'auto');
const title = computed(() => {
  if (mode.value === 'auto') return '智能航线规划';
  if (mode.value === 'oblique') return '倾斜摄影规划';
  return '航点规划';
});
const hint = computed(() => {
  if (mode.value === 'auto') return '右侧控制面板负责参数输入，规划结果会优先显示在地图摘要层。';
  if (mode.value === 'oblique') return '绘制采集区域后生成倾斜摄影航线。';
  return '手动绘制航点时，可以逐个调整高度并保存结果。';
});
const canSave = computed(() => props.waypointCount >= 2);
const hasTakeoffPoint = computed(() => isValidCoordValue(takeoffPoint.value?.lon) && isValidCoordValue(takeoffPoint.value?.lat));
const hasStartPoint = computed(() => isValidCoordValue(startPoint.value?.lon) && isValidCoordValue(startPoint.value?.lat));
const hasGoalPoint = computed(() => isValidCoordValue(goalPoint.value?.lon) && isValidCoordValue(goalPoint.value?.lat));
const canRunPlanning = computed(() => hasTakeoffPoint.value && hasStartPoint.value && hasGoalPoint.value);

const selectedWaypointLabel = computed(() => (
  props.selectedIndex >= 0 && props.waypoints[props.selectedIndex]
    ? `航点 ${props.selectedIndex + 1}`
    : ''
));

const selectedWaypointAltitude = computed({
  get() {
    const waypoint = props.waypoints[props.selectedIndex];
    return waypoint?.altitude ?? defaultAltitude.value;
  },
  set(value) {
    emit('waypoint-update', {
      index: props.selectedIndex,
      altitude: Number(value),
    });
  },
});

function handleClose() {
  emit('close');
}

function setMode(newMode) {
  mode.value = newMode;
  emit('mode-change', newMode);
}

function handleDefaultAltitudeChange() {
  const normalized = Math.max(0, Math.min(500, Number(defaultAltitude.value) || 80));
  defaultAltitude.value = normalized;
  emit('altitude-change', normalized);
}

function handleAutoAltitudeChange() {
  const normalizedHeight = Math.max(20, Math.min(300, Number(autoFlightHeight.value) || 50));
  autoFlightHeight.value = normalizedHeight;
  emit('altitude-change', normalizedHeight);
}

function applyAutoAltitudePreset(height) {
  autoFlightHeight.value = height;
  emit('altitude-change', height);
}

function prevWaypoint() {
  emit('waypoint-nav', 'prev');
}

function nextWaypoint() {
  emit('waypoint-nav', 'next');
}

function deleteWaypoint() {
  emit('waypoint-delete', props.selectedIndex);
}

function pickTakeoff() {
  emit('pick-takeoff');
}

function pickStart() {
  emit('pick-start');
}

function pickGoal() {
  emit('pick-goal');
}

function runPlanning() {
  if (!canRunPlanning.value) {
    statusMessage.value = '请先完成起飞点、起点和终点设置后再执行规划。';
    statusClass.value = 'error';
    return;
  }

  emit('run-planning', {
    takeoff: {
      lon: Number(takeoffPoint.value.lon),
      lat: Number(takeoffPoint.value.lat),
      altitude: Number.isFinite(Number(takeoffPoint.value.altitude))
        ? Number(takeoffPoint.value.altitude)
        : 0,
    },
    start: startPoint.value,
    goal: goalPoint.value,
    flightHeightOffset: Math.max(20, Math.min(300, Number(autoFlightHeight.value) || 50)),
  });
}

function loadExample() {
  emit('load-example');
}

function clearPath() {
  emit('clear-path');
}

function handleStart() {
  emit('start');
}

function handleClear() {
  emit('clear');
}

function handleSave() {
  emit('save');
}

defineExpose({
  setTakeoffPoint: (lon, lat, altitude = null) => {
    takeoffPoint.value = { lon, lat, altitude };
  },
  setStartPoint: (lon, lat) => {
    startPoint.value = { lon, lat };
  },
  setGoalPoint: (lon, lat) => {
    goalPoint.value = { lon, lat };
  },
  clearPlanningPoints: () => {
    takeoffPoint.value = { lon: null, lat: null, altitude: null };
    startPoint.value = { lon: null, lat: null };
    goalPoint.value = { lon: null, lat: null };
  },
  setAutoFlightHeight: (height) => {
    autoFlightHeight.value = Math.max(20, Math.min(300, Number(height) || 50));
  },
  setStatus: (message, cls = 'info') => {
    statusMessage.value = message;
    statusClass.value = cls;
  },
});
</script>

<style scoped>
.planning-panel {
  width: 316px;
  min-width: 316px;
  max-height: calc(100% - 24px);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 20px;
  background:
    linear-gradient(180deg, rgba(11, 18, 32, 0.96), rgba(11, 18, 32, 0.92)),
    radial-gradient(circle at top left, rgba(47, 123, 255, 0.12), transparent 42%);
  border: 1px solid rgba(148, 163, 184, 0.12);
  box-shadow: 0 20px 48px rgba(2, 6, 23, 0.24);
  z-index: 20;
}

.planning-panel.dragging {
  user-select: none;
  cursor: grabbing;
}

.panel-header {
  cursor: move;
}

.planning-panel.dragging .panel-header {
  cursor: grabbing;
}

.panel-header,
.section-head,
.point-card-head,
.point-summary-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.header-copy h3,
.section-head h4 {
  margin: 4px 0 0;
  color: #f8fbff;
}

.header-copy h3 {
  font-size: 18px;
}

.header-copy p,
.section-copy {
  margin: 8px 0 0;
  color: #8ea3bd;
  font-size: 11px;
  line-height: 1.5;
}

.header-eyebrow,
.section-kicker {
  font-size: 11px;
  color: #7fb1ff;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.header-close,
.ghost-icon-btn {
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.72);
  color: #a9bdd6;
  cursor: pointer;
  transition: all 0.2s ease;
}

.header-close:hover,
.ghost-icon-btn:hover {
  background: rgba(47, 123, 255, 0.16);
  color: #ffffff;
}

.ghost-icon-btn.danger:hover {
  background: rgba(239, 68, 68, 0.16);
  color: #ffc2c4;
}

.mode-selector {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.mode-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-height: 60px;
  padding: 10px 8px;
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.12);
  background: rgba(15, 23, 42, 0.58);
  color: #8ea3bd;
  cursor: pointer;
  transition: all 0.2s ease;
}

.mode-btn.active,
.mode-btn:hover {
  color: #f8fbff;
  border-color: rgba(47, 123, 255, 0.22);
  background: linear-gradient(180deg, rgba(47, 123, 255, 0.22), rgba(47, 123, 255, 0.1));
}

.panel-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
  padding-right: 4px;
}

.panel-body::-webkit-scrollbar {
  width: 6px;
}

.panel-body::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.18);
  border-radius: 999px;
}

.section-card,
.status-message {
  padding: 12px;
  border-radius: 16px;
  background: rgba(15, 23, 42, 0.58);
  border: 1px solid rgba(148, 163, 184, 0.12);
}

.config-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.config-row label,
.point-title,
.point-summary-top span {
  font-size: 13px;
  font-weight: 600;
  color: #f8fbff;
}

.input-group {
  position: relative;
  display: flex;
  align-items: center;
}

.input-group input,
.coord-inputs input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.12);
  background: rgba(5, 11, 21, 0.78);
  color: #ffffff;
  font-size: 13px;
  outline: none;
  transition: all 0.2s ease;
}

.input-group input:focus,
.coord-inputs input:focus {
  border-color: rgba(47, 123, 255, 0.32);
  box-shadow: 0 0 0 3px rgba(47, 123, 255, 0.12);
}

.unit {
  position: absolute;
  right: 12px;
  color: #64748b;
  font-size: 12px;
}

.point-card,
.point-summary-card {
  margin-top: 10px;
  padding: 12px;
  border-radius: 14px;
  background: rgba(7, 12, 22, 0.64);
  border: 1px solid rgba(148, 163, 184, 0.12);
}

.point-card-takeoff {
  border-color: rgba(251, 191, 36, 0.18);
  background: rgba(251, 191, 36, 0.08);
}

.point-card-start {
  border-color: rgba(34, 197, 94, 0.16);
}

.point-card-goal {
  border-color: rgba(239, 68, 68, 0.16);
}

.point-card + .point-card {
  margin-top: 10px;
}

.point-status {
  display: inline-flex;
  margin-top: 6px;
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 11px;
  color: #94a3b8;
  background: rgba(148, 163, 184, 0.1);
}

.point-status.ready {
  color: #d1fae5;
  background: rgba(34, 197, 94, 0.14);
}

.pick-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  height: 32px;
  border-radius: 9px;
  border: 1px solid rgba(47, 123, 255, 0.22);
  background: rgba(47, 123, 255, 0.12);
  color: #dbeafe;
  cursor: pointer;
}

.pick-btn.takeoff {
  border-color: rgba(251, 191, 36, 0.22);
  background: rgba(251, 191, 36, 0.14);
  color: #ffe3a6;
}

.coord-inputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 10px;
}

.coord-inputs.single-row {
  grid-template-columns: 1fr;
}

.preset-buttons,
.waypoint-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.preset-buttons {
  margin-top: 12px;
}

.preset-chip {
  padding: 5px 9px;
  border-radius: 999px;
  border: 1px solid rgba(47, 123, 255, 0.16);
  background: rgba(47, 123, 255, 0.08);
  color: #c4d8fb;
  cursor: pointer;
}

.preset-chip.active {
  background: rgba(47, 123, 255, 0.22);
  border-color: rgba(47, 123, 255, 0.24);
}

.action-buttons {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.action-buttons-compact .primary-btn {
  grid-column: span 3;
}

.primary-btn,
.secondary-btn {
  height: 38px;
  border-radius: 10px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  transition: all 0.2s ease;
}

.primary-btn {
  border: none;
  background: linear-gradient(135deg, #2f7bff, #215fcb);
  color: #ffffff;
}

.primary-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.secondary-btn {
  border: 1px solid rgba(148, 163, 184, 0.12);
  background: rgba(15, 23, 42, 0.64);
  color: #d7e3f5;
}

.status-message {
  display: flex;
  gap: 10px;
  font-size: 11px;
  line-height: 1.5;
}

.status-message.success {
  color: #d1fae5;
  background: rgba(34, 197, 94, 0.12);
  border-color: rgba(34, 197, 94, 0.16);
}

.status-message.error {
  color: #fecaca;
  background: rgba(239, 68, 68, 0.12);
  border-color: rgba(239, 68, 68, 0.16);
}

.status-message.pending {
  color: #fde68a;
  background: rgba(245, 158, 11, 0.12);
  border-color: rgba(245, 158, 11, 0.16);
}

.status-message.info {
  color: #dbeafe;
  background: rgba(47, 123, 255, 0.12);
  border-color: rgba(47, 123, 255, 0.16);
}
</style>
