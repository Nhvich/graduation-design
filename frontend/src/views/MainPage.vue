<template>
  <div id="app-container">
    <SecondarySidebar
      :routes="routeStore.routes"
      :selected-id="routeStore.selectedRouteId"
      @select="handleRouteSelect"
      @create="handleCreateRoute"
      @toggle-visibility="handleToggleVisibility"
      @download-kml="handleDownloadKML"
      @delete="handleDeleteRoute"
    />

    <div class="main-content">
      <TopSystemBar
        title="低空航线规划平台"
        :project-name="activeContextLabel"
        :mode-label="currentModeLabel"
        :route-count="routeStore.routes.length"
        :tiles-loaded="tilesLoaded"
        :planning-status-label="planningStatusLabel"
        :grid-model-progress="gridModelProgress"
      />

      <div class="workspace-shell" :class="{ 'planning-open': routeStore.isPlanning }">
        <div class="map-stage">
          <CesiumViewer
            ref="cesiumViewerRef"
            auto-load-tiles="/3dtiles/tileset.json"
            @coords-update="handleCoordsUpdate"
            @map-click="handleMapClick"
            @toggle-grid-model="handleToggleGridModel"
            @toggle-risk-layer="handleToggleRiskLayer"
            @toggle-slope-layer="handleToggleSlopeLayer"
            @toggle-path="handleTogglePath"
            @toggle-waypoints="handleToggleWaypoints"
          />

          <PlanningResultOverlay
            :planning-result="planningResult"
            :selected-route="routeStore.selectedRoute"
            :planning-status-label="planningStatusLabel"
            :is-planning="routeStore.isPlanning"
          />

          <PlanningLegendCard
            :tiles-loaded="tilesLoaded"
            :grid-visible="gridModelStore.isGridLayerVisible"
            :risk-visible="gridModelStore.isRiskLayerVisible"
            :slope-visible="gridModelStore.isSlopeLayerVisible"
            :path-visible="pathLayerVisible"
            :waypoints-visible="waypointLayerVisible"
          />
        </div>

        <PlanningPanel
          ref="planningPanelRef"
          :visible="routeStore.isPlanning"
          :waypoint-count="routeStore.waypointCount"
          :waypoints="routeStore.currentWaypoints"
          :selected-index="routeStore.selectedWaypointIndex"
          :grid-model-progress="gridModelProgress"
          :planning-result="planningResult"
          :is-drawing="routeStore.isDrawing"
          @close="handlePanelClose"
          @mode-change="handleModeChange"
          @altitude-change="handleAltitudeChange"
          @waypoint-update="handleWaypointUpdate"
          @waypoint-delete="handleWaypointDelete"
          @waypoint-nav="handleWaypointNav"
          @pick-takeoff="handlePickTakeoff"
          @pick-start="handlePickStart"
          @pick-goal="handlePickGoal"
          @run-planning="handleRunPlanning"
          @load-example="handleLoadExample"
          @clear-path="handleClearPath"
          @start="handleDrawStart"
          @clear="handleDrawClear"
          @save="handleDrawSave"
        />
      </div>

      <StatusBar
        ref="statusBarRef"
        :mode-label="currentModeLabel"
        :route-count="routeStore.routes.length"
        :planning-status-label="planningStatusLabel"
        :tiles-loaded="tilesLoaded"
      />
      
      <!-- 无人机视角控制面板 -->
      <DroneCameraPanel
        ref="droneCameraPanelRef"
        :visible="showDroneCameraPanel"
        :trajectory="flightMissionResult?.trajectory || []"
        :endpoint-camera-view="endpointCameraView"
        :endpoint-camera-target="endpointCameraAnchor"
        :camera-track="flightMissionResult?.camera_track || []"
        :tiles-url="currentTilesUrl"
        @close="handleDroneCameraClose"
        @play-pause="handlePlayPause"
        @stop="handleStopFlight"
        @reset="handleResetFlight"
        @toggle-endpoint-camera="handleToggleEndpointCamera"
        @capture-snapshot="handleCaptureSnapshot"
        @camera-config-update="handleCameraConfigUpdateFromPanel"
        @camera-track-update="handleCameraTrackUpdate"
        @motion-path-update="handleMotionPathUpdateFromPanel"
        @save-flight="handleSaveFlightFromPanel"
      />
      
      <!-- 航线导出面板 -->
      <RouteExport
        v-if="showRouteExport"
        :task="routeExportTask"
        @close="showRouteExport = false"
      />
      
      <!-- 航线名称编辑对话框 -->
      <div v-if="showSaveDialog" class="save-dialog-overlay" @click.self="showSaveDialog = false">
        <div class="save-dialog">
          <div class="dialog-header">
            <h3>保存航线</h3>
            <button class="close-btn" @click="showSaveDialog = false">
              <i class="fa-solid fa-times"></i>
            </button>
          </div>
          <div class="dialog-body">
            <label class="field-label">航线名称</label>
            <input
              v-model="routeName"
              type="text"
              placeholder="请输入航线名称"
              @keyup.enter="confirmSave"
              ref="routeNameInput"
            />
            <div class="dialog-info">
              <i class="fa-solid fa-info-circle"></i>
              <span>航点数量: {{ routeStore.waypointCount }}</span>
            </div>
          </div>
          <div class="dialog-footer">
            <button class="btn-cancel" @click="showSaveDialog = false">取消</button>
            <button class="btn-save" @click="confirmSave">保存</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, reactive, onMounted, watch } from 'vue';
import * as Cesium from 'cesium';
import { useRouteStore } from '@/stores/routeStore';
import { useGridModelStore } from '@/stores/gridModelStore';
import { routesApi } from '@/utils/api';
import { createDronePathPlan, createExampleStartGoal } from '@/components/flightPathAnalyse/pathPlanning.js';
import { buildRouteSimplificationComparison } from '@/utils/routeSimplification';
import SecondarySidebar from '@/components/layout/SecondarySidebar.vue';
import TopSystemBar from '@/components/layout/TopSystemBar.vue';
import CesiumViewer from '@/components/map/CesiumViewer.vue';
import PlanningPanel from '@/components/planning/PlanningPanel.vue';
import PlanningResultOverlay from '@/components/planning/PlanningResultOverlay.vue';
import PlanningLegendCard from '@/components/planning/PlanningLegendCard.vue';
import StatusBar from '@/components/layout/StatusBar.vue';
import DroneCameraPanel from '@/components/map/DroneCameraPanel.vue';
import RouteExport from '@/components/planning/RouteExport.vue';

const routeStore = useRouteStore();
const gridModelStore = useGridModelStore();
const statusBarRef = ref(null);
const cesiumViewerRef = ref(null);
const planningPanelRef = ref(null);

// 保存对话框状态
const showSaveDialog = ref(false);
const routeName = ref('');
const routeNameInput = ref(null);

// 栅格建模状态
const gridModelProgress = ref({
  percent: 0,
  stage: '等待模型加载',
  meta: '系统会在三维模型就绪后自动执行二维栅格建模。',
  type: 'info'
});

const planningResult = ref(null);

// 无人机视角控制面板状态
const showDroneCameraPanel = ref(false);
const droneCameraPanelRef = ref(null);

// 航线导出面板状态
const showRouteExport = ref(false);
const routeExportTask = ref({});

let flightAnimationInterval = null;

// 飞行方案结果（路径规划 → 运镜计算后的完整轨迹）
const flightMissionResult = ref(null);
const currentTilesUrl = ref('');
const pathLayerVisible = ref(true);
const waypointLayerVisible = ref(true);

const currentModeLabel = computed(() => {
  if (routeStore.isPlanning) {
    if (routeStore.planningMode === 'auto') return '智能规划';
    if (routeStore.planningMode === 'oblique') return '倾斜摄影';
    return '航点规划';
  }

  return routeStore.selectedRoute ? '航线浏览' : '航线规划';
});

const activeContextLabel = computed(() => routeStore.selectedRoute?.name || '当前实验区域');

const planningStatusLabel = computed(() => {
  const statusMap = {
    idle: '等待操作',
    'picking-takeoff': '拾取起飞点',
    'picking-start': '拾取起点',
    'picking-goal': '拾取终点',
    planning: '路径规划中',
    done: '规划已完成',
  };

  return statusMap[routeStore.planningStatus] || '等待操作';
});

const tilesLoaded = computed(() => Boolean(gridModelStore.hasGridModel || gridModelProgress.value.percent > 0));

// 终点相机视角参数（由 FlightMissionPanel / 运镜计算后更新）
const endpointCameraView = reactive({
  enabled: false,
  lon: 116.391,
  lat: 39.907,
  altitude: 120,
  heading: -90,
  pitch: -90,
  roll: 0,
  fovV: 45,
  fovH: null,
  range: 50,
  distance: 58,
});
const endpointCameraAnchor = reactive({
  lon: 116.391,
  lat: 39.907,
  altitude: 120,
});
const liveMapCameraPose = ref(null);


function normalizeCameraTrackEntries(track = []) {
  if (!Array.isArray(track)) {
    return [];
  }

  return track
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry, index) => ({
      id: entry.id || `camera-track-${index}-${Date.now()}`,
      type: entry.type || 'camera-action',
      label: entry.label || `镜头动作 ${index + 1}`,
      source: entry.source || 'panel',
      recordedAt: entry.recordedAt || new Date().toISOString(),
      offsetMs: Number.isFinite(Number(entry.offsetMs)) ? Math.max(0, Number(entry.offsetMs)) : 0,
      details: entry.details && typeof entry.details === 'object' ? { ...entry.details } : {},
      pose: entry.pose && typeof entry.pose === 'object' ? { ...entry.pose } : null,
      dronePose: entry.dronePose && typeof entry.dronePose === 'object' ? { ...entry.dronePose } : null,
    }))
    .sort((a, b) => a.offsetMs - b.offsetMs);
}

function normalizeCameraConfig(config = {}) {
  if (!config || typeof config !== 'object') {
    return {};
  }

  const normalized = {};
  const scalarFields = ['lon', 'lat', 'altitude', 'heading', 'pitch', 'roll', 'fovV', 'fovH', 'range', 'distance'];
  scalarFields.forEach((field) => {
    const value = Number(config[field]);
    if (Number.isFinite(value)) {
      normalized[field] = value;
    }
  });

  if (typeof config.enabled === 'boolean') {
    normalized.enabled = config.enabled;
  }

  return normalized;
}

