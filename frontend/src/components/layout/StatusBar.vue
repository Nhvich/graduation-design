<template>
  <div id="status-bar">
    <div class="status-group">
      <span class="status-label">WGS84</span>
      <span class="status-value monospace">经度 {{ mouseCoords.lon }}</span>
      <span class="status-value monospace">纬度 {{ mouseCoords.lat }}</span>
      <span class="status-value monospace">高程 {{ mouseCoords.alt }}</span>
    </div>

    <div class="status-group">
      <span class="status-label">模式</span>
      <span class="status-value">{{ modeLabel }}</span>
      <span class="status-label">航线</span>
      <span class="status-value">{{ routeCount }} 条</span>
      <span class="status-label">规划</span>
      <span class="status-value">{{ planningStatusLabel }}</span>
    </div>

    <div class="status-group align-end">
      <span class="status-value">
        <i class="fa-solid fa-cube"></i>
        {{ tilesLoaded ? '模型已连接' : '模型待加载' }}
      </span>
      <span id="connection-status">
        <span class="status-dot" :class="connected ? 'online' : 'offline'"></span>
        {{ connected ? '已连接' : '未连接' }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';

defineProps({
  modeLabel: {
    type: String,
    default: '航线规划',
  },
  routeCount: {
    type: Number,
    default: 0,
  },
  planningStatusLabel: {
    type: String,
    default: '等待操作',
  },
  tilesLoaded: {
    type: Boolean,
    default: false,
  },
});

const mouseCoords = ref({
  lon: '-',
  lat: '-',
  alt: '-',
});

const connected = ref(true);

const updateCoords = (coords) => {
  mouseCoords.value = {
    lon: coords.lon?.toFixed(6) || '-',
    lat: coords.lat?.toFixed(6) || '-',
    alt: coords.alt?.toFixed(2) || '-',
  };
};

const setConnected = (status) => {
  connected.value = status;
};

defineExpose({
  updateCoords,
  setConnected,
});
</script>

<style scoped>
#status-bar {
  min-height: 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 14px;
  border-top: 1px solid rgba(148, 163, 184, 0.12);
  background: rgba(8, 13, 24, 0.96);
  color: #9db0c8;
  font-size: 12px;
}

.status-group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.align-end {
  justify-content: flex-end;
}

.status-label {
  color: #6f819a;
}

.status-value {
  color: #d8e3f4;
}

.monospace {
  font-family: 'Consolas', 'Monaco', monospace;
}

#connection-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.status-dot.online {
  background: #22c55e;
  box-shadow: 0 0 10px rgba(34, 197, 94, 0.4);
}

.status-dot.offline {
  background: #ef4444;
}
</style>
