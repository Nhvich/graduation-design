import * as Cesium from 'cesium';

const LAND_TYPES = Object.freeze({
  BUILDING: 'building',
  BUILDING_LOW: 'building_low',      // 低层建筑 (<15m)
  BUILDING_MID: 'building_mid',      // 中层建筑 (15-40m)
  BUILDING_HIGH: 'building_high',    // 高层建筑 (>40m)
  ROAD: 'road',
  LAKE: 'lake',
  LAKE_SMALL: 'lake_small',          // 小型水域
  GREEN: 'green',
  GREEN_FLAT: 'green_flat',          // 平地绿地 (坡度<5°)
  GREEN_SLOPE: 'green_slope',        // 缓坡绿地 (坡度5-15°)
  GREEN_STEEP: 'green_steep',        // 陡坡绿地 (坡度>15°)
  OPEN: 'open',
  NEAR_OBSTACLE: 'near_obstacle',    // 靠近障碍物区域
});

// 扩展到6级风险等级，更精细的风险分类
const RISK_LEVEL_COLORS = Object.freeze({
  1: '#22c55e',  // 低风险 - 深绿色
  2: '#84cc16',  // 较低风险 - 浅绿色
  3: '#eab308',  // 中等风险 - 黄色
  4: '#f97316',  // 较高风险 - 橙色
  5: '#ef4444',  // 高风险 - 红色
  6: '#7c2d12',  // 极高风险/禁飞 - 深红色
});

export const DEFAULT_SEMANTIC_RISK_OPTIONS = Object.freeze({
  buildingHeightDelta: 2,
  // Loosen the near-ground threshold so slightly elevated reconstructed surfaces
  // can still enter road/lake/green classification instead of falling into open land.
  nearGroundDelta: 1.2,
  lakeDelta: 0.35,
  flatRadius: 1,
  flatStdDevThreshold: 0.45,
  flatReliefThreshold: 1.1,
  roadContinuityRadius: 2,
  roadMinConnectedCells: 4,
  roadCoverageThreshold: 0.35,
  roadMaxSlopeDegrees: 8,
  lakeRadius: 2,
  lakeDepthThreshold: 0.2,
  lakeFlatStdDevThreshold: 0.22,
  lakeFlatReliefThreshold: 0.5,
  lakeMaxSlopeDegrees: 4,
  greenRadius: 2,
  greenMinStdDev: 0.04,
  greenMinRelief: 0.08,
  greenMaxRelief: 3.5,
  greenMinSlopeDegrees: 2,
  greenMaxSlopeDegrees: 35,
  localBaseRadius: 6,
  localBaseQuantile: 0.1,
  groundNonZeroRatioThreshold: 0.05,
  groundReliableStdDevThreshold: 0.05,
  semanticRiskWeight: 2,
});

function roundValue(value, digits = 4) {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(digits));
}

function normalizeLandType(type) {
  const value = String(type || '').toLowerCase();

  switch (value) {
    case 'building':
    case 'buildings':
      return LAND_TYPES.BUILDING;
    case 'building_low':
      return LAND_TYPES.BUILDING_LOW;
    case 'building_mid':
      return LAND_TYPES.BUILDING_MID;
    case 'building_high':
      return LAND_TYPES.BUILDING_HIGH;
    case 'road':
    case 'sport':
    case 'sports':
    case 'stadium':
    case 'playground':
    case 'road_or_sport':
      return LAND_TYPES.ROAD;
    case 'lake':
    case 'water':
    case 'pond':
      return LAND_TYPES.LAKE;
    case 'lake_small':
      return LAND_TYPES.LAKE_SMALL;
    case 'green':
    case 'greenland':
    case 'green_land':
    case 'grass':
    case 'vegetation':
      return LAND_TYPES.GREEN;
    case 'green_flat':
      return LAND_TYPES.GREEN_FLAT;
    case 'green_slope':
      return LAND_TYPES.GREEN_SLOPE;
    case 'green_steep':
      return LAND_TYPES.GREEN_STEEP;
    case 'open':
    case 'vacant':
    case 'bare':
    case 'bare_land':
    case 'empty':
    case 'near_obstacle':
      return LAND_TYPES.OPEN;
    default:
      return LAND_TYPES.OPEN;
  }
}

