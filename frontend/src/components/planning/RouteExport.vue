<template>
  <div class="route-export-overlay" @click.self="$emit('close')">
    <div class="route-export-panel">
      <!-- 标题栏 -->
      <div class="panel-header">
        <h3>
          <i class="fa-solid fa-file-export"></i>
          航线导出
        </h3>
        <button class="close-btn" @click="$emit('close')">
          <i class="fa-solid fa-times"></i>
        </button>
      </div>

      <!-- 任务信息 -->
      <div v-if="task" class="task-info">
        <div class="info-row">
          <span class="label">任务名称</span>
          <span class="value">{{ task.taskName || '未命名任务' }}</span>
        </div>
        <div class="info-row">
          <span class="label">状态</span>
          <span :class="['status-badge', task.status || 'pending']">{{ statusText }}</span>
        </div>
        <div class="info-row" v-if="task.startLon && task.startLat">
          <span class="label">起飞点</span>
          <span class="value monospace">
            {{ task.startLon.toFixed(6) }}, {{ task.startLat.toFixed(6) }}
            ({{ (task.startAlt || 0).toFixed(0) }}m)
          </span>
        </div>
        <div class="info-row" v-if="task.cameraMotion">
          <span class="label">运镜模式</span>
          <span class="value">{{ task.cameraMotion }}</span>
        </div>
      </div>

      <!-- 导出格式选择 -->
      <div class="export-section">
        <h4>选择导出格式</h4>
        <p class="section-desc">支持大疆司空 / DJI Pilot 和 Google Earth 导入</p>

        <div class="format-options">
          <label class="format-option">
            <input type="radio" name="format" value="kmz" v-model="selectedFormat" />
            <div class="option-content">
              <div class="option-header">
                <i class="fa-solid fa-file-zipper"></i>
                <strong>KMZ 完整包</strong>
                <span class="badge recommended">推荐</span>
              </div>
              <p class="option-desc">包含 WPML + KML，可导入大疆司空、DJI Pilot 或 Google Earth Pro。包含航点和航线信息。</p>
              <ul class="feature-list">
                <li><i class="fa-solid fa-check"></i> waylines.wpml（大疆航线文件）</li>
                <li><i class="fa-solid fa-check"></i> template.kml（航点 KML）</li>
                <li><i class="fa-solid fa-check"></i> 支持大疆全系列无人机</li>
              </ul>
            </div>
          </label>

          <label class="format-option">
            <input type="radio" name="format" value="wpml" v-model="selectedFormat" />
            <div class="option-content">
              <div class="option-header">
                <i class="fa-solid fa-code"></i>
                <strong>WPML 航线</strong>
              </div>
              <p class="option-desc">仅导出大疆 Waypoint Mission Language XML 文件，适合导入大疆司空 / DJI Pilot。</p>
            </div>
          </label>

          <label class="format-option">
            <input type="radio" name="format" value="kml" v-model="selectedFormat" />
            <div class="option-content">
              <div class="option-header">
                <i class="fa-solid fa-map-location-dot"></i>
                <strong>KML/KMZ 航点</strong>
              </div>
              <p class="option-desc">导出为 Template.kml 格式，可在 Google Earth、QGIS 等软件中查看航线和航点。</p>
            </div>
          </label>
        </div>
      </div>

      <!-- 飞行速度设置 -->
      <div class="export-section">
        <h4>飞行参数</h4>
        <div class="param-row">
          <label>飞行速度</label>
          <div class="speed-input-group">
            <input type="number" min="1" max="20" step="0.5"
                   v-model.number="flightSpeed"
                   class="speed-input" />
            <span class="unit">m/s</span>
          </div>
          <span class="hint">推荐: 5-10 m/s</span>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="panel-footer">
        <button class="btn-secondary" @click="$emit('close')">
          取消
        </button>
        <button class="btn-primary" @click="handleExport" :disabled="exporting">
          <i v-if="!exporting" class="fa-solid fa-download"></i>
          <i v-else class="fa-solid fa-circle-notch fa-spin"></i>
          {{ exporting ? '生成中...' : '生成并下载' }}
        </button>
      </div>

      <!-- 错误提示 -->
      <div v-if="errorMessage" class="error-message">
        <i class="fa-solid fa-triangle-exclamation"></i>
        {{ errorMessage }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';

const props = defineProps({
  task: {
    type: Object,
    default: () => null,
  },
});

const emit = defineEmits(['close']);

const selectedFormat = ref('kmz');
const flightSpeed = ref(8.0);
const exporting = ref(false);
const errorMessage = ref('');

const statusText = computed(() => {
  const map = {
    pending: '等待执行',
    processing: '处理中',
    completed: '已完成',
    failed: '失败',
    partial: '部分完成',
  };
  return map[props.task?.status] || props.task?.status || '未知';
});

function sanitizeDownloadFilename(filename, fallbackExtension) {
  const rawName = String(filename || '').trim();
  const extensionMatch = rawName.match(/(\.[^.]+)$/);
  const extension = extensionMatch?.[1] || fallbackExtension;
  const basename = extensionMatch ? rawName.slice(0, -extension.length) : rawName;
  const safeBase = basename
    .replace(/[<>:"/\\|?*._\u0000-\u001F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return `${safeBase || 'route'}${extension}`;
}

async function handleExport() {
  const exportBasePath = resolveExportBasePath();

  if (!exportBasePath) {
    errorMessage.value = '没有有效的任务数据';
    return;
  }

  exporting.value = true;
  errorMessage.value = '';

  try {
    let downloadUrl;

    switch (selectedFormat.value) {
      case 'kmz':
        downloadUrl = `${exportBasePath}/kmz?flightSpeed=${flightSpeed.value}`;
        break;
      case 'wpml':
        downloadUrl = `${exportBasePath}/wpml?flightSpeed=${flightSpeed.value}`;
        break;
      case 'kml':
        downloadUrl = `${exportBasePath}/template-kml?flightSpeed=${flightSpeed.value}`;
        break;
      default:
        throw new Error('不支持的导出格式: ' + selectedFormat.value);
    }

    // 触发下载
    const response = await fetch(downloadUrl);
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    // 从 Content-Disposition 提取文件名
    const contentDisposition = response.headers.get('Content-Disposition') || '';
    let filename = `export-${Date.now()}.${selectedFormat.value === 'kmz' ? 'kmz' : selectedFormat.value === 'wpml' ? 'wpml' : 'kml'}`;
    const utf8Match = contentDisposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
    const plainMatch = contentDisposition.match(/filename\s*=\s*"?([^";]+)"?/i);
    const rawFilename = utf8Match?.[1] || plainMatch?.[1];

    if (rawFilename) {
      filename = decodeURIComponent(rawFilename.trim().replace(/^"(.*)"$/, '$1'));
    }
    filename = sanitizeDownloadFilename(
      filename,
      selectedFormat.value === 'kmz' ? '.kmz' : selectedFormat.value === 'wpml' ? '.wpml' : '.kml',
    );

    // 创建下载链接
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);

    console.log(`✅ 导出成功: ${filename}`);
    
    // 延迟关闭面板，让用户看到成功反馈
    setTimeout(() => emit('close'), 800);
  } catch (error) {
    console.error('❌ 导出失败:', error);
    errorMessage.value = error.message || '导出失败，请稍后重试';
  } finally {
    exporting.value = false;
  }
}

function resolveExportBasePath() {
  if (typeof props.task?.exportBasePath === 'string' && props.task.exportBasePath.trim()) {
    return props.task.exportBasePath.trim().replace(/\/+$/, '');
  }

  if (props.task?.id) {
    return `/api/drone/path-compute/tasks/${props.task.id}/export`;
  }

  return '';
}
</script>

<style scoped>
.route-export-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  backdrop-filter: blur(4px);
}

