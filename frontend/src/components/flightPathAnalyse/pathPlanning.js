import * as Cesium from 'cesium';

const DEFAULT_RISK_LAMBDA = 5;
const DEFAULT_FLIGHT_HEIGHT_OFFSET = 50;
const DEFAULT_OBSTACLE_TRAVERSAL_PENALTY = 500;
const EIGHT_NEIGHBORS = [
  { di: 1, dj: 0, cost: 1 },
  { di: -1, dj: 0, cost: 1 },
  { di: 0, dj: 1, cost: 1 },
  { di: 0, dj: -1, cost: 1 },
  { di: 1, dj: 1, cost: Math.SQRT2 },
  { di: -1, dj: -1, cost: Math.SQRT2 },
  { di: 1, dj: -1, cost: Math.SQRT2 },
  { di: -1, dj: 1, cost: Math.SQRT2 },
];

class MinHeap {
  constructor() {
    this.items = [];
  }

  push(item) {
    this.items.push(item);
    this.bubbleUp(this.items.length - 1);
  }

  pop() {
    if (this.items.length === 0) return undefined;
    const first = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last) {
      this.items[0] = last;
      this.bubbleDown(0);
    }
    return first;
  }

  get size() {
    return this.items.length;
  }

  bubbleUp(index) {
    let current = index;
    while (current > 0) {
      const parent = Math.floor((current - 1) / 2);
      if (this.items[parent].priority <= this.items[current].priority) {
        break;
      }
      [this.items[parent], this.items[current]] = [this.items[current], this.items[parent]];
      current = parent;
    }
  }

  bubbleDown(index) {
    let current = index;

    while (true) {
      const left = current * 2 + 1;
      const right = current * 2 + 2;
      let smallest = current;

      if (
        left < this.items.length &&
        this.items[left].priority < this.items[smallest].priority
      ) {
        smallest = left;
      }

      if (
        right < this.items.length &&
        this.items[right].priority < this.items[smallest].priority
      ) {
        smallest = right;
      }

      if (smallest === current) {
        break;
      }

      [this.items[current], this.items[smallest]] = [this.items[smallest], this.items[current]];
      current = smallest;
    }
  }
}

function nodeKey(i, j) {
  return `${i},${j}`;
}

function roundValue(value, digits = 3) {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(digits));
}

function isInsideGrid(i, j, nx, ny) {
  return i >= 0 && i < nx && j >= 0 && j < ny;
}

function isInsideModelRangeCell(gridModel, index) {
  const cell = gridModel?.grid?.[index.i]?.[index.j];
  return !!cell && cell.insideModelRange !== false;
}

function getPlanningObstacleMap(gridModel) {
  return gridModel?.planningObstacleMap ?? gridModel?.obstacleMap;
}

function getPlanningRiskMap(gridModel) {
  return gridModel?.planningRiskMap ?? gridModel?.riskMap;
}

function getGridMetadata(gridModel) {
  const grid = gridModel?.grid;
  if (!Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0) {
    throw new Error('gridModel.grid is missing or empty. Please build the 2D grid first.');
  }

  const nx = gridModel.nx ?? grid.length;
  const ny = gridModel.ny ?? grid[0].length;
  const minLon = gridModel.minLon ?? gridModel.bounds?.minLon;
  const maxLon = gridModel.maxLon ?? gridModel.bounds?.maxLon;
  const minLat = gridModel.minLat ?? gridModel.bounds?.minLat;
  const maxLat = gridModel.maxLat ?? gridModel.bounds?.maxLat;
  const dlon = gridModel.dlon ?? gridModel.lonStep ?? ((maxLon - minLon) / nx);
  const dlat = gridModel.dlat ?? gridModel.latStep ?? ((maxLat - minLat) / ny);

  if (
    !Number.isFinite(minLon) ||
    !Number.isFinite(maxLon) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat) ||
    !Number.isFinite(dlon) ||
    !Number.isFinite(dlat)
  ) {
    throw new Error('gridModel is missing boundary metadata required for lon/lat to grid conversion.');
  }

  return {
    grid,
    nx,
    ny,
    minLon,
    maxLon,
    minLat,
    maxLat,
    dlon,
    dlat,
  };
}