function getNumericCameraValue(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const DOUGLAS_PEUCKER_TOLERANCE_RATIO = 0.45;
const MIN_DOUGLAS_PEUCKER_TOLERANCE_METERS = 2;
const DEFAULT_DOUGLAS_PEUCKER_TOLERANCE_METERS = 4;

function getDouglasPeuckerToleranceMeters() {
  const cellSize = Number(
    gridModelStore.gridModel?.cellSize ?? gridModelStore.gridStats?.cellSize
  );

  if (Number.isFinite(cellSize) && cellSize > 0) {
    // 降低平滑容差，保留更多路径转折点。
    return Number(
      Math.max(
        MIN_DOUGLAS_PEUCKER_TOLERANCE_METERS,
        cellSize * DOUGLAS_PEUCKER_TOLERANCE_RATIO
      ).toFixed(1)
    );
  }

  return DEFAULT_DOUGLAS_PEUCKER_TOLERANCE_METERS;
}

function formatSimplificationComparison(comparison) {
  if (!comparison) {
    return '';
  }

  const distanceSign = comparison.distanceDeltaMeters > 0 ? '+' : '';
  const rateSign = comparison.distanceDeltaRate > 0 ? '+' : '';

  return [
    `Douglas-Peucker平滑(${comparison.toleranceMeters}m): 原始 ${comparison.originalCount} 点，平滑后 ${comparison.simplifiedCount} 点，减少 ${comparison.removedCount} 点，压缩率 ${comparison.reductionRate}%`,
    `路径长度: ${comparison.originalDistanceMeters.toFixed(2)}m -> ${comparison.simplifiedDistanceMeters.toFixed(2)}m，变化 ${distanceSign}${comparison.distanceDeltaMeters.toFixed(2)}m (${rateSign}${comparison.distanceDeltaRate.toFixed(2)}%)`,
  ].join('\n');
}

function resolveEndpointCameraPose(config = endpointCameraView) {
  return {
    ...endpointCameraView,
    ...(config && typeof config === 'object' ? config : {}),
    lon: endpointCameraAnchor.lon,
    lat: endpointCameraAnchor.lat,
    altitude: endpointCameraAnchor.altitude,
  };
}

function buildStoredCameraConfig(source = endpointCameraView) {
  const resolvedPose = resolveEndpointCameraPose(source);
  const fovV = getNumericCameraValue(resolvedPose.fovV, endpointCameraView.fovV);
  const explicitFovH = Number(resolvedPose.fovH);

  return {
    enabled: Boolean(resolvedPose.enabled ?? endpointCameraView.enabled),
    lon: resolvedPose.lon,
    lat: resolvedPose.lat,
    altitude: resolvedPose.altitude,
    heading: getNumericCameraValue(resolvedPose.heading, endpointCameraView.heading),
    pitch: getNumericCameraValue(resolvedPose.pitch, endpointCameraView.pitch),
    roll: getNumericCameraValue(resolvedPose.roll, endpointCameraView.roll),
    fovV,
    fovH: Number.isFinite(explicitFovH)
      ? explicitFovH
      : Cesium.Math.toDegrees(2 * Math.atan(Math.tan(Cesium.Math.toRadians(fovV) / 2) * (16 / 10))),
    range: getNumericCameraValue(resolvedPose.range, endpointCameraView.range),
    distance: getNumericCameraValue(resolvedPose.distance, endpointCameraView.distance),
  };
}

function normalizeTakeoffPoint(point = {}) {
  const lon = Number(point?.lon);
  const lat = Number(point?.lat);
  const altitude = Number(point?.altitude ?? point?.alt ?? point?.height);

  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return null;
  }

  return {
    lon: Number(lon.toFixed(8)),
    lat: Number(lat.toFixed(8)),
    altitude: Number.isFinite(altitude) ? Number(altitude.toFixed(3)) : 0,
  };
}

function renderTakeoffReference(takeoffPoint = routeStore.takeoffPoint, firstWaypoint = null) {
  const normalizedTakeoffPoint = normalizeTakeoffPoint(takeoffPoint);

  if (!normalizedTakeoffPoint) {
    cesiumViewerRef.value?.clearTakeoffReference?.();
    return;
  }

  cesiumViewerRef.value?.drawTakeoffReference?.(normalizedTakeoffPoint, firstWaypoint);
}

function hasValidLonLat(point = {}) {
  return (
    point &&
    point.lon !== null &&
    point.lon !== undefined &&
    point.lon !== '' &&
    point.lat !== null &&
    point.lat !== undefined &&
    point.lat !== '' &&
    Number.isFinite(Number(point.lon)) &&
    Number.isFinite(Number(point.lat))
  );
}

function ensureTakeoffPlanningState() {
  if (routeStore.takeoffPoint === undefined) {
    routeStore.takeoffPoint = null;
  }

  if (routeStore.planningStatus === undefined || routeStore.planningStatus === null) {
    routeStore.planningStatus = 'idle';
  }
}

function setRouteStoreTakeoffPoint(lon, lat, altitude = null) {
  ensureTakeoffPlanningState();

  if (typeof routeStore.setTakeoffPoint === 'function') {
    routeStore.setTakeoffPoint(lon, lat, altitude);
    return;
  }

  if (
    lon === null || lon === undefined || lon === '' ||
    lat === null || lat === undefined || lat === ''
  ) {
    routeStore.takeoffPoint = null;
  } else {
    routeStore.takeoffPoint = {
      lon: Number(lon),
      lat: Number(lat),
      altitude: Number.isFinite(Number(altitude)) ? Number(altitude) : 0,
    };
  }

  routeStore.planningStatus = 'idle';
}

function setRouteStorePickingTakeoff() {
  ensureTakeoffPlanningState();

  if (typeof routeStore.setPickingTakeoff === 'function') {
    routeStore.setPickingTakeoff();
    return;
  }

  routeStore.planningStatus = 'picking-takeoff';
}

function setEndpointCameraAnchor(point = {}) {
  endpointCameraAnchor.lon = getNumericCameraValue(point.lon, endpointCameraAnchor.lon);
  endpointCameraAnchor.lat = getNumericCameraValue(point.lat, endpointCameraAnchor.lat);
  endpointCameraAnchor.altitude = getNumericCameraValue(
    point.altitude ?? point.height,
    endpointCameraAnchor.altitude
  );
}

function mergeEndpointCameraPose(config = {}) {
  return {
    ...resolveEndpointCameraPose({
      ...endpointCameraView,
      ...config,
      distance: getNumericCameraValue(config.distance, endpointCameraView.distance),
    }),
  };
}

function normalizeLiveMapCameraPose(config = {}) {
  if (!config || typeof config !== 'object') {
    return null;
  }

  const normalized = {};
  const scalarFields = ['lon', 'lat', 'altitude', 'heading', 'pitch', 'roll', 'fovV', 'fovH', 'range', 'distance'];
  scalarFields.forEach((field) => {
    const value = Number(config[field]);
    if (Number.isFinite(value)) {
      normalized[field] = value;
    }
  });

  if (![normalized.lon, normalized.lat, normalized.altitude].every(Number.isFinite)) {
    return null;
  }

  normalized.positionMode = config.positionMode === 'motion' ? 'motion' : 'anchor';
  return normalized;
}

function updateLiveMapCameraPoseFromMotion(dronePose = null) {
  if (!dronePose || typeof dronePose !== 'object') {
    return false;
  }

  const nextPose = normalizeLiveMapCameraPose({
    ...(liveMapCameraPose.value || {}),
    ...dronePose,
    positionMode: 'motion',
  });

  if (!nextPose) {
    return false;
  }

  liveMapCameraPose.value = nextPose;
  return true;
}

function isPhysicalMotionTrackEntry(entry = {}) {
  const type = String(entry?.type || '');
  return (
    type.startsWith('orbit-') ||
    type.startsWith('tracking-') ||
    type.startsWith('dolly-')
  );
}

function mergeLiveMapCameraPoseFromConfig(config = {}) {
  const livePose = normalizeLiveMapCameraPose(config);
  if (!livePose) {
    return false;
  }

  if (livePose.positionMode !== 'motion') {
    liveMapCameraPose.value = livePose;
    return true;
  }

  const currentPose = normalizeLiveMapCameraPose(liveMapCameraPose.value || {});
  liveMapCameraPose.value = {
    ...(currentPose || {}),
    ...livePose,
    lon: getNumericCameraValue(currentPose?.lon, endpointCameraAnchor.lon),
    lat: getNumericCameraValue(currentPose?.lat, endpointCameraAnchor.lat),
    altitude: getNumericCameraValue(currentPose?.altitude, endpointCameraAnchor.altitude),
    positionMode: 'motion',
  };
  return true;
}

function buildEndpointCameraFrustumView() {
  const resolvedPose = resolveEndpointCameraPose(endpointCameraView);
  const fovV = getNumericCameraValue(resolvedPose.fovV, 45);
  const explicitFovH = Number(resolvedPose.fovH);
  const fovH = Number.isFinite(explicitFovH)
    ? explicitFovH
    : Cesium.Math.toDegrees(2 * Math.atan(Math.tan(Cesium.Math.toRadians(fovV) / 2) * (16 / 10)));

  return {
    lon: resolvedPose.lon,
    lat: resolvedPose.lat,
    altitude: resolvedPose.altitude,
    heading: getNumericCameraValue(resolvedPose.heading, -90),
    pitch: getNumericCameraValue(resolvedPose.pitch, -90),
    roll: getNumericCameraValue(resolvedPose.roll, 0),
    fovV,
    fovH,
    range: getNumericCameraValue(resolvedPose.range, 50),
  };
}

function buildUnifiedMapCameraView() {
  const fallbackView = buildEndpointCameraFrustumView();
  const livePose = normalizeLiveMapCameraPose(liveMapCameraPose.value);
  // 终点锚点作为无运镜时的默认位置
  const anchorLon = getNumericCameraValue(endpointCameraAnchor.lon, fallbackView.lon);
  const anchorLat = getNumericCameraValue(endpointCameraAnchor.lat, fallbackView.lat);
  const anchorAlt = getNumericCameraValue(endpointCameraAnchor.altitude, fallbackView.altitude);

  if (!livePose) {
    return {
      ...fallbackView,
      droneLon: anchorLon,
      droneLat: anchorLat,
      droneAltitude: anchorAlt,
    };
  }

  const useMotionPosition = livePose.positionMode === 'motion';
  const cameraLon = useMotionPosition ? getNumericCameraValue(livePose.lon, anchorLon) : anchorLon;
  const cameraLat = useMotionPosition ? getNumericCameraValue(livePose.lat, anchorLat) : anchorLat;
  const cameraAlt = useMotionPosition ? getNumericCameraValue(livePose.altitude, anchorAlt) : anchorAlt;

  return {
    ...fallbackView,
    lon: cameraLon,
    lat: cameraLat,
    altitude: cameraAlt,
    heading: getNumericCameraValue(livePose.heading, fallbackView.heading),
    pitch: getNumericCameraValue(livePose.pitch, fallbackView.pitch),
    roll: getNumericCameraValue(livePose.roll, fallbackView.roll),
    fovV: getNumericCameraValue(livePose.fovV, fallbackView.fovV),
    fovH: (() => {
      const explicitFovH = Number(livePose.fovH);
      return Number.isFinite(explicitFovH)
        ? explicitFovH
        : Cesium.Math.toDegrees(2 * Math.atan(Math.tan(Cesium.Math.toRadians(getNumericCameraValue(livePose.fovV, fallbackView.fovV)) / 2) * (16 / 10)));
    })(),
    range: getNumericCameraValue(livePose.range, fallbackView.range),
    droneLon: cameraLon,
    droneLat: cameraLat,
    droneAltitude: cameraAlt,
  };
}

