import * as Cesium from 'cesium';

const DEFAULT_MAX_CELLS = 40000;
const DEFAULT_TERRAIN_BATCH_SIZE = 512;
const DEFAULT_VISUALIZATION_POINT_LIMIT = Number.POSITIVE_INFINITY;
const DEFAULT_BOUNDS_PADDING_METERS = 20;

class MinHeap {
  constructor() {
    this.items = [];
  }

  push(node) {
    this.items.push(node);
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
      if (this.items[parent].distance <= this.items[current].distance) {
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
        this.items[left].distance < this.items[smallest].distance
      ) {
        smallest = left;
      }

      if (
        right < this.items.length &&
        this.items[right].distance < this.items[smallest].distance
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

function nextFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

function roundValue(value, digits = 3) {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(digits));
}

function metersToLatitudeDegrees(meters) {
  return meters / 111320;
}

function metersToLongitudeDegrees(meters, latitudeDegrees) {
  const latitudeRadians = Cesium.Math.toRadians(latitudeDegrees);
  const metersPerDegree = Math.max(111320 * Math.cos(latitudeRadians), 1e-6);
  return meters / metersPerDegree;
}

function toFiniteNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeLongitudeDegrees(value) {
  if (!Number.isFinite(value)) return undefined;
  return Math.abs(value) <= Math.PI * 2 + 1e-6
    ? Cesium.Math.toDegrees(value)
    : value;
}

function normalizeLatitudeDegrees(value) {
  if (!Number.isFinite(value)) return undefined;
  return Math.abs(value) <= Cesium.Math.PI_OVER_TWO + 1e-6
    ? Cesium.Math.toDegrees(value)
    : value;
}

function getTilesetPropertiesMetadata(tileset) {
  const candidates = [
    ['tileset.properties', tileset?.properties],
    ['tileset._properties', tileset?._properties],
    ['tileset._tilesetJson.properties', tileset?._tilesetJson?.properties],
    ['tileset._json.properties', tileset?._json?.properties],
  ];

  for (const [source, properties] of candidates) {
    if (properties?.Longitude && properties?.Latitude) {
      return { source, properties };
    }
  }

  return undefined;
}

function getTilesetMetadataBounds(tileset, paddingMeters) {
  const metadata = getTilesetPropertiesMetadata(tileset);
  if (!metadata) return undefined;

  const lonMinRaw = toFiniteNumber(metadata.properties.Longitude?.minimum);
  const lonMaxRaw = toFiniteNumber(metadata.properties.Longitude?.maximum);
  const latMinRaw = toFiniteNumber(metadata.properties.Latitude?.minimum);
  const latMaxRaw = toFiniteNumber(metadata.properties.Latitude?.maximum);

  const minLon = normalizeLongitudeDegrees(lonMinRaw);
  const maxLon = normalizeLongitudeDegrees(lonMaxRaw);
  const minLat = normalizeLatitudeDegrees(latMinRaw);
  const maxLat = normalizeLatitudeDegrees(latMaxRaw);

  if (
    !Number.isFinite(minLon) ||
    !Number.isFinite(maxLon) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat)
  ) {
    return undefined;
  }

  const centerLon = (minLon + maxLon) / 2;
  const centerLat = (minLat + maxLat) / 2;
  const lonPadding = metersToLongitudeDegrees(paddingMeters, centerLat);
  const latPadding = metersToLatitudeDegrees(paddingMeters);

  return {
    centerLon,
    centerLat,
    radius: 0,
    minLon: minLon - lonPadding,
    maxLon: maxLon + lonPadding,
    minLat: minLat - latPadding,
    maxLat: maxLat + latPadding,
    paddingMeters,
    source: metadata.source,
  };
}

function getTilesetResearchBounds(tileset, paddingMeters = DEFAULT_BOUNDS_PADDING_METERS) {
  const metadataBounds = getTilesetMetadataBounds(tileset, paddingMeters);
  if (metadataBounds) {
    return metadataBounds;
  }

  const boundingSphere = tileset.boundingSphere;
  const centerCartographic = Cesium.Cartographic.fromCartesian(boundingSphere.center);
  const centerLon = Cesium.Math.toDegrees(centerCartographic.longitude);
  const centerLat = Cesium.Math.toDegrees(centerCartographic.latitude);
  const radius = Number.isFinite(boundingSphere.radius) ? boundingSphere.radius : 0;

  const lonDelta = metersToLongitudeDegrees(radius, centerLat);
  const latDelta = metersToLatitudeDegrees(radius);

  return {
    centerLon,
    centerLat,
    radius,
    minLon: centerLon - lonDelta,
    maxLon: centerLon + lonDelta,
    minLat: centerLat - latDelta,
    maxLat: centerLat + latDelta,
    paddingMeters: 0,
    source: 'tileset.boundingSphere',
  };
}

function measureBounds(bounds) {
  const west = Cesium.Cartographic.fromDegrees(bounds.minLon, bounds.centerLat);
  const east = Cesium.Cartographic.fromDegrees(bounds.maxLon, bounds.centerLat);
  const south = Cesium.Cartographic.fromDegrees(bounds.centerLon, bounds.minLat);
  const north = Cesium.Cartographic.fromDegrees(bounds.centerLon, bounds.maxLat);

  const widthGeodesic = new Cesium.EllipsoidGeodesic(west, east);
  const heightGeodesic = new Cesium.EllipsoidGeodesic(south, north);

  return {
    widthMeters: widthGeodesic.surfaceDistance,
    heightMeters: heightGeodesic.surfaceDistance,
  };
}

function createGridSkeleton(bounds, resolutionMeters, maxCells) {
  const { widthMeters, heightMeters } = measureBounds(bounds);
  const nx = Math.max(1, Math.ceil(widthMeters / resolutionMeters));
  const ny = Math.max(1, Math.ceil(heightMeters / resolutionMeters));
  const cellCount = nx * ny;

  if (cellCount > maxCells) {
    throw new Error(
      `Grid would create ${cellCount} cells at ${resolutionMeters}m resolution. ` +
      `Reduce the study area or increase the cell size.`
    );
  }

  const lonStep = (bounds.maxLon - bounds.minLon) / nx;
  const latStep = (bounds.maxLat - bounds.minLat) / ny;
  const grid = Array.from({ length: nx }, () => new Array(ny));
  const flatCells = new Array(cellCount);

  let flatIndex = 0;
  for (let ix = 0; ix < nx; ix += 1) {
    for (let iy = 0; iy < ny; iy += 1) {
      const cell = {
        lon: bounds.minLon + (ix + 0.5) * lonStep,
        lat: bounds.minLat + (iy + 0.5) * latStep,
        groundHeight: 0,
        modelHeight: 0,
        insideModelRange: false,
        obstacle: 0,
        riskCost: 0,
      };

      grid[ix][iy] = cell;
      flatCells[flatIndex] = cell;
      flatIndex += 1;
    }
  }

  return {
    widthMeters,
    heightMeters,
    nx,
    ny,
    cellCount,
    lonStep,
    latStep,
    grid,
    flatCells,
  };
}

function resolveGridResolution(bounds, requestedResolutionMeters, maxCells, allowAdaptiveResolution) {
  const { widthMeters, heightMeters } = measureBounds(bounds);
  const requestedNx = Math.max(1, Math.ceil(widthMeters / requestedResolutionMeters));
  const requestedNy = Math.max(1, Math.ceil(heightMeters / requestedResolutionMeters));
  const requestedCellCount = requestedNx * requestedNy;

  if (requestedCellCount <= maxCells) {
    return {
      widthMeters,
      heightMeters,
      requestedResolutionMeters,
      resolutionMeters: requestedResolutionMeters,
      requestedCellCount,
      autoAdjustedResolution: false,
    };
  }

  if (!allowAdaptiveResolution) {
    throw new Error(
      `Grid would create ${requestedCellCount} cells at ${requestedResolutionMeters}m resolution. ` +
      `Reduce the study area or increase the cell size.`
    );
  }

  let resolutionMeters = Math.max(
    requestedResolutionMeters,
    Math.ceil(Math.sqrt((widthMeters * heightMeters) / maxCells))
  );

  let cellCount = Math.max(1, Math.ceil(widthMeters / resolutionMeters)) *
    Math.max(1, Math.ceil(heightMeters / resolutionMeters));

  while (cellCount > maxCells) {
    resolutionMeters += 1;
    cellCount = Math.max(1, Math.ceil(widthMeters / resolutionMeters)) *
      Math.max(1, Math.ceil(heightMeters / resolutionMeters));
  }

  return {
    widthMeters,
    heightMeters,
    requestedResolutionMeters,
    resolutionMeters,
    requestedCellCount,
    autoAdjustedResolution: resolutionMeters !== requestedResolutionMeters,
  };
}

async function ensureTilesetReady(viewer, tileset) {
  if (tileset.readyPromise) {
    await tileset.readyPromise;
  } else if (!tileset.ready) {
    await new Promise((resolve) => {
      const startedAt = Date.now();
      const intervalId = setInterval(() => {
        if (tileset.ready || Date.now() - startedAt > 10000) {
          clearInterval(intervalId);
          resolve();
        }
      }, 50);
    });
  }

  viewer.scene.requestRender();
  await nextFrame();
  await nextFrame();
}

async function sampleTerrainHeights({
  terrainProvider,
  cells,
  batchSize,
  onProgress,
}) {
  onProgress?.({
    stage: 'terrain',
    completed: 0,
    total: cells.length,
  });

  if (!terrainProvider) {
    cells.forEach((cell) => {
      cell.groundHeight = 0;
    });
    onProgress?.({
      stage: 'terrain',
      completed: cells.length,
      total: cells.length,
    });
    return;
  }

  for (let start = 0; start < cells.length; start += batchSize) {
    const end = Math.min(start + batchSize, cells.length);
    const batch = cells.slice(start, end);
    const positions = batch.map((cell) => Cesium.Cartographic.fromDegrees(cell.lon, cell.lat));

    let updatedPositions = positions;
    try {
      updatedPositions = await Cesium.sampleTerrainMostDetailed(terrainProvider, positions);
    } catch (error) {
      console.warn('Terrain sampling failed for current batch, falling back to 0m.', error);
    }

    for (let offset = 0; offset < batch.length; offset += 1) {
      const height = updatedPositions[offset]?.height;
      batch[offset].groundHeight = roundValue(height, 3);
    }

    onProgress?.({
      stage: 'terrain',
      completed: end,
      total: cells.length,
    });
  }
}

function isTilesetPick(pickResult, tileset) {
  if (!pickResult?.object) return false;

  const object = pickResult.object;
  return (
    object === tileset ||
    object.tileset === tileset ||
    object.primitive === tileset ||
    object.primitive?.tileset === tileset ||
    object.content?.tileset === tileset ||
    object.content?.tile?.tileset === tileset
  );
}

async function sampleModelHeights({
  viewer,
  tileset,
  cells,
  resolutionMeters,
  rayStartHeight,
  obstacleThreshold,
  onProgress,
}) {
  const ellipsoid = Cesium.Ellipsoid.WGS84;
  const rayWidth = Math.max(resolutionMeters * 0.35, 0.15);

  onProgress?.({
    stage: 'model',
    completed: 0,
    total: cells.length,
  });

  for (let index = 0; index < cells.length; index += 1) {
    const cell = cells[index];
    const originHeight = Math.max(cell.groundHeight + rayStartHeight, rayStartHeight);
    const cartographic = Cesium.Cartographic.fromDegrees(cell.lon, cell.lat, originHeight);
    const origin = Cesium.Cartesian3.fromRadians(
      cartographic.longitude,
      cartographic.latitude,
      originHeight
    );
    const normal = ellipsoid.geodeticSurfaceNormalCartographic(
      cartographic,
      new Cesium.Cartesian3()
    );
    const direction = Cesium.Cartesian3.negate(normal, new Cesium.Cartesian3());
    const ray = new Cesium.Ray(origin, direction);

    let modelHeight = cell.groundHeight;
    const hit = viewer.scene.pickFromRay(ray, [], rayWidth);
    const hasModelSurface = isTilesetPick(hit, tileset) && !!hit?.position;

    if (hasModelSurface) {
      const hitCartographic = Cesium.Cartographic.fromCartesian(hit.position);
      modelHeight = hitCartographic.height;
    }

    cell.insideModelRange = hasModelSurface;
    cell.modelHeight = roundValue(modelHeight, 3);
    cell.obstacle =
      cell.insideModelRange && cell.modelHeight - cell.groundHeight > obstacleThreshold ? 1 : 0;

    if ((index + 1) % 500 === 0) {
      viewer.scene.requestRender();
      await nextFrame();
    }

    onProgress?.({
      stage: 'model',
      completed: index + 1,
      total: cells.length,
    });
  }
}

function buildDistanceToObstacleMap(nx, ny, obstacleMap, resolutionMeters) {
  const distances = Array.from({ length: nx }, () => new Array(ny).fill(Number.POSITIVE_INFINITY));
  const heap = new MinHeap();
  const neighbors = [
    { dx: -1, dy: 0, cost: resolutionMeters },
    { dx: 1, dy: 0, cost: resolutionMeters },
    { dx: 0, dy: -1, cost: resolutionMeters },
    { dx: 0, dy: 1, cost: resolutionMeters },
    { dx: -1, dy: -1, cost: resolutionMeters * Math.SQRT2 },
    { dx: -1, dy: 1, cost: resolutionMeters * Math.SQRT2 },
    { dx: 1, dy: -1, cost: resolutionMeters * Math.SQRT2 },
    { dx: 1, dy: 1, cost: resolutionMeters * Math.SQRT2 },
  ];

  for (let ix = 0; ix < nx; ix += 1) {
    for (let iy = 0; iy < ny; iy += 1) {
      if (obstacleMap[ix][iy] === 1) {
        distances[ix][iy] = 0;
        heap.push({ distance: 0, x: ix, y: iy });
      }
    }
  }

  while (heap.size > 0) {
    const node = heap.pop();
    if (!node) break;

    const { distance, x, y } = node;
    if (distance > distances[x][y]) continue;

    for (const neighbor of neighbors) {
      const nxIndex = x + neighbor.dx;
      const nyIndex = y + neighbor.dy;
      if (nxIndex < 0 || nxIndex >= nx || nyIndex < 0 || nyIndex >= ny) {
        continue;
      }

      const nextDistance = distance + neighbor.cost;
      if (nextDistance < distances[nxIndex][nyIndex]) {
        distances[nxIndex][nyIndex] = nextDistance;
        heap.push({ distance: nextDistance, x: nxIndex, y: nyIndex });
      }
    }
  }

  return distances;
}

function clearGridVisualization(viewer) {
  const visualization = viewer.__tilesetGridVisualization;
  if (!visualization) return;

  if (visualization.passablePoints) {
    viewer.scene.primitives.remove(visualization.passablePoints);
  }

  if (visualization.obstaclePoints) {
    viewer.scene.primitives.remove(visualization.obstaclePoints);
  }

  viewer.__tilesetGridVisualization = undefined;
}

function visualizeGrid({
  viewer,
  flatCells,
  resolutionMeters,
  maxVisualizationPoints,
}) {
  clearGridVisualization(viewer);

  const passablePoints = new Cesium.PointPrimitiveCollection();
  const obstaclePoints = new Cesium.PointPrimitiveCollection();
  const visibleCells = flatCells.filter((cell) => cell.insideModelRange);
  const stride = Math.max(1, Math.ceil(visibleCells.length / maxVisualizationPoints));
  const pointSize = resolutionMeters <= 1 ? 5 : 4;

  viewer.scene.primitives.add(passablePoints);
  viewer.scene.primitives.add(obstaclePoints);

  for (let index = 0; index < visibleCells.length; index += stride) {
    const cell = visibleCells[index];
    const pointCollection = cell.obstacle === 1 ? obstaclePoints : passablePoints;
    const baseHeight = Math.max(cell.groundHeight, cell.modelHeight) + 0.5;

    pointCollection.add({
      position: Cesium.Cartesian3.fromDegrees(cell.lon, cell.lat, baseHeight),
      color: cell.obstacle === 1
        ? Cesium.Color.fromCssColorString('#ff4d4f').withAlpha(0.9)
        : Cesium.Color.fromCssColorString('#36c96b').withAlpha(0.82),
      pixelSize: pointSize,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    });
  }

  viewer.__tilesetGridVisualization = {
    passablePoints,
    obstaclePoints,
    stride,
  };
  viewer.scene.requestRender();
}

function flattenGrid(grid) {
  if (!Array.isArray(grid)) return [];
  return grid.flatMap((column) => (Array.isArray(column) ? column : []));
}

function buildBoundsFromMetadata(metadata = {}) {
  const minLon = Number(metadata.minLon);
  const maxLon = Number(metadata.maxLon);
  const minLat = Number(metadata.minLat);
  const maxLat = Number(metadata.maxLat);
  const centerLon = Number.isFinite(metadata.centerLon)
    ? Number(metadata.centerLon)
    : (minLon + maxLon) / 2;
  const centerLat = Number.isFinite(metadata.centerLat)
    ? Number(metadata.centerLat)
    : (minLat + maxLat) / 2;

  return {
    centerLon,
    centerLat,
    radius: Number(metadata.radius) || 0,
    minLon,
    maxLon,
    minLat,
    maxLat,
    paddingMeters: Number(metadata.boundsPaddingMeters) || 0,
    source: metadata.boundsSource || 'geojson.metadata',
  };
}

export function gridModelToGeoJson(gridModel, options = {}) {
  if (!gridModel?.grid || !Array.isArray(gridModel.grid) || gridModel.grid.length === 0) {
    throw new Error('gridModelToGeoJson requires a non-empty grid model.');
  }

  const {
    name = 'scenic-grid-model',
  } = options;

  const features = [];
  for (let ix = 0; ix < gridModel.grid.length; ix += 1) {
    const column = gridModel.grid[ix];
    for (let iy = 0; iy < column.length; iy += 1) {
      const cell = column[iy];
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [roundValue(cell.lon, 8), roundValue(cell.lat, 8)],
        },
        properties: {
          i: ix,
          j: iy,
          groundHeight: roundValue(cell.groundHeight, 3),
          modelHeight: roundValue(cell.modelHeight, 3),
          insideModelRange: cell.insideModelRange === false ? 0 : 1,
          obstacle: cell.obstacle === 1 ? 1 : 0,
          riskCost: roundValue(cell.riskCost, 4),
          ...(Number.isFinite(cell.slopeDegrees)
            ? { slopeDegrees: roundValue(cell.slopeDegrees, 3) }
            : {}),
          ...(typeof cell.landType === 'string' ? { landType: cell.landType } : {}),
          ...(Number.isFinite(cell.riskLevel) ? { riskLevel: Number(cell.riskLevel) } : {}),
          ...(Number.isFinite(cell.semanticRiskCost)
            ? { semanticRiskCost: roundValue(cell.semanticRiskCost, 4) }
            : {}),
          ...(Number.isFinite(cell.planningRiskCost)
            ? { planningRiskCost: roundValue(cell.planningRiskCost, 4) }
            : {}),
          ...(typeof cell.noFlyZone === 'boolean' ? { noFlyZone: cell.noFlyZone ? 1 : 0 } : {}),
        },
      });
    }
  }

  return {
    type: 'FeatureCollection',
    name,
    bbox: [
      roundValue(gridModel.minLon, 8),
      roundValue(gridModel.minLat, 8),
      roundValue(gridModel.maxLon, 8),
      roundValue(gridModel.maxLat, 8),
    ],
    metadata: {
      requestedResolutionMeters: gridModel.requestedResolutionMeters ?? gridModel.resolutionMeters,
      resolutionMeters: gridModel.resolutionMeters,
      autoAdjustedResolution: !!gridModel.autoAdjustedResolution,
      requestedCellCount: gridModel.requestedCellCount ?? gridModel.cellCount,
      maxCells: gridModel.maxCells,
      boundsSource: gridModel.boundsSource || 'geojson.metadata',
      boundsPaddingMeters: gridModel.boundsPaddingMeters ?? 0,
      nx: gridModel.nx,
      ny: gridModel.ny,
      minLon: roundValue(gridModel.minLon, 8),
      maxLon: roundValue(gridModel.maxLon, 8),
      minLat: roundValue(gridModel.minLat, 8),
      maxLat: roundValue(gridModel.maxLat, 8),
      dlon: roundValue(gridModel.dlon ?? gridModel.lonStep, 10),
      dlat: roundValue(gridModel.dlat ?? gridModel.latStep, 10),
      lonStep: roundValue(gridModel.lonStep ?? gridModel.dlon, 10),
      latStep: roundValue(gridModel.latStep ?? gridModel.dlat, 10),
      widthMeters: roundValue(gridModel.widthMeters, 3),
      heightMeters: roundValue(gridModel.heightMeters, 3),
      modelFootprintMasked: true,
      modelCoverageCount: gridModel.modelCoverageCount ?? 0,
      obstacleCount: gridModel.obstacleCount ?? 0,
      slopeSampleCount: Number(gridModel.slopeSampleCount) || 0,
      semanticRiskEnabled: !!gridModel.riskLevelMap,
      noFlyCount: Number(gridModel.semanticRiskSummary?.noFlyCount) || 0,
      cellCount: gridModel.cellCount ?? features.length,
      generatedAt: new Date().toISOString(),
    },
    features,
  };
}

