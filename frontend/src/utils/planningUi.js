function isFiniteNumber(value) {
  return Number.isFinite(Number(value));
}

function formatFixed(value, digits = 2) {
  return Number(value).toFixed(digits);
}

export function formatPointSummary(point = {}) {
  const lon = Number(point?.lon);
  const lat = Number(point?.lat);

  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return '-';
  }

  return `${lon.toFixed(6)}, ${lat.toFixed(6)}`;
}

export function derivePlanningStatus(result = null) {
  if (!result) {
    return {
      tone: 'neutral',
      label: '未规划',
    };
  }

  if (result.usedObstacleTraversalFallback || result.startRelocated || result.goalRelocated) {
    return {
      tone: 'warning',
      label: '含风险提示',
    };
  }

  return {
    tone: 'success',
    label: '规划完成',
  };
}

export function buildPlanningWarnings(result = null) {
  if (!result) {
    return [];
  }

  const warnings = [];

  if (result.startRelocated) {
    warnings.push('起点已重定位到可通行区域');
  }

  if (result.goalRelocated) {
    warnings.push('终点已重定位到可通行区域');
  }

  if (result.usedObstacleTraversalFallback) {
    warnings.push('路径使用了障碍穿越兜底策略');
  }

  return warnings;
}

export function buildPlanningMetrics(result = null) {
  if (!result) {
    return [];
  }

  return [
    {
      key: 'distance',
      label: '路径长度',
      value: isFiniteNumber(result.distance) ? `${formatFixed(result.distance, 2)} m` : '-',
    },
    {
      key: 'waypoints',
      label: '航点数量',
      value: isFiniteNumber(result.pathPointCount) ? `${Number(result.pathPointCount)} 个` : '-',
    },
    {
      key: 'altitude',
      label: '规划高度',
      value: isFiniteNumber(result.altitude) ? `${formatFixed(result.altitude, 1)} m` : '-',
    },
    {
      key: 'risk',
      label: '风险代价',
      value: isFiniteNumber(result.riskCost) ? formatFixed(result.riskCost, 2) : '-',
    },
  ];
}

export function shouldShowMapPlanningOverlay({
  planningResult = null,
  selectedRoute = null,
  isPlanning = false,
} = {}) {
  if (planningResult && isPlanning) {
    return false;
  }

  return Boolean(planningResult || selectedRoute);
}

export function inferRouteModeLabel(route = {}) {
  if (Array.isArray(route?.camera_track) && route.camera_track.length > 0) {
    return '飞行方案';
  }

  if (route?.type === 'oblique') {
    return '倾斜摄影';
  }

  if (route?.type === 'auto' || route?.takeoff_point) {
    return '智能规划';
  }

  return '航点规划';
}

export function buildRouteTags(route = {}) {
  const tags = [inferRouteModeLabel(route)];

  if (Array.isArray(route?.waypoints) && route.waypoints.length > 1) {
    tags.push('已保存');
  }

  if (route?.takeoff_point) {
    tags.push('含起飞点');
  }

  return tags;
}

export function formatRouteTimestamp(value) {
  if (!value) {
    return '未记录';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '未记录';
  }

  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  const hour = `${date.getHours()}`.padStart(2, '0');
  const minute = `${date.getMinutes()}`.padStart(2, '0');

  return `${year}-${month}-${day} ${hour}:${minute}`;
}