function normalizeMotionPathPoints(path = []) {
  if (!Array.isArray(path)) {
    return [];
  }

  const normalized = [];
  const seen = new Set();

  path.forEach((point) => {
    const lon = Number(point?.lon);
    const lat = Number(point?.lat);
    const altitude = Number(point?.altitude ?? point?.height);

    if (!Number.isFinite(lon) || !Number.isFinite(lat) || !Number.isFinite(altitude)) {
      return;
    }

    const normalizedPoint = {
      lon: Number(lon.toFixed(8)),
      lat: Number(lat.toFixed(8)),
      altitude: Number(altitude.toFixed(3)),
      height: Number(altitude.toFixed(3)),
    };

    const heading = Number(point?.heading);
    const pitch = Number(point?.pitch);
    const roll = Number(point?.roll);

    if (Number.isFinite(heading)) normalizedPoint.heading = heading;
    if (Number.isFinite(pitch)) normalizedPoint.pitch = pitch;
    if (Number.isFinite(roll)) normalizedPoint.roll = roll;

    const key = `${normalizedPoint.lon.toFixed(8)}:${normalizedPoint.lat.toFixed(8)}:${normalizedPoint.altitude.toFixed(2)}`;
    if (!seen.has(key)) {
      seen.add(key);
      normalized.push(normalizedPoint);
    }
  });

  return normalized;
}

function buildWaypointIdentityKey(point = {}) {
  const lon = Number(point?.lon);
  const lat = Number(point?.lat);
  const altitude = Number(point?.altitude ?? point?.height);

  if (!Number.isFinite(lon) || !Number.isFinite(lat) || !Number.isFinite(altitude)) {
    return '';
  }

  return `${lon.toFixed(8)}:${lat.toFixed(8)}:${altitude.toFixed(2)}`;
}

function mergeRouteWaypoints(basePath = [], appendedPath = []) {
  const normalizedBase = normalizeMotionPathPoints(basePath);
  const normalizedAppended = normalizeMotionPathPoints(appendedPath);

  if (normalizedBase.length === 0) {
    return normalizedAppended;
  }

  if (normalizedAppended.length === 0) {
    return normalizedBase;
  }

  let overlapCount = 0;
  const maxOverlap = Math.min(normalizedBase.length, normalizedAppended.length);

  for (let size = maxOverlap; size >= 1; size -= 1) {
    let matched = true;

    for (let index = 0; index < size; index += 1) {
      const basePoint = normalizedBase[normalizedBase.length - size + index];
      const appendedPoint = normalizedAppended[index];
      if (buildWaypointIdentityKey(basePoint) !== buildWaypointIdentityKey(appendedPoint)) {
        matched = false;
        break;
      }
    }

    if (matched) {
      overlapCount = size;
      break;
    }
  }

  return [...normalizedBase, ...normalizedAppended.slice(overlapCount)];
}

function resolveMissionBaseTrajectory(source = {}) {
  const baseTrajectory = Array.isArray(source?.base_trajectory)
    ? source.base_trajectory
    : (Array.isArray(source?.base_waypoints)
      ? source.base_waypoints
      : (Array.isArray(source?.trajectory) ? source.trajectory : source?.waypoints));

  return normalizeMotionPathPoints(baseTrajectory || []);
}

function extractMotionPathFromTrack(track = []) {
  const normalizedTrack = normalizeCameraTrackEntries(track);
  const motionPathEntry = [...normalizedTrack]
    .reverse()
    .find((entry) => Array.isArray(entry.details?.motionPath) && entry.details.motionPath.length > 0);

  if (motionPathEntry) {
    return normalizeMotionPathPoints(motionPathEntry.details.motionPath);
  }

  const samples = normalizedTrack
    .map((entry) => entry.dronePose || entry.details?.dronePose || null)
    .filter((pose) => (
      pose &&
      Number.isFinite(Number(pose.lon)) &&
      Number.isFinite(Number(pose.lat)) &&
      Number.isFinite(Number(pose.altitude ?? pose.height))
    ));

  const path = [];
  const seen = new Set();
  samples.forEach((pose) => {
    const point = {
      lon: Number(pose.lon),
      lat: Number(pose.lat),
      altitude: Number(pose.altitude ?? pose.height),
      heading: Number.isFinite(Number(pose.heading)) ? Number(pose.heading) : undefined,
      pitch: Number.isFinite(Number(pose.pitch)) ? Number(pose.pitch) : undefined,
      roll: Number.isFinite(Number(pose.roll)) ? Number(pose.roll) : undefined,
    };
    const key = `${point.lon.toFixed(8)}:${point.lat.toFixed(8)}:${point.altitude.toFixed(2)}`;
    if (!seen.has(key)) {
      seen.add(key);
      path.push(point);
    }
  });

  return path;
}

function resolveFlightMissionRouteWaypoints(flightMission = {}) {
  const baseTrajectory = resolveMissionBaseTrajectory(flightMission);
  const motionPath = resolveMotionPathFromSources(
    flightMission.motion_path,
    flightMission.camera_track,
  );

  if (motionPath.length >= 2) {
    return mergeRouteWaypoints(baseTrajectory, motionPath);
  }

  if (baseTrajectory.length > 0) {
    return baseTrajectory;
  }

  return motionPath;
}

function resolveMotionPathFromSources(path = [], track = []) {
  const motionPath = normalizeMotionPathPoints(path);

  if (motionPath.length >= 2) {
    return motionPath;
  }

  return extractMotionPathFromTrack(track);
}

function renderCinematicMotionPath(path = [], currentPose = null) {
  const syncMotionPath = cesiumViewerRef.value?.syncCinematicMotionPath;
  if (typeof syncMotionPath !== 'function') {
    return;
  }

  syncMotionPath(path, currentPose);
}

function clearCinematicMotionPath() {
  const clearMotionPath = cesiumViewerRef.value?.clearCinematicMotionPath;
  if (typeof clearMotionPath === 'function') {
    clearMotionPath();
  }
}

function resolveMissionCameraAnchor(flightMission = {}) {
  const savedCameraConfig = normalizeCameraConfig(flightMission.camera_config);
  const lon = Number(savedCameraConfig.lon);
  const lat = Number(savedCameraConfig.lat);
  const altitude = Number(savedCameraConfig.altitude);

  if (Number.isFinite(lon) && Number.isFinite(lat) && Number.isFinite(altitude)) {
    return { lon, lat, altitude };
  }

  const combinedTrajectory = resolveFlightMissionRouteWaypoints(flightMission);
  return combinedTrajectory.length > 0 ? combinedTrajectory[combinedTrajectory.length - 1] : null;
}

function syncEndpointCameraFrustumToMap() {
  const syncEndpointCameraFrustum = cesiumViewerRef.value?.syncEndpointCameraFrustum;
  const setEndpointMarkerVisibility = cesiumViewerRef.value?.setEndpointMarkerVisibility;

  if (!endpointCameraView.enabled) {
    if (typeof setEndpointMarkerVisibility === 'function') {
      setEndpointMarkerVisibility(false);
    }
    return;
  }

  if (typeof syncEndpointCameraFrustum === 'function') {
    syncEndpointCameraFrustum(buildUnifiedMapCameraView());
  }

  if (typeof setEndpointMarkerVisibility === 'function') {
    setEndpointMarkerVisibility(true);
  }
}


// 监听栅格模型状态变化
watch(
  () => gridModelStore.buildProgress,
  (progress) => {
    gridModelProgress.value = { ...progress };
  },
  { deep: true }
);

watch(
  () => ([
    endpointCameraView.enabled,
    endpointCameraView.lon,
    endpointCameraView.lat,
    endpointCameraView.altitude,
    endpointCameraView.heading,
    endpointCameraView.pitch,
    endpointCameraView.roll,
    endpointCameraView.fovV,
    endpointCameraView.fovH,
    endpointCameraView.range,
    liveMapCameraPose.value?.lon,
    liveMapCameraPose.value?.lat,
    liveMapCameraPose.value?.altitude,
    liveMapCameraPose.value?.heading,
    liveMapCameraPose.value?.pitch,
    liveMapCameraPose.value?.roll,
    liveMapCameraPose.value?.fovV,
    liveMapCameraPose.value?.fovH,
    liveMapCameraPose.value?.range,
    liveMapCameraPose.value?.positionMode,
    endpointCameraAnchor.lon,
    endpointCameraAnchor.lat,
    endpointCameraAnchor.altitude,
  ]),
  () => {
    syncEndpointCameraFrustumToMap();
  },
  { flush: 'post' }
);

// 加载航线数据
onMounted(async () => {
  await loadRoutesFromDatabase();
  
  // 尝试加载栅格模型
  await loadGridModel();
});

/**
 * 从数据库加载航线数据
 */
async function loadRoutesFromDatabase() {
  console.log('🚀 开始从数据库加载航线数据...');
  
  try {
    const routes = await routesApi.getAll();
    console.log('✅ API返回数据:', routes);
    console.log(`📊 共获取 ${routes?.length || 0} 条航线`);

    // 清空现有航线
    routeStore.routes = [];
    console.log('🗑️ 已清空现有航线');

    // 加载航线到store
    if (routes && routes.length > 0) {
      routes.forEach((route, index) => {
        console.log(`\n📍 处理航线 ${index + 1}:`, route.name);
        console.log(`   - ID: ${route.id}`);
        console.log(`   - 航点数量: ${route.waypoints?.length || 0}`);
        console.log(`   - 航点数据:`, route.waypoints);
        const baseWaypoints = normalizeMotionPathPoints(route.waypoints || []);
        const motionPath = resolveMotionPathFromSources(route.motion_path, route.camera_track);
        
        const addedRoute = routeStore.addRoute({
          id: route.id,
          name: route.name,
          waypoints: resolveFlightMissionRouteWaypoints({
            base_waypoints: baseWaypoints,
            motion_path: motionPath,
            camera_track: route.camera_track,
          }),
          base_waypoints: baseWaypoints,
          description: route.description,
          createdAt: route.created_at,
          camera_config: normalizeCameraConfig(route.camera_config),
          camera_track: normalizeCameraTrackEntries(route.camera_track),
          motion_path: motionPath,
          takeoff_point: normalizeTakeoffPoint(route.takeoff_point),
        });
        
        console.log(`   ✅ 已添加到 store, ID: ${addedRoute.id}`);
      });

      console.log(`\n✅ 航线加载完成！`);
      console.log(`📊 routeStore.routes:`, routeStore.routes);
      console.log(`📊 routeStore.routes.length:`, routeStore.routes.length);
    } else {
      console.warn('⚠️ 数据库为空，加载示例数据');
      loadDemoRoutes();
    }
  } catch (error) {
    console.error('❌ 从数据库加载航线失败:', error);
    console.warn('⚠️ 使用示例数据');
    loadDemoRoutes();
  }
}