export function gridModelFromGeoJson(geoJson) {
  if (geoJson?.type !== 'FeatureCollection' || !Array.isArray(geoJson.features)) {
    throw new Error('gridModelFromGeoJson requires a valid GeoJSON FeatureCollection.');
  }

  const metadata = geoJson.metadata || {};
  const nx = Number(metadata.nx);
  const ny = Number(metadata.ny);
  const hasFootprintMask =
    metadata.modelFootprintMasked === true ||
    geoJson.features.some((feature) =>
      Object.prototype.hasOwnProperty.call(feature?.properties || {}, 'insideModelRange')
    );

  if (!Number.isInteger(nx) || nx <= 0 || !Number.isInteger(ny) || ny <= 0) {
    throw new Error('GeoJSON metadata is missing valid nx/ny values.');
  }

  if (!hasFootprintMask) {
    throw new Error('GeoJSON grid cache is outdated and missing the 3D model footprint mask.');
  }

  const grid = Array.from({ length: nx }, () => new Array(ny));
  const obstacleMap = Array.from({ length: nx }, () => new Array(ny).fill(0));
  const riskMap = Array.from({ length: nx }, () => new Array(ny).fill(0));
  const slopeMap = Array.from({ length: nx }, () => new Array(ny).fill(undefined));
  const landTypeMap = Array.from({ length: nx }, () => new Array(ny).fill(undefined));
  const riskLevelMap = Array.from({ length: nx }, () => new Array(ny).fill(0));
  const semanticRiskMap = Array.from({ length: nx }, () => new Array(ny).fill(0));
  const planningRiskMap = Array.from({ length: nx }, () => new Array(ny).fill(0));
  const planningObstacleMap = Array.from({ length: nx }, () => new Array(ny).fill(0));
  let hasSemanticRisk = false;
  let hasSlope = false;

  for (const feature of geoJson.features) {
    const properties = feature?.properties || {};
    const coordinates = feature?.geometry?.coordinates || [];
    const ix = Number(properties.i);
    const iy = Number(properties.j);
    const lon = Number(coordinates[0]);
    const lat = Number(coordinates[1]);

    if (
      !Number.isInteger(ix) ||
      !Number.isInteger(iy) ||
      ix < 0 ||
      ix >= nx ||
      iy < 0 ||
      iy >= ny
    ) {
      continue;
    }

    const cell = {
      lon,
      lat,
      groundHeight: roundValue(properties.groundHeight, 3),
      modelHeight: roundValue(properties.modelHeight, 3),
      insideModelRange: Number(properties.insideModelRange) !== 0,
      obstacle: Number(properties.obstacle) === 1 ? 1 : 0,
      riskCost: roundValue(properties.riskCost, 4),
      slopeDegrees: Number.isFinite(Number(properties.slopeDegrees))
        ? roundValue(properties.slopeDegrees, 3)
        : undefined,
      landType: typeof properties.landType === 'string' ? properties.landType : undefined,
      riskLevel: Number.isFinite(Number(properties.riskLevel)) ? Number(properties.riskLevel) : undefined,
      semanticRiskCost: Number.isFinite(Number(properties.semanticRiskCost))
        ? roundValue(properties.semanticRiskCost, 4)
        : undefined,
      planningRiskCost: Number.isFinite(Number(properties.planningRiskCost))
        ? roundValue(properties.planningRiskCost, 4)
        : undefined,
      noFlyZone: Number(properties.noFlyZone) === 1,
    };

    grid[ix][iy] = cell;
    obstacleMap[ix][iy] = cell.insideModelRange ? cell.obstacle : 1;
    riskMap[ix][iy] = cell.riskCost;
    slopeMap[ix][iy] = cell.slopeDegrees;
    landTypeMap[ix][iy] = cell.landType;
    riskLevelMap[ix][iy] = Number.isFinite(cell.riskLevel) ? cell.riskLevel : 0;
    semanticRiskMap[ix][iy] = Number.isFinite(cell.semanticRiskCost)
      ? cell.semanticRiskCost
      : riskLevelMap[ix][iy];
    planningRiskMap[ix][iy] = Number.isFinite(cell.planningRiskCost)
      ? cell.planningRiskCost
      : cell.riskCost;
    planningObstacleMap[ix][iy] = obstacleMap[ix][iy] === 1 || cell.noFlyZone ? 1 : 0;
    hasSemanticRisk = hasSemanticRisk || !!cell.landType || Number.isFinite(cell.riskLevel);
    hasSlope = hasSlope || Number.isFinite(cell.slopeDegrees);
  }

  const missingCell = grid.some((column) => column.some((cell) => !cell));
  if (missingCell) {
    throw new Error('GeoJSON grid cache is incomplete and cannot be restored.');
  }

  const bounds = buildBoundsFromMetadata(metadata);

  return {
    bounds,
    requestedResolutionMeters: Number(metadata.requestedResolutionMeters) || Number(metadata.resolutionMeters),
    resolutionMeters: Number(metadata.resolutionMeters),
    autoAdjustedResolution: !!metadata.autoAdjustedResolution,
    requestedCellCount: Number(metadata.requestedCellCount) || geoJson.features.length,
    maxCells: Number(metadata.maxCells) || geoJson.features.length,
    boundsSource: metadata.boundsSource || 'geojson.metadata',
    boundsPaddingMeters: Number(metadata.boundsPaddingMeters) || 0,
    nx,
    ny,
    minLon: bounds.minLon,
    maxLon: bounds.maxLon,
    minLat: bounds.minLat,
    maxLat: bounds.maxLat,
    dlon: Number(metadata.dlon) || Number(metadata.lonStep),
    dlat: Number(metadata.dlat) || Number(metadata.latStep),
    lonStep: Number(metadata.lonStep) || Number(metadata.dlon),
    latStep: Number(metadata.latStep) || Number(metadata.dlat),
    widthMeters: roundValue(metadata.widthMeters, 3),
    heightMeters: roundValue(metadata.heightMeters, 3),
    grid,
    obstacleMap,
    riskMap,
    slopeMap: hasSlope ? slopeMap : undefined,
    slopeSampleCount:
      Number(metadata.slopeSampleCount) ||
      flattenGrid(grid).filter((cell) => Number.isFinite(cell.slopeDegrees)).length,
    landTypeMap: hasSemanticRisk ? landTypeMap : undefined,
    riskLevelMap: hasSemanticRisk ? riskLevelMap : undefined,
    semanticRiskMap: hasSemanticRisk ? semanticRiskMap : undefined,
    planningRiskMap: hasSemanticRisk ? planningRiskMap : undefined,
    planningObstacleMap: hasSemanticRisk ? planningObstacleMap : undefined,
    semanticRiskSummary: hasSemanticRisk
      ? {
        noFlyCount:
          Number(metadata.noFlyCount) ||
          flattenGrid(grid).filter((cell) => cell.noFlyZone).length,
      }
      : undefined,
    modelCoverageCount:
      Number(metadata.modelCoverageCount) ||
      flattenGrid(grid).filter((cell) => cell.insideModelRange).length,
    obstacleCount: Number(metadata.obstacleCount) || flattenGrid(grid).filter((cell) => cell.obstacle === 1).length,
    cellCount: Number(metadata.cellCount) || geoJson.features.length,
    sampleCell: grid[Math.floor(nx / 2)][Math.floor(ny / 2)],
    visualizationStride: 1,
  };
}

