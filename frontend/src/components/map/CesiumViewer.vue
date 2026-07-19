<template>
  <main id="map-area">
    <!-- Cesium地图容器 -->
    <div ref="cesiumContainer" id="cesiumContainer">
      <div v-if="!viewerReady" class="map-placeholder">
        <i class="fa-solid fa-globe"></i>
        <p>地图加载中...</p>
      </div>
    </div>
    
    <!-- 右侧地图控件 -->
    <div id="map-controls">
      <button class="map-btn" title="搜索" @click="handleSearch">
        <i class="fa-solid fa-search"></i>
      </button>
      <button class="map-btn" title="图层" @click="handleLayers">
        <i class="fa-solid fa-layer-group"></i>
      </button>
      <button class="map-btn" title="定位" @click="handleLocation">
        <i class="fa-solid fa-crosshairs"></i>
      </button>
      <div class="map-btn-group">
        <button class="map-btn" title="放大" @click="handleZoomIn">
          <i class="fa-solid fa-plus"></i>
        </button>
        <button class="map-btn" title="缩小" @click="handleZoomOut">
          <i class="fa-solid fa-minus"></i>
        </button>
      </div>
      <button class="map-btn" title="2D/3D" @click="handleToggleMode">
        {{ mapMode }}
      </button>
      <button class="map-btn" title="加载3D Tiles" @click="showTilesDialog = true">
        <i class="fa-solid fa-cube"></i>
      </button>
    </div>

    <!-- 3D Tiles加载对话框 -->
    <div v-if="showTilesDialog" class="tiles-dialog-overlay" @click.self="showTilesDialog = false">
      <div class="tiles-dialog">
        <div class="dialog-header">
          <h3>加载 3D Tiles</h3>
          <button class="close-btn" @click="showTilesDialog = false">
            <i class="fa-solid fa-times"></i>
          </button>
        </div>
        <div class="dialog-body">
          <div class="form-group">
            <label>Tileset URL</label>
            <input 
              v-model="tilesUrl" 
              type="text" 
              placeholder="输入3D Tiles URL (tileset.json)"
              @keyup.enter="loadTiles"
            />
          </div>
          <div class="preset-list">
            <p class="preset-label">预设示例:</p>
            <button 
              v-for="preset in presetTiles" 
              :key="preset.url"
              class="preset-btn"
              @click="tilesUrl = preset.url"
            >
              {{ preset.name }}
            </button>
          </div>
        </div>
        <div class="dialog-footer">
          <button class="btn-cancel" @click="showTilesDialog = false">取消</button>
          <button class="btn-load" @click="loadTiles" :disabled="loading">
            {{ loading ? '加载中...' : '加载' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 搜索对话框 -->
    <div v-if="showSearchDialog" class="search-dialog-overlay" @click.self="showSearchDialog = false">
      <div class="search-dialog">
        <div class="dialog-header">
          <h3>搜索位置</h3>
          <button class="close-btn" @click="showSearchDialog = false">
            <i class="fa-solid fa-times"></i>
          </button>
        </div>
        <div class="dialog-body">
          <div class="search-input-group">
            <input
              v-model="searchQuery"
              type="text"
              placeholder="输入地名或坐标 (经度, 纬度)"
              @keyup.enter="handleSearchLocation"
            />
            <button class="search-btn" @click="handleSearchLocation">
              <i class="fa-solid fa-search"></i>
            </button>
          </div>
          <div v-if="searchResults.length > 0" class="search-results">
            <div
              v-for="(result, index) in searchResults"
              :key="index"
              class="search-result-item"
              @click="flyToResult(result)"
            >
              <i class="fa-solid fa-map-marker-alt"></i>
              <span>{{ result.name }}</span>
            </div>
          </div>
          <div class="search-hints">
            <p class="hint-title">示例:</p>
            <button class="hint-btn" @click="searchQuery = '113.8968, 34.0809'">
              郑州大学 (113.8968, 34.0809)
            </button>
            <button class="hint-btn" @click="searchQuery = '北京'">
              北京
            </button>
            <button class="hint-btn" @click="searchQuery = '上海'">
              上海
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 图层控制面板 -->
    <MapLayerControl
      :visible="showLayersDialog"
      :has-tileset="!!currentTileset"
      :has-grid-model="hasGridModel"
      :current-imagery="activeImagery"
      @close="showLayersDialog = false"
      @imagery-change="changeImagery"
      @remove-tileset="removeTileset"
      @add-tileset="showTilesDialog = true; showLayersDialog = false"
      @toggle-grid-model="handleToggleGridModel"
      @toggle-risk-layer="handleToggleRiskLayer"
      @toggle-slope-layer="handleToggleSlopeLayer"
      @toggle-path="handleTogglePath"
      @toggle-waypoints="handleToggleWaypoints"
    />
  </main>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import * as Cesium from 'cesium';
import MapLayerControl from './MapLayerControl.vue';
// 引入模块化功能
import {
  drawRoute as drawRouteModule,
  clearRoute as clearRouteModule,
  visualizePlannedPath as visualizePlannedPathModule,
  updatePreviewLine as updatePreviewLineModule,
  clearPreviewLine as clearPreviewLineModule,
  drawTakeoffReference as drawTakeoffReferenceModule,
  clearTakeoffReference as clearTakeoffReferenceModule,
  updateEndpointCameraFrustum as updateEndpointCameraFrustumModule,
  clearEndpointCamera as clearEndpointCameraModule,
  syncCinematicMotionPath as syncCinematicMotionPathModule,
  clearCinematicMotionPath as clearCinematicMotionPathModule,
  updateFpvFrustum as updateFpvFrustumModule,
  setFpvFrustumVisibility as setFpvFrustumVisibilityModule,
  clearFpvFrustum as clearFpvFrustumModule,
  drawPlanningMarker as drawPlanningMarkerModule,
  clearPlanningMarker as clearPlanningMarkerModule,
  clearAllPlanningMarkers as clearAllPlanningMarkersModule
} from './cesiumRouteRenderer.js';
import {
  visualizeGrid as visualizeGridModule,
  clearGridVisualization as clearGridVisualizationModule,
  visualizeRiskLayer as visualizeRiskLayerModule,
  clearRiskVisualization as clearRiskVisualizationModule,
  visualizeSlopeLayer as visualizeSlopeLayerModule,
  clearSlopeVisualization as clearSlopeVisualizationModule,
  getSlopeColor as getSlopeColorModule,
  SLOPE_COLORS
} from './cesiumGridVisualizer.js';
import {
  presetTiles,
  loadTiles as loadTilesModule,
  removeTileset as removeTilesetModule
} from './cesiumTilesLoader.js';
import {
  handleSearchLocation as handleSearchLocationModule,
  flyToResult as flyToResultModule,
  changeImagery as changeImageryModule,
  handleLocation as handleLocationModule,
  handleZoomIn as handleZoomInModule,
  handleZoomOut as handleZoomOutModule,
  handleToggleMode as handleToggleModeModule
} from './cesiumMapControls.js';

const cesiumContainer = ref(null);
const mapMode = ref('3D');
const viewerReady = ref(false);
const showTilesDialog = ref(false);
const tilesUrl = ref('');
const loading = ref(false);
const showSearchDialog = ref(false);
const searchQuery = ref('');
const searchResults = ref([]);
const showLayersDialog = ref(false);
const activeImagery = ref('arcgis');
const hasGridModel = ref(false);

let viewer = null;
let mouseMoveHandler = null;
let currentTileset = null;
let mapLayerControlRef = null;
let previewLineEntity = null; // 预览线实体

// Props
const props = defineProps({
  autoLoadTiles: {
    type: String,
    default: ''  // 传入URL自动加载
  }
});

// 预设的3D Tiles示例（使用模块中的配置）
// presetTiles 已从模块导入

// 定义事件，用于向父组件传递坐标更新
const emit = defineEmits(['coords-update', 'map-click', 'toggle-grid-model', 'toggle-risk-layer', 'toggle-slope-layer', 'toggle-path', 'toggle-waypoints']);

onMounted(() => {
  initMap();
});

onUnmounted(() => {
  cleanup();
});

/**
 * 初始化地图
 */
async function initMap() {
  try {
    // 直接创建 Cesium Viewer
    viewer = new Cesium.Viewer(cesiumContainer.value, {
      animation: false,
      timeline: false,
      fullscreenButton: false,
      vrButton: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      sceneModePicker: false,
      selectionIndicator: false,
      navigationHelpButton: false,
      baseLayerPicker: false,
      baseLayer: false,
      shouldAnimate: true,
    });

    // 隐藏 Cesium logo
    viewer.cesiumWidget.creditContainer.style.display = 'none';

    // 设置默认视角
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(116.4, 39.9, 15000000),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-90),
        roll: 0
      }
    });

    viewerReady.value = true;

    // 显式加载项目默认底图，避免 Cesium 回退到依赖 Ion 的默认世界影像。
    await applyImagery(activeImagery.value, { silent: true });

    // 设置鼠标移动事件
    setupMouseMoveHandler();

    console.log('Cesium 地图初始化成功');

    // 自动加载3D Tiles
    if (props.autoLoadTiles) {
      tilesUrl.value = props.autoLoadTiles;
      await loadTiles();
    }
  } catch (error) {
    console.error('Cesium 地图初始化失败:', error);
    viewerReady.value = false;
  }
}