/**
 * 加载演示数据
 */
function loadDemoRoutes() {
  routeStore.addRoute({
    name: '示例航线 1',
    waypoints: [
      { lon: 113.8968, lat: 34.0809, altitude: 80 },
      { lon: 113.8972, lat: 34.0812, altitude: 80 },
      { lon: 113.8976, lat: 34.0815, altitude: 80 }
    ]
  });

  routeStore.addRoute({
    name: '示例航线 2',
    waypoints: [
      { lon: 113.8950, lat: 34.0790, altitude: 100 },
      { lon: 113.8960, lat: 34.0800, altitude: 100 }
    ]
  });
}

/**
 * 加载栅格模型
 */
async function loadGridModel() {
  try {
    console.log('🚀 开始加载栅格模型...');
    
    const gridModel = await gridModelStore.loadGridModel();
    
    if (gridModel) {
      console.log('✅ 栅格模型加载成功，准备可视化');
      
      // 更新进度显示
      updateGridModelProgress({
        percent: 100,
        stage: '栅格建模完成',
        meta: `已从数据库加载栅格模型<br>保存时间: ${gridModelStore.savedAt}<br>栅格数: ${gridModel.gridCols * gridModel.gridRows}`,
        type: 'success'
      });
      
      // 如果栅格图层可见性为true，则立即可视化
      if (gridModelStore.isGridLayerVisible) {
        cesiumViewerRef.value?.visualizeGrid(gridModel);
      }
      
      // 检查是否有任何风险数据
      const hasRiskData = gridModel && (
        gridModel.riskLevelMap || 
        gridModel.semanticRiskMap || 
        gridModel.riskMap
      );
      
      // 如果有风险数据且风险图层可见，则可视化风险图层
      if (hasRiskData && gridModelStore.isRiskLayerVisible) {
        cesiumViewerRef.value?.visualizeRiskLayer(gridModel);
      }
    } else {
      console.log('⚠️ 数据库中没有栅格模型数据');
      
      updateGridModelProgress({
        percent: 0,
        stage: '等待模型加载',
        meta: '数据库中暂无栅格模型数据。请先加载3D Tiles模型，系统将自动执行栅格建模。',
        type: 'info'
      });
    }
  } catch (error) {
    console.error('❌ 加载栅格模型失败:', error);
    
    updateGridModelProgress({
      percent: 0,
      stage: '加载失败',
      meta: `加载栅格模型失败: ${error.message}`,
      type: 'error'
    });
  }
}

// 监听航点变化，实时更新航线显示
watch(
  () => routeStore.currentWaypoints,
  (waypoints) => {
    if (routeStore.isPlanning && waypoints.length >= 2) {
      cesiumViewerRef.value?.drawRoute(waypoints);
      renderTakeoffReference(routeStore.takeoffPoint, waypoints[0]);
    } else if (waypoints.length === 0) {
      cesiumViewerRef.value?.clearRoute();
    }
  },
  { deep: true }
);

// 坐标更新
function handleCoordsUpdate(coords) {
  statusBarRef.value?.updateCoords(coords);
  
  // 如果正在拾取点，更新状态提示（但不设置点，等待点击）
  if (routeStore.planningStatus === 'picking-takeoff') {
    planningPanelRef.value?.setStatus(`🛫 移动到 (${coords.lon.toFixed(6)}, ${coords.lat.toFixed(6)})，点击地图设置起飞点`, 'info');
  } else if (routeStore.planningStatus === 'picking-start') {
    planningPanelRef.value?.setStatus(`📍 移动到 (${coords.lon.toFixed(6)}, ${coords.lat.toFixed(6)})，点击地图设置起点`, 'info');
  } else if (routeStore.planningStatus === 'picking-goal') {
    planningPanelRef.value?.setStatus(`📍 移动到 (${coords.lon.toFixed(6)}, ${coords.lat.toFixed(6)})，点击地图设置终点`, 'info');
  }
  
  // 如果正在绘制航线且有航点，更新预览线
  if (routeStore.isPlanning && routeStore.planningMode === 'point' && routeStore.isDrawing) {
    if (routeStore.currentWaypoints.length > 0) {
      cesiumViewerRef.value?.updatePreviewLine(routeStore.currentWaypoints, coords);
    }
  }
}

// 地图点击
function handleMapClick(coords) {
  console.log('🗺️ MainPage 收到地图点击事件:', coords);
  console.log('   isPlanning:', routeStore.isPlanning);
  console.log('   planningMode:', routeStore.planningMode);
  console.log('   planningStatus:', routeStore.planningStatus);
  console.log('   isDrawing:', routeStore.isDrawing);
  
  // 处理智能规划的拾取模式
  if (routeStore.planningStatus === 'picking-takeoff') {
    console.log('✅ 拾取起飞点:', coords);
    const takeoffPoint = normalizeTakeoffPoint(coords);
    setRouteStoreTakeoffPoint(takeoffPoint?.lon, takeoffPoint?.lat, takeoffPoint?.altitude);
    planningPanelRef.value?.setTakeoffPoint(takeoffPoint?.lon ?? null, takeoffPoint?.lat ?? null, takeoffPoint?.altitude ?? null);
    renderTakeoffReference(takeoffPoint, routeStore.currentWaypoints[0]);
    planningPanelRef.value?.setStatus('✅ 起飞点已设置，请继续设置起点和终点', 'success');
    return;
  }

  if (routeStore.planningStatus === 'picking-start') {
    console.log('✅ 拾取起点:', coords);
    routeStore.setStartPoint(coords.lon, coords.lat);
    planningPanelRef.value?.setStartPoint(coords.lon, coords.lat);
    cesiumViewerRef.value?.drawPlanningMarker?.('start', coords.lon, coords.lat, coords.alt);
    planningPanelRef.value?.setStatus('✅ 起点已设置，请点击"拾取终点"或手动输入终点坐标', 'success');
    return;
  }

  if (routeStore.planningStatus === 'picking-goal') {
    console.log('✅ 拾取终点:', coords);
    routeStore.setGoalPoint(coords.lon, coords.lat);
    planningPanelRef.value?.setGoalPoint(coords.lon, coords.lat);
    cesiumViewerRef.value?.drawPlanningMarker?.('goal', coords.lon, coords.lat, coords.alt);
    planningPanelRef.value?.setStatus('✅ 终点已设置，点击"开始规划"执行路径规划', 'success');
    return;
  }
  
  // 处理点选航线模式
  if (routeStore.isPlanning && routeStore.planningMode === 'point' && routeStore.isDrawing) {
    console.log('✅ 条件满足，添加航点');
    routeStore.addWaypoint(coords.lon, coords.lat);
    console.log('   当前航点数:', routeStore.waypointCount);
    
    // 如果有至少2个航点，绘制航线
    if (routeStore.currentWaypoints.length >= 2) {
      cesiumViewerRef.value?.drawRoute(routeStore.currentWaypoints);
    }
  } else {
    console.log('⚠️ 条件不满足，不添加航点');
  }
}

// 航线选择
function handleRouteSelect(id) {
  console.log('🖱️ 点击航线，ID:', id);
  
  // 如果正在规划模式，先停止
  if (routeStore.isPlanning) {
    routeStore.stopPlanning();
  }
  
  routeStore.selectRoute(id);
  
  // 在地图上显示航线
  const route = routeStore.routes.find(r => r.id === id);
  console.log('📍 找到航线:', route);
  
  if (route && route.waypoints && route.waypoints.length > 0) {
    cesiumViewerRef.value?.drawRoute(route.waypoints);
    renderTakeoffReference(route.takeoff_point, route.waypoints[0]);
    
    // 飞到航线位置
    const firstWp = route.waypoints[0];
    console.log(`🛫 飞到起点: (${firstWp.lon}, ${firstWp.lat})`);
    cesiumViewerRef.value?.flyTo(firstWp.lon, firstWp.lat, 500);

    openEndpointCameraForWaypoints(route.waypoints, {
      id: `route-preview-${route.id}`,
      name: route.name || '航线终点相机预览',
      cameraMotion: 'route-preview',
      baseTrajectory: route.base_waypoints || route.waypoints,
      cameraConfig: route.camera_config,
      cameraTrack: route.camera_track,
      motionPath: resolveMotionPathFromSources(route.motion_path, route.camera_track),
      sourceRouteId: route.id,
    });
  } else {
    console.warn('⚠️ 航线没有航点数据');
    if (!route) {
      console.error('❌ 未找到航线');
    } else if (!route.waypoints) {
      console.error('❌ route.waypoints 为 null/undefined');
    } else {
      console.error(`❌ route.waypoints.length = ${route.waypoints.length}`);
    }
  }
}

// 切换航线显示/隐藏
function handleToggleVisibility(id, visible) {
  console.log('👁️ 切换航线显示:', id, visible);
  
  const route = routeStore.routes.find(r => r.id === id);
  if (route) {
    route.visible = visible;
    
    // 如果隐藏当前选中的航线，清除地图显示
    if (!visible && routeStore.selectedRouteId === id) {
      cesiumViewerRef.value?.clearRoute();
    }
    
    // 如果显示且是选中状态，重新绘制
    if (visible && routeStore.selectedRouteId === id && route.waypoints && route.waypoints.length > 0) {
      cesiumViewerRef.value?.drawRoute(route.waypoints);
      renderTakeoffReference(route.takeoff_point, route.waypoints[0]);
    }
  }
}