export function visualizeGridModel({
  viewer,
  gridModel,
  maxVisualizationPoints = DEFAULT_VISUALIZATION_POINT_LIMIT,
}) {
  if (!viewer || !gridModel?.grid) {
    throw new Error('viewer and gridModel are required to visualize a cached grid.');
  }

  const flatCells = flattenGrid(gridModel.grid);
  visualizeGrid({
    viewer,
    flatCells,
    resolutionMeters: gridModel.resolutionMeters,
    maxVisualizationPoints,
  });
}

export async function buildTilesetGridModel({
  viewer,
  tileset,
  terrainProvider = viewer?.terrainProvider,
  resolutionMeters = 2,
  rayStartHeight = 200,
  obstacleThreshold = 2,
  riskAlpha = 10,
  riskBeta = 1,
  maxCells = DEFAULT_MAX_CELLS,
  allowAdaptiveResolution = true,
  boundsPaddingMeters = DEFAULT_BOUNDS_PADDING_METERS,
  terrainBatchSize = DEFAULT_TERRAIN_BATCH_SIZE,
  maxVisualizationPoints = DEFAULT_VISUALIZATION_POINT_LIMIT,
  visualize = true,
  onProgress,
} = {}) {
  if (!viewer || !tileset) {
    throw new Error('viewer and tileset are required to build a grid model.');
  }

  if (viewer.scene.mode !== Cesium.SceneMode.SCENE3D) {
    throw new Error('Grid modeling requires Cesium SceneMode.SCENE3D because pickFromRay only works in 3D.');
  }

  if (!Number.isFinite(resolutionMeters) || resolutionMeters <= 0) {
    throw new Error('resolutionMeters must be a positive number.');
  }

  clearGridVisualization(viewer);
  onProgress?.({
    stage: 'prepare',
    completed: 0,
    total: 1,
  });
  await ensureTilesetReady(viewer, tileset);
  onProgress?.({
    stage: 'prepare',
    completed: 1,
    total: 1,
  });

  const bounds = getTilesetResearchBounds(tileset, boundsPaddingMeters);
  const resolutionInfo = resolveGridResolution(
    bounds,
    resolutionMeters,
    maxCells,
    allowAdaptiveResolution
  );
  const actualResolutionMeters = resolutionInfo.resolutionMeters;
  const gridSkeleton = createGridSkeleton(bounds, actualResolutionMeters, maxCells);

  onProgress?.({
    stage: 'grid',
    completed: gridSkeleton.cellCount,
    total: gridSkeleton.cellCount,
    bounds,
    nx: gridSkeleton.nx,
    ny: gridSkeleton.ny,
    requestedResolutionMeters: resolutionInfo.requestedResolutionMeters,
    resolutionMeters: actualResolutionMeters,
    requestedCellCount: resolutionInfo.requestedCellCount,
    autoAdjustedResolution: resolutionInfo.autoAdjustedResolution,
    boundsSource: bounds.source,
  });

  await sampleTerrainHeights({
    terrainProvider,
    cells: gridSkeleton.flatCells,
    batchSize: terrainBatchSize,
    onProgress,
  });

  await sampleModelHeights({
    viewer,
    tileset,
    cells: gridSkeleton.flatCells,
    resolutionMeters: actualResolutionMeters,
    rayStartHeight,
    obstacleThreshold,
    onProgress,
  });

  const obstacleMap = Array.from({ length: gridSkeleton.nx }, () => new Array(gridSkeleton.ny).fill(0));
  for (let ix = 0; ix < gridSkeleton.nx; ix += 1) {
    for (let iy = 0; iy < gridSkeleton.ny; iy += 1) {
      const cell = gridSkeleton.grid[ix][iy];
      obstacleMap[ix][iy] = cell.insideModelRange ? cell.obstacle : 1;
    }
  }

  const distanceMap = buildDistanceToObstacleMap(
    gridSkeleton.nx,
    gridSkeleton.ny,
    obstacleMap,
    actualResolutionMeters
  );

  const riskMap = Array.from({ length: gridSkeleton.nx }, () => new Array(gridSkeleton.ny).fill(riskBeta));
  let obstacleCount = 0;
  let modelCoverageCount = 0;

  for (let ix = 0; ix < gridSkeleton.nx; ix += 1) {
    for (let iy = 0; iy < gridSkeleton.ny; iy += 1) {
      const cell = gridSkeleton.grid[ix][iy];
      if (cell.insideModelRange) {
        modelCoverageCount += 1;
      }

      const distance = distanceMap[ix][iy];
      const riskCost = Number.isFinite(distance)
        ? riskAlpha / (distance + 1) + riskBeta
        : riskBeta;

      cell.riskCost = roundValue(riskCost, 4);
      riskMap[ix][iy] = cell.riskCost;
      if (cell.obstacle === 1) {
        obstacleCount += 1;
      }
    }
  }

  if (visualize) {
    visualizeGrid({
      viewer,
      flatCells: gridSkeleton.flatCells,
      resolutionMeters: actualResolutionMeters,
      maxVisualizationPoints,
    });
  }

  return {
    bounds,
    requestedResolutionMeters: resolutionInfo.requestedResolutionMeters,
    resolutionMeters: actualResolutionMeters,
    autoAdjustedResolution: resolutionInfo.autoAdjustedResolution,
    requestedCellCount: resolutionInfo.requestedCellCount,
    maxCells,
    boundsSource: bounds.source,
    boundsPaddingMeters: bounds.paddingMeters,
    nx: gridSkeleton.nx,
    ny: gridSkeleton.ny,
    minLon: bounds.minLon,
    maxLon: bounds.maxLon,
    minLat: bounds.minLat,
    maxLat: bounds.maxLat,
    dlon: gridSkeleton.lonStep,
    dlat: gridSkeleton.latStep,
    lonStep: gridSkeleton.lonStep,
    latStep: gridSkeleton.latStep,
    widthMeters: roundValue(gridSkeleton.widthMeters, 3),
    heightMeters: roundValue(gridSkeleton.heightMeters, 3),
    grid: gridSkeleton.grid,
    obstacleMap,
    riskMap,
    modelCoverageCount,
    obstacleCount,
    cellCount: gridSkeleton.cellCount,
    sampleCell: gridSkeleton.grid[Math.floor(gridSkeleton.nx / 2)][Math.floor(gridSkeleton.ny / 2)],
    visualizationStride: viewer.__tilesetGridVisualization?.stride ?? 1,
  };
}

export { clearGridVisualization };
