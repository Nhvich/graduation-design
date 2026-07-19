<template>
  <div v-if="showOverlay" class="result-overlay">
    <section
      v-if="metrics.length"
      ref="summaryRef"
      class="overlay-card overlay-card-summary"
      :class="{ dragging: summaryDragging }"
      :style="summaryStyle"
    >
      <div class="card-head" @mousedown="startSummaryDrag">
        <div>
          <span class="eyebrow">规划结果</span>
          <h3>当前规划摘要</h3>
        </div>
        <span class="status-badge" :class="`tone-${status.tone}`">{{ status.label }}</span>
      </div>

      <div class="metric-grid">
        <article v-for="metric in metrics" :key="metric.key" class="metric-item">
          <span class="metric-label">{{ metric.label }}</span>
          <strong class="metric-value">{{ metric.value }}</strong>
        </article>
      </div>
    </section>

    <section
      ref="routeRef"
      class="overlay-card overlay-card-route"
      :class="{ dragging: routeDragging }"
      :style="routeStyle"
    >
      <div class="card-head" @mousedown="startRouteDrag">
        <div>
          <span class="eyebrow">{{ hasPlanningResult ? '结果详情' : '选中航线' }}</span>
          <h3>{{ routeTitle }}</h3>
        </div>
        <span class="route-chip">{{ routeModeLabel }}</span>
      </div>

      <div class="route-meta">
        <span>{{ pointCountLabel }}</span>
        <span v-if="routeUpdatedAt !== '-'">{{ routeUpdatedAt }}</span>
        <span>{{ planningStatusLabel }}</span>
      </div>

      <div class="point-grid">
        <div class="point-item">
          <label>起飞点</label>
          <span>{{ takeoffSummary }}</span>
        </div>
        <div class="point-item">
          <label>起点</label>
          <span>{{ startSummary }}</span>
        </div>
        <div class="point-item">
          <label>终点</label>
          <span>{{ goalSummary }}</span>
        </div>
      </div>

      <div v-if="warnings.length" class="warning-list">
        <div v-for="warning in warnings" :key="warning" class="warning-item">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span>{{ warning }}</span>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useDraggable } from '@/composables/useDraggable.js';
import {
  buildPlanningMetrics,
  buildPlanningWarnings,
  derivePlanningStatus,
  formatPointSummary,
  formatRouteTimestamp,
  inferRouteModeLabel,
  shouldShowMapPlanningOverlay,
} from '@/utils/planningUi';

const summaryRef = ref(null);
const routeRef = ref(null);

const {
  isDragging: summaryDragging,
  style: summaryStyle,
  startDrag: startSummaryDrag,
  initialize: initSummaryDrag,
} = useDraggable({ elRef: summaryRef, initFromRect: true, boundaryMargin: 12 });

const {
  isDragging: routeDragging,
  style: routeStyle,
  startDrag: startRouteDrag,
  initialize: initRouteDrag,
} = useDraggable({ elRef: routeRef, initFromRect: true, boundaryMargin: 12 });

const props = defineProps({
  planningResult: {
    type: Object,
    default: null,
  },
  selectedRoute: {
    type: Object,
    default: null,
  },
  planningStatusLabel: {
    type: String,
    default: '等待操作',
  },
  isPlanning: {
    type: Boolean,
    default: false,
  },
});

const hasPlanningResult = computed(() => Boolean(props.planningResult));
const showOverlay = computed(() => shouldShowMapPlanningOverlay({
  planningResult: props.planningResult,
  selectedRoute: props.selectedRoute,
  isPlanning: props.isPlanning,
}));
const metrics = computed(() => buildPlanningMetrics(props.planningResult));
const warnings = computed(() => buildPlanningWarnings(props.planningResult));
const status = computed(() => derivePlanningStatus(props.planningResult));

watch(showOverlay, (visible) => {
  if (visible) {
    initSummaryDrag();
    initRouteDrag();
  }
});

const routeTitle = computed(() => {
  if (props.planningResult) {
    return '当前规划航线';
  }

  return props.selectedRoute?.name || '未选择航线';
});

