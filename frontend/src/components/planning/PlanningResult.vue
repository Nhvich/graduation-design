<template>
  <section v-if="visible && result" class="planning-result-card">
    <div class="card-head">
      <div>
        <span class="eyebrow">控制面板结论</span>
        <h3>规划结果</h3>
      </div>
      <span class="status-pill" :class="`tone-${status.tone}`">{{ status.label }}</span>
    </div>

    <div class="metric-grid">
      <article v-for="metric in metrics" :key="metric.key" class="metric-item">
        <span class="metric-label">{{ metric.label }}</span>
        <strong class="metric-value">{{ metric.value }}</strong>
      </article>
    </div>

    <div class="point-grid">
      <article class="point-item">
        <span class="point-label">起飞点</span>
        <strong class="point-value">{{ takeoffSummary }}</strong>
      </article>
      <article class="point-item">
        <span class="point-label">起点</span>
        <strong class="point-value">{{ startSummary }}</strong>
      </article>
      <article class="point-item">
        <span class="point-label">终点</span>
        <strong class="point-value">{{ goalSummary }}</strong>
      </article>
    </div>

    <div v-if="warnings.length" class="warning-list">
      <div v-for="warning in warnings" :key="warning" class="warning-item">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <span>{{ warning }}</span>
      </div>
    </div>

    <p v-if="result.comparison" class="compare-copy">{{ result.comparison }}</p>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import {
  buildPlanningMetrics,
  buildPlanningWarnings,
  derivePlanningStatus,
  formatPointSummary,
} from '@/utils/planningUi';

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  result: {
    type: Object,
    default: null,
  },
});

const metrics = computed(() => buildPlanningMetrics(props.result));
const warnings = computed(() => buildPlanningWarnings(props.result));
const status = computed(() => derivePlanningStatus(props.result));
const takeoffSummary = computed(() => formatPointSummary(props.result?.takeoffPoint));
const startSummary = computed(() => formatPointSummary(props.result?.resolvedStartPoint));
const goalSummary = computed(() => formatPointSummary(props.result?.resolvedGoalPoint));
</script>

<style scoped>
.planning-result-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border-radius: 18px;
  background: rgba(8, 13, 24, 0.58);
  border: 1px solid rgba(148, 163, 184, 0.12);
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.eyebrow {
  font-size: 11px;
  color: #7fb1ff;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.card-head h3 {
  margin: 4px 0 0;
  font-size: 16px;
  color: #f8fbff;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.status-pill.tone-success {
  color: #d1fae5;
  background: rgba(34, 197, 94, 0.14);
  border: 1px solid rgba(34, 197, 94, 0.18);
}

.status-pill.tone-warning {
  color: #ffe3a6;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.2);
}

.status-pill.tone-neutral {
  color: #dbeafe;
  background: rgba(47, 123, 255, 0.14);
  border: 1px solid rgba(47, 123, 255, 0.18);
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.metric-item {
  padding: 12px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.metric-label {
  display: block;
  margin-bottom: 6px;
  font-size: 11px;
  color: #8ea3bd;
}

.metric-value {
  font-size: 17px;
  color: #ffffff;
}

.point-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
}

.point-item {
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.point-label {
  display: block;
  margin-bottom: 6px;
  font-size: 10px;
  color: #8ea3bd;
  letter-spacing: 0.04em;
}

.point-value {
  display: block;
  font-size: 12px;
  line-height: 1.5;
  color: #f8fbff;
  word-break: break-word;
}

.warning-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.warning-item {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  color: #ffe3a6;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.16);
  font-size: 12px;
  line-height: 1.5;
}

.compare-copy {
  margin: 0;
  font-size: 12px;
  color: #8ea3bd;
  line-height: 1.7;
  white-space: pre-line;
}
</style>