function getGridShape(grid) {
  const nx = Array.isArray(grid) ? grid.length : 0;
  const ny = nx > 0 && Array.isArray(grid[0]) ? grid[0].length : 0;
  return { nx, ny };
}

function isInsideGrid(i, j, grid) {
  const { nx, ny } = getGridShape(grid);
  return i >= 0 && i < nx && j >= 0 && j < ny;
}

function getCell(grid, i, j) {
  return isInsideGrid(i, j, grid) ? grid[i][j] : undefined;
}

function getCellHeightDelta(cell) {
  const modelHeight = Number(cell?.modelHeight) || 0;
  const groundHeight = Number(cell?.groundHeight) || 0;
  return modelHeight - groundHeight;
}

function getGroundHeight(cell) {
  return Number(cell?.groundHeight) || 0;
}

function getSlopeDegrees(cell) {
  const value = Number(cell?.slopeDegrees);
  return Number.isFinite(value) ? value : undefined;
}

function getSurfaceHeight(cell) {
  const modelHeight = Number(cell?.modelHeight);
  const groundHeight = Number(cell?.groundHeight);

  if (cell?.insideModelRange !== false && Number.isFinite(modelHeight)) {
    return modelHeight;
  }

  if (Number.isFinite(groundHeight)) {
    return groundHeight;
  }

  return Number.isFinite(modelHeight) ? modelHeight : 0;
}

function buildNeighborhood(i, j, grid, radius = 1, predicate) {
  const cells = [];

  for (let ix = i - radius; ix <= i + radius; ix += 1) {
    for (let iy = j - radius; iy <= j + radius; iy += 1) {
      const cell = getCell(grid, ix, iy);
      if (!cell) continue;
      if (typeof predicate === 'function' && !predicate(cell, ix, iy)) continue;
      cells.push({ i: ix, j: iy, cell });
    }
  }

  return cells;
}

function computeQuantile(values, quantile = 0.5) {
  if (!Array.isArray(values) || values.length === 0) {
    return 0;
  }

  const sortedValues = [...values].sort((left, right) => left - right);
  const safeQuantile = Math.min(Math.max(quantile, 0), 1);
  const index = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.floor((sortedValues.length - 1) * safeQuantile))
  );

  return sortedValues[index];
}

function computeStats(values) {
  if (!Array.isArray(values) || values.length === 0) {
    return {
      count: 0,
      mean: 0,
      min: 0,
      max: 0,
      relief: 0,
      stdDev: 0,
    };
  }

  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => {
    const diff = value - mean;
    return sum + diff * diff;
  }, 0) / values.length;
  const min = Math.min(...values);
  const max = Math.max(...values);

  return {
    count: values.length,
    mean,
    min,
    max,
    relief: max - min,
    stdDev: Math.sqrt(variance),
  };
}

function inferTerrainReliability(grid, options = {}) {
  const {
    groundNonZeroRatioThreshold,
    groundReliableStdDevThreshold,
  } = {
    ...DEFAULT_SEMANTIC_RISK_OPTIONS,
    ...options,
  };
  const cells = Array.isArray(grid)
    ? grid.flatMap((column) => (Array.isArray(column) ? column : []))
    : [];
  const insideCells = cells.filter((cell) => cell?.insideModelRange !== false);
  const sampleCells = insideCells.length > 0 ? insideCells : cells;

  if (sampleCells.length === 0) {
    return false;
  }

  const groundHeights = sampleCells.map((cell) => getGroundHeight(cell));
  const nonZeroGroundCount = groundHeights.filter((height) => Math.abs(height) > 0.01).length;
  const stats = computeStats(groundHeights);
  const nonZeroRatio = nonZeroGroundCount / sampleCells.length;

  return (
    nonZeroRatio >= groundNonZeroRatioThreshold &&
    stats.stdDev >= groundReliableStdDevThreshold
  );
}