const routeModeLabel = computed(() => {
  if (props.planningResult) {
    return '智能规划';
  }

  return inferRouteModeLabel(props.selectedRoute || {});
});

const routeUpdatedAt = computed(() => {
  if (props.selectedRoute?.createdAt) {
    return formatRouteTimestamp(props.selectedRoute.createdAt);
  }

  return '-';
});

const pointCountLabel = computed(() => {
  if (props.planningResult?.pathPointCount) {
    return `${props.planningResult.pathPointCount} 个航点`;
  }

  const count = props.selectedRoute?.waypoints?.length || 0;
  return `${count} 个航点`;
});

const startSummary = computed(() => {
  if (props.planningResult?.resolvedStartPoint) {
    return formatPointSummary(props.planningResult.resolvedStartPoint);
  }

  return formatPointSummary(props.selectedRoute?.waypoints?.[0]);
});

const goalSummary = computed(() => {
  if (props.planningResult?.resolvedGoalPoint) {
    return formatPointSummary(props.planningResult.resolvedGoalPoint);
  }

  const waypoints = props.selectedRoute?.waypoints || [];
  return formatPointSummary(waypoints[waypoints.length - 1]);
});

const takeoffSummary = computed(() => {
  if (props.planningResult?.takeoffPoint) {
    return formatPointSummary(props.planningResult.takeoffPoint);
  }

  return formatPointSummary(props.selectedRoute?.takeoff_point);
});
</script>

<style scoped>
.result-overlay {
  position: absolute;
  inset: 0;
  z-index: 12;
  pointer-events: none;
}

.overlay-card {
  position: absolute;
  padding: 12px 14px;
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(15, 23, 42, 0.9), rgba(15, 23, 42, 0.74)),
    radial-gradient(circle at top left, rgba(47, 123, 255, 0.18), transparent 34%);
  border: 1px solid rgba(148, 163, 184, 0.14);
  box-shadow: 0 18px 36px rgba(2, 6, 23, 0.24);
  backdrop-filter: blur(18px);
  pointer-events: auto;
}

.overlay-card-summary {
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  width: min(420px, calc(100% - 180px));
}

.overlay-card-route {
  right: 14px;
  bottom: 14px;
  width: min(300px, calc(100% - 84px));
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  cursor: move;
}

.overlay-card.dragging .card-head {
  cursor: grabbing;
}

.overlay-card.dragging {
  user-select: none;
}

.card-head h3 {
  margin: 4px 0 0;
  font-size: 16px;
  color: #f8fbff;
  font-weight: 700;
}

.eyebrow {
  font-size: 11px;
  color: #7fb1ff;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.status-badge,
.route-chip {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.status-badge.tone-success {
  color: #d1fae5;
  background: rgba(34, 197, 94, 0.14);
  border: 1px solid rgba(34, 197, 94, 0.18);
}

.status-badge.tone-warning {
  color: #ffe3a6;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.2);
}

.status-badge.tone-neutral,
.route-chip {
  color: #dbeafe;
  background: rgba(47, 123, 255, 0.14);
  border: 1px solid rgba(47, 123, 255, 0.18);
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.metric-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(7, 11, 17, 0.36);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.metric-label {
  font-size: 11px;
  color: #8ea3bd;
}

.metric-value {
  font-size: 17px;
  color: #ffffff;
  line-height: 1.1;
}

.route-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
  color: #8ea3bd;
  font-size: 11px;
}

.point-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

.point-item {
  padding: 10px;
  border-radius: 12px;
  background: rgba(6, 10, 18, 0.34);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.point-item label {
  display: block;
  margin-bottom: 6px;
  font-size: 10px;
  color: #8ea3bd;
}

.point-item span {
  display: block;
  font-size: 11px;
  line-height: 1.5;
  color: #f8fbff;
  word-break: break-word;
}

.warning-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
}

.warning-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 10px;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.16);
  color: #ffe3a6;
  font-size: 11px;
  line-height: 1.5;
}

.warning-item i {
  margin-top: 2px;
}

@media (max-width: 1200px) {
  .overlay-card-summary {
    width: min(360px, calc(100% - 120px));
  }

  .overlay-card-route {
    width: min(260px, calc(100% - 56px));
  }
}
</style>