// 下载航线
async function handleDownloadKML(route) {
  console.log('📥 打开航线导出面板:', route?.name);

  if (!route?.id || String(route.id).startsWith('route-')) {
    alert('请先将航线保存到数据库后再导出');
    return;
  }

  const firstWaypoint = Array.isArray(route?.waypoints) && route.waypoints.length > 0
    ? route.waypoints[0]
    : null;
  const exportStartPoint = normalizeTakeoffPoint(route?.takeoff_point) || normalizeTakeoffPoint(firstWaypoint);
  const motionPath = resolveMotionPathFromSources(route?.motion_path, route.camera_track);
  const exportTrajectory = resolveFlightMissionRouteWaypoints({
    base_waypoints: route?.base_waypoints || route?.waypoints,
    motion_path: route?.motion_path,
    camera_track: route?.camera_track,
  });

  routeExportTask.value = {
    id: route.id,
    taskName: route.name || '未命名航线',
    status: 'completed',
    executionMode: 'automatic',
    createdAt: route.createdAt || route.created_at || new Date().toISOString(),
    startLon: Number(exportStartPoint?.lon) || 0,
    startLat: Number(exportStartPoint?.lat) || 0,
    startAlt: Number(exportStartPoint?.altitude) || 0,
    cameraMotion: motionPath.length >= 2
      ? `终点运镜拼接航线（${exportTrajectory.length} 点）`
      : (Array.isArray(route?.camera_track) && route.camera_track.length > 0 ? '自定义运镜' : '标准航线'),
    flightParams: {
      relativeAltitude: Number(firstWaypoint?.altitude) || 100,
      overlapFront: 0.7,
      overlapSide: 0.6,
      baseSafetyDistance: 20,
    },
    droneParams: {
      maxClimbRate: 5,
      turnRadius: 30,
      enduranceTime: 25,
      maxSpeed: 15,
      droneSize: [600, 600, 300],
    },
    cameraTrack: normalizeCameraTrackEntries(route.camera_track),
    cameraConfig: normalizeCameraConfig(route.camera_config),
    motionPath,
    trajectory: exportTrajectory,
    exportBasePath: `/api/routes/${route.id}/export`,
  };
  showRouteExport.value = true;
}

// 删除航线
async function handleDeleteRoute(id) {
  console.log('🗑️ 删除航线:', id);
  
  try {
    // 先检查是否是当前选中的航线
    const isSelected = routeStore.selectedRouteId === id;
    
    // 从数据库删除
    await routesApi.delete(id);
    
    // 从本地store删除
    routeStore.deleteRoute(id);
    
    // 清除地图显示
    if (isSelected) {
      // 如果删除的是当前选中的航线，清除地图上的航线和预览线
      cesiumViewerRef.value?.clearRoute();
      routeStore.selectedRouteId = null;
      console.log('✅ 已清除选中的航线显示');
    } else {
      // 即使不是选中的航线，也清除预览线（以防万一）
      cesiumViewerRef.value?.clearPreviewLine();
    }
    
    console.log('✅ 航线已删除');
    alert('航线已删除');
  } catch (error) {
    console.error('❌ 删除航线失败:', error);
    alert('删除航线失败: ' + error.message);
  }
}

// 创建新航线
function handleCreateRoute() {
  console.log('🔵 开始创建新航线...');
  
  // 清除之前的选择和航点
  routeStore.selectedRouteId = null;
  routeStore.clearWaypoints();
  setRouteStoreTakeoffPoint(null, null, null);
  planningPanelRef.value?.clearPlanningPoints?.();
  
  // 清除地图上的旧航线
  cesiumViewerRef.value?.clearRoute();
  cesiumViewerRef.value?.clearAllPlanningMarkers?.();

  // 进入规划模式
  routeStore.startPlanning('point');
  
  // 启用绘制模式
  routeStore.isDrawing = true;
  
  // 清除规划结果
  planningResult.value = null;
  
  console.log('✅ 已进入航线规划模式，等待用户添加航点');
}

// 绘制控制
function handleDrawStart() {
  routeStore.isDrawing = !routeStore.isDrawing;
  
  // 开始绘制时清除之前的航线
  if (routeStore.isDrawing) {
    cesiumViewerRef.value?.clearRoute();
  }
}

function handleDrawClear() {
  routeStore.clearWaypoints();
  cesiumViewerRef.value?.clearRoute();
}

function handleDrawSave() {
  if (routeStore.currentWaypoints.length < 2) {
    alert('请至少添加2个航点');
    return;
  }
  
  // 设置默认航线名称
  routeName.value = `航线 ${routeStore.routes.length + 1}`;
  
  // 显示保存对话框
  showSaveDialog.value = true;
  
  // 聚焦到输入框
  setTimeout(() => {
    routeNameInput.value?.focus();
    routeNameInput.value?.select();
  }, 100);
}

async function confirmSave() {
  if (!routeName.value.trim()) {
    alert('请输入航线名称');
    return;
  }
  
  try {
    let savedRoute;
    const selectedRoute = routeStore.selectedRoute;
    const preservedCameraTrack = normalizeCameraTrackEntries(selectedRoute?.camera_track);
    const preservedCameraConfig = normalizeCameraConfig(selectedRoute?.camera_config);
    const preservedMotionPath = resolveMotionPathFromSources(
      selectedRoute?.motion_path,
      selectedRoute?.camera_track,
    );
    
    // 检查是否是编辑现有航线（ID必须是数据库ID，不是前端临时ID）
    const isEditingExisting = routeStore.selectedRouteId && 
                               !routeStore.selectedRouteId.startsWith('route-');
    
    console.log('💾 保存航线检查:', {
      selectedRouteId: routeStore.selectedRouteId,
      isEditingExisting: isEditingExisting,
      waypointCount: routeStore.currentWaypoints.length,
      routeName: routeName.value
    });
    
    if (isEditingExisting) {
      // 更新现有航线
      savedRoute = await routesApi.update(routeStore.selectedRouteId, {
        name: routeName.value,
        waypoints: routeStore.currentWaypoints,
        camera_track: preservedCameraTrack,
        motion_path: preservedMotionPath,
        camera_config: preservedCameraConfig,
        takeoff_point: normalizeTakeoffPoint(routeStore.takeoffPoint),
      });
      
      // 更新本地store
      const savedBaseWaypoints = normalizeMotionPathPoints(
        savedRoute.waypoints || routeStore.currentWaypoints,
      );
      routeStore.updateRoute(routeStore.selectedRouteId, {
        name: routeName.value,
        waypoints: resolveFlightMissionRouteWaypoints({
          base_waypoints: savedBaseWaypoints,
          motion_path: savedRoute.motion_path,
          camera_track: savedRoute.camera_track || preservedCameraTrack,
        }),
        base_waypoints: savedBaseWaypoints,
        camera_track: normalizeCameraTrackEntries(savedRoute.camera_track || preservedCameraTrack),
        motion_path: resolveMotionPathFromSources(savedRoute.motion_path, savedRoute.camera_track || preservedCameraTrack),
        camera_config: normalizeCameraConfig(savedRoute.camera_config || preservedCameraConfig),
        takeoff_point: normalizeTakeoffPoint(savedRoute.takeoff_point || routeStore.takeoffPoint),
      });
      
      console.log('✅ 航线已更新:', savedRoute);
    } else {
      // 创建新航线
      savedRoute = await routesApi.create({
        name: routeName.value,
        waypoints: routeStore.currentWaypoints,
        camera_track: normalizeCameraTrackEntries(flightMissionResult.value?.camera_track),
        motion_path: resolveMotionPathFromSources(
          flightMissionResult.value?.motion_path,
          flightMissionResult.value?.camera_track,
        ),
        camera_config: normalizeCameraConfig(flightMissionResult.value?.camera_config),
        takeoff_point: normalizeTakeoffPoint(routeStore.takeoffPoint),
      });
      
      // 添加新航线到store
      const savedBaseWaypoints = normalizeMotionPathPoints(
        savedRoute.waypoints || routeStore.currentWaypoints,
      );
      routeStore.addRoute({
        id: savedRoute.id,
        name: savedRoute.name,
        waypoints: resolveFlightMissionRouteWaypoints({
          base_waypoints: savedBaseWaypoints,
          motion_path: savedRoute.motion_path,
          camera_track: savedRoute.camera_track || flightMissionResult.value?.camera_track,
        }),
        base_waypoints: savedBaseWaypoints,
        createdAt: savedRoute.created_at,
        camera_track: normalizeCameraTrackEntries(savedRoute.camera_track || flightMissionResult.value?.camera_track),
        motion_path: resolveMotionPathFromSources(savedRoute.motion_path, savedRoute.camera_track || flightMissionResult.value?.camera_track),
        camera_config: normalizeCameraConfig(savedRoute.camera_config || flightMissionResult.value?.camera_config),
        takeoff_point: normalizeTakeoffPoint(savedRoute.takeoff_point || routeStore.takeoffPoint),
      });
      
      console.log('✅ 新航线已保存:', savedRoute);
    }
    
    // 关闭对话框
    showSaveDialog.value = false;
    
    // 退出规划模式
    routeStore.stopPlanning();
    
    alert('航线保存成功！');
  } catch (error) {
    console.error('❌ 保存航线失败:', error);
    alert('保存航线失败: ' + error.message);
  }
}

// 面板控制
function handlePanelClose() {
  routeStore.stopPlanning();
  cesiumViewerRef.value?.clearRoute();
  cesiumViewerRef.value?.clearAllPlanningMarkers?.();
  planningPanelRef.value?.clearPlanningPoints?.();
}

function handleModeChange(mode) {
  console.log('🔄 切换规划模式:', mode);
  routeStore.planningMode = mode;
  
  // 如果切换到智能规划模式，检查栅格模型
  if (mode === 'auto') {
    const gridModel = gridModelStore.gridModel;
    
    if (!gridModel) {
      // 没有栅格模型，提示用户
      planningPanelRef.value?.setStatus(
        '⚠️ 尚未加载栅格模型。请先加载栅格模型，或点击"示例规划"使用默认坐标进行测试。',
        'pending'
      );
      console.warn('⚠️ 智能规划模式：栅格模型未加载');
    } else {
      // 有栅格模型，显示栅格信息
      const info = `✅ 栅格模型已就绪 (${gridModel.gridCols}×${gridModel.gridRows})。请先设置起飞点，再设置起点和终点后点击"开始规划"。`;
      planningPanelRef.value?.setStatus(info, 'info');
      console.log('✅ 智能规划模式：栅格模型已就绪', {
        栅格大小: `${gridModel.gridCols} x ${gridModel.gridRows}`,
        有风险数据: !!gridModel.riskLevelMap
      });
    }
  }
}

function handleAltitudeChange(altitude) {
  routeStore.defaultAltitude = altitude;
}

function handleWaypointUpdate({ index, altitude }) {
  routeStore.updateWaypoint(index, { altitude });
}

function handleWaypointDelete(index) {
  routeStore.deleteWaypoint(index);
}

function handleWaypointNav(direction) {
  const current = routeStore.selectedWaypointIndex;
  const max = routeStore.waypointCount - 1;
  
  if (direction === 'prev') {
    routeStore.selectWaypoint(Math.max(0, current - 1));
  } else {
    routeStore.selectWaypoint(Math.min(max, current + 1));
  }
}

// 智能规划
function handlePickTakeoff() {
  setRouteStorePickingTakeoff();
}