function resolveTerrainReliable(grid, options = {}) {
  if (typeof options.terrainReliable === 'boolean') {
    return options.terrainReliable;
  }

  return inferTerrainReliability(grid, options);
}

function estimateLocalBaseHeight(i, j, grid, options = {}) {
  const {
    localBaseRadius,
    localBaseQuantile,
  } = {
    ...DEFAULT_SEMANTIC_RISK_OPTIONS,
    ...options,
  };
  const heights = buildNeighborhood(
    i,
    j,
    grid,
    localBaseRadius,
    (cell) => cell?.insideModelRange !== false
  ).map(({ cell }) => getSurfaceHeight(cell));

  return computeQuantile(heights, localBaseQuantile);
}

function getClassificationDelta(i, j, grid, options = {}) {
  const cell = getCell(grid, i, j);
  if (!cell) {
    return 0;
  }

  const terrainReliable = resolveTerrainReliable(grid, options);
  if (terrainReliable) {
    return getCellHeightDelta(cell);
  }

  return getSurfaceHeight(cell) - estimateLocalBaseHeight(i, j, grid, options);
}

function getSemanticHeight(cell, grid, options = {}) {
  return resolveTerrainReliable(grid, options)
    ? getGroundHeight(cell)
    : getSurfaceHeight(cell);
}

// Roads and sports grounds are approximated as connected near-ground patches
// so isolated flat cells are not over-classified as traversable pavement.
function getConnectedNearGroundStats(i, j, grid, options = {}) {
  const mergedOptions = {
    ...DEFAULT_SEMANTIC_RISK_OPTIONS,
    ...options,
  };
  const { roadContinuityRadius } = mergedOptions;
  const centerCell = getCell(grid, i, j);
  if (!centerCell || getClassificationDelta(i, j, grid, mergedOptions) >= mergedOptions.nearGroundDelta) {
    return {
      connectedCount: 0,
      candidateCount: 0,
      coverageRatio: 0,
      connectedRatio: 0,
    };
  }

  const minI = Math.max(0, i - roadContinuityRadius);
  const maxI = Math.min(grid.length - 1, i + roadContinuityRadius);
  const minJ = Math.max(0, j - roadContinuityRadius);
  const maxJ = Math.min(grid[0].length - 1, j + roadContinuityRadius);
  const candidateKeys = new Set();

  for (let ix = minI; ix <= maxI; ix += 1) {
    for (let iy = minJ; iy <= maxJ; iy += 1) {
      const cell = grid[ix][iy];
      if (cell && getClassificationDelta(ix, iy, grid, mergedOptions) < mergedOptions.nearGroundDelta) {
        candidateKeys.add(`${ix},${iy}`);
      }
    }
  }

  if (!candidateKeys.has(`${i},${j}`)) {
    return {
      connectedCount: 0,
      candidateCount: candidateKeys.size,
      coverageRatio: 0,
      connectedRatio: 0,
    };
  }

  const queue = [[i, j]];
  const visited = new Set([`${i},${j}`]);
  const neighbors = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  while (queue.length > 0) {
    const [currentI, currentJ] = queue.shift();

    for (const [di, dj] of neighbors) {
      const nextI = currentI + di;
      const nextJ = currentJ + dj;
      if (nextI < minI || nextI > maxI || nextJ < minJ || nextJ > maxJ) {
        continue;
      }

      const key = `${nextI},${nextJ}`;
      if (visited.has(key) || !candidateKeys.has(key)) {
        continue;
      }

      visited.add(key);
      queue.push([nextI, nextJ]);
    }
  }

  const totalWindowCellCount = (maxI - minI + 1) * (maxJ - minJ + 1);
  const connectedCount = visited.size;

  return {
    connectedCount,
    candidateCount: candidateKeys.size,
    coverageRatio: totalWindowCellCount > 0 ? connectedCount / totalWindowCellCount : 0,
    connectedRatio: candidateKeys.size > 0 ? connectedCount / candidateKeys.size : 0,
  };
}

