<template>
  <div v-if="visible" class="overlay-toolbar">
    <div class="toolbar-title">{{ title }}</div>
    <div class="toolbar-actions">
      <button
        v-for="tool in tools"
        :key="tool.id"
        class="tool-btn"
        :class="{ active: activeTool === tool.id }"
        :title="tool.title"
        @click="selectTool(tool.id)"
      >
        <i :class="tool.icon"></i>
      </button>
    </div>
    <div class="toolbar-controls">
      <button class="action-btn" @click="handleStart">
        {{ isDrawing ? '绘制中...' : '开始绘制' }}
      </button>
      <button class="action-btn" @click="handleClear">清除</button>
      <button class="action-btn primary-btn" :disabled="!canSave" @click="handleSave">
        保存
      </button>
      <button class="action-btn close-btn" @click="handleExit">
        <i class="fa-solid fa-times"></i>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  title: {
    type: String,
    default: '航线规划'
  },
  waypointCount: {
    type: Number,
    default: 0
  },
  isDrawing: {
    type: Boolean,
    default: false
  }
});

const emit = defineEmits(['start', 'clear', 'save', 'exit', 'tool-change']);

const activeTool = ref('waypoint');

const tools = [
  { id: 'waypoint', title: '航点', icon: 'fa-solid fa-map-marker-alt' },
  { id: 'mapping', title: '智能规划', icon: 'fa-solid fa-wand-magic-sparkles' }
];

const canSave = computed(() => props.waypointCount >= 2);

function selectTool(toolId) {
  activeTool.value = toolId;
  emit('tool-change', toolId);
}

function handleStart() {
  emit('start');
}

function handleClear() {
  emit('clear');
}

function handleSave() {
  emit('save');
}

function handleExit() {
  emit('exit');
}
</script>

<style scoped>
.overlay-toolbar {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  min-width: 300px;
  padding: 12px 16px 14px;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: linear-gradient(180deg, rgba(38, 42, 50, 0.96), rgba(20, 24, 30, 0.96));
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(14px);
  z-index: 100;
  overflow: hidden;
}

.toolbar-title {
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  color: #f7fbff;
  letter-spacing: 0.04em;
}

.toolbar-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
}

.tool-btn {
  position: relative;
  width: 64px;
  height: 56px;
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.03));
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #b6c6d9;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: 0.22s ease;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
}

.tool-btn i {
  font-size: 16px;
}

.tool-btn::after {
  content: attr(title);
}

.tool-btn.active,
.tool-btn:hover {
  transform: translateY(-1px);
  color: white;
  border-color: rgba(71, 184, 255, 0.55);
  box-shadow: 0 16px 24px rgba(0, 0, 0, 0.22);
}

.tool-btn.active {
  background: linear-gradient(180deg, #4fa8ff, #2d8cf0);
  box-shadow: 0 16px 28px rgba(45, 140, 240, 0.35);
}

.toolbar-controls {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.action-btn {
  min-height: 32px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.06);
  color: white;
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  transition: 0.2s ease;
}

.action-btn.close-btn {
  width: 36px;
  min-width: 36px;
  padding: 0;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  font-size: 14px;
}

.action-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(71, 184, 255, 0.35);
}

.action-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.action-btn.primary-btn {
  background: linear-gradient(180deg, #4fa8ff, #2d8cf0);
  border-color: rgba(71, 184, 255, 0.55);
}

.action-btn.primary-btn:disabled {
  background: #555;
  cursor: not-allowed;
}
</style>