function getCellSurfaceHeight(cell) {
  return Math.max(cell?.groundHeight ?? 0, cell?.modelHeight ?? 0);
}

function getCellFlightHeight(cell, flightHeightOffset = DEFAULT_FLIGHT_HEIGHT_OFFSET) {
  return getCellSurfaceHeight(cell) + flightHeightOffset;
}

export function lonLatToGridIndex(point, gridModel, options = {}) {
  const { clampToBounds = false } = options;
  const metadata = getGridMetadata(gridModel);
  const rawI = Math.floor((point.lon - metadata.minLon) / metadata.dlon);
  const rawJ = Math.floor((point.lat - metadata.minLat) / metadata.dlat);
  const inBounds = isInsideGrid(rawI, rawJ, metadata.nx, metadata.ny);

  if (!inBounds && !clampToBounds) {
    throw new Error(
      `Coordinate (${point.lon}, ${point.lat}) is outside the study area bounds.`
    );
  }

  return {
    i: clampToBounds ? Cesium.Math.clamp(rawI, 0, metadata.nx - 1) : rawI,
    j: clampToBounds ? Cesium.Math.clamp(rawJ, 0, metadata.ny - 1) : rawJ,
    inBounds,
  };
}

export function gridIndexToLonLat(index, gridModel) {
  const metadata = getGridMetadata(gridModel);
  if (!isInsideGrid(index.i, index.j, metadata.nx, metadata.ny)) {
    throw new Error(`Grid index (${index.i}, ${index.j}) is outside the grid.`);
  }

  const cell = metadata.grid[index.i][index.j];
  return {
    lon: cell.lon,
    lat: cell.lat,
  };
}

export function findNearestPassableGridIndex(index, obstacleMap) {
  const nx = obstacleMap.length;
  const ny = obstacleMap[0]?.length ?? 0;

  if (!isInsideGrid(index.i, index.j, nx, ny)) {
    return null;
  }

  if (obstacleMap[index.i][index.j] === 0) {
    return {
      i: index.i,
      j: index.j,
      relocated: false,
      distance: 0,
    };
  }

  const maxRadius = Math.max(nx, ny);
  for (let radius = 1; radius <= maxRadius; radius += 1) {
    let bestCandidate;

    for (let i = index.i - radius; i <= index.i + radius; i += 1) {
      for (let j = index.j - radius; j <= index.j + radius; j += 1) {
        if (!isInsideGrid(i, j, nx, ny)) continue;

        const isOnRing =
          i === index.i - radius ||
          i === index.i + radius ||
          j === index.j - radius ||
          j === index.j + radius;

        if (!isOnRing || obstacleMap[i][j] === 1) continue;

        const distance = Math.hypot(i - index.i, j - index.j);
        if (!bestCandidate || distance < bestCandidate.distance) {
          bestCandidate = {
            i,
            j,
            relocated: true,
            distance,
          };
        }
      }
    }

    if (bestCandidate) {
      return bestCandidate;
    }
  }

  return null;
}