export function isFlat(i, j, grid, options = {}) {
  const mergedOptions = {
    ...DEFAULT_SEMANTIC_RISK_OPTIONS,
    ...options,
  };
  const {
    flatRadius,
    flatStdDevThreshold,
    flatReliefThreshold,
  } = mergedOptions;
  const centerCell = getCell(grid, i, j);

  if (!centerCell || getClassificationDelta(i, j, grid, mergedOptions) >= mergedOptions.nearGroundDelta) {
    return false;
  }

  const neighborhood = buildNeighborhood(
    i,
    j,
    grid,
    flatRadius,
    (cell, ix, iy) => getClassificationDelta(ix, iy, grid, mergedOptions) < mergedOptions.nearGroundDelta
  );
  const stats = computeStats(neighborhood.map(({ cell }) => getSemanticHeight(cell, grid, mergedOptions)));

  if (stats.count < 3) {
    return false;
  }

  return (
    stats.stdDev <= flatStdDevThreshold &&
    stats.relief <= flatReliefThreshold
  );
}

export function isLowArea(i, j, grid, options = {}) {
  const mergedOptions = {
    ...DEFAULT_SEMANTIC_RISK_OPTIONS,
    ...options,
  };
  const {
    lakeRadius,
    lakeDepthThreshold,
  } = mergedOptions;
  const centerCell = getCell(grid, i, j);

  if (!centerCell || getClassificationDelta(i, j, grid, mergedOptions) >= mergedOptions.nearGroundDelta) {
    return false;
  }

  const surroundingHeights = buildNeighborhood(
    i,
    j,
    grid,
    lakeRadius,
    (cell, ix, iy) =>
      !(ix === i && iy === j) &&
      getClassificationDelta(ix, iy, grid, mergedOptions) < mergedOptions.nearGroundDelta
  ).map(({ cell }) => getSemanticHeight(cell, grid, mergedOptions));

  const stats = computeStats(surroundingHeights);
  if (stats.count < 4) {
    return false;
  }

  return stats.mean - getSemanticHeight(centerCell, grid, mergedOptions) >= lakeDepthThreshold;
}

function hasGroundUndulation(i, j, grid, options = {}) {
  const mergedOptions = {
    ...DEFAULT_SEMANTIC_RISK_OPTIONS,
    ...options,
  };
  const {
    greenRadius,
    greenMinStdDev,
    greenMinRelief,
    greenMaxRelief,
  } = mergedOptions;
  const centerCell = getCell(grid, i, j);

  if (!centerCell || getClassificationDelta(i, j, grid, mergedOptions) >= mergedOptions.nearGroundDelta) {
    return false;
  }

  const heights = buildNeighborhood(
    i,
    j,
    grid,
    greenRadius,
    (cell, ix, iy) => getClassificationDelta(ix, iy, grid, mergedOptions) < mergedOptions.nearGroundDelta
  ).map(({ cell }) => getSemanticHeight(cell, grid, mergedOptions));
  const stats = computeStats(heights);

  if (stats.count < 4) {
    return false;
  }

  return (
    stats.stdDev >= greenMinStdDev &&
    stats.relief >= greenMinRelief &&
    stats.relief <= greenMaxRelief
  );
}

