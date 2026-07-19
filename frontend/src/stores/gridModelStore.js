/**
 * 栅格模型状态管理
 */
import { defineStore } from 'pinia';
import { gridModelsApi } from '@/utils/api';
import { gridModelFromGeoJson, gridModelToGeoJson } from '@/components/flightPathAnalyse/gridModeling.js';
import { applySemanticRiskToGridModel } from '@/components/flightPathAnalyse/semanticRiskModel.js';
import { annotateGridModelWithSlope } from '@/components/flightPathAnalyse/slopeRaster.js';

export const useGridModelStore = defineStore('gridModel', {
  state: () => ({
    // 当前栅格模型数据
    gridModel: null,
    gridModelKey: 'scenic-grid-default',
    
    // 建模状态
    isBuilding: false,
    buildProgress: {
      percent: 0,
      stage: '等待模型加载',
      meta: '系统会在三维模型就绪后自动执行二维栅格建模。',
      type: 'info'
    },
    
    // 可视化状态
    isGridLayerVisible: false,
    isRiskLayerVisible: false,
    isSlopeLayerVisible: false,
    
    // 加载状态
    isLoading: false,
    error: null,
    
    // 元数据
    savedAt: null,
  }),

  getters: {
    // 是否有栅格模型数据
    hasGridModel: (state) => !!state.gridModel,
    
    // 是否有风险地图
    hasRiskMap: (state) => !!state.gridModel?.riskLevelMap,
    
    // 是否有坡度数据
    hasSlopeData: (state) => !!state.gridModel?.slopeMap,
    
    // 栅格统计信息
    gridStats: (state) => {
      if (!state.gridModel) return null;
      
      return {
        cols: state.gridModel.gridCols || 0,
        rows: state.gridModel.gridRows || 0,
        cellSize: state.gridModel.cellSize || 0,
        bounds: state.gridModel.bounds || null,
        cellCount: (state.gridModel.gridCols || 0) * (state.gridModel.gridRows || 0)
      };
    }
  },

  actions: {
    /**
     * 从数据库加载栅格模型
     */
    async loadGridModel(key = this.gridModelKey) {
      this.isLoading = true;
      this.error = null;
      
      try {
        console.log('📥 从数据库加载栅格模型:', key);
        
        const response = await gridModelsApi.get(key);
        
        if (!response || !response.geoJson) {
          console.log('⚠️ 数据库中没有栅格模型数据');
          return null;
        }
        
        // 将GeoJSON转换为栅格模型对象
        const gridModel = gridModelFromGeoJson(response.geoJson);
        
        this.gridModel = gridModel;
        this.savedAt = response.savedAt;
        this.gridModelKey = key;
        
        console.log('✅ 栅格模型加载成功:', {
          key,
          savedAt: response.savedAt,
          cells: gridModel.gridCols * gridModel.gridRows,
          hasRiskData: !!gridModel.riskLevelMap,
          hasSlopeData: !!gridModel.slopeMap
        });
        
        // 检查是否需要重新计算风险数据
        let needsRiskAnalysis = false;
        let needsSlopeData = false;
        
        if (!gridModel.riskLevelMap && gridModel.grid) {
          console.log('⚠️ 栅格模型缺少风险数据，需要重新计算');
          needsRiskAnalysis = true;
        }
        
        if (!gridModel.slopeMap && gridModel.grid) {
          console.log('⚠️ 栅格模型缺少坡度数据，需要加载');
          needsSlopeData = true;
        }
        
        // 应用语义风险分析（如果需要）
        if (needsRiskAnalysis || needsSlopeData) {
          console.log('🔄 开始数据补充处理...');
          try {
            // 加载坡度数据（如果需要）
            if (needsSlopeData) {
              console.log('📐 加载坡度数据...');
              await annotateGridModelWithSlope(gridModel);
              console.log('✅ 坡度数据加载完成:', {
                slopeSampleCount: gridModel.slopeSampleCount
              });
            }
            
            // 应用语义风险分析（如果需要）
            if (needsRiskAnalysis) {
              console.log('🔍 开始应用语义风险分析...');
              const semanticResult = applySemanticRiskToGridModel(gridModel);
              
              console.log('✅ 语义风险分析完成:', {
                landTypeStats: semanticResult.summary,
                terrainReliable: semanticResult.terrainReliable
              });
            }
            
            // 自动保存更新后的栅格模型到数据库
            console.log('💾 自动保存更新后的栅格模型到数据库...');
            try {
              await this.saveGridModel(key);
              console.log('✅ 栅格模型已自动保存到数据库');
            } catch (saveError) {
              console.error('⚠️ 自动保存栅格模型失败:', saveError);
              // 不抛出错误，继续返回栅格模型
            }
            
          } catch (error) {
            console.error('⚠️ 数据补充处理失败:', error);
            // 不抛出错误，继续返回栅格模型
          }
        } else {
          console.log('✅ 栅格模型数据完整，无需重新计算风险数据');
        }
        
        return gridModel;
      } catch (error) {
        console.error('❌ 加载栅格模型失败:', error);
        this.error = error.message;
        throw error;
      } finally {
        this.isLoading = false;
      }
    },


    /**
     * 保存栅格模型到数据库
     */
    async saveGridModel(key = this.gridModelKey) {
      if (!this.gridModel) {
        console.warn('⚠️ 没有栅格模型可保存');
        return null;
      }
      
      this.isLoading = true;
      this.error = null;
      
      try {
        console.log('💾 保存栅格模型到数据库:', key);
        
        // 将栅格模型转换为GeoJSON
        const geoJson = gridModelToGeoJson(this.gridModel);
        
        const response = await gridModelsApi.save(key, geoJson);
        
        this.savedAt = response.savedAt;
        
        console.log('✅ 栅格模型保存成功:', response);
        
        return response;
      } catch (error) {
        console.error('❌ 保存栅格模型失败:', error);
        this.error = error.message;
        throw error;
      } finally {
        this.isLoading = false;
      }
    },

    /**
     * 设置栅格模型（来自建模过程）
     */
    async setGridModel(gridModel, autoSave = true) {
      this.gridModel = gridModel;
      console.log('📊 栅格模型已设置:', {
        cols: gridModel.gridCols,
        rows: gridModel.gridRows,
        cells: gridModel.gridCols * gridModel.gridRows
      });
      
      // 自动保存到数据库（默认启用）
      if (autoSave && this.gridModelKey) {
        try {
          console.log('💾 自动保存新建的栅格模型到数据库...');
          await this.saveGridModel(this.gridModelKey);
          console.log('✅ 新建栅格模型已自动保存到数据库');
        } catch (error) {
          console.error('⚠️ 自动保存新建栅格模型失败:', error);
          // 不抛出错误，继续使用栅格模型
        }
      }
    },

    /**
     * 更新建模进度
     */
    updateBuildProgress(progress) {
      this.buildProgress = {
        percent: progress.percent || 0,
        stage: progress.stage || '',
        meta: progress.meta || '',
        type: progress.type || 'info'
      };
    },

    /**
     * 设置建模状态
     */
    setBuildingStatus(isBuilding) {
      this.isBuilding = isBuilding;
    },

    /**
     * 切换图层可见性
     */
    toggleGridLayer(visible) {
      this.isGridLayerVisible = visible;
    },

    toggleRiskLayer(visible) {
      this.isRiskLayerVisible = visible;
    },

    toggleSlopeLayer(visible) {
      this.isSlopeLayerVisible = visible;
    },

    /**
     * 清除栅格模型
     */
    clearGridModel() {
      this.gridModel = null;
      this.savedAt = null;
      this.isGridLayerVisible = false;
      this.isRiskLayerVisible = false;
      this.isSlopeLayerVisible = false;
      this.buildProgress = {
        percent: 0,
        stage: '等待模型加载',
        meta: '系统会在三维模型就绪后自动执行二维栅格建模。',
        type: 'info'
      };
    },

    /**
     * 从数据库删除栅格模型
     */
    async deleteGridModel(key = this.gridModelKey) {
      try {
        await gridModelsApi.delete(key);
        this.clearGridModel();
        console.log('✅ 栅格模型已删除:', key);
      } catch (error) {
        console.error('❌ 删除栅格模型失败:', error);
        throw error;
      }
    }
  }
});