export function resolvePlanningEndpoint(
  point,
  gridModel,
  options = {}
) {
  const {
    clampToBounds = true,
    allowNearestPassable = true,
    allowObstacleEndpoint = true,
    label = 'Point',
  } = options;

  const obstacleMap = getPlanningObstacleMap(gridModel);
  if (!Array.isArray(obstacleMap)) {
    throw new Error('gridModel.obstacleMap or gridModel.planningObstacleMap is required for endpoint resolution.');
  }

  const requestedIndex = lonLatToGridIndex(point, gridModel, { clampToBounds });
  const requestedCellInsideModel = isInsideModelRangeCell(gridModel, requestedIndex);

  if (obstacleMap[requestedIndex.i][requestedIndex.j] !== 1) {
    return {
      requestedIndex,
      resolvedIndex: requestedIndex,
      relocated: false,
      usesObstacleEndpoint: false,
      point: gridModel.grid[requestedIndex.i][requestedIndex.j],
    };
  }

  if (allowNearestPassable) {
    const nearestPassable = findNearestPassableGridIndex(requestedIndex, obstacleMap);
    if (nearestPassable) {
      return {
        requestedIndex,
        resolvedIndex: nearestPassable,
        relocated:
          nearestPassable.i !== requestedIndex.i || nearestPassable.j !== requestedIndex.j,
        usesObstacleEndpoint: false,
        point: gridModel.grid[nearestPassable.i][nearestPassable.j],
      };
    }
  }

  if (allowObstacleEndpoint && requestedCellInsideModel) {
    return {
      requestedIndex,
      resolvedIndex: requestedIndex,
      relocated: false,
      usesObstacleEndpoint: true,
      point: gridModel.grid[requestedIndex.i][requestedIndex.j],
    };
  }

  throw new Error(`${label} is not on a passable grid cell within the 3D model range.`);
}

function heuristic(current, goal) {
  return Math.hypot(goal.i - current.i, goal.j - current.j);
}

function reconstructGridPath(cameFrom, current) {
  const path = [[current.i, current.j]];
  let cursor = cameFrom[current.i][current.j];

  while (cursor) {
    path.push([cursor.i, cursor.j]);
    cursor = cameFrom[cursor.i][cursor.j];
  }

  path.reverse();
  return path;
}