export function classifyLandType(i, j, grid, options = {}) {
  const mergedOptions = {
    ...DEFAULT_SEMANTIC_RISK_OPTIONS,
    ...options,
  };
  const cell = getCell(grid, i, j);

  if (!cell) {
    return LAND_TYPES.OPEN;
  }

  const delta = getClassificationDelta(i, j, grid, mergedOptions);
  const slopeDegrees = getSlopeDegrees(cell);
  
  // 建筑物分类 - 根据高度细分为三级
  if (delta > mergedOptions.buildingHeightDelta) {
    const buildingHeight = delta;
    if (buildingHeight > 40) {
      return LAND_TYPES.BUILDING_HIGH;  // 高层建筑 > 40m
    } else if (buildingHeight > 15) {
      return LAND_TYPES.BUILDING_MID;   // 中层建筑 15-40m
    }
    return LAND_TYPES.BUILDING_LOW;     // 低层建筑 < 15m
  }

  if (delta >= mergedOptions.nearGroundDelta) {
    return LAND_TYPES.OPEN;
  }

  // 水域分类 - 根据面积大小细分
  const lakeLike =
    delta <= mergedOptions.lakeDelta &&
    (!Number.isFinite(slopeDegrees) || slopeDegrees <= mergedOptions.lakeMaxSlopeDegrees) &&
    isLowArea(i, j, grid, mergedOptions) &&
    isFlat(i, j, grid, {
      ...mergedOptions,
      flatRadius: mergedOptions.lakeRadius,
      flatStdDevThreshold: mergedOptions.lakeFlatStdDevThreshold,
      flatReliefThreshold: mergedOptions.lakeFlatReliefThreshold,
    });

  if (lakeLike) {
    // 检查水域大小
    const waterConnected = getConnectedNearGroundStats(i, j, grid, {
      ...mergedOptions,
      roadContinuityRadius: 4
    });
    
    if (waterConnected.connectedCount >= 20) {
      return LAND_TYPES.LAKE;           // 大型水域
    }
    return LAND_TYPES.LAKE_SMALL;       // 小型水域
  }

  const continuityStats = getConnectedNearGroundStats(i, j, grid, mergedOptions);
  const roadLike =
    (!Number.isFinite(slopeDegrees) || slopeDegrees <= mergedOptions.roadMaxSlopeDegrees) &&
    isFlat(i, j, grid, mergedOptions) &&
    continuityStats.connectedCount >= mergedOptions.roadMinConnectedCells &&
    continuityStats.coverageRatio >= mergedOptions.roadCoverageThreshold;

  if (roadLike) {
    return LAND_TYPES.ROAD;
  }

  // 绿地分类 - 根据坡度细分为三级
  const greenLike =
    hasGroundUndulation(i, j, grid, mergedOptions) ||
    (
      Number.isFinite(slopeDegrees) &&
      slopeDegrees >= mergedOptions.greenMinSlopeDegrees &&
      slopeDegrees <= mergedOptions.greenMaxSlopeDegrees
    );

  if (greenLike) {
    if (Number.isFinite(slopeDegrees)) {
      if (slopeDegrees > 15) {
        return LAND_TYPES.GREEN_STEEP;  // 陡坡绿地 > 15°
      } else if (slopeDegrees > 5) {
        return LAND_TYPES.GREEN_SLOPE;  // 缓坡绿地 5-15°
      }
    }
    return LAND_TYPES.GREEN_FLAT;       // 平地绿地 < 5°
  }

  return LAND_TYPES.OPEN;
}

export function getRiskByType(type) {
  const normalizedType = normalizeLandType(type);
  
  // 6级风险等级分类
  // 等级1：最低风险（大型水域、平地绿地）
  // 等级2：低风险（小型水域、缓坡绿地）
  // 等级3：中等风险（陡坡绿地、空地）
  // 等级4：较高风险（低层建筑）
  // 等级5：高风险（中层建筑）
  // 等级6：极高风险/禁飞（道路、高层建筑）
  
  switch (normalizedType) {
    case LAND_TYPES.LAKE:
    case LAND_TYPES.GREEN_FLAT:
      return 1;  // 最低风险
      
    case LAND_TYPES.LAKE_SMALL:
    case LAND_TYPES.GREEN_SLOPE:
      return 2;  // 低风险
      
    case LAND_TYPES.GREEN_STEEP:
    case LAND_TYPES.OPEN:
    case LAND_TYPES.GREEN:
      return 3;  // 中等风险
      
    case LAND_TYPES.BUILDING_LOW:
    case LAND_TYPES.BUILDING:
      return 4;  // 较高风险
      
    case LAND_TYPES.BUILDING_MID:
      return 5;  // 高风险
      
    case LAND_TYPES.ROAD:
    case LAND_TYPES.BUILDING_HIGH:
      return 6;  // 极高风险/禁飞
      
    default:
      return 3;  // 默认中等风险
  }
}

