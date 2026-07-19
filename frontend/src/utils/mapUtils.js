/**
 * Cesium 地图工具函数
 */
import * as Cesium from 'cesium';
// CSS 由 vite-plugin-cesium 自动处理

const DEFAULT_ARCGIS_IMAGERY_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';

// 设置 Cesium Ion 默认访问令牌（可选，使用离线地图时不需要）
// Cesium.Ion.defaultAccessToken = 'your-token-here';

/**
 * 初始化 Cesium Viewer
 * @param {HTMLElement} container - 地图容器元素
 * @param {Object} options - 配置选项
 * @returns {Cesium.Viewer}
 */
export function initCesiumViewer(container, options = {}) {
  const defaultOptions = {
    animation: false,           // 不显示动画控件
    timeline: false,            // 不显示时间线
    fullscreenButton: false,    // 不显示全屏按钮
    vrButton: false,           // 不显示VR按钮
    geocoder: false,           // 不显示地理编码搜索
    homeButton: false,         // 不显示主页按钮
    infoBox: false,            // 不显示信息框
    sceneModePicker: false,    // 不显示场景模式选择器
    selectionIndicator: false, // 不显示选择指示器
    navigationHelpButton: false, // 不显示导航帮助按钮
    baseLayerPicker: false,    // 不显示底图选择器
    scene3DOnly: true,         // 仅3D模式
    shouldAnimate: true,       // 启用动画
  };

  const viewer = new Cesium.Viewer(container, {
    ...defaultOptions,
    ...options
  });

  // 配置场景
  configureScene(viewer);

  // 设置默认视角（中国区域）
  viewer.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(116.4, 39.9, 15000000),
    orientation: {
      heading: Cesium.Math.toRadians(0),
      pitch: Cesium.Math.toRadians(-90),
      roll: 0
    }
  });

  return viewer;
}

/**
 * 配置场景
 * @param {Cesium.Viewer} viewer
 */
function configureScene(viewer) {
  const scene = viewer.scene;

  // 启用深度测试
  scene.globe.depthTestAgainstTerrain = false;

  // 设置光照
  scene.globe.enableLighting = false;

  // 设置大气效果
  scene.skyAtmosphere.show = true;

  // 隐藏 Cesium logo
  viewer.cesiumWidget.creditContainer.style.display = 'none';

  // 默认使用影像底图，和主地图组件保持一致
  viewer.imageryLayers.removeAll();
  Cesium.ArcGisMapServerImageryProvider.fromUrl(DEFAULT_ARCGIS_IMAGERY_URL)
    .then((provider) => {
      viewer.imageryLayers.addImageryProvider(provider);
    })
    .catch((error) => {
      console.warn('加载 ArcGIS 影像底图失败，使用默认底图:', error);
    });
}

/**
 * 获取鼠标位置对应的地理坐标
 * @param {Cesium.Viewer} viewer
 * @param {Cesium.Cartesian2} windowPosition - 屏幕坐标
 * @returns {Object|null} { lon, lat, alt } 或 null
 */
export function getMousePosition(viewer, windowPosition) {
  const ray = viewer.camera.getPickRay(windowPosition);
  const cartesian = viewer.scene.globe.pick(ray, viewer.scene);

  if (cartesian) {
    const cartographic = Cesium.Cartographic.fromCartesian(cartesian);
    return {
      lon: Cesium.Math.toDegrees(cartographic.longitude),
      lat: Cesium.Math.toDegrees(cartographic.latitude),
      alt: cartographic.height
    };
  }
  return null;
}

/**
 * 飞行到指定位置
 * @param {Cesium.Viewer} viewer
 * @param {number} lon - 经度
 * @param {number} lat - 纬度
 * @param {number} alt - 高度（米）
 * @param {Object} options - 飞行选项
 */
export function flyTo(viewer, lon, lat, alt, options = {}) {
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(lon, lat, alt),
    duration: options.duration || 2,
    ...options
  });
}

/**
 * 放大地图
 * @param {Cesium.Viewer} viewer
 */
export function zoomIn(viewer) {
  viewer.camera.zoomIn(viewer.camera.positionCartographic.height * 0.5);
}

/**
 * 缩小地图
 * @param {Cesium.Viewer} viewer
 */
export function zoomOut(viewer) {
  viewer.camera.zoomOut(viewer.camera.positionCartographic.height * 0.5);
}

/**
 * 切换场景模式（2D/3D）
 * @param {Cesium.Viewer} viewer
 * @param {string} mode - '2D' 或 '3D'
 */
export function toggleSceneMode(viewer, mode) {
  if (mode === '2D') {
    viewer.scene.morphTo2D(1);
  } else {
    viewer.scene.morphTo3D(1);
  }
}

/**
 * 添加点击标记
 * @param {Cesium.Viewer} viewer
 * @param {number} lon - 经度
 * @param {number} lat - 纬度
 * @param {string} title - 标题
 * @returns {Cesium.Entity}
 */
export function addMarker(viewer, lon, lat, title = '') {
  return viewer.entities.add({
    position: Cesium.Cartesian3.fromDegrees(lon, lat),
    point: {
      pixelSize: 10,
      color: Cesium.Color.fromCssColorString('#3b82f6'),
      outlineColor: Cesium.Color.WHITE,
      outlineWidth: 2,
      heightReference: Cesium.HeightReference.CLAMP_TO_GROUND
    },
    label: {
      text: title,
      font: '14px sans-serif',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 2,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -15),
      heightReference: Cesium.HeightReference.CLAMP_TO_GROUND
    }
  });
}

/**
 * 绘制航线
 * @param {Cesium.Viewer} viewer
 * @param {Array} waypoints - 航点数组 [{lon, lat, alt}, ...]
 * @param {Object} options - 样式选项
 * @returns {Cesium.Entity}
 */
export function drawRoute(viewer, waypoints, options = {}) {
  if (!waypoints || waypoints.length < 2) return null;

  const positions = waypoints.map(wp => 
    Cesium.Cartesian3.fromDegrees(wp.lon, wp.lat, wp.alt || 0)
  );

  return viewer.entities.add({
    polyline: {
      positions: positions,
      width: options.width || 3,
      material: options.color || Cesium.Color.fromCssColorString('#3b82f6'),
      clampToGround: options.clampToGround !== false
    }
  });
}

/**
 * 清除所有实体
 * @param {Cesium.Viewer} viewer
 */
export function clearAllEntities(viewer) {
  viewer.entities.removeAll();
}

/**
 * 销毁 Viewer
 * @param {Cesium.Viewer} viewer
 */
export function destroyViewer(viewer) {
  if (viewer && !viewer.isDestroyed()) {
    viewer.destroy();
  }
}

// 导出 Cesium 对象供其他模块使用
export { Cesium };