function handlePickStart() {
  routeStore.setPickingStart();
}

function handlePickGoal() {
  routeStore.setPickingGoal();
}

async function handleRunPlanning(points) {
  console.log('🎯 开始智能路径规划:', points);
  const takeoffPoint = normalizeTakeoffPoint(points.takeoff);
  const requestedFlightHeightOffset = Number(points.flightHeightOffset);
  const flightHeightOffset = Number.isFinite(requestedFlightHeightOffset)
    ? Math.max(20, Math.min(300, requestedFlightHeightOffset))
    : 50;
  
  // 检查是否有栅格模型
  const gridModel = gridModelStore.gridModel;
  if (!gridModel) {
    const msg = '请先加载栅格模型！\n\n操作步骤：\n1. 确保已加载3D Tiles模型\n2. 等待系统自动完成栅格建模\n3. 或手动点击"栅格可视化"加载已有栅格数据';
    console.error('❌ 栅格模型未加载');
    alert(msg);
    routeStore.setPlanningStatus('idle');
    return;
  }
  
  // 检查栅格模型数据完整性
  if (!gridModel.grid || !Array.isArray(gridModel.grid) || gridModel.grid.length === 0) {
    const msg = '栅格模型数据不完整！\n\n请尝试重新加载栅格模型。';
    console.error('❌ 栅格模型数据不完整:', gridModel);
    alert(msg);
    routeStore.setPlanningStatus('idle');
    return;
  }
  
  // 检查起点和终点
  if (
    !takeoffPoint ||
    !hasValidLonLat(points.start) ||
    !hasValidLonLat(points.goal)
  ) {
    alert('请先设置起飞点、起点和终点坐标！\n\n您可以：\n1. 点击"拾取"在地图上选择起飞点\n2. 手动输入或拾取起点和终点\n3. 点击"示例规划"加载示例点');
    routeStore.setPlanningStatus('idle');
    return;
  }

  setRouteStoreTakeoffPoint(takeoffPoint.lon, takeoffPoint.lat, takeoffPoint.altitude);
  
  routeStore.setPlanningStatus('planning');
  planningPanelRef.value?.setStatus('⏳ 正在执行A*路径规划，请稍候...', 'pending');
  
  try {
    console.log('📊 栅格模型信息:', {
      栅格大小: `${gridModel.gridCols} x ${gridModel.gridRows}`,
      总栅格数: gridModel.gridCols * gridModel.gridRows,
      hasRiskMap: !!gridModel.riskMap,
      hasPlanningRiskMap: !!gridModel.planningRiskMap,
      hasObstacleMap: !!gridModel.obstacleMap,
      hasPlanningObstacleMap: !!gridModel.planningObstacleMap,
      hasRiskLevelMap: !!gridModel.riskLevelMap
    });
    
    // 调用前端A*路径规划
    const result = createDronePathPlan({
      viewer: null, // 不在函数内可视化，我们后面手动可视化
      gridModel,
      start: points.start,
      goal: points.goal,
      riskLambda: 5,           // 风险权重系数
      flightHeightOffset,      // 飞行高度偏移（离地高度）
      clampToBounds: true,
      allowNearestPassable: true,
      allowObstacleEndpoint: true,
      visualize: false         // 不在函数内可视化
    });
    
    console.log('✅ A*规划结果:', result);
    
    // 检查是否找到路径
    if (!result.gridPath || result.gridPath.length === 0) {
      throw new Error('无法找到可行路径，请尝试调整起点和终点位置');
    }
    
    // 转换路径格式为航点格式
    const path = result.lonLatHeightPath.map(p => ({
      lon: p[0],
      lat: p[1],
      altitude: p[2]
    }));
    const simplificationComparison = buildRouteSimplificationComparison(
      path,
      getDouglasPeuckerToleranceMeters()
    );
    const smoothedPath = simplificationComparison.simplifiedWaypoints;
    const smoothedDegreesArrayHeights = smoothedPath.flatMap((point) => ([
      point.lon,
      point.lat,
      point.altitude || path[0]?.altitude || 80
    ]));
    
    // 更新到routeStore
    routeStore.setPlannedPath(smoothedPath);
    routeStore.setPlanningStatus('done');
    
    // 在地图上可视化路径
    cesiumViewerRef.value?.visualizePlannedPath(smoothedDegreesArrayHeights);
    renderTakeoffReference(takeoffPoint, smoothedPath[0]);
    
    // 更新规划结果显示
    planningResult.value = {
      distance: result.searchDistanceCost,
      gridPath: result.gridPath,
      pathPointCount: smoothedPath.length,
      cost: result.totalCost,
      riskCost: result.accumulatedRiskCost,
      weightedRiskCost: result.weightedRiskCost,
      altitude: smoothedPath[0]?.altitude || path[0]?.altitude || 80,
      flightHeightOffset,
      expandedNodes: result.expandedNodeCount,
      resolvedStartPoint: result.resolvedStartPoint,
      resolvedGoalPoint: result.resolvedGoalPoint,
      startRelocated: result.startIndex.i !== result.resolvedStartIndex.i || 
                      result.startIndex.j !== result.resolvedStartIndex.j,
      goalRelocated: result.goalIndex.i !== result.resolvedGoalIndex.i || 
                     result.goalIndex.j !== result.resolvedGoalIndex.j,
      usedObstacleTraversalFallback: result.usedObstacleTraversalFallback,
      riskMapType: result.riskMapType,
      obstacleMapType: result.obstacleMapType,
      takeoffPoint,
      comparison: formatSimplificationComparison(simplificationComparison)
    };
    
    console.log('📊 规划结果详情:', {
      原始路径点数: path.length,
      平滑后路径点数: smoothedPath.length,
      搜索距离: result.searchDistanceCost,
      累计风险: result.accumulatedRiskCost,
      总代价: result.totalCost,
      扩展节点数: result.expandedNodeCount,
      离地高度: flightHeightOffset,
      使用风险图: result.riskMapType,
      使用障碍图: result.obstacleMapType,
      平滑容差: simplificationComparison.toleranceMeters
    });
    
    planningPanelRef.value?.setStatus(
      `✅ 规划成功！离地高度 ${flightHeightOffset}m，原始 ${path.length} 个航点，平滑后 ${smoothedPath.length} 个航点，总距离 ${result.searchDistanceCost.toFixed(2)}m`,
      'success'
    );

    openEndpointCameraForWaypoints(smoothedPath, {
      id: `planning-preview-${Date.now()}`,
      name: '规划结果终点相机预览',
      cameraMotion: 'planning-preview',
      totalDistance: result.searchDistanceCost,
    });
    
  } catch (error) {
    console.error('❌ 路径规划失败:', error);
    
    routeStore.setPlanningStatus('idle');
    
    const errorMsg = error.message || '未知错误';
    planningPanelRef.value?.setStatus(`❌ 规划失败: ${errorMsg}`, 'error');
    
    // 提供更详细的错误信息
    const detailedMsg = `路径规划失败: ${errorMsg}\n\n可能原因：\n1. 起点或终点超出栅格范围\n2. 起点或终点位于障碍物内且无法自动调整\n3. 栅格模型数据不完整\n\n建议：\n- 点击"示例规划"加载有效的起点和终点\n- 调整起点和终点的位置\n- 确保栅格模型已正确加载`;
    
    alert(detailedMsg);
  }
}

function handleLoadExample() {
  console.log('📌 加载示例规划起点和终点');
  
  // 检查是否有栅格模型
  const gridModel = gridModelStore.gridModel;
  if (!gridModel) {
    // 如果没有栅格模型，使用默认坐标
    const defaultTakeoff = { lon: 113.8968, lat: 34.0809, altitude: 30 };
    const defaultStart = { lon: 113.8968, lat: 34.0809 };
    const defaultGoal = { lon: 113.8976, lat: 34.0815 };
    
    planningPanelRef.value?.setAutoFlightHeight?.(50);
    setRouteStoreTakeoffPoint(defaultTakeoff.lon, defaultTakeoff.lat, defaultTakeoff.altitude);
    planningPanelRef.value?.setTakeoffPoint(defaultTakeoff.lon, defaultTakeoff.lat, defaultTakeoff.altitude);
    planningPanelRef.value?.setStartPoint(defaultStart.lon, defaultStart.lat);
    planningPanelRef.value?.setGoalPoint(defaultGoal.lon, defaultGoal.lat);

    renderTakeoffReference(defaultTakeoff, defaultStart);
    cesiumViewerRef.value?.drawPlanningMarker?.('start', defaultStart.lon, defaultStart.lat, 0);
    cesiumViewerRef.value?.drawPlanningMarker?.('goal', defaultGoal.lon, defaultGoal.lat, 0);
    console.log('✅ 使用默认示例点:', { takeoff: defaultTakeoff, start: defaultStart, goal: defaultGoal });
    planningPanelRef.value?.setStatus('⚠️ 已加载起飞点和默认示例点。建议先加载栅格模型以获得更准确的规划结果。', 'pending');
    return;
  }
  
  try {
    // 使用栅格模型生成合理的示例起点和终点
    const example = createExampleStartGoal(gridModel);
    const exampleTakeoff = {
      lon: example.start.lon,
      lat: example.start.lat,
      altitude: 30,
    };
    
    // 设置到planning panel
    planningPanelRef.value?.setAutoFlightHeight?.(50);
    setRouteStoreTakeoffPoint(exampleTakeoff.lon, exampleTakeoff.lat, exampleTakeoff.altitude);
    planningPanelRef.value?.setTakeoffPoint(exampleTakeoff.lon, exampleTakeoff.lat, exampleTakeoff.altitude);
    planningPanelRef.value?.setStartPoint(example.start.lon, example.start.lat);
    planningPanelRef.value?.setGoalPoint(example.goal.lon, example.goal.lat);
    renderTakeoffReference(exampleTakeoff, example.start);
    cesiumViewerRef.value?.drawPlanningMarker?.('start', example.start.lon, example.start.lat, 0);
    cesiumViewerRef.value?.drawPlanningMarker?.('goal', example.goal.lon, example.goal.lat, 0);

    console.log('✅ 示例点已加载:', example);
    planningPanelRef.value?.setStatus('✅ 示例起飞点、起点和终点已加载，点击"开始规划"按钮执行路径规划', 'success');
    
  } catch (error) {
    console.error('❌ 加载示例点失败:', error);
    
    // 回退到默认坐标
    const defaultTakeoff = { lon: 113.8968, lat: 34.0809, altitude: 30 };
    const defaultStart = { lon: 113.8968, lat: 34.0809 };
    const defaultGoal = { lon: 113.8976, lat: 34.0815 };
    
    planningPanelRef.value?.setAutoFlightHeight?.(50);
    setRouteStoreTakeoffPoint(defaultTakeoff.lon, defaultTakeoff.lat, defaultTakeoff.altitude);
    planningPanelRef.value?.setTakeoffPoint(defaultTakeoff.lon, defaultTakeoff.lat, defaultTakeoff.altitude);
    planningPanelRef.value?.setStartPoint(defaultStart.lon, defaultStart.lat);
    planningPanelRef.value?.setGoalPoint(defaultGoal.lon, defaultGoal.lat);
    renderTakeoffReference(defaultTakeoff, defaultStart);
    cesiumViewerRef.value?.drawPlanningMarker?.('start', defaultStart.lon, defaultStart.lat, 0);
    cesiumViewerRef.value?.drawPlanningMarker?.('goal', defaultGoal.lon, defaultGoal.lat, 0);

    planningPanelRef.value?.setStatus('⚠️ 无法生成栅格内的示例点，已使用默认起飞点和坐标。可能需要重新加载栅格模型。', 'pending');
  }
}

