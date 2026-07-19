<template>
  <div class="route-export">
    <!-- 任务信息 -->
    <div class="section">
      <h3 class="section-title">任务信息</h3>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="任务名称">
          {{ task.taskName }}
        </el-descriptions-item>
        <el-descriptions-item label="任务状态">
          <el-tag :type="getStatusType(task.status)">
            {{ getStatusText(task.status) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">
          {{ formatDate(task.createdAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="执行模式">
          <el-tag :type="task.executionMode === 'stepwise' ? 'success' : 'info'">
            {{ task.executionMode === 'stepwise' ? '分步执行' : '自动执行' }}
          </el-tag>
        </el-descriptions-item>
      </el-descriptions>
    </div>

    <!-- 导出选项 -->
    <div class="section">
      <h3 class="section-title">导出选项</h3>
      <el-form :model="exportForm" label-width="150px">
        <el-form-item label="全局航线飞行速度">
          <el-input-number
            v-model="exportForm.flightSpeed"
            :min="1"
            :max="20"
            :step="0.5"
            placeholder="请输入飞行速度"
            style="width: 200px"
          />
          <span style="margin-left: 10px; color: #666;">m/s</span>
        </el-form-item>

        <el-form-item label="导出格式">
          <el-checkbox-group v-model="exportForm.formats">
            <el-checkbox label="kmz">KMZ（Google Earth）</el-checkbox>
            <el-checkbox label="wpml">WPML（大疆航线）</el-checkbox>
            <el-checkbox label="template-kml">Template.kml（大疆航点飞行）</el-checkbox>
            
          </el-checkbox-group>
        </el-form-item>

        <el-form-item label="任务配置">
          <el-button @click="showConfigDialog = true" type="primary" size="small">
            查看任务配置
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 航点统计 -->
    <div class="section" v-if="exportLayers.length > 0">
      <h3 class="section-title">航点统计</h3>
      <el-row :gutter="20">
        <el-col :span="8" v-for="layer in exportLayers" :key="layer.id">
          <el-card class="stats-card" shadow="hover">
            <template #header>
              <span>{{ layer.name }}</span>
              <el-tag :type="layer.type === 'waypoint' ? 'success' : 'info'" size="small">
                {{ layer.type === 'waypoint' ? '航点' : '其他' }}
              </el-tag>
            </template>
            <div class="stats-content">
              <div class="stat-item">
                <span class="label">航点数量:</span>
                <span class="value">{{ getWaypointCount(layer) }}</span>
              </div>
              <div class="stat-item" v-if="layer.type === 'waypoint'">
                <span class="label">高度范围:</span>
                <span class="value">{{ getElevationRange(layer) }}</span>
              </div>
              <div class="stat-item" v-if="layer.type === 'waypoint'">
                <span class="label">GSD范围:</span>
                <span class="value">{{ getGSDRange(layer) }}</span>
              </div>
            </div>
          </el-card>
        </el-col>
      </el-row>
    </div>

    <!-- 起飞点信息 -->
    <div class="section" v-if="task.startLat && task.startLon">
      <h3 class="section-title">起飞点信息</h3>
      <el-descriptions :column="3" border>
        <el-descriptions-item label="经度">
          {{ task.startLon?.toFixed(6) || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="纬度">
          {{ task.startLat?.toFixed(6) || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="高程(m)">
          {{ task.startAlt?.toFixed(2) || '-' }}
        </el-descriptions-item>
      </el-descriptions>
    </div>

    <!-- 操作按钮 -->
    <div class="section actions">
      <el-button
        type="primary"
        :loading="exporting"
        @click="handleExport"
        size="large"
        :disabled="exportLayers.length === 0 || exportForm.formats.length === 0"
      >
        <el-icon><Download /></el-icon>
        生成并下载文件
      </el-button>

      <el-button
        @click="loadExportLayers"
        :loading="loading"
        size="large"
      >
        <el-icon><Refresh /></el-icon>
        刷新数据
      </el-button>
    </div>

    <!-- 任务配置对话框 -->
    <el-dialog
      v-model="showConfigDialog"
      title="任务配置"
      width="800px"
    >
      <el-descriptions :column="2" border>
        <el-descriptions-item label="相对航高">
          {{ task.flightParams?.relativeAltitude || '-' }} m
        </el-descriptions-item>
        <el-descriptions-item label="前向重叠率">
          {{ (task.flightParams?.overlapFront || 0) * 100 }}%
        </el-descriptions-item>
        <el-descriptions-item label="侧向重叠率">
          {{ (task.flightParams?.overlapSide || 0) * 100 }}%
        </el-descriptions-item>
        <el-descriptions-item label="安全距离">
          {{ task.flightParams?.baseSafetyDistance || '-' }} m
        </el-descriptions-item>
        <el-descriptions-item label="最大速度">
          {{ task.droneParams?.maxSpeed || '-' }} m/s
        </el-descriptions-item>
        <el-descriptions-item label="最大爬升率">
          {{ task.droneParams?.maxClimbRate || '-' }} m/s
        </el-descriptions-item>
        <el-descriptions-item label="续航时间">
          {{ task.droneParams?.enduranceTime || '-' }} min
        </el-descriptions-item>
        <el-descriptions-item label="目标GSD">
          {{ task.targetGsd || '-' }} cm/px
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { ElMessage } from 'element-plus';
import { Download, Refresh } from '@element-plus/icons-vue';
import { exportTaskToWpml, exportTaskToTemplateKml, exportTaskToKmz, getTaskExportLayers } from '@/api/dronePathCompute';

const props = defineProps({
  task: {
    type: Object,
    required: true,
  },
});

const exportForm = ref({
  flightSpeed: 7.0, // 默认飞行速度 m/s
  formats: ['kmz'], // 默认导出KMZ
});

const exporting = ref(false);
const loading = ref(false);
const exportLayers = ref([]);
const showConfigDialog = ref(false);

// 加载导出图层（后端会自动检查并复制数据）
const loadExportLayers = async () => {
  if (!props.task.id) return;

  loading.value = true;
  try {
    console.log('[导出图层] 开始加载导出图层，后端会自动检查并复制数据');
    const response = await getTaskExportLayers(props.task.id);
    if (response.success) {
      exportLayers.value = response.data || [];
      console.log('[导出图层] 加载成功:', exportLayers.value);
      console.log('[导出图层] 航点数量:', exportLayers.value.length);
    }
  } catch (error) {
    console.error('加载导出图层失败:', error);
    ElMessage.error(`加载导出图层失败: ${error.message || '未知错误'}`);
  } finally {
    loading.value = false;
  }
};

// 导出文件
const handleExport = async () => {
  if (exportForm.value.formats.length === 0) {
    ElMessage.warning('请选择至少一种导出格式');
    return;
  }

  exporting.value = true;

  try {
    //依次导出选中的格式
    for (const format of exportForm.value.formats) {
      if (format === 'wpml') {
        await exportWpml();
      } else if (format === 'template-kml') {
        await exportTemplateKml();
      } else if (format === 'kmz') {
        await exportKmz();
      }
    }
    ElMessage.success('导出成功');
  } catch (error) {
    console.error('导出失败:', error);
    ElMessage.error(`导出失败: ${error.message || '未知错误'}`);
  } finally {
    exporting.value = false;
  }
};

// 导出WPML
const exportWpml = async () => {
  try {
    const blob = await exportTaskToWpml(props.task.id, exportForm.value.flightSpeed);
    downloadBlob(blob, `${props.task.taskName}_waylines.wpml`);
    console.log('[导出] WPML文件已下载，飞行速度:', exportForm.value.flightSpeed);
  } catch (error) {
    console.error('导出WPML失败:', error);
    throw error;
  }
};

// 导出Template.kml
const exportTemplateKml = async () => {
  try {
    const blob = await exportTaskToTemplateKml(props.task.id, exportForm.value.flightSpeed);
    downloadBlob(blob, `${props.task.taskName}_template.kml`);
    console.log('[导出] Template.kml文件已下载，飞行速度:', exportForm.value.flightSpeed);
  } catch (error) {
    console.error('导出Template.kml失败:', error);
    throw error;
  }
};

// 导出KMZ
const exportKmz = async () => {
  try {
    const blob = await exportTaskToKmz(props.task.id, exportForm.value.flightSpeed);
    downloadBlob(blob, `${props.task.taskName}.kmz`);
    console.log('[导出] KMZ文件已下载，飞行速度:', exportForm.value.flightSpeed);
  } catch (error) {
    console.error('导出KMZ失败:', error);
    throw error;
  }
};

// 下载Blob
const downloadBlob = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

// 获取航点数量
const getWaypointCount = (layer) => {
  if (!layer.geojson || !layer.geojson.features) return 0;
  return layer.geojson.features.length;
};

// 获取高度范围
const getElevationRange = (layer) => {
  if (!layer.geojson || !layer.geojson.features) return '-';

  const altitudes = layer.geojson.features
    .map(f => f.properties?.altitude)
    .filter(alt => alt !== undefined && alt !== null);

  if (altitudes.length === 0) return '-';

  const min = Math.min(...altitudes);
  const max = Math.max(...altitudes);
  return `${min.toFixed(1)} - ${max.toFixed(1)} m`;
};

// 获取GSD范围
const getGSDRange = (layer) => {
  if (!layer.geojson || !layer.geojson.features) return '-';

  const gsds = layer.geojson.features
    .map(f => f.properties?.gsd)
    .filter(gsd => gsd !== undefined && gsd !== null);

  if (gsds.length === 0) return '-';

  const min = Math.min(...gsds);
  const max = Math.max(...gsds);
  return `${min.toFixed(4)} - ${max.toFixed(4)} cm/px`;
};

// 工具函数
const getStatusType = (status) => {
  const map = {
    pending: 'info',
    processing: 'warning',
    completed: 'success',
    failed: 'danger',
  };
  return map[status] || 'info';
};

const getStatusText = (status) => {
  const map = {
    pending: '等待中',
    processing: '计算中',
    completed: '已完成',
    failed: '失败',
  };
  return map[status] || status;
};

const formatDate = (date) => {
  if (!date) return '-';
  return new Date(date).toLocaleString('zh-CN');
};

// 生命周期
onMounted(() => {
  loadExportLayers();
});
</script>

<style scoped lang="scss">
.route-export {
  padding: 20px;

  .section {
    margin-bottom: 24px;
    
    .section-title {
      font-size: 18px;
      font-weight: 600;
      color: #1a1a1a;
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 2px solid #e8e8e8;
    }
  }

  .stats-card {
    margin-bottom: 16px;
    
    .stats-content {
      .stat-item {
        display: flex;
        justify-content: space-between;
        padding: 8px 0;
        border-bottom: 1px solid #f0f0f0;
        
        &:last-child {
          border-bottom: none;
        }
        
        .label {
          color: #666;
          font-size: 14px;
        }
        
        .value {
          color: #1a1a1a;
          font-weight: 600;
          font-size: 16px;
        }
      }
    }
  }

  .actions {
    display: flex;
    gap: 16px;
    justify-content: center;
    padding: 32px 0;
    border-top: 1px solid #e8e8e8;
    
    .el-button {
      min-width: 180px;
    }
  }
}
</style>