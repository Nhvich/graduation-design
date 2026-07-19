/**
 * Cesium 地图控制模块
 * 负责地图的基础控制功能：搜索、图层切换、定位、缩放等
 */

import * as Cesium from 'cesium';

const DEFAULT_ARCGIS_IMAGERY_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
const BING_MAPS_KEY = import.meta.env.VITE_BING_MAPS_KEY?.trim?.() || '';
const TIANDITU_TOKEN = import.meta.env.VITE_TIANDITU_TOKEN?.trim?.() || '';

async function createImageryProvider(type) {
  switch (type) {
    case 'osm':
      return new Cesium.OpenStreetMapImageryProvider({
        url: 'https://tile.openstreetmap.org/'
      });

    case 'arcgis':
      return Cesium.ArcGisMapServerImageryProvider.fromUrl(DEFAULT_ARCGIS_IMAGERY_URL);

    case 'bing':
      if (!BING_MAPS_KEY) {
        throw new Error('未配置 VITE_BING_MAPS_KEY，无法加载 Bing 卫星图。');
      }

      return Cesium.BingMapsImageryProvider.fromUrl('https://dev.virtualearth.net', {
        key: BING_MAPS_KEY,
        mapStyle: Cesium.BingMapsStyle.AERIAL
      });

    case 'tianditu':
      if (!TIANDITU_TOKEN) {
        throw new Error('未配置 VITE_TIANDITU_TOKEN，无法加载天地图底图。');
      }

      return new Cesium.UrlTemplateImageryProvider({
        url: `https://t{s}.tianditu.gov.cn/vec_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=vec&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={TileMatrix}&TILEROW={TileRow}&TILECOL={TileCol}&tk=${TIANDITU_TOKEN}`,
        subdomains: ['0', '1', '2', '3', '4', '5', '6', '7']
      });

    default:
      throw new Error(`未知的图层类型: ${type}`);
  }
}

/**
 * 处理搜索位置
 * @param {Object} viewer - Cesium viewer 实例
 * @param {string} query - 搜索查询（地名或坐标）
 * @returns {Array} 搜索结果数组
 */
export function handleSearchLocation(viewer, query) {
  if (!viewer || !query) {
    return [];
  }

  const results = [];

  try {
    // 尝试解析为坐标格式 "经度, 纬度"
    const coordMatch = query.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);
    
    if (coordMatch) {
      const lon = parseFloat(coordMatch[1]);
      const lat = parseFloat(coordMatch[2]);
      
      results.push({
        name: `坐标: ${lon}, ${lat}`,
        lon,
        lat,
        type: 'coordinates'
      });
    } else {
      // 这里可以集成地理编码服务（如高德地图、百度地图 API）
      // 目前返回示例结果
      results.push({
        name: `搜索: ${query}`,
        lon: 113.8968,
        lat: 34.0809,
        type: 'place'
      });
    }

    console.log('🔍 搜索结果:', results);
    return results;
  } catch (error) {
    console.error('❌ 搜索失败:', error);
    return [];
  }
}

/**
 * 飞到搜索结果
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Object} result - 搜索结果
 */
export function flyToResult(viewer, result) {
  if (!viewer || !result) return;

  try {
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(result.lon, result.lat, 1000),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-45),
        roll: 0
      },
      duration: 2
    });

    console.log('✈️ 飞到位置:', result.name);
  } catch (error) {
    console.error('❌ 飞行失败:', error);
  }
}

/**
 * 切换底图图层
 * @param {Object} viewer - Cesium viewer 实例
 * @param {string} type - 图层类型 ('osm', 'arcgis', 'bing', 'tianditu')
 */
export async function changeImagery(viewer, type) {
  if (!viewer) return;

  try {
    const imageryProvider = await createImageryProvider(type);

    // 先确保新 provider 可用，再替换旧图层，避免切换失败后整张底图被清空
    viewer.imageryLayers.removeAll();
    viewer.imageryLayers.addImageryProvider(imageryProvider);
    console.log('🗺️ 底图已切换为:', type);
  } catch (error) {
    console.error('❌ 切换底图失败:', error);
    throw error;
  }
}

/**
 * 定位到当前位置
 * @param {Object} viewer - Cesium viewer 实例
 */
export function handleLocation(viewer) {
  if (!viewer) return;

  try {
    // 检查浏览器是否支持地理位置API
    if (!navigator.geolocation) {
      console.warn('浏览器不支持地理位置API');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lon = position.coords.longitude;
        const lat = position.coords.latitude;
        
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(lon, lat, 1000),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-45),
            roll: 0
          },
          duration: 2
        });

        console.log('📍 定位成功:', { lon, lat });
      },
      (error) => {
        console.error('❌ 定位失败:', error);
      }
    );
  } catch (error) {
    console.error('❌ 定位失败:', error);
  }
}

/**
 * 放大地图
 * @param {Object} viewer - Cesium viewer 实例
 */
export function handleZoomIn(viewer) {
  if (!viewer) return;

  try {
    viewer.camera.zoomIn(viewer.camera.positionCartographic.height * 0.5);
    console.log('🔍 放大');
  } catch (error) {
    console.error('❌ 放大失败:', error);
  }
}

/**
 * 缩小地图
 * @param {Object} viewer - Cesium viewer 实例
 */
export function handleZoomOut(viewer) {
  if (!viewer) return;

  try {
    viewer.camera.zoomOut(viewer.camera.positionCartographic.height * 0.5);
    console.log('🔍 缩小');
  } catch (error) {
    console.error('❌ 缩小失败:', error);
  }
}

/**
 * 切换 2D/3D 模式
 * @param {Object} viewer - Cesium viewer 实例
 * @returns {string} 当前模式 ('2D' 或 '3D')
 */
export function handleToggleMode(viewer) {
  if (!viewer) return '3D';

  try {
    const currentMode = viewer.scene.mode;
    
    if (currentMode === Cesium.SceneMode.SCENE3D) {
      viewer.scene.morphTo2D(1.0);
      console.log('📐 切换到 2D 模式');
      return '2D';
    } else {
      viewer.scene.morphTo3D(1.0);
      console.log('🌐 切换到 3D 模式');
      return '3D';
    }
  } catch (error) {
    console.error('❌ 切换模式失败:', error);
    return '3D';
  }
}
