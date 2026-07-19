/**
 * Cesium 栅格可视化模块
 * 负责栅格模型、风险图层、坡度图层的可视化
 */

import * as Cesium from 'cesium';
import { visualizeGridModel } from '@/components/flightPathAnalyse/gridModeling.js';
import { visualizeSemanticRiskLayer, clearSemanticRiskVisualization } from '@/components/flightPathAnalyse/semanticRiskModel.js';

/**
 * 坡度风险颜色映射
 */
export const SLOPE_COLORS = Object.freeze({
  safe: Cesium.Color.fromCssColorString('#44c4a1'),      // < 15° 绿色
  moderate: Cesium.Color.fromCssColorString('#f4c95d'), // 15-30° 黄色
  dangerous: Cesium.Color.fromCssColorString('#ff8c42'), // 30-45° 橙色
  extreme: Cesium.Color.fromCssColorString('#ff4d6d'),   // > 45° 红色
});

/**
 * 获取坡度对应的颜色
 * @param {number} degrees - 坡度角度
 * @returns {Object} Cesium颜色对象
 */
export function getSlopeColor(degrees) {
  if (!Number.isFinite(degrees)) return null;
  if (degrees < 15) return SLOPE_COLORS.safe;
  if (degrees < 30) return SLOPE_COLORS.moderate;
  if (degrees < 45) return SLOPE_COLORS.dangerous;
  return SLOPE_COLORS.extreme;
}

/**
 * 可视化栅格模型
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Object} gridModel - 栅格模型数据
 */
export function visualizeGrid(viewer, gridModel) {
  if (!viewer || !gridModel) {
    console.warn('无法可视化栅格：viewer或gridModel未就绪');
    return;
  }

  try {
    console.log('📊 开始可视化栅格模型...');
    
    // 清除之前的可视化
    clearGridVisualization(viewer);
    
    // 调用gridModeling.js中的可视化函数
    visualizeGridModel({
      viewer,
      gridModel,
      maxVisualizationPoints: Number.POSITIVE_INFINITY
    });
    
    console.log('✅ 栅格模型可视化完成');
  } catch (error) {
    console.error('❌ 栅格模型可视化失败:', error);
  }
}

/**
 * 清除栅格可视化
 * @param {Object} viewer - Cesium viewer 实例
 */
export function clearGridVisualization(viewer) {
  if (!viewer) return;
  
  const visualization = viewer.__tilesetGridVisualization;
  if (!visualization) return;
  
  if (visualization.passablePoints) {
    viewer.scene.primitives.remove(visualization.passablePoints);
  }
  if (visualization.obstaclePoints) {
    viewer.scene.primitives.remove(visualization.obstaclePoints);
  }
  
  viewer.__tilesetGridVisualization = null;
  console.log('🗑️ 栅格可视化已清除');
}

/**
 * 可视化风险图层
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Object} gridModel - 栅格模型数据
 */
export function visualizeRiskLayer(viewer, gridModel) {
  if (!viewer || !gridModel) {
    console.warn('无法可视化风险图层：viewer或gridModel未就绪');
    return;
  }

  try {
    console.log('🎨 开始可视化语义风险图层...', {
      hasRiskLevelMap: !!gridModel.riskLevelMap,
      hasSemanticRiskMap: !!gridModel.semanticRiskMap,
      hasRiskMap: !!gridModel.riskMap,
      gridCols: gridModel.gridCols,
      gridRows: gridModel.gridRows,
    });
    
    // 检查是否有风险数据
    const hasRiskData = gridModel.riskLevelMap || gridModel.semanticRiskMap || gridModel.riskMap;
    if (!hasRiskData) {
      console.warn('⚠️ 栅格模型中没有风险数据，跳过风险图层可视化');
      return;
    }
    
    // 清除之前的风险可视化
    clearRiskVisualization(viewer);
    
    // 调用semanticRiskModel.js中的可视化函数
    visualizeSemanticRiskLayer({
      viewer,
      gridModel,
      maxVisualizationPoints: 50000
    });
    
    console.log('✅ 风险图层可视化完成');
  } catch (error) {
    console.error('❌ 风险图层可视化失败:', error);
  }
}

/**
 * 清除风险可视化
 * @param {Object} viewer - Cesium viewer 实例
 */
export function clearRiskVisualization(viewer) {
  if (!viewer) return;
  
  clearSemanticRiskVisualization(viewer);
  console.log('🗑️ 风险可视化已清除');
}

/**
 * 可视化坡度图层
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Object} gridModel - 栅格模型数据
 */
export function visualizeSlopeLayer(viewer, gridModel) {
  if (!viewer || !gridModel?.grid) {
    console.warn('无法可视化坡度图层：缺少必要数据');
    return;
  }

  try {
    console.log('⛰️ 开始可视化坡度图层...');
    
    // 清除之前的可视化
    clearSlopeVisualization(viewer);
    
    // 创建点集合
    const pointCollection = new Cesium.PointPrimitiveCollection();
    viewer.scene.primitives.add(pointCollection);
    
    // 获取所有有效的栅格单元
    const flatCells = gridModel.grid.flatMap(column => 
      Array.isArray(column) ? column : []
    );
    const visibleCells = flatCells.filter(cell => cell?.insideModelRange !== false);
    
    // 采样控制
    const maxPoints = 50000;
    const stride = Math.max(1, Math.ceil(visibleCells.length / maxPoints));
    const pointSize = gridModel.resolutionMeters <= 1 ? 6 : 5;
    
    // 遍历添加坡度点
    let count = 0;
    for (let index = 0; index < visibleCells.length; index += stride) {
      const cell = visibleCells[index];
      const slope = cell?.slopeDegrees;
      const color = getSlopeColor(slope);
      
      if (!color) continue;
      
      const baseHeight = Math.max(cell?.groundHeight ?? 0, cell?.modelHeight ?? 0) + 1.5;
      
      pointCollection.add({
        position: Cesium.Cartesian3.fromDegrees(cell.lon, cell.lat, baseHeight),
        color: color.withAlpha(0.75),
        pixelSize: pointSize,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      });
      count++;
    }
    
    // 保存可视化引用
    viewer.__slopeVisualization = {
      pointCollection,
      stride,
    };
    
    viewer.scene.requestRender();
    console.log(`✅ 坡度图层可视化完成，显示 ${count} 个点`);
  } catch (error) {
    console.error('❌ 坡度图层可视化失败:', error);
  }
}

/**
 * 清除坡度可视化
 * @param {Object} viewer - Cesium viewer 实例
 */
export function clearSlopeVisualization(viewer) {
  if (!viewer) return;
  
  const visualization = viewer.__slopeVisualization;
  if (!visualization) return;
  
  if (visualization.pointCollection) {
    viewer.scene.primitives.remove(visualization.pointCollection);
  }
  
  viewer.__slopeVisualization = null;
  console.log('🗑️ 坡度可视化已清除');
}