export function runImprovedAStar({
  gridModel,
  startIndex,
  goalIndex,
  riskLambda = DEFAULT_RISK_LAMBDA,
  allowStartObstacle = false,
  allowGoalObstacle = false,
  allowObstacleTraversal = false,
  obstacleTraversalPenalty = DEFAULT_OBSTACLE_TRAVERSAL_PENALTY,
}) {
  const { grid, nx, ny } = getGridMetadata(gridModel);
  const obstacleMap = getPlanningObstacleMap(gridModel);
  const riskMap = getPlanningRiskMap(gridModel);

  if (!Array.isArray(obstacleMap) || !Array.isArray(riskMap)) {
    throw new Error(
      'A* planning requires obstacle and risk maps (planning maps are preferred when available).'
    );
  }

  if (!isInsideGrid(startIndex.i, startIndex.j, nx, ny)) {
    throw new Error('Start grid index is outside the grid.');
  }

  if (!isInsideGrid(goalIndex.i, goalIndex.j, nx, ny)) {
    throw new Error('Goal grid index is outside the grid.');
  }

  if (!isInsideModelRangeCell(gridModel, startIndex)) {
    throw new Error('Start grid cell is outside the 3D model range.');
  }

  if (!isInsideModelRangeCell(gridModel, goalIndex)) {
    throw new Error('Goal grid cell is outside the 3D model range.');
  }

  if (obstacleMap[startIndex.i][startIndex.j] === 1 && !allowStartObstacle && !allowObstacleTraversal) {
    throw new Error('Start grid cell is an obstacle.');
  }

  if (obstacleMap[goalIndex.i][goalIndex.j] === 1 && !allowGoalObstacle && !allowObstacleTraversal) {
    throw new Error('Goal grid cell is an obstacle.');
  }

  const openHeap = new MinHeap();
  const openSet = new Set();
  const closedSet = new Set();
  const gScore = Array.from({ length: nx }, () => new Array(ny).fill(Number.POSITIVE_INFINITY));
  const fScore = Array.from({ length: nx }, () => new Array(ny).fill(Number.POSITIVE_INFINITY));
  const distanceScore = Array.from({ length: nx }, () => new Array(ny).fill(Number.POSITIVE_INFINITY));
  const riskScore = Array.from({ length: nx }, () => new Array(ny).fill(Number.POSITIVE_INFINITY));
  const obstaclePenaltyScore = Array.from({ length: nx }, () => new Array(ny).fill(Number.POSITIVE_INFINITY));
  const cameFrom = Array.from({ length: nx }, () => new Array(ny).fill(undefined));
  const startKey = nodeKey(startIndex.i, startIndex.j);
  const goalKey = nodeKey(goalIndex.i, goalIndex.j);

  gScore[startIndex.i][startIndex.j] = 0;
  distanceScore[startIndex.i][startIndex.j] = 0;
  riskScore[startIndex.i][startIndex.j] = 0;
  obstaclePenaltyScore[startIndex.i][startIndex.j] = 0;
  fScore[startIndex.i][startIndex.j] = heuristic(startIndex, goalIndex);
  openHeap.push({
    i: startIndex.i,
    j: startIndex.j,
    priority: fScore[startIndex.i][startIndex.j],
    key: startKey,
  });
  openSet.add(startKey);

  while (openHeap.size > 0) {
    const current = openHeap.pop();
    if (!current || !openSet.has(current.key)) {
      continue;
    }

    openSet.delete(current.key);

    if (current.key === goalKey) {
      return {
        gridPath: reconstructGridPath(cameFrom, current),
        searchDistanceCost: roundValue(distanceScore[current.i][current.j], 4),
        accumulatedRiskCost: roundValue(riskScore[current.i][current.j], 4),
        weightedRiskCost: roundValue(riskLambda * riskScore[current.i][current.j], 4),
        obstaclePenaltyCost: roundValue(obstaclePenaltyScore[current.i][current.j], 4),
        totalCost: roundValue(gScore[current.i][current.j], 4),
        closedCount: closedSet.size,
      };
    }

    closedSet.add(current.key);

    for (const neighbor of EIGHT_NEIGHBORS) {
      const nextI = current.i + neighbor.di;
      const nextJ = current.j + neighbor.dj;
      const nextKey = nodeKey(nextI, nextJ);

      if (!isInsideGrid(nextI, nextJ, nx, ny)) continue;
      if (!isInsideModelRangeCell(gridModel, { i: nextI, j: nextJ })) continue;
      const isGoalCell = nextI === goalIndex.i && nextJ === goalIndex.j;
      const isObstacleCell = obstacleMap[nextI][nextJ] === 1;
      const canEnterObstacleCell =
        allowObstacleTraversal || (allowGoalObstacle && isGoalCell);
      if (isObstacleCell && !canEnterObstacleCell) continue;
      if (closedSet.has(nextKey)) continue;

      const nextCellRisk = Number(riskMap[nextI][nextJ]) || 0;
      const nextObstaclePenalty = isObstacleCell ? obstacleTraversalPenalty : 0;
      const tentativeDistance = distanceScore[current.i][current.j] + neighbor.cost;
      const tentativeRisk = riskScore[current.i][current.j] + nextCellRisk;
      const tentativeObstaclePenalty =
        obstaclePenaltyScore[current.i][current.j] + nextObstaclePenalty;
      const tentativeG =
        tentativeDistance + riskLambda * tentativeRisk + tentativeObstaclePenalty;

      if (tentativeG >= gScore[nextI][nextJ]) {
        continue;
      }

      cameFrom[nextI][nextJ] = { i: current.i, j: current.j };
      gScore[nextI][nextJ] = tentativeG;
      distanceScore[nextI][nextJ] = tentativeDistance;
      riskScore[nextI][nextJ] = tentativeRisk;
      obstaclePenaltyScore[nextI][nextJ] = tentativeObstaclePenalty;
      fScore[nextI][nextJ] = tentativeG + heuristic({ i: nextI, j: nextJ }, goalIndex);

      openHeap.push({
        i: nextI,
        j: nextJ,
        priority: fScore[nextI][nextJ],
        key: nextKey,
      });
      openSet.add(nextKey);
    }
  }

  return {
    gridPath: [],
    searchDistanceCost: Number.POSITIVE_INFINITY,
    accumulatedRiskCost: Number.POSITIVE_INFINITY,
    weightedRiskCost: Number.POSITIVE_INFINITY,
    obstaclePenaltyCost: Number.POSITIVE_INFINITY,
    totalCost: Number.POSITIVE_INFINITY,
    closedCount: closedSet.size,
  };
}