.route-export-panel {
  width: 580px;
  max-height: 85vh;
  background: rgba(18, 20, 26, 0.97);
  border: 1px solid rgba(80, 160, 255, 0.2);
  border-radius: 14px;
  box-shadow: 0 16px 64px rgba(0, 0, 0, 0.7), 0 0 32px rgba(56, 132, 240, 0.08);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Header */
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 18px;
  background: linear-gradient(135deg, rgba(28, 42, 66, 0.95), rgba(16, 22, 34, 0.98));
  border-bottom: 1px solid rgba(80, 160, 255, 0.12);
}
.panel-header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: #7ec8ff;
  display: flex;
  align-items: center;
  gap: 8px;
}
.panel-header h3 i { color: #50a0ee; }
.close-btn {
  background: none;
  border: none;
  color: #7799bb;
  cursor: pointer;
  padding: 5px 8px;
  border-radius: 6px;
  font-size: 15px;
  transition: all .2s;
}
.close-btn:hover { color: #ff5566; background: rgba(255,85,102,.1); }

/* Task Info */
.task-info {
  padding: 12px 18px;
  background: rgba(0,0,0,.2);
  border-bottom: 1px solid rgba(80,140,220,.08);
}
.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
  font-size: 12.5px;
}
.info-row:last-child { margin-bottom: 0; }
.info-row .label { color: #8899aa; }
.info-row .value { color: #c8daea; }
.monospace { font-family: 'Cascadia Code', 'Fira Code', monospace; font-size: 11.5px; }
.status-badge {
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
}
.status-badge.completed { background: rgba(52,180,105,.15); color: #5cd67c; }
.status-badge.pending { background: rgba(180,150,50,.15); color: #e8c850; }
.status-badge.processing { background: rgba(56,132,240,.15); color: #7ec8ff; }
.status-badge.failed { background: rgba(230,80,90,.15); color: #ff7788; }
.status-badge.partial { background: rgba(200,130,50,.15); color: #f0a040; }

/* Export Section */
.export-section {
  padding: 14px 18px;
  border-bottom: 1px solid rgba(80,140,220,.06);
}
.export-section h4 {
  margin: 0 0 4px;
  font-size: 13px;
  color: #89bce0;
  font-weight: 600;
}
.section-desc {
  margin: 0 0 10px;
  font-size: 11.5px;
  color: #668899;
}

/* Format Options */
.format-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.format-option {
  cursor: pointer;
}
.format-option input[type="radio"] {
  display: none;
}
.option-content {
  border: 1px solid rgba(80,140,220,.15);
  border-radius: 8px;
  padding: 10px 12px;
  background: rgba(255,255,255,.02);
  transition: all .2s;
}
.format-option input:checked + .option-content {
  border-color: rgba(56,132,240,.55);
  background: rgba(56,132,240,.08);
  box-shadow: 0 0 12px rgba(56,132,240,.08);
}
.option-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}
.option-header strong { color: #b8d2ed; font-size: 13px; }
.option-header i { color: #60a8e8; width: 16px; text-align: center; }
.badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(52,180,105,.15);
  color: #5cd67c;
  font-weight: 600;
}
.badge.recommended { background: rgba(56,132,240,.15); color: #7ec8ff; }
.option-desc {
  margin: 0 0 6px;
  font-size: 11.5px;
  color: #8899aa;
  line-height: 1.45;
}
.feature-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.feature-list li {
  font-size: 11px;
  color: #7799bb;
  display: flex;
  align-items: center;
  gap: 5px;
}
.feature-list li i { color: #5cd67c; font-size: 10px; }

/* Param Row */
.param-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
}
.param-row label { color: #8899aa; min-width: 70px; }
.speed-input-group {
  display: flex;
  align-items: center;
  gap: 4px;
}
.speed-input {
  width: 70px;
  padding: 5px 8px;
  border: 1px solid rgba(80,140,220,.25);
  border-radius: 5px;
  background: rgba(0,0,0,.25);
  color: #d0dae8;
  font-size: 12.5px;
  text-align: center;
}
.speed-input:focus { outline: none; border-color: rgba(56,132,240,.6); }
.unit { color: #668899; font-size: 11.5px; }
.hint { color: #556677; font-size: 10.5px; margin-left: auto; }

/* Footer */
.panel-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 18px;
  border-top: 1px solid rgba(80,140,220,.08);
}
.btn-secondary {
  padding: 8px 18px;
  border: 1px solid rgba(120,140,170,.3);
  border-radius: 7px;
  background: rgba(255,255,255,.04);
  color: #99bbdd;
  cursor: pointer;
  font-size: 12.5px;
  transition: all .2s;
}
.btn-secondary:hover { background: rgba(255,255,255,.08); }
.btn-primary {
  padding: 8px 22px;
  border: 1px solid rgba(56,132,240,.35);
  border-radius: 7px;
  background: linear-gradient(135deg, rgba(36,100,200,.4), rgba(28,76,156,.5));
  color: #b8d8f8;
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 5px;
  transition: all .2s;
}
.btn-primary:hover:not(:disabled) {
  background: linear-gradient(135deg, rgba(44,120,220,.5), rgba(32,92,180,.6));
  box-shadow: 0 0 16px rgba(56,132,240,.15);
}
.btn-primary:disabled { opacity: 0.55; cursor: not-allowed; }

/* Error Message */
.error-message {
  margin: 0 18px 14px;
  padding: 8px 12px;
  background: rgba(230,80,90,.1);
  border: 1px solid rgba(230,80,90,.25);
  border-radius: 6px;
  color: #ff8888;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.error-message i { color: #ff6666; }
</style>
