/**
 * Cesium 3D Tiles 加载模块
 * 负责加载和管理 3D Tiles 数据
 */

import * as Cesium from 'cesium';

/**
 * 预设的 3D Tiles 示例
 */
export const presetTiles = [
  {
    name: '景区模型',
    url: './3dtiles/scenic/tileset.json'
  },
  {
    name: '示例Tileset',
    url: 'https://raw.githubusercontent.com/CesiumGS/3d-tiles-samples/main/1.0/TilesetWithRequestVolume/tileset.json'
  }
];

/**
 * 加载 3D Tiles
 * @param {Object} viewer - Cesium viewer 实例
 * @param {string} tilesUrl - 3D Tiles URL
 * @param {Object} options - 配置选项
 * @returns {Promise<Object>} Tileset 实例
 */
export async function loadTiles(viewer, tilesUrl, options = {}) {
  if (!viewer || !tilesUrl) {
    throw new Error('viewer 和 tilesUrl 参数不能为空');
  }

  console.log('📦 开始加载 3D Tiles:', tilesUrl);

  try {
    // 创建 Tileset
    const tileset = await Cesium.Cesium3DTileset.fromUrl(tilesUrl, {
      maximumScreenSpaceError: options.maximumScreenSpaceError || 16,
      maximumMemoryUsage: options.maximumMemoryUsage || 512,
      dynamicScreenSpaceError: true,
      dynamicScreenSpaceErrorDensity: 0.00278,
      dynamicScreenSpaceErrorFactor: 4.0,
      dynamicScreenSpaceErrorHeightFalloff: 0.25,
      skipLevelOfDetail: true,
      baseScreenSpaceError: 1024,
      skipScreenSpaceErrorFactor: 16,
      skipLevels: 1,
      immediatelyLoadDesiredLevelOfDetail: false,
      loadSiblings: false,
      cullWithChildrenBounds: true,
    });

    console.log('✅ Tileset 创建成功');

    // 添加到场景
    viewer.scene.primitives.add(tileset);

    // 设置样式
    tileset.style = new Cesium.Cesium3DTileStyle({
      show: true
    });

    // 飞到tileset位置
    await viewer.zoomTo(tileset, new Cesium.HeadingPitchRange(
      0,
      Cesium.Math.toRadians(-45),
      0
    ));

    console.log('✅ 3D Tiles 加载成功:', tilesUrl);

    // 监听加载完成事件
    tileset.allTilesLoaded.addEventListener(() => {
      console.log('所有瓦片加载完成');
    });

    // 监听加载失败事件
    tileset.tileFailed.addEventListener((error) => {
      console.error('瓦片加载失败:', error);
    });

    return tileset;
  } catch (error) {
    console.error('❌ 加载 3D Tiles 失败:', error);
    throw error;
  }
}

/**
 * 移除 3D Tiles
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Object} tileset - Tileset 实例
 */
export function removeTileset(viewer, tileset) {
  if (!viewer || !tileset) return;

  try {
    viewer.scene.primitives.remove(tileset);
    console.log('🗑️ 3D Tiles 已移除');
  } catch (error) {
    console.error('❌ 移除 3D Tiles 失败:', error);
  }
}

/**
 * 设置 Tileset 样式
 * @param {Object} tileset - Tileset 实例
 * @param {Object} styleOptions - 样式选项
 */
export function setTilesetStyle(tileset, styleOptions) {
  if (!tileset) return;

  try {
    tileset.style = new Cesium.Cesium3DTileStyle(styleOptions);
    console.log('✅ Tileset 样式已更新');
  } catch (error) {
    console.error('❌ 设置 Tileset 样式失败:', error);
  }
}