export function gridPathToLonLatHeightPath(
  gridPath,
  gridModel,
  flightHeightOffset = DEFAULT_FLIGHT_HEIGHT_OFFSET
) {
  const { grid, nx, ny } = getGridMetadata(gridModel);

  return gridPath.map(([i, j]) => {
    if (!isInsideGrid(i, j, nx, ny)) {
      throw new Error(`Grid path contains an invalid index (${i}, ${j}).`);
    }

    const cell = grid[i][j];
    return [
      roundValue(cell.lon, 8),
      roundValue(cell.lat, 8),
      roundValue(getCellFlightHeight(cell, flightHeightOffset), 3),
    ];
  });
}

export function gridPathToDegreesArrayHeights(
  gridPath,
  gridModel,
  flightHeightOffset = DEFAULT_FLIGHT_HEIGHT_OFFSET
) {
  return gridPathToLonLatHeightPath(gridPath, gridModel, flightHeightOffset).flat();
}

export function visualizeDronePath(viewer, degreesArrayHeights, options = {}) {
  if (!viewer) {
    throw new Error('viewer is required for Cesium path visualization.');
  }

  const {
    width = 4,
    material = Cesium.Color.YELLOW,
    clearPrevious = true,
  } = options;

  if (clearPrevious && viewer.__dronePathEntity) {
    viewer.entities.remove(viewer.__dronePathEntity);
    viewer.__dronePathEntity = undefined;
  }

  const entity = viewer.entities.add({
    polyline: {
      positions: Cesium.Cartesian3.fromDegreesArrayHeights(degreesArrayHeights),
      width,
      material,
      arcType: Cesium.ArcType.NONE,
      depthFailMaterial: material,
    },
  });

  viewer.__dronePathEntity = entity;
  viewer.scene.requestRender();
  return entity;
}