export function applySemanticRiskToGridModel(gridModel, options = {}) {
  const grid = gridModel?.grid;
  if (!Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0])) {
    throw new Error('applySemanticRiskToGridModel requires a valid gridModel.grid.');
  }

  const mergedOptions = {
    ...DEFAULT_SEMANTIC_RISK_OPTIONS,
    ...options,
  };
  const terrainReliable = resolveTerrainReliable(grid, mergedOptions);
  const effectiveOptions = {
    ...mergedOptions,
    terrainReliable,
  };
  const { nx, ny } = getGridShape(grid);
  const landTypeMap = Array.from({ length: nx }, () => new Array(ny).fill(LAND_TYPES.OPEN));
  const riskLevelMap = Array.from({ length: nx }, () => new Array(ny).fill(3));
  const semanticRiskMap = Array.from({ length: nx }, () => new Array(ny).fill(3));
  const planningRiskMap = Array.from({ length: nx }, () => new Array(ny).fill(0));
  const planningObstacleMap = Array.from({ length: nx }, () => new Array(ny).fill(0));
  
  // 扩展summary统计所有细分类型
  const summary = {
    building_low: 0,
    building_mid: 0,
    building_high: 0,
    road: 0,
    lake: 0,
    lake_small: 0,
    green_flat: 0,
    green_slope: 0,
    green_steep: 0,
    open: 0,
    noFlyCount: 0,
  };

  for (let ix = 0; ix < nx; ix += 1) {
    for (let iy = 0; iy < ny; iy += 1) {
      const cell = grid[ix][iy];
      const landType = classifyLandType(ix, iy, grid, effectiveOptions);
      let riskLevel = getRiskByType(landType);
      
      // 考虑距离障碍物的距离因素
      const baseRisk = Number(gridModel?.riskMap?.[ix]?.[iy]) || Number(cell?.riskCost) || 0;
      const isNearObstacle = baseRisk > 0 && baseRisk < 3;
      
      // 如果靠近障碍物，提升风险等级
      if (isNearObstacle && riskLevel < 5) {
        riskLevel = Math.min(riskLevel + 1, 5);
      }
      
      const isNoFlyZone = riskLevel === 6;
      // Keep the original distance-to-obstacle risk, then fold semantic risk on top
      // so the planner can avoid both geometric hazards and semantic no-fly areas.
      const planningRisk = roundValue(
        baseRisk + riskLevel * mergedOptions.semanticRiskWeight,
        4
      );
      const baseObstacle = gridModel?.obstacleMap?.[ix]?.[iy] === 1 || cell?.obstacle === 1;

      cell.landType = landType;
      cell.riskLevel = riskLevel;
      cell.semanticRiskCost = riskLevel;
      cell.planningRiskCost = planningRisk;
      cell.noFlyZone = isNoFlyZone;

      landTypeMap[ix][iy] = landType;
      riskLevelMap[ix][iy] = riskLevel;
      semanticRiskMap[ix][iy] = riskLevel;
      planningRiskMap[ix][iy] = planningRisk;
      planningObstacleMap[ix][iy] = baseObstacle || isNoFlyZone ? 1 : 0;

      summary[landType] += 1;
      if (isNoFlyZone) {
        summary.noFlyCount += 1;
      }
    }
  }

  gridModel.landTypeMap = landTypeMap;
  gridModel.riskLevelMap = riskLevelMap;
  gridModel.semanticRiskMap = semanticRiskMap;
  gridModel.planningRiskMap = planningRiskMap;
  gridModel.planningObstacleMap = planningObstacleMap;
  gridModel.semanticRiskSummary = summary;
  gridModel.semanticRiskOptions = effectiveOptions;
  gridModel.semanticTerrainReliable = terrainReliable;

  return {
    landTypeMap,
    riskLevelMap,
    semanticRiskMap,
    planningRiskMap,
    planningObstacleMap,
    summary,
    options: effectiveOptions,
    terrainReliable,
  };
}