/**
 * 更新栅格建模进度
 */
function updateGridModelProgress(progress) {
  gridModelProgress.value = {
    percent: progress.percent || 0,
    stage: progress.stage || '等待模型加载',
    meta: progress.meta || '',
    type: progress.type || 'info'
  };
}

/**
 * 处理地图图层切换事件
 */
function handleToggleGridModel(visible) {
  console.log('切换栅格模型显示:', visible);
  gridModelStore.toggleGridLayer(visible);
  
  if (visible && gridModelStore.hasGridModel) {
    cesiumViewerRef.value?.visualizeGrid(gridModelStore.gridModel);
  } else {
    cesiumViewerRef.value?.clearGridVisualization();
  }
}

function handleToggleRiskLayer(visible) {
  console.log('切换风险图层显示:', visible);
  gridModelStore.toggleRiskLayer(visible);
  
  // 检查是否有任何风险数据（riskLevelMap, semanticRiskMap, 或 riskMap）
  const hasRiskData = gridModelStore.gridModel && (
    gridModelStore.gridModel.riskLevelMap || 
    gridModelStore.gridModel.semanticRiskMap || 
    gridModelStore.gridModel.riskMap
  );
  
  if (visible && hasRiskData) {
    cesiumViewerRef.value?.visualizeRiskLayer(gridModelStore.gridModel);
  } else {
    cesiumViewerRef.value?.clearRiskVisualization();
  }
}

function handleToggleSlopeLayer(visible) {
  console.log('切换坡度图层显示:', visible);
  gridModelStore.toggleSlopeLayer(visible);
  
  if (visible && gridModelStore.hasSlopeData) {
    cesiumViewerRef.value?.visualizeSlopeLayer(gridModelStore.gridModel);
  } else {
    cesiumViewerRef.value?.clearSlopeVisualization();
  }
}

function handleTogglePath(visible) {
  console.log('切换路径显示:', visible);
  pathLayerVisible.value = visible;
  // TODO: 实现路径显示切换
}

function handleToggleWaypoints(visible) {
  console.log('切换航点显示:', visible);
  waypointLayerVisible.value = visible;
  // TODO: 实现航点标记切换
}

function handleClearPath() {
  setRouteStoreTakeoffPoint(null, null, null);
  routeStore.setStartPoint(null, null);
  routeStore.setGoalPoint(null, null);
  routeStore.setPlannedPath(null);
  routeStore.clearWaypoints();
  routeStore.setPlanningStatus('idle');
  cesiumViewerRef.value?.clearRoute();
  cesiumViewerRef.value?.clearAllPlanningMarkers?.();
  planningPanelRef.value?.clearPlanningPoints?.();

  // 清除规划结果
  planningResult.value = null;
}

// ==================== 无人机运镜 / 相机面板相关函数 ====================

/**
 * 基于航点数据打开终点相机窗口
 * @param {Array} waypoints - 航点数组
 * @param {Object} options - 预览配置
 */
function openEndpointCameraForWaypoints(waypoints = [], options = {}) {
  const trajectory = (waypoints || [])
    .map((point) => {
      const lon = Number(point?.lon);
      const lat = Number(point?.lat);
      const altitude = Number(point?.altitude ?? point?.height ?? 120);

      if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
        return null;
      }

      return {
        ...point,
        lon,
        lat,
        altitude: Number.isFinite(altitude) ? altitude : 120,
        height: Number.isFinite(altitude) ? altitude : 120,
      };
    })
    .filter(Boolean);

  if (trajectory.length === 0) {
    console.warn('⚠️ 无有效航点，无法打开终点相机窗口');
    return;
  }

  try {
    const baseTrajectory = normalizeMotionPathPoints(options.baseTrajectory || trajectory);

    openDroneCameraPanel({
      id: options.id || `endpoint-camera-${Date.now()}`,
      name: options.name || '终点相机预览',
      trajectory,
      base_trajectory: baseTrajectory,
      camera_motion: options.cameraMotion || 'endpoint-preview',
      camera_config: normalizeCameraConfig(options.cameraConfig),
      camera_track: normalizeCameraTrackEntries(options.cameraTrack),
      motion_path: resolveMotionPathFromSources(options.motionPath, options.cameraTrack),
      sourceRouteId: options.sourceRouteId || null,
      summary: {
        total_distance: options.totalDistance || 0,
        total_duration: options.totalDuration || 0,
      },
    });
  } catch (error) {
    console.warn('⚠️ 打开终点相机窗口失败（不影响当前规划结果）:', error);
  }
}

function openDroneCameraPanel(flightMission) {
  console.log('🎬 打开无人机视角面板:', flightMission?.id);
  liveMapCameraPose.value = null;
  
  // 存储飞行方案结果
  flightMissionResult.value = flightMission
    ? {
      ...flightMission,
      base_trajectory: resolveMissionBaseTrajectory(flightMission),
      camera_config: normalizeCameraConfig(flightMission.camera_config),
      camera_track: normalizeCameraTrackEntries(flightMission.camera_track),
      motion_path: resolveMotionPathFromSources(flightMission.motion_path, flightMission.camera_track),
      trajectory: resolveFlightMissionRouteWaypoints(flightMission),
      sourceRouteId: flightMission.sourceRouteId || null,
    }
    : null;
  
  // 如果有轨迹数据，优先按已保存的中心目标点恢复终点锚点
  if (flightMissionResult.value?.trajectory?.length > 0) {
    const anchorPoint = resolveMissionCameraAnchor(flightMissionResult.value);
    if (anchorPoint) {
      setEndpointCameraAnchor(anchorPoint);
    }

    const savedCameraConfig = normalizeCameraConfig(flightMissionResult.value.camera_config);
    if (Object.keys(savedCameraConfig).length > 0) {
      Object.assign(endpointCameraView, mergeEndpointCameraPose(savedCameraConfig));
      endpointCameraView.enabled = true;
    } else {
      const lastPoint = flightMissionResult.value.trajectory[flightMissionResult.value.trajectory.length - 1];
      const fallbackPose = mergeEndpointCameraPose({
        distance: getNumericCameraValue(lastPoint.distance, endpointCameraView.distance),
        heading: lastPoint.yaw !== undefined ? lastPoint.yaw : endpointCameraView.heading,
        pitch: lastPoint.pitch !== undefined ? lastPoint.pitch : endpointCameraView.pitch,
      });
      Object.assign(endpointCameraView, fallbackPose);
      endpointCameraView.enabled = true;
    }

    console.log('📍 终点相机位置已设置:', {
      lon: endpointCameraView.lon,
      lat: endpointCameraView.lat,
      altitude: endpointCameraView.altitude
    });
  }

  renderCinematicMotionPath(
    flightMissionResult.value?.motion_path?.length
      ? flightMissionResult.value.motion_path
      : extractMotionPathFromTrack(flightMissionResult.value?.camera_track),
    null
  );
  
  // 获取当前3D Tiles URL
  const getTilesUrl = cesiumViewerRef.value?.getTilesUrl;
  currentTilesUrl.value = typeof getTilesUrl === 'function'
    ? (getTilesUrl() || '/3dtiles/tileset.json')
    : '/3dtiles/tileset.json';
  
  showDroneCameraPanel.value = true;
}

/**
 * 关闭无人机相机面板
 */
function handleDroneCameraClose() {
  console.log('🔒 关闭无人机视角面板');
  showDroneCameraPanel.value = false;
  clearCinematicMotionPath();
  stopFlightAnimation();
  // 兼容清理旧版双相机遗留的 FPV 视锥体
  const clearFpvFrustum = cesiumViewerRef.value?.clearFpvFrustum;
  if (typeof clearFpvFrustum === 'function') {
    clearFpvFrustum();
  }
}

/**
 * 切换终点相机启用状态
 */
function handleToggleEndpointCamera(enabled) {
  endpointCameraView.enabled = enabled;
  if (!enabled) {
    liveMapCameraPose.value = null;
  }
  console.log('📷 终点视角切换:', enabled ? '启用' : '禁用');
}

/**
 * 播放/暂停飞行动画
 */
function handlePlayPause() {
  if (!flightMissionResult.value?.trajectory || flightMissionResult.value.trajectory.length === 0) {
    alert('没有可播放的轨迹数据');
    return;
  }
  
  if (flightAnimationInterval) {
    stopFlightAnimation();
  } else {
    startFlightAnimation();
  }
}

/**
 * 开始沿轨迹飞行动画
 */
function startFlightAnimation() {
  const trajectory = flightMissionResult.value.trajectory;
  if (!trajectory || trajectory.length < 2) return;
  
  let currentIndex = 0;
  const totalPoints = trajectory.length;
  
  console.log('▶️ 开始飞行动画，共', totalPoints, '个航点');
  
  flightAnimationInterval = setInterval(() => {
    if (currentIndex >= totalPoints - 1) {
      currentIndex = 0; // 循环播放（或停止：stopFlightAnimation(); return;）
    }
    
    const point = trajectory[currentIndex];
    
    // 更新主视图相机位置
    if (cesiumViewerRef.value && point.lon && point.lat) {
      cesiumViewerRef.value.flyTo(point.lon, point.lat, point.height || point.altitude || 100, 0.2);
    }
    
    currentIndex++;
  }, 200); // 每200ms移动一个航点
}

/**
 * 停止飞行动画
 */
function stopFlightAnimation() {
  if (flightAnimationInterval) {
    clearInterval(flightAnimationInterval);
    flightAnimationInterval = null;
    console.log('⏹️ 飞行动画已停止');
  }
}

/**
 * 重置相机视角
 */
function handleResetFlight() {
  stopFlightAnimation();
  
  // 重置到初始位置
  if (flightMissionResult.value?.trajectory?.length > 0) {
    const firstPoint = flightMissionResult.value.trajectory[0];
    if (cesiumViewerRef.value) {
      cesiumViewerRef.value.flyTo(firstPoint.lon, firstPoint.lat, firstPoint.height || 150, 2);
    }
  }
  
  console.log('🔄 相机视角已重置');
}

