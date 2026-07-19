import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildPlanningMetrics,
  buildPlanningWarnings,
  derivePlanningStatus,
  inferRouteModeLabel,
  shouldShowMapPlanningOverlay,
} from './planningUi.js';

test('buildPlanningMetrics formats the core result metrics for summary cards', () => {
  const metrics = buildPlanningMetrics({
    distance: 1234.567,
    pathPointCount: 18,
    altitude: 80,
    riskCost: 12.5,
  });

  assert.deepEqual(metrics, [
    { key: 'distance', label: '路径长度', value: '1234.57 m' },
    { key: 'waypoints', label: '航点数量', value: '18 个' },
    { key: 'altitude', label: '规划高度', value: '80.0 m' },
    { key: 'risk', label: '风险代价', value: '12.50' },
  ]);
});

test('buildPlanningWarnings surfaces relocated and fallback states', () => {
  const warnings = buildPlanningWarnings({
    startRelocated: true,
    goalRelocated: true,
    usedObstacleTraversalFallback: true,
  });

  assert.deepEqual(warnings, [
    '起点已重定位到可通行区域',
    '终点已重定位到可通行区域',
    '路径使用了障碍穿越兜底策略',
  ]);
});

test('derivePlanningStatus returns warning tone when fallback behavior exists', () => {
  assert.deepEqual(
    derivePlanningStatus({
      usedObstacleTraversalFallback: true,
    }),
    {
      tone: 'warning',
      label: '含风险提示',
    }
  );
});

test('inferRouteModeLabel detects mission routes before generic route types', () => {
  assert.equal(
    inferRouteModeLabel({
      camera_track: [{ id: 'shot-1' }],
      type: 'auto',
    }),
    '飞行方案'
  );
});

test('shouldShowMapPlanningOverlay hides map result cards when the control panel already shows planning results', () => {
  assert.equal(
    shouldShowMapPlanningOverlay({
      planningResult: { distance: 123 },
      selectedRoute: { id: 'route-1' },
      isPlanning: true,
    }),
    false
  );
});