function getRiskLevelColor(riskLevel) {
  return Cesium.Color.fromCssColorString(
    RISK_LEVEL_COLORS[riskLevel] || RISK_LEVEL_COLORS[2]
  );
}

export function clearSemanticRiskVisualization(viewer) {
  const visualization = viewer?.__semanticRiskVisualization;
  if (!visualization) return;

  if (visualization.pointCollection) {
    viewer.scene.primitives.remove(visualization.pointCollection);
  }

  viewer.__semanticRiskVisualization = undefined;
}

export function visualizeSemanticRiskLayer({
  viewer,
  gridModel,
  maxVisualizationPoints = Number.POSITIVE_INFINITY,
} = {}) {
  if (!viewer || !gridModel?.grid || !Array.isArray(gridModel.grid)) {
    throw new Error('viewer and gridModel are required to visualize semantic risk.');
  }

  clearSemanticRiskVisualization(viewer);

  const pointCollection = new Cesium.PointPrimitiveCollection();
  const flatCells = gridModel.grid.flatMap((column) => (Array.isArray(column) ? column : []));
  const visibleCells = flatCells.filter((cell) => cell?.insideModelRange !== false);
  const stride = Math.max(1, Math.ceil(visibleCells.length / maxVisualizationPoints));
  const pointSize = gridModel.resolutionMeters <= 1 ? 6 : 5;

  // 统计风险等级分布（6级）
  const riskStats = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  let hasRiskData = false;

  viewer.scene.primitives.add(pointCollection);

  for (let index = 0; index < visibleCells.length; index += stride) {
    const cell = visibleCells[index];
    
    // 检查多种风险数据源
    let riskLevel = 3; // 默认中等风险
    
    if (Number.isFinite(cell?.riskLevel) && cell.riskLevel > 0) {
      riskLevel = Math.min(6, Math.max(1, Number(cell.riskLevel))); // 限制在1-6范围
      hasRiskData = true;
    } else if (Number.isFinite(cell?.semanticRiskCost)) {
      // 从语义风险代价推断风险等级（适配6级）
      const cost = cell.semanticRiskCost;
      if (cost <= 1.5) riskLevel = 1;
      else if (cost <= 2.5) riskLevel = 2;
      else if (cost <= 3.5) riskLevel = 3;
      else if (cost <= 4.5) riskLevel = 4;
      else if (cost <= 5.5) riskLevel = 5;
      else riskLevel = 6;
      hasRiskData = true;
    } else if (cell?.noFlyZone) {
      riskLevel = 6; // 禁飞区为最高风险
      hasRiskData = true;
    }
    
    // 统计
    riskStats[riskLevel] = (riskStats[riskLevel] || 0) + 1;
    
    const baseHeight = Math.max(cell?.groundHeight ?? 0, cell?.modelHeight ?? 0) + 1.2;

    pointCollection.add({
      position: Cesium.Cartesian3.fromDegrees(cell.lon, cell.lat, baseHeight),
      color: getRiskLevelColor(riskLevel).withAlpha(riskLevel >= 5 ? 0.95 : 0.8),
      pixelSize: riskLevel >= 5 ? pointSize + 2 : (riskLevel >= 3 ? pointSize + 1 : pointSize),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    });
  }

  // 输出统计信息
  console.log('🎨 风险图层可视化统计（6级）:', {
    totalCells: visibleCells.length,
    stride,
    hasRiskData,
    riskLevelDistribution: riskStats,
    sample: visibleCells.slice(0, 5).map(c => ({
      riskLevel: c?.riskLevel,
      semanticRiskCost: c?.semanticRiskCost,
      noFlyZone: c?.noFlyZone,
      landType: c?.landType
    }))
  });

  viewer.__semanticRiskVisualization = {
    pointCollection,
    stride,
  };
  viewer.scene.requestRender();
  return viewer.__semanticRiskVisualization;
}

export {
  LAND_TYPES,
  getCellHeightDelta,
};