/**
 * 从屏幕坐标拾取地理坐标
 * 优先从场景物体（3D Tiles、地形）获取精确位置，失败时回退到椭球体表面
 */
function pickPosition(windowPosition) {
  // 优先使用 pickPosition，可拾取 3D Tiles 模型表面和地形
  const cartesian = viewer.scene.pickPosition(windowPosition);
  if (Cesium.defined(cartesian)) {
    const cartographic = Cesium.Cartographic.fromCartesian(cartesian);
    return {
      lon: Cesium.Math.toDegrees(cartographic.longitude),
      lat: Cesium.Math.toDegrees(cartographic.latitude),
      alt: cartographic.height,
    };
  }

  // 回退到椭球体表面交点
  const ray = viewer.camera.getPickRay(windowPosition);
  const globeCartesian = viewer.scene.globe.pick(ray, viewer.scene);
  if (Cesium.defined(globeCartesian)) {
    const cartographic = Cesium.Cartographic.fromCartesian(globeCartesian);
    return {
      lon: Cesium.Math.toDegrees(cartographic.longitude),
      lat: Cesium.Math.toDegrees(cartographic.latitude),
      alt: cartographic.height,
    };
  }

  return null;
}

function setupMouseMoveHandler() {
  const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

  handler.setInputAction((movement) => {
    const coords = pickPosition(movement.endPosition);
    if (coords) {
      emit('coords-update', coords);
    }
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

  // 添加点击事件处理器
  handler.setInputAction((click) => {
    const coords = pickPosition(click.position);
    if (coords) {
      console.log('🖱️ 地图点击:', coords);
      emit('map-click', coords);
    }
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  mouseMoveHandler = handler;
}

/**
 * 搜索功能
 */
function handleSearch() {
  showSearchDialog.value = true;
  searchQuery.value = '';
  searchResults.value = [];
}

/**
 * 执行搜索（使用模块函数）
 */
function handleSearchLocation() {
  const results = handleSearchLocationModule(viewer, searchQuery.value);
  searchResults.value = results;
}

/**
 * 飞到搜索结果（使用模块函数）
 */
function flyToResult(result) {
  flyToResultModule(viewer, result);
  showSearchDialog.value = false;
}

/**
 * 图层面板
 */
function handleLayers() {
  showLayersDialog.value = true;
}

/**
 * 切换底图（使用模块函数）
 */
async function applyImagery(type, { silent = false } = {}) {
  try {
    await changeImageryModule(viewer, type);
    activeImagery.value = type;
  } catch (error) {
    console.error('❌ 底图切换失败:', error);

    if (!silent) {
      const message = error?.message || '底图切换失败，请检查网络或图层配置。';
      alert(message);
    }

    throw error;
  }
}

async function changeImagery(type) {
  await applyImagery(type);
}

/**
 * 移除3D Tiles模型（使用模块函数）
 */
function removeTileset() {
  if (currentTileset) {
    removeTilesetModule(viewer, currentTileset);
    currentTileset = null;
  }
}

/**
 * 定位功能（使用模块函数）
 */
function handleLocation() {
  handleLocationModule(viewer);
}

/**
 * 放大（使用模块函数）
 */
function handleZoomIn() {
  handleZoomInModule(viewer);
}

/**
 * 缩小（使用模块函数）
 */
function handleZoomOut() {
  handleZoomOutModule(viewer);
}

/**
 * 切换 2D/3D 模式（使用模块函数）
 */
function handleToggleMode() {
  mapMode.value = handleToggleModeModule(viewer);
}

/**
 * 加载3D Tiles（使用模块函数）
 */
async function loadTiles() {
  if (!viewer || !tilesUrl.value.trim()) {
    console.warn('Viewer未初始化或URL为空');
    return;
  }

  loading.value = true;
  console.log('开始加载3D Tiles:', tilesUrl.value);

  try {
    // 如果已存在tileset，先移除
    if (currentTileset) {
      removeTileset(viewer, currentTileset);
      currentTileset = null;
    }

    // 使用模块函数加载
    currentTileset = await loadTilesModule(viewer, tilesUrl.value);
    showTilesDialog.value = false;
  } catch (error) {
    console.error('加载3D Tiles详细错误:', error);
    const errorMsg = error?.message || error?.toString() || JSON.stringify(error);
    alert(`加载失败: ${errorMsg}\n\n请检查:\n1. 文件路径是否正确\n2. tileset.json是否存在\n3. 浏览器控制台(F12)查看详细错误\n4. 确认开发服务器正在运行`);
  } finally {
    loading.value = false;
  }
}

/**
 * 清理资源
 */
function cleanup() {
  if (mouseMoveHandler) {
    mouseMoveHandler.destroy();
    mouseMoveHandler = null;
  }
  if (viewer && !viewer.isDestroyed()) {
    viewer.destroy();
    viewer = null;
  }
}

/**
 * 绘制航线（使用模块函数）
 * @param {Array} waypoints - 航点数组 [{lon, lat, altitude}, ...]
 * @param {Object} style - 样式配置 { waypointSize, lineWidth }
 */
function drawRoute(waypoints, style = {}) {
  return drawRouteModule(viewer, waypoints, style);
}

/**
 * 清除航线和航点（使用模块函数）
 */
function clearRoute() {
  if (viewer) {
    clearRouteModule(viewer);
  }
  previewLineEntity = null;
}

function drawTakeoffReference(takeoffPoint, firstWaypoint = null) {
  if (!viewer) return null;
  return drawTakeoffReferenceModule(viewer, takeoffPoint, firstWaypoint);
}

function clearTakeoffReference() {
  if (!viewer) return;
  clearTakeoffReferenceModule(viewer);
}

/**
 * 绘制规划标记点（起点/终点）（使用模块函数）
 */
function drawPlanningMarker(type, lon, lat, altitude) {
  if (!viewer) return null;
  return drawPlanningMarkerModule(viewer, type, lon, lat, altitude);
}

/**
 * 清除规划标记点（使用模块函数）
 */
function clearPlanningMarker(type) {
  if (!viewer) return;
  clearPlanningMarkerModule(viewer, type);
}

/**
 * 清除所有规划标记点（使用模块函数）
 */
function clearAllPlanningMarkers() {
  if (!viewer) return;
  clearAllPlanningMarkersModule(viewer);
}

/**
 * 可视化规划路径（A*规划结果）（使用模块函数）
 * @param {Array} degreesArrayHeights - 扁平化的经纬高数组 [lon1, lat1, alt1, lon2, lat2, alt2, ...]
 * @param {Object} cameraConfig - 可选的相机配置（heading, pitch, fovV, range 等）
 */
function visualizePlannedPath(degreesArrayHeights, cameraConfig) {
  return visualizePlannedPathModule(viewer, degreesArrayHeights, cameraConfig);
}

function syncCinematicMotionPath(path = [], currentPose = null) {
  if (!viewer) return null;
  return syncCinematicMotionPathModule(viewer, path, currentPose);
}

function clearCinematicMotionPath() {
  if (!viewer) return;
  clearCinematicMotionPathModule(viewer);
}

/**
 * 更新预览线（跟随鼠标移动）（使用模块函数）
 * @param {Object} currentWaypoints - 当前航点数组
 * @param {Object} mousePosition - 鼠标位置 {lon, lat, alt}
 */
function updatePreviewLine(currentWaypoints, mousePosition) {
  previewLineEntity = updatePreviewLineModule(viewer, previewLineEntity, currentWaypoints, mousePosition);
}

/**
 * 清除预览线（使用模块函数）
 */
function clearPreviewLine() {
  previewLineEntity = clearPreviewLineModule(viewer, previewLineEntity);
}

/**
 * 图层控制处理函数
 */
function handleToggleGridModel(visible) {
  console.log('切换栅格可视化:', visible);
  // TODO: 实现栅格模型可视化切换
  emit('toggle-grid-model', visible);
}

function handleToggleRiskLayer(visible) {
  console.log('切换语义风险图层:', visible);
  // TODO: 实现语义风险图层切换
  emit('toggle-risk-layer', visible);
}

function handleToggleSlopeLayer(visible) {
  console.log('切换坡度图层:', visible);
  // TODO: 实现坡度图层切换
  emit('toggle-slope-layer', visible);
}

function handleTogglePath(visible) {
  console.log('切换规划路径显示:', visible);
  // TODO: 实现路径显示切换
  emit('toggle-path', visible);
}

function handleToggleWaypoints(visible) {
  console.log('切换航点标记显示:', visible);
  // TODO: 实现航点标记切换
  emit('toggle-waypoints', visible);
}

/**
 * 可视化栅格模型（使用模块函数）
 */
function visualizeGrid(gridModel) {
  if (!viewer || !gridModel) {
    console.warn('无法可视化栅格：viewer或gridModel未就绪');
    return;
  }
  visualizeGridModule(viewer, gridModel);
}

/**
 * 可视化风险图层（使用模块函数）
 */
function visualizeRiskLayer(gridModel) {
  if (!viewer || !gridModel) {
    console.warn('无法可视化风险图层：viewer或gridModel未就绪');
    return;
  }
  visualizeRiskLayerModule(viewer, gridModel);
}

/**
 * 清除栅格可视化（使用模块函数）
 */
function clearGridVisualization() {
  if (viewer) {
    clearGridVisualizationModule(viewer);
  }
}

/**
 * 清除风险可视化（使用模块函数）
 */
function clearRiskVisualization() {
  if (viewer) {
    clearRiskVisualizationModule(viewer);
  }
}

/**
 * 获取坡度对应的颜色（使用模块函数）
 */
function getSlopeColor(degrees) {
  return getSlopeColorModule(degrees);
}

/**
 * 可视化坡度图层（使用模块函数）
 */
function visualizeSlopeLayer(gridModel) {
  if (!viewer || !gridModel) {
    console.warn('无法可视化坡度图层：缺少必要数据');
    return;
  }
  visualizeSlopeLayerModule(viewer, gridModel);
}

/**
 * 清除坡度可视化（使用模块函数）
 */
function clearSlopeVisualization() {
  if (viewer) {
    clearSlopeVisualizationModule(viewer);
  }
}

/**
 * 获取当前 3D Tiles URL
 */
function getTilesUrl() {
  return tilesUrl.value?.trim?.() || '';
}

/**
 * 控制终点标记和相机视锥体显隐
 * @param {boolean} visible
 */
function setEndpointMarkerVisibility(visible) {
  if (!viewer) return;

  const endpointEntities = viewer.entities.values.filter((entity) =>
    entity.name === 'waypoint-end' ||
    entity.name === 'waypoint-end-ground-ring' ||
    entity.name === 'planned-waypoint-end' ||
    entity.name === 'planned-waypoint-end-ground-ring' ||
    entity.name === 'endpoint-drone' ||
    entity.name === 'endpoint-camera-frustum' ||
    entity.name?.startsWith('endpoint-camera-frustum-') ||
    entity.name === 'cinematic-motion-path'
  );

  endpointEntities.forEach((entity) => {
    entity.show = visible;
  });

  viewer.scene.requestRender();
}

/**
 * 同步终点相机的主地图视锥体
 * @param {Object} cameraView
 */
function syncEndpointCameraFrustum(cameraView = {}) {
  if (!viewer) return null;

  const lon = Number(cameraView.lon);
  const lat = Number(cameraView.lat);
  const altitude = Number(cameraView.altitude);

  if (![lon, lat, altitude].every(Number.isFinite)) {
    console.warn('⚠️ 终点相机视锥体同步失败：坐标参数无效', cameraView);
    return null;
  }

  const cameraConfig = {};
  const numericFields = ['heading', 'pitch', 'roll', 'fovH', 'fovV', 'range', 'droneLon', 'droneLat', 'droneAltitude'];

  numericFields.forEach((field) => {
    const value = Number(cameraView[field]);
    if (Number.isFinite(value)) {
      cameraConfig[field] = value;
    }
  });

  const frustum = updateEndpointCameraFrustumModule(viewer, lon, lat, altitude, cameraConfig);
  viewer.scene.requestRender();
  return frustum;
}

/**
 * 清除终点相机主地图视锥体
 */
function clearEndpointCameraFrustum() {
  if (!viewer) return;
  clearEndpointCameraModule(viewer);
  viewer.scene.requestRender();
}

/**
 * 对当前地图画面截图
 */
function takeSnapshot() {
  if (!viewer || !viewer.scene?.canvas) {
    return null;
  }

  const link = document.createElement('a');
  link.download = `drone_snapshot_${Date.now()}.png`;
  link.href = viewer.scene.canvas.toDataURL('image/png');
  link.click();
  return link.href;
}

// 暴露 viewer 给父组件
defineExpose({
  viewer,
  flyTo: (lon, lat, alt, duration = 2) => {
    if (viewer) {
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(lon, lat, alt),
        duration
      });
    }
  },
  getTilesUrl,
  load3DTiles: async (url) => {
    tilesUrl.value = url;
    await loadTiles();
  },
  remove3DTiles: () => {
    if (currentTileset && viewer) {
      viewer.scene.primitives.remove(currentTileset);
      currentTileset = null;
    }
  },
  drawRoute,
  clearRoute,
  drawTakeoffReference,
  clearTakeoffReference,
  drawPlanningMarker,
  clearPlanningMarker,
  clearAllPlanningMarkers,
  updatePreviewLine,
  clearPreviewLine,
  visualizePlannedPath,
  syncCinematicMotionPath,
  clearCinematicMotionPath,
  setEndpointMarkerVisibility,
  syncEndpointCameraFrustum,
  clearEndpointCameraFrustum,
  takeSnapshot,
  // 栅格可视化方法
  visualizeGrid,
  visualizeRiskLayer,
  visualizeSlopeLayer,
  clearGridVisualization,
  clearRiskVisualization,
  clearSlopeVisualization,
  // FPV 视锥体方法
  updateFpvFrustum: (lon, lat, altitude, fpvConfig) => {
    if (!viewer) return null;
    return updateFpvFrustumModule(viewer, lon, lat, altitude, fpvConfig);
  },
  setFpvFrustumVisibility: (visible) => {
    if (viewer) setFpvFrustumVisibilityModule(viewer, visible);
  },
  clearFpvFrustum: () => {
    if (viewer) {
      clearFpvFrustumModule(viewer);
      viewer.scene.requestRender();
    }
  }
});
</script>

<style scoped>
@import "./CesiumViewer.scss";
</style>