/**
 * 截图
 */
function handleCaptureSnapshot() {
  try {
    // 尝试获取Cesium Viewer截图
    if (typeof cesiumViewerRef.value?.takeSnapshot === 'function') {
      cesiumViewerRef.value.takeSnapshot();
    } else {
      // 备用：使用canvas截图
      const canvas = document.querySelector('.cesium-viewer canvas');
      if (canvas) {
        const link = document.createElement('a');
        link.download = `drone_snapshot_${Date.now()}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        console.log('📸 截图已保存');
      } else {
        alert('无法获取截图，请稍后重试');
      }
    }
  } catch (error) {
    console.error('❌ 截图失败:', error);
    alert('截图失败: ' + error.message);
  }
}

/**
 * 从相机面板接收配置更新
 */
function handleCameraConfigUpdateFromPanel(config) {
  mergeLiveMapCameraPoseFromConfig(config);

  const nextConfig = mergeEndpointCameraPose(config);
  Object.assign(endpointCameraView, nextConfig);
  const persistedCameraConfig = buildStoredCameraConfig(nextConfig);

  if (flightMissionResult.value) {
    flightMissionResult.value.camera_config = persistedCameraConfig;
  }

  if (flightMissionResult.value?.sourceRouteId) {
    routeStore.updateRoute(flightMissionResult.value.sourceRouteId, {
      camera_config: persistedCameraConfig,
    });
  }

  syncEndpointCameraFrustumToMap();

  console.log('📷 相机配置更新（终点固定机位）:', nextConfig);
}

function handleCameraTrackUpdate(payload) {
  const track = normalizeCameraTrackEntries(payload?.track || payload);
  const motionPath = Array.isArray(payload?.motionPath)
    ? normalizeMotionPathPoints(payload.motionPath)
    : extractMotionPathFromTrack(track);
  const baseTrajectory = resolveMissionBaseTrajectory(flightMissionResult.value || {});
  const combinedTrajectory = resolveFlightMissionRouteWaypoints({
    base_trajectory: baseTrajectory,
    motion_path: motionPath,
    camera_track: track,
  });

  if (flightMissionResult.value) {
    flightMissionResult.value.camera_track = track;
    flightMissionResult.value.motion_path = motionPath;
    flightMissionResult.value.base_trajectory = baseTrajectory;
    flightMissionResult.value.trajectory = combinedTrajectory;
  }

  if (flightMissionResult.value?.sourceRouteId) {
    const routeBaseWaypoints = routeStore.routes.find(
      (route) => route.id === flightMissionResult.value.sourceRouteId,
    )?.base_waypoints || baseTrajectory;
    const routeUpdates = {
      waypoints: combinedTrajectory,
      base_waypoints: routeBaseWaypoints,
      camera_track: track,
      camera_config: buildStoredCameraConfig(),
      motion_path: motionPath,
    };

    routeStore.updateRoute(flightMissionResult.value.sourceRouteId, routeUpdates);
  }

  if (isPhysicalMotionTrackEntry(payload?.latestEntry)) {
    updateLiveMapCameraPoseFromMotion(payload?.dronePose || null);
  }

  if (motionPath.length) {
    renderCinematicMotionPath(motionPath, payload?.dronePose || null);
  } else {
    renderCinematicMotionPath(extractMotionPathFromTrack(track), null);
  }

  syncEndpointCameraFrustumToMap();

  console.log(`🎞️ 运镜轨迹已记录 ${track.length} 条`);
}

function handleMotionPathUpdateFromPanel(payload = {}) {
  const motionPath = normalizeMotionPathPoints(payload.path || []);
  const baseTrajectory = resolveMissionBaseTrajectory(flightMissionResult.value || {});
  const combinedTrajectory = resolveFlightMissionRouteWaypoints({
    base_trajectory: baseTrajectory,
    motion_path: motionPath,
  });

  if (flightMissionResult.value) {
    flightMissionResult.value.motion_path = motionPath;
    flightMissionResult.value.base_trajectory = baseTrajectory;
    flightMissionResult.value.trajectory = combinedTrajectory;
  }

  if (flightMissionResult.value?.sourceRouteId) {
    routeStore.updateRoute(flightMissionResult.value.sourceRouteId, {
      waypoints: combinedTrajectory,
      base_waypoints: routeStore.routes.find((route) => route.id === flightMissionResult.value.sourceRouteId)
        ?.base_waypoints || baseTrajectory,
      motion_path: motionPath,
    });
  }

  updateLiveMapCameraPoseFromMotion(payload.dronePose || null);
  renderCinematicMotionPath(motionPath, payload.dronePose || null);
  syncEndpointCameraFrustumToMap();
}

function handleSaveFlightFromPanel() {
  if (!flightMissionResult.value?.trajectory?.length) {
    alert('当前没有可保存的飞行轨迹');
    return;
  }

  const missionToSave = {
    ...flightMissionResult.value,
    camera_motion: flightMissionResult.value.camera_motion || 'endpoint-preview',
    camera_config: buildStoredCameraConfig(),
    camera_track: normalizeCameraTrackEntries(flightMissionResult.value.camera_track),
    motion_path: resolveMotionPathFromSources(
      flightMissionResult.value.motion_path,
      flightMissionResult.value.camera_track,
    ),
    summary: {
      total_distance: Number(flightMissionResult.value.summary?.total_distance) || 0,
      total_duration: Number(flightMissionResult.value.summary?.total_duration) || 0,
    },
  };

  handleFlightMissionSave(missionToSave);
}

/**
 * 保存飞行方案为航线（写入数据库）
 */
async function handleFlightMissionSave(flightMission) {
  console.log('💾 保存飞行方案到数据库...');

  // 清理航点字段：只保留 DTO 要求的 lon/lat/altitude（后端 CreateRouteDto.WaypointDto 只定义了这三个字段）
  const exportWaypoints = resolveFlightMissionRouteWaypoints(flightMission);
  const cleanWaypoints = exportWaypoints.map((point) => ({
    lon: point.lon,
    lat: point.lat,
    altitude: point.altitude ?? point.height,
  }));
  const cameraTrack = normalizeCameraTrackEntries(flightMission.camera_track);
  const cameraConfig = normalizeCameraConfig(flightMission.camera_config || buildStoredCameraConfig());

  try {
    const savedRoute = await routesApi.create({
      name: `飞行方案 ${new Date().toLocaleString()}`,
      waypoints: cleanWaypoints,
      description: `运镜: ${flightMission.camera_motion}, 航线点: ${cleanWaypoints.length} 个, 轨迹记录: ${cameraTrack.length} 条, 总距离: ${flightMission.summary.total_distance.toFixed(1)}m, 总时间: ${flightMission.summary.total_duration.toFixed(1)}s`,
      camera_config: cameraConfig,
      camera_track: cameraTrack,
      motion_path: resolveMotionPathFromSources(flightMission.motion_path, flightMission.camera_track),
      takeoff_point: normalizeTakeoffPoint(routeStore.takeoffPoint || cleanWaypoints[0]),
    });

    // 同步更新本地 store（使用数据库返回的真实 ID）
    const savedBaseWaypoints = normalizeMotionPathPoints(savedRoute.waypoints || cleanWaypoints);
    routeStore.addRoute({
      id: savedRoute.id,
      name: savedRoute.name,
      waypoints: resolveFlightMissionRouteWaypoints({
        base_waypoints: savedBaseWaypoints,
        motion_path: savedRoute.motion_path,
        camera_track: savedRoute.camera_track || cameraTrack,
      }),
      base_waypoints: savedBaseWaypoints,
      description: savedRoute.description || undefined,
      createdAt: savedRoute.created_at,
      camera_config: normalizeCameraConfig(savedRoute.camera_config || cameraConfig),
      camera_track: normalizeCameraTrackEntries(savedRoute.camera_track || cameraTrack),
      motion_path: resolveMotionPathFromSources(savedRoute.motion_path, savedRoute.camera_track || cameraTrack),
      takeoff_point: normalizeTakeoffPoint(savedRoute.takeoff_point || routeStore.takeoffPoint || cleanWaypoints[0]),
    });

    console.log('✅ 飞行方案已保存到数据库:', savedRoute.id);
    alert('飞行方案已保存到航线库！');
  } catch (error) {
    console.error('❌ 保存飞行方案失败:', error);
    let errorMsg = error.message || '未知错误';
    if (error.name === 'TypeError' && errorMsg.includes('fetch')) {
      errorMsg = '网络连接失败，请检查后端服务是否启动';
    } else if (errorMsg.includes('500')) {
      errorMsg = '服务器内部错误，请稍后重试';
    }
    alert(`保存飞行方案失败: ${errorMsg}`);
  }
}

/**
 * 导出飞行方案（打开航线导出面板）
 */
function handleFlightMissionExport(flightMission) {
  console.log('📥 打开航线导出面板...');
  
  // 构造任务对象（从飞行方案转换）
  const fullTrajectory = resolveFlightMissionRouteWaypoints(flightMission);
  const missionTakeoffPoint = normalizeTakeoffPoint(flightMission.takeoff_point)
    || normalizeTakeoffPoint(routeStore.takeoffPoint)
    || normalizeTakeoffPoint(fullTrajectory[0] || flightMission.trajectory?.[0]);
  const motionPath = resolveMotionPathFromSources(flightMission.motion_path, flightMission.camera_track);

    routeExportTask.value = {
    id: flightMission.id || `fm-${Date.now()}`,
    taskName: flightMission.name || `飞行方案 ${new Date().toLocaleString()}`,
    status: 'completed',
    executionMode: 'automatic',
    createdAt: new Date().toISOString(),
    startLon: missionTakeoffPoint?.lon || endpointCameraView.lon || 116.391,
    startLat: missionTakeoffPoint?.lat || endpointCameraView.lat || 39.907,
    startAlt: missionTakeoffPoint?.altitude || endpointCameraAnchor.altitude || 120,
    flightParams: {
      relativeAltitude: 100,
      overlapFront: 0.7,
      overlapSide: 0.6,
      baseSafetyDistance: 20,
    },
    droneParams: {
      maxClimbRate: 5,
      turnRadius: 30,
      enduranceTime: 25,
      maxSpeed: 15,
      droneSize: [600, 600, 300],
    },
      cameraMotion: flightMission.camera_motion,
      cameraTrack: normalizeCameraTrackEntries(flightMission.camera_track),
      cameraConfig: normalizeCameraConfig(flightMission.camera_config),
      motionPath,
      summary: flightMission.summary,
      trajectory: fullTrajectory,
    };
  
  showRouteExport.value = true;
}
</script>

<style scoped>
@import "./MainPage.scss";

</style>