export function createDronePathPlan({
  viewer,
  gridModel,
  start,
  goal,
  riskLambda = DEFAULT_RISK_LAMBDA,
  flightHeightOffset = DEFAULT_FLIGHT_HEIGHT_OFFSET,
  clampToBounds = true,
  allowNearestPassable = true,
  allowObstacleEndpoint = true,
  allowObstacleTraversalFallback = true,
  obstacleTraversalPenalty = DEFAULT_OBSTACLE_TRAVERSAL_PENALTY,
  visualize = true,
} = {}) {
  const startResolution = resolvePlanningEndpoint(start, gridModel, {
    clampToBounds,
    allowNearestPassable,
    allowObstacleEndpoint,
    label: 'Start point',
  });
  const goalResolution = resolvePlanningEndpoint(goal, gridModel, {
    clampToBounds,
    allowNearestPassable,
    allowObstacleEndpoint,
    label: 'Goal point',
  });

  const startIndex = startResolution.requestedIndex;
  const goalIndex = goalResolution.requestedIndex;
  const resolvedStart = startResolution.resolvedIndex;
  const resolvedGoal = goalResolution.resolvedIndex;

  let aStarResult = runImprovedAStar({
    gridModel,
    startIndex: resolvedStart,
    goalIndex: resolvedGoal,
    riskLambda,
    allowStartObstacle: startResolution.usesObstacleEndpoint,
    allowGoalObstacle: goalResolution.usesObstacleEndpoint,
    obstacleTraversalPenalty,
  });

  let usedObstacleTraversalFallback = false;
  if ((!Array.isArray(aStarResult.gridPath) || aStarResult.gridPath.length === 0) && allowObstacleTraversalFallback) {
    aStarResult = runImprovedAStar({
      gridModel,
      startIndex: resolvedStart,
      goalIndex: resolvedGoal,
      riskLambda,
      allowStartObstacle: true,
      allowGoalObstacle: true,
      allowObstacleTraversal: true,
      obstacleTraversalPenalty,
    });
    usedObstacleTraversalFallback = Array.isArray(aStarResult.gridPath) && aStarResult.gridPath.length > 0;
  }

  if (!Array.isArray(aStarResult.gridPath) || aStarResult.gridPath.length === 0) {
    throw new Error('A* could not find a valid path between the selected start and goal.');
  }

  const lonLatHeightPath = gridPathToLonLatHeightPath(
    aStarResult.gridPath,
    gridModel,
    flightHeightOffset
  );
  // `lonLatHeightPath` is the human-readable [[lon, lat, height], ...] path requested by the planner UI.
  const degreesArrayHeights = lonLatHeightPath.flat();
  const entity = visualize
    ? visualizeDronePath(viewer, degreesArrayHeights)
    : undefined;

  return {
    start,
    goal,
    resolvedStartPoint: {
      lon: roundValue(startResolution.point.lon, 8),
      lat: roundValue(startResolution.point.lat, 8),
    },
    resolvedGoalPoint: {
      lon: roundValue(goalResolution.point.lon, 8),
      lat: roundValue(goalResolution.point.lat, 8),
    },
    startIndex,
    goalIndex,
    resolvedStartIndex: resolvedStart,
    resolvedGoalIndex: resolvedGoal,
    startUsesObstacleEndpoint: startResolution.usesObstacleEndpoint,
    goalUsesObstacleEndpoint: goalResolution.usesObstacleEndpoint,
    usedObstacleTraversalFallback,
    gridPath: aStarResult.gridPath,
    lonLatHeightPath,
    degreesArrayHeights,
    searchDistanceCost: aStarResult.searchDistanceCost,
    accumulatedRiskCost: aStarResult.accumulatedRiskCost,
    weightedRiskCost: aStarResult.weightedRiskCost,
    obstaclePenaltyCost: aStarResult.obstaclePenaltyCost,
    totalCost: aStarResult.totalCost,
    riskLambda: roundValue(riskLambda, 4),
    riskMapType: gridModel?.planningRiskMap ? 'planningRiskMap' : 'riskMap',
    obstacleMapType: gridModel?.planningObstacleMap ? 'planningObstacleMap' : 'obstacleMap',
    expandedNodeCount: aStarResult.closedCount,
    entity,
  };
}

export function findRepresentativePassableCell(gridModel, xFraction, yFraction) {
  const { grid, nx, ny } = getGridMetadata(gridModel);
  const i = Cesium.Math.clamp(Math.floor((nx - 1) * xFraction), 0, nx - 1);
  const j = Cesium.Math.clamp(Math.floor((ny - 1) * yFraction), 0, ny - 1);
  const obstacleMap = getPlanningObstacleMap(gridModel);
  const resolved = findNearestPassableGridIndex({ i, j }, obstacleMap);

  if (!resolved) {
    return null;
  }

  const cell = grid[resolved.i][resolved.j];
  return {
    i: resolved.i,
    j: resolved.j,
    lon: cell.lon,
    lat: cell.lat,
    groundHeight: cell.groundHeight,
  };
}

export function createExampleStartGoal(gridModel) {
  const startCell = findRepresentativePassableCell(gridModel, 0.18, 0.18);
  const goalCell = findRepresentativePassableCell(gridModel, 0.82, 0.82);

  if (!startCell || !goalCell) {
    throw new Error('Could not find representative passable cells for the example route.');
  }

  return {
    start: { lon: startCell.lon, lat: startCell.lat },
    goal: { lon: goalCell.lon, lat: goalCell.lat },
  };
}
