<template>
  <div
    v-if="visible"
    ref="panelRef"
    :class="['drone-camera-panel', { dragging: isDragging, resizing: isResizing }]"
    :style="{
      left: `${panelPosition.x}px`,
      top: `${panelPosition.y}px`,
      width: `${panelSize.width}px`,
      height: `${panelSize.height}px`,
    }"
  >
    <!-- 标题栏 -->
    <div class="panel-header" @pointerdown="startDrag" @mousedown="startDragMouse">
      <div class="header-left">
        <i class="fa-solid fa-video"></i>
        <span>无人机视角</span>
      </div>
      <div class="header-btns">
        <button class="header-minimize" :title="minimized ? '展开面板' : '最小化'" @click="minimized = !minimized">
          <i :class="minimized ? 'fa-solid fa-window-restore' : 'fa-solid fa-window-minimize'"></i>
        </button>
        <button class="close-btn" @click="$emit('close')">
          <i class="fa-solid fa-times"></i>
        </button>
      </div>
    </div>

    <div v-show="!minimized" class="panel-body">
      <!-- 左侧相机视图 -->
      <div class="camera-view-section">
        <div class="camera-header">
          <span class="camera-label">
            <i :class="isDroneMotionMode(currentMode) ? 'fa-solid fa-plane' : 'fa-solid fa-video'"></i>
            统一相机画面
          </span>
          <span :class="['view-mode-badge', isDroneMotionMode(currentMode) ? 'drone-mode' : 'endpoint-mode']">
            {{ isDroneMotionMode(currentMode) ? 'POS' : 'LENS' }}
          </span>
          <label class="toggle-label">
            <input type="checkbox" :checked="endpointCameraView.enabled"
                   @change="handleToggleEndpointCamera($event.target.checked)" />
            <span>启用终点视角</span>
          </label>
        </div>
        <div class="camera-stage">
          <div class="camera-preview-column">
            <div ref="cameraContainerRef" class="camera-cesium-container">
              <div ref="cameraViewportRef" class="camera-cesium-viewport"></div>
              <div v-if="cameraReady" class="fpv-hud-overlay">
                <div class="fpv-corner fpv-corner--tl"></div>
                <div class="fpv-corner fpv-corner--tr"></div>
                <div class="fpv-corner fpv-corner--bl"></div>
                <div class="fpv-corner fpv-corner--br"></div>
                <div class="fpv-crosshair">
                  <div class="fpv-crosshair-h"></div>
                  <div class="fpv-crosshair-v"></div>
                </div>
                <div class="fpv-label">LIVE CAM</div>
                <div class="fpv-data">
                  <span>H {{ Math.round(cameraHeading) }}°</span>
                  <span>P {{ Math.round(cameraPitch) }}°</span>
                  <span>ALT {{ Math.round(cameraHeight) }}m</span>
                </div>
              </div>
              <div v-if="!cameraReady" class="camera-loading">
                <i class="fa-solid fa-circle-notch fa-spin"></i>
                <span>{{ endpointCameraView.enabled ? '加载3D场景...' : '请启用终点视角' }}</span>
              </div>
            </div>

            <div class="camera-info-bar">
              <span v-if="endpointCameraView.enabled && cameraReady">
                {{ cameraLat.toFixed(5) }}, {{ cameraLon.toFixed(5) }}
                高度:{{ Math.round(cameraHeight) }}m
                <span class="info-tag">当前相机位置</span>
              </span>
              <span v-else class="info-placeholder">等待设置终点坐标</span>
            </div>
          </div>

          <aside class="camera-sidebar">
            <div class="camera-side-group motion-plan-group">
              <div class="plan-header-row">
                <h4>运镜规划</h4>
                <button
                  v-if="activeMotionPlanId"
                  class="plan-stop-btn"
                  type="button"
                  @click="stopMotionPlan({ reason: 'manual-stop', record: true })"
                >
                  停止
                </button>
              </div>
              <div class="plan-grid sidebar-plan-grid">
                <button
                  v-for="plan in motionPlanPresets"
                  :key="plan.id"
                  :class="['plan-btn', { active: activeMotionPlanId === plan.id }]"
                  type="button"
                  :title="plan.desc"
                  :disabled="!endpointCameraView.enabled || !cameraReady"
                  @click="playMotionPlan(plan)"
                >
                  <i :class="plan.icon"></i>
                  <span>{{ plan.name }}</span>
                  <small>{{ getMotionPlanDuration(plan).toFixed(1) }}s</small>
                </button>
              </div>
              <div :class="['plan-status', { active: !!activeMotionPlanId }]">
                <div class="plan-status-row">
                  <span class="plan-status-name">{{ activeMotionPlanName }}</span>
                  <span class="plan-status-progress">{{ motionPlanProgress }}%</span>
                </div>
                <div class="plan-progress-track">
                  <span class="plan-progress-fill" :style="{ width: `${motionPlanProgress}%` }"></span>
                </div>
                <p class="plan-status-text">{{ motionPlanStepLabel }}</p>
              </div>
            </div>

            <div class="camera-side-group">
              <div class="camera-side-title">快捷运镜</div>
              <div class="sidebar-action-grid">
                <button
                  v-for="action in previewQuickActions"
                  :key="action.id"
                  class="sidebar-chip"
                  type="button"
                  :title="action.desc"
                  :disabled="!endpointCameraView.enabled || !cameraReady"
                  @click="runQuickAction(action.id)"
                >
                  <i :class="action.icon"></i>
                  <span>{{ action.name }}</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <!-- 右侧运镜控制区 -->
      <div class="controls-section">
        <!-- 运镜模式选择（分组） -->
        <div class="control-group">
          <h4>运镜模式</h4>
          <div class="mode-groups">
            <div v-for="group in cameraModeGroups" :key="group.type" class="mode-group">
              <div class="mode-group-header">
                <i :class="group.icon"></i>
                <span>{{ group.label }}</span>
                <span class="mode-group-desc">{{ group.desc }}</span>
              </div>
              <div class="mode-buttons mode-buttons--compact">
                <button v-for="mode in group.modes" :key="mode.id"
                        :class="['mode-btn', { active: currentMode === mode.id }]"
                        @click="setCameraMode(mode.id)"
                        :title="mode.desc">
                  <i :class="mode.icon"></i>
                  <span>{{ mode.name }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="control-group">
          <h4>镜头预设</h4>
          <div class="preset-grid">
            <button
              v-for="preset in shotPresets"
              :key="preset.id"
              class="preset-btn"
              type="button"
              :title="preset.desc"
              @click="applyShotPreset(preset)"
            >
              <i :class="preset.icon"></i>
              <span>{{ preset.name }}</span>
            </button>
          </div>
        </div>

        <!-- 方向摇杆 -->
        <div v-if="currentMode === 'move'" class="control-group joystick-group">
          <h4>云台朝向</h4>
          <div class="joystick-grid">
            <button class="joystick-btn j-up" @mousedown="startMove('forward')" @mouseup="stopMove" @mouseleave="stopMove">
              <i class="fa-solid fa-chevron-up"></i>
            </button>
            <button class="joystick-btn j-down" @mousedown="startMove('backward')" @mouseup="stopMove" @mouseleave="stopMove">
              <i class="fa-solid fa-chevron-down"></i>
            </button>
            <button class="joystick-btn j-left" @mousedown="startMove('left')" @mouseup="stopMove" @mouseleave="stopMove">
              <i class="fa-solid fa-chevron-left"></i>
            </button>
            <button class="joystick-btn j-right" @mousedown="startMove('right')" @mouseup="stopMove" @mouseleave="stopMove">
              <i class="fa-solid fa-chevron-right"></i>
            </button>
            <div class="joystick-center" title="终点固定机位">
              <i class="fa-solid fa-location-crosshairs"></i>
            </div>
          </div>
        </div>

        <!-- 环绕运镜 -->
        <div v-if="currentMode === 'orbit'" class="control-group orbit-group">
          <h4>环绕运镜</h4>
          <div class="slider-row">
            <span>方向</span>
            <div class="direction-toggle">
              <button :class="{ active: orbitDirection === 'cw' }" @click="setOrbitDirection('cw')">
                <i class="fa-solid fa-clockwise"></i> 顺时针
              </button>
              <button :class="{ active: orbitDirection === 'ccw' }" @click="setOrbitDirection('ccw')">
                <i class="fa-solid fa-counterclockwise"></i> 逆时针
              </button>
            </div>
          </div>
          <div class="slider-row">
            <label>速度</label>
            <input type="range" min="1" max="20" v-model.number="orbitSpeed" />
            <span>{{ orbitSpeed }}</span>
          </div>
          <div class="slider-row">
            <label>半径 R</label>
            <input type="range" min="18" max="96" v-model.number="orbitRadius" />
            <span>{{ orbitRadius }}m</span>
          </div>
          <div class="slider-row">
            <label>升降 h</label>
            <input type="range" min="-8" max="8" v-model.number="orbitHeightRate" />
            <span>{{ orbitHeightRate }}m/s</span>
          </div>
          <button :class="['action-btn', orbitActive ? 'active' : '']"
                  @click="toggleOrbit()">
            {{ orbitActive ? '停止' : '开始环绕' }}
          </button>
        </div>

        <!-- 平移运镜 -->
        <div v-if="currentMode === 'tracking'" class="control-group tracking-group">
          <h4>平移运镜</h4>
          <div class="slider-row">
            <label>速度</label>
            <input type="range" min="2" max="24" v-model.number="trackingSpeed" />
            <span>{{ trackingSpeed }} m/s</span>
          </div>
          <div class="slider-row">
            <label>行程</label>
            <input type="range" min="12" max="80" v-model.number="trackingSpan" />
            <span>{{ trackingSpan }}m</span>
          </div>
          <div class="slider-row">
            <label>曲率</label>
            <input type="range" min="0" max="24" v-model.number="trackingCurve" />
            <span>{{ trackingCurve }}m</span>
          </div>
          <div class="slider-row">
            <label>升降 h</label>
            <input type="range" min="-6" max="6" v-model.number="trackingHeightRate" />
            <span>{{ trackingHeightRate }}m/s</span>
          </div>
          <div class="dolly-btns">
            <button class="action-btn" :class="{ active: trackingActive }" @click="startTracking('left')">
              <i class="fa-solid fa-arrow-left"></i> 左平移
            </button>
            <button class="action-btn" :class="{ active: trackingActive }" @click="startTracking('right')">
              <i class="fa-solid fa-arrow-right"></i> 右平移
            </button>
          </div>
          <button v-if="trackingActive" class="action-btn warning" @click="stopTracking({ record: true, reason: 'manual-stop' })">
            停止平移
          </button>
        </div>

        <!-- 推拉运镜 -->
        <div v-if="currentMode === 'dolly'" class="control-group dolly-group">
          <h4>推拉运镜</h4>
          <div class="slider-row">
            <label>速度</label>
            <input type="range" min="1" max="30" v-model.number="dollySpeed" />
            <span>{{ dollySpeed }} m/s</span>
          </div>
          <div class="slider-row">
            <label>距离</label>
            <input type="range" min="8" max="42" v-model.number="dollyTravel" />
            <span>{{ dollyTravel }}m</span>
          </div>
          <div class="dolly-btns">
            <button class="action-btn" :class="{ active: dollyActive && trajectoryState.dollyDirection === 'in' }" @click="startDolly('in')">
              <i class="fa-solid fa-plus"></i> 推进
            </button>
            <button class="action-btn" :class="{ active: dollyActive && trajectoryState.dollyDirection === 'out' }" @click="startDolly('out')">
              <i class="fa-solid fa-minus"></i> 拉远
            </button>
          </div>
          <button v-if="dollyActive" class="action-btn warning" @click="stopDolly({ record: true, reason: 'manual-stop' })">
            停止推拉
          </button>
        </div>

        <!-- 倾斜运镜 -->
        <div v-if="currentMode === 'tilt'" class="control-group tilt-group">
          <h4>俯仰角度</h4>
          <div class="slider-row">
            <label>Pitch</label>
            <input type="range" min="-90" max="-10" v-model.number="tiltPitch" />
            <span>{{ tiltPitch }}°</span>
          </div>
          <button class="action-btn" @click="applyTilt()">应用俯仰角</button>
        </div>

        <div class="control-group lens-group">
          <h4>镜头语言</h4>
          <div class="slider-row">
            <label>FOV</label>
            <input type="range" min="20" max="80" v-model.number="cameraFovV" @input="applyFov()" />
            <span>{{ cameraFovV }}°</span>
          </div>
          <div class="lens-presets">
            <button
              v-for="preset in lensPresets"
              :key="preset.id"
              class="lens-btn"
              type="button"
              @click="setLensPreset(preset.value)"
            >
              {{ preset.name }}
            </button>
          </div>
        </div>

        <!-- 相机参数显示 -->
        <div class="control-group params-display">
          <h4>相机参数</h4>
          <div class="param-grid">
            <div class="param-item"><label>航向(Heading)</label><span>{{ formatAngle(cameraHeading) }}°</span></div>
            <div class="param-item"><label>俯仰(Pitch)</label><span>{{ formatAngle(cameraPitch) }}°</span></div>
            <div class="param-item"><label>镜头(FOV)</label><span>{{ cameraFovV.toFixed(0) }}°</span></div>
            <div class="param-item"><label>高度(Height)</label><span>{{ cameraHeight.toFixed(1) }}m</span></div>
          </div>
        </div>

        <div class="control-group motion-track-group">
          <div class="track-header-row">
            <h4>运镜轨迹</h4>
            <span class="track-count">{{ cameraTrackEntries.length }} 条</span>
          </div>
          <div v-if="visibleCameraTrackEntries.length" class="track-list">
            <div
              v-for="entry in visibleCameraTrackEntries"
              :key="entry.id"
              class="track-item"
            >
              <div class="track-item-row">
                <span class="track-item-label">{{ entry.label }}</span>
                <span class="track-item-time">{{ formatTrackOffset(entry.offsetMs) }}</span>
              </div>
              <div class="track-item-meta">{{ entry.details?.summary || entry.type }}</div>
            </div>
          </div>
          <div v-else class="track-empty">
            点击预设、快捷运镜、环绕、推拉等按钮后，这里会自动记录运镜轨迹。
          </div>
        </div>

        <!-- 操作按钮 -->
        <div class="actions-row">
          <button
            class="action-btn primary"
            :disabled="!(trajectory && trajectory.length)"
            @click="$emit('save-flight')"
            title="保存当前飞行方案到航线库"
          >
            <i class="fa-solid fa-floppy-disk"></i>
          </button>
          <button class="action-btn primary" @click="handleCaptureSnapshot" title="截图终点相机画面">
            <i class="fa-solid fa-camera"></i>
          </button>
          <button class="action-btn danger" @click="handleResetCamera" title="重置镜头并俯拍">
            <i class="fa-solid fa-rotate-right"></i>
          </button>
          <button :class="['action-btn', isPlaying ? 'warning' : 'success']"
                  @click="$emit('play-pause')" title="播放/暂停轨迹动画">
            <i :class="isPlaying ? 'fa-solid fa-pause' : 'fa-solid fa-play'"></i>
          </button>
          <button class="action-btn danger" @click="$emit('stop')" title="停止飞行">
            <i class="fa-solid fa-stop"></i>
          </button>
        </div>
      </div>
    </div>

    <div
      v-show="!minimized"
      class="panel-resize-handle"
      title="拖动调整窗口大小"
      @pointerdown.stop="startResize"
      @mousedown.stop="startResizeMouse"
    >
      <span class="resize-grip"></span>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted, nextTick, computed } from 'vue';
import * as Cesium from 'cesium';
import {
  DEFAULT_CINEMATIC_DISTANCE,
  MAX_CINEMATIC_DISTANCE,
  MIN_CINEMATIC_DISTANCE,
  breathingEnvelope,
  enuOffsetToCartesian,
  cartesianToDegrees,
  computeHorizontalFov,
  getCameraPositionFromTargetView,
  getLookAtOrientation,
  layeredNoise,
  lerp,
  positionsNearlyEqual,
  recommendedDistanceForFov,
  springStep,
} from '@/utils/cinematicCamera';

const props = defineProps({
  visible: { type: Boolean, default: false },
  trajectory: { type: Array, default: () => [] },
  endpointCameraView: {
    type: Object,
    default: () => ({
      enabled: false,
      lon: 116.391,
      lat: 39.907,
      altitude: 120,
      heading: -90,
      pitch: -90,
      roll: 0,
      fovV: 45,
    }),
  },
  endpointCameraTarget: {
    type: Object,
    default: () => ({
      lon: 116.391,
      lat: 39.907,
      altitude: 120,
    }),
  },
  cameraTrack: { type: Array, default: () => [] },
  tilesUrl: { type: String, default: '' },
});

const emit = defineEmits(['close', 'play-pause', 'stop', 'reset', 'toggle-endpoint-camera', 'capture-snapshot', 'camera-config-update', 'camera-track-update', 'motion-path-update', 'save-flight']);

// DOM 引用
const minimized = ref(false);
const panelRef = ref(null);
const cameraContainerRef = ref(null);
const cameraViewportRef = ref(null);
const cameraReady = ref(false);

const DEFAULT_PANEL_WIDTH = 760;
const DEFAULT_PANEL_HEIGHT = 420;
const MIN_PANEL_WIDTH = 620;
const MIN_PANEL_HEIGHT = 340;
const PANEL_MARGIN = 16;

const panelPosition = ref({ x: 0, y: 0 });
const panelSize = ref({ width: DEFAULT_PANEL_WIDTH, height: DEFAULT_PANEL_HEIGHT });
const isDragging = ref(false);
const isResizing = ref(false);
const dragOffset = ref({ x: 0, y: 0 });
const activeDragPointerId = ref(null);
const activeResizePointerId = ref(null);
const resizeOrigin = ref({
  mouseX: 0,
  mouseY: 0,
  width: DEFAULT_PANEL_WIDTH,
  height: DEFAULT_PANEL_HEIGHT,
});
const hasPlacedPanel = ref(false);

// Cesium Viewer 实例
let cameraViewer = null;
let cameraResizeObserver = null;
let cameraTileset = null;
let suppressExternalViewSyncUntil = 0;
const CAMERA_EMIT_INTERVAL_MS = 90;
const CAMERA_SPRING = { stiffness: 14, damping: 7.2 };
const TARGET_SPRING = { stiffness: 9, damping: 5.8 };
const COMPOSITION_SPRING = { stiffness: 10, damping: 6.4 };
const DEFAULT_COMPOSITION_X = -0.11;
const DEFAULT_COMPOSITION_Y = 0.045;
const MOTION_PLAN_DURATION_SCALE = 1.8;
const MOTION_PLAN_HOLD_SCALE = 1.15;
const CAMERA_TRACK_LIMIT = 120;
const MOTION_PATH_LIMIT = 2400;
const MOTION_PATH_EMIT_INTERVAL_MS = 90;

// 运镜状态
const currentMode = ref('move');

// 判断运镜模式是否为无人机运动类型（需要切换到无人机视角）
function isDroneMotionMode(modeId) {
  return ['orbit', 'dolly', 'tracking'].includes(modeId);
}

// 运镜模式分组：type=lens 为镜头转换（无人机不动），type=drone 为无人机运动
const cameraModeGroups = [
  {
    type: 'lens',
    label: '镜头转换',
    desc: '无人机悬停，仅调整镜头',
    icon: 'fa-solid fa-video',
    modes: [
      { id: 'move', name: '云台', icon: 'fa-solid fa-arrows-up-down-left-right', desc: '固定机位，摇镜/扫视/俯仰' },
      { id: 'tilt', name: '倾斜', icon: 'fa-solid fa-angle-double-down', desc: '调整相机俯仰角度' },
    ],
  },
  {
    type: 'drone',
    label: '无人机运动',
    desc: '无人机飞行，空间运镜',
    icon: 'fa-solid fa-plane',
    modes: [
      { id: 'orbit', name: '环绕', icon: 'fa-solid fa-rotate', desc: '围绕目标中心环绕飞行' },
      { id: 'dolly', name: '推拉', icon: 'fa-solid fa-magnifying-glass-plus', desc: '沿视线推进或拉远' },
      { id: 'tracking', name: '平移', icon: 'fa-solid fa-left-right', desc: '侧向平移跟拍展示环境' },
    ],
  },
];

// 扁平化模式列表供内部使用（保持向后兼容）
const cameraModes = cameraModeGroups.flatMap(g => g.modes);

// 环绕运镜参数
const orbitDirection = ref('cw');
const orbitSpeed = ref(8);
const orbitActive = ref(false);
const orbitRadius = ref(42);
const orbitHeightRate = ref(0);

// 平移运镜参数
const trackingSpeed = ref(12);
const trackingSpan = ref(36);
const trackingCurve = ref(0);
const trackingHeightRate = ref(0);
const trackingActive = ref(false);

// 推拉运镜参数
const dollySpeed = ref(15);
const dollyTravel = ref(24);
const dollyActive = ref(false);

// 倾斜运镜参数
const tiltPitch = ref(-90);

// 当前相机姿态
const cameraHeading = ref(-90);
const cameraPitch = ref(-90);
const cameraRoll = ref(0);
const cameraDistance = ref(DEFAULT_CINEMATIC_DISTANCE);
const cameraLon = ref(116.391);
const cameraLat = ref(39.907);
const cameraHeight = ref(120);
const cameraFovV = ref(45);

// 兼容旧的 HMR/闭包路径，避免旧 stop* 逻辑访问已删除的 interval 句柄时报错。
let moveInterval = null;
let orbitInterval = null;
let dollyInterval = null;
let tiltInterval = null;

const motionInput = {
  moveDirection: null,
};

const cinematicController = {
  frameId: null,
  lastTimestamp: 0,
  lastEmitAt: 0,
  noiseSeed: Math.random() * 1000,
  desired: {
    lon: 116.391,
    lat: 39.907,
    altitude: 120,
    heading: -90,
    pitch: -90,
    roll: 0,
    fovV: 45,
    distance: DEFAULT_CINEMATIC_DISTANCE,
  },
  current: {
    lon: 116.391,
    lat: 39.907,
    altitude: 120,
    heading: -90,
    pitch: -90,
    roll: 0,
    fovV: 45,
    distance: DEFAULT_CINEMATIC_DISTANCE,
    compX: DEFAULT_COMPOSITION_X,
    compY: DEFAULT_COMPOSITION_Y,
  },
  velocity: {
    lon: 0,
    lat: 0,
    altitude: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    fovV: 0,
    distance: 0,
    compX: 0,
    compY: 0,
  },
  compositionSide: Math.sign(DEFAULT_COMPOSITION_X) || -1,
  pose: null,
  lastEmittedPose: null,
};

const trajectoryState = {
  orbitAngleDeg: 0,
  orbitStartSec: 0,
  orbitBaseHeight: 0,
  orbitBaseRadius: 0,
  trackingDirection: 'left',
  trackingStartSec: 0,
  trackingDuration: 0,
  trackingStartOffset: null,
  trackingAxisHeading: 0,
  trackingForwardHeading: 0,
  dollyDirection: null,
  dollyStartSec: 0,
  dollyDuration: 0,
  dollyStartOffset: null,
  dollyEndDistance: DEFAULT_CINEMATIC_DISTANCE,
};

const shotPresets = [
  { id: 'survey', name: '侦察俯拍', icon: 'fa-solid fa-satellite-dish', pitch: -82, fovV: 34, desc: '高角度俯拍，适合快速查看终点区域' },
  { id: 'cinematic', name: '电影斜拍', icon: 'fa-solid fa-clapperboard', pitch: -46, fovV: 48, desc: '保留地景层次的经典斜向镜头' },
  { id: 'reveal', name: '掠影揭示', icon: 'fa-solid fa-wand-magic-sparkles', pitch: -26, fovV: 58, desc: '更平的视角，适合做无人机掠过式镜头' },
  { id: 'compress', name: '长焦压缩', icon: 'fa-solid fa-binoculars', pitch: -18, fovV: 24, desc: '缩窄视场角，突出主体和空间压缩感' },
];

const quickMoveActions = [
  { id: 'yaw-left', name: '左摇', icon: 'fa-solid fa-arrow-rotate-left', desc: '航向向左微调 12°' },
  { id: 'yaw-right', name: '右摇', icon: 'fa-solid fa-arrow-rotate-right', desc: '航向向右微调 12°' },
  { id: 'truck-left', name: '左扫', icon: 'fa-solid fa-left-right', desc: '固定机位下向左扫视 24°' },
  { id: 'truck-right', name: '右扫', icon: 'fa-solid fa-right-left', desc: '固定机位下向右扫视 24°' },
  { id: 'rise', name: '仰拍', icon: 'fa-solid fa-arrow-trend-up', desc: '固定机位下抬高视线 14°' },
  { id: 'lower', name: '俯拍', icon: 'fa-solid fa-arrow-trend-down', desc: '固定机位下压低视线 14°' },
  { id: 'push-forward', name: '聚焦', icon: 'fa-solid fa-forward', desc: '缩小视场角，突出终点主体' },
  { id: 'pull-back', name: '揭示', icon: 'fa-solid fa-backward', desc: '扩大视场角，带出周边环境' },
  { id: 'tilt-up', name: '抬头', icon: 'fa-solid fa-arrow-up', desc: '俯仰向上微调 8°' },
  { id: 'tilt-down', name: '压低', icon: 'fa-solid fa-arrow-down', desc: '俯仰向下微调 8°' },
  { id: 'widen', name: '广角', icon: 'fa-solid fa-expand', desc: '扩大视场角，增强环境感' },
  { id: 'tighten', name: '长焦', icon: 'fa-solid fa-compress', desc: '缩窄视场角，强调主体' },
];

const previewQuickActions = [
  { id: 'yaw-left', name: '左摇', icon: 'fa-solid fa-arrow-rotate-left', desc: '快速向左摇镜' },
  { id: 'yaw-right', name: '右摇', icon: 'fa-solid fa-arrow-rotate-right', desc: '快速向右摇镜' },
  { id: 'truck-left', name: '左扫', icon: 'fa-solid fa-left-right', desc: '固定机位下快速向左扫视' },
  { id: 'truck-right', name: '右扫', icon: 'fa-solid fa-right-left', desc: '固定机位下快速向右扫视' },
  { id: 'rise', name: '仰拍', icon: 'fa-solid fa-arrow-trend-up', desc: '快速抬高视线' },
  { id: 'tilt-down', name: '压低', icon: 'fa-solid fa-arrow-down', desc: '快速压低镜头' },
  { id: 'widen', name: '广角', icon: 'fa-solid fa-expand', desc: '切换到更广角的环境镜头' },
];

const lensPresets = [
  { id: 'tele', name: '长焦', value: 24 },
  { id: 'standard', name: '标准', value: 42 },
  { id: 'wide', name: '广角', value: 60 },
];

function getQuickActionMeta(actionId) {
  return [...quickMoveActions, ...previewQuickActions].find((action) => action.id === actionId) || null;
}

const motionPlanPresets = [
  {
    id: 'orbit-reveal',
    name: '环绕揭示',
    icon: 'fa-solid fa-clapperboard',
    desc: '先展开环境，再顺时针完整环绕一圈并慢慢收紧镜头，最后轻停定格主体。',
    steps: [
      { label: '展开环境', duration: 1.9, headingBy: -18, pitchBy: -8, fovBy: 10, distanceBy: 12, compositionSide: -1 },
      { label: '建立轨道', duration: 1.6, headingBy: 18, pitchBy: 4, fovBy: -4, distanceBy: -4, compositionSide: 1 },
      { label: '顺时针完整环绕', duration: 6.3, headingBy: 360, pitchBy: 4, fovBy: -10, distanceBy: -8, compositionSide: 1 },
      { label: '收束定格', duration: 1.6, pitchBy: 2, fovBy: -4, distanceBy: -4, compositionSide: 1 },
      { label: '呼吸停顿', duration: 1.0, hold: true, compositionSide: 1 },
    ],
  },
  {
    id: 'push-focus',
    name: '前推聚焦',
    icon: 'fa-solid fa-bullseye',
    desc: '轻微预摆后前推压焦，让主体逐渐占据画面中心的张力位置。',
    steps: [
      { label: '预摆取景', duration: 1.1, headingBy: -12, pitchBy: 4, fovBy: 4, distanceBy: 4, compositionSide: -1 },
      { label: '前推锁定', duration: 2.2, headingBy: 14, pitchBy: -8, fovBy: -16, distanceBy: -14, compositionSide: 1 },
      { label: '定格主体', duration: 0.8, hold: true, compositionSide: 1 },
    ],
  },
  {
    id: 'survey-sweep',
    name: '侦察扫视',
    icon: 'fa-solid fa-satellite-dish',
    desc: '先抬高视角建立地景，再做横向扫视，适合勘察终点周边环境。',
    steps: [
      { label: '抬高侦察', duration: 1.4, pitchBy: -18, fovBy: 10, distanceBy: 8, compositionSide: -1 },
      { label: '横向扫视', duration: 2.5, headingBy: 36, pitchBy: 8, fovBy: -6, distanceBy: -6, compositionSide: 1 },
      { label: '回稳呼吸', duration: 0.9, headingBy: -8, fovBy: 2, distanceBy: 2, compositionSide: 1 },
    ],
  },
  {
    id: 'compress-reveal',
    name: '压缩揭示',
    icon: 'fa-solid fa-binoculars',
    desc: '先压缩空间制造紧张感，再逆摇并拉远揭示环境层次。',
    steps: [
      { label: '长焦压缩', duration: 1.2, pitchBy: 8, fovBy: -14, distanceBy: -12, compositionSide: 1 },
      { label: '逆摇压迫', duration: 1.7, headingBy: -18, pitchBy: -4, fovBy: -4, distanceBy: -4, compositionSide: -1 },
      { label: '拉远揭示', duration: 2.0, headingBy: 10, pitchBy: 4, fovBy: 18, distanceBy: 16, compositionSide: 1 },
    ],
  },
];

const activeMotionPlanId = ref('');
const activeMotionPlanName = ref('待命');
const motionPlanProgress = ref(0);
const motionPlanStepLabel = ref('点击预设，一键执行旋转、推拉和停顿组合镜头。');
const motionPlanState = {
  active: false,
  plan: null,
  steps: [],
  startedAtSec: 0,
  totalDuration: 0,
  finalTarget: null,
};

const cameraTrackEntries = ref([]);
const visibleCameraTrackEntries = computed(() => cameraTrackEntries.value.slice(-8).reverse());
const motionPathPoints = ref([]);
const motionDronePose = ref(null);
const cameraPositionMode = ref('anchor');
let cameraTrackSessionStartedAt = Date.now();
let lastMotionPathEmitAt = 0;
let hasGeneratedMotionPathInSession = false;

// 播放状态（由父组件传入）
const isPlaying = ref(false);

onMounted(() => {
  placePanelNearViewportCorner();
  window.addEventListener('resize', handleWindowResize);
});

watch(() => props.visible, (val) => {
  if (val) {
    syncCameraTrackFromProps(props.cameraTrack, { resetSession: true });
    if (!hasPlacedPanel.value) {
      placePanelNearViewportCorner();
    } else {
      handleWindowResize();
    }

    nextTick(() => {
      if (props.endpointCameraView?.enabled) {
        setTimeout(() => initCameraViewer(), 300);
      }
    });
  } else {
    stopAllMotion();
    destroyCameraViewer();
  }
});

watch(
  () => props.cameraTrack,
  (track) => {
    if (!props.visible) {
      return;
    }

    syncCameraTrackFromProps(track);
  },
  { deep: true }
);

watch(() => props.endpointCameraView?.enabled, (enabled) => {
  if (enabled && props.visible) {
    nextTick(() => setTimeout(() => initCameraViewer(), 200));
  } else if (!enabled) {
    stopAllMotion();
    destroyCameraViewer();
    cameraReady.value = false;
  }
});

watch(() => props.tilesUrl, (url, prevUrl) => {
  if (!url || url === prevUrl || !props.visible || !props.endpointCameraView?.enabled || !cameraViewer) {
    return;
  }

  loadCameraTiles();
});

watch(() => (props.trajectory || []).length, (len) => {
  if (cameraPositionMode.value === 'motion' || isPhysicalDroneMotionActive()) {
    return;
  }

  if (len > 0 && props.endpointCameraView?.enabled && cameraReady.value) {
    updateCameraToEndpoint({ hard: true, emitImmediately: true });
  }
}, { flush: 'post' });

watch(
  () => ([
    props.endpointCameraTarget?.lon,
    props.endpointCameraTarget?.lat,
    props.endpointCameraTarget?.altitude,
  ]),
  () => {
    if (!cameraReady.value || !props.visible || !props.endpointCameraView?.enabled) {
      return;
    }

    if (cameraPositionMode.value === 'motion' || isPhysicalDroneMotionActive()) {
      return;
    }

    updateCameraToEndpoint({ hard: true, emitImmediately: true });
  },
  { flush: 'post' }
);

watch(
  () => ([
    props.endpointCameraView?.lon,
    props.endpointCameraView?.lat,
    props.endpointCameraView?.altitude,
    props.endpointCameraView?.heading,
    props.endpointCameraView?.pitch,
    props.endpointCameraView?.roll,
    props.endpointCameraView?.fovV,
    props.endpointCameraView?.distance,
  ]),
  () => {
    if (!cameraReady.value || !props.visible || !props.endpointCameraView?.enabled) {
      return;
    }

    if (cameraPositionMode.value === 'motion' || isPhysicalDroneMotionActive()) {
      return;
    }

    if (Date.now() < suppressExternalViewSyncUntil) {
      return;
    }

    updateCameraToEndpoint();
  },
  { flush: 'post' }
);

function getCameraAspectRatio() {
  const width = cameraContainerRef.value?.clientWidth || panelSize.value.width || DEFAULT_PANEL_WIDTH;
  const height = cameraContainerRef.value?.clientHeight || panelSize.value.height || DEFAULT_PANEL_HEIGHT;
  return Math.max(0.75, width / Math.max(1, height));
}

function normalizeCameraTarget(target = props.endpointCameraTarget, fallbackView = props.endpointCameraView) {
  return {
    lon: Number.isFinite(Number(target?.lon))
      ? Number(target.lon)
      : (Number.isFinite(Number(fallbackView?.lon)) ? Number(fallbackView.lon) : 116.391),
    lat: Number.isFinite(Number(target?.lat))
      ? Number(target.lat)
      : (Number.isFinite(Number(fallbackView?.lat)) ? Number(fallbackView.lat) : 39.907),
    altitude: Number.isFinite(Number(target?.altitude ?? target?.height))
      ? Number(target.altitude ?? target.height)
      : (Number.isFinite(Number(fallbackView?.altitude)) ? Number(fallbackView.altitude) : 120),
  };
}

function normalizeCameraView(view = {}) {
  const fovV = Number(view.fovV ?? cameraFovV.value ?? 45);
  const normalizedFov = Number.isFinite(fovV) ? clamp(fovV, 20, 80) : 45;
  const explicitDistance = Number(view.distance);

  return {
    lon: Number.isFinite(Number(view.lon)) ? Number(view.lon) : 116.391,
    lat: Number.isFinite(Number(view.lat)) ? Number(view.lat) : 39.907,
    altitude: Number.isFinite(Number(view.altitude)) ? Number(view.altitude) : 120,
    heading: Number.isFinite(Number(view.heading)) ? Number(view.heading) : -90,
    pitch: Number.isFinite(Number(view.pitch)) ? Number(view.pitch) : -90,
    roll: Number.isFinite(Number(view.roll)) ? Number(view.roll) : 0,
    fovV: normalizedFov,
    distance: Number.isFinite(explicitDistance)
      ? clamp(explicitDistance, MIN_CINEMATIC_DISTANCE, MAX_CINEMATIC_DISTANCE)
      : recommendedDistanceForFov(normalizedFov),
  };
}

function normalizeFixedCameraView(view = props.endpointCameraView) {
  const normalizedView = normalizeCameraView(view);
  const target = normalizeCameraTarget(undefined, view);

  return {
    ...normalizedView,
    lon: Number.isFinite(Number(view?.lon)) ? Number(view.lon) : target.lon,
    lat: Number.isFinite(Number(view?.lat)) ? Number(view.lat) : target.lat,
    altitude: Number.isFinite(Number(view?.altitude)) ? Number(view.altitude) : target.altitude,
  };
}

function resolveCameraPoseFromView(view = props.endpointCameraView, target = normalizeCameraTarget()) {
  const normalizedView = normalizeCameraView(view);
  const fallbackPose = {
    lon: normalizedView.lon,
    lat: normalizedView.lat,
    altitude: normalizedView.altitude,
  };

  return positionsNearlyEqual(fallbackPose, target)
    ? {
      ...normalizedView,
      ...getCameraPositionFromTargetView(target, normalizedView),
    }
    : normalizedView;
}

function getCurrentCameraPoseSnapshot() {
  const motionPose = buildMotionDronePoseSnapshot();
  if (motionPose) {
    return motionPose;
  }

  return resolveCameraPoseFromView(props.endpointCameraView);
}

function getTargetLocalOffsetFromPose(pose = getCurrentCameraPoseSnapshot(), target = normalizeCameraTarget()) {
  const cameraCartesian = Cesium.Cartesian3.fromDegrees(pose.lon, pose.lat, pose.altitude);
  const targetCartesian = Cesium.Cartesian3.fromDegrees(target.lon, target.lat, target.altitude);
  const inverseEnu = Cesium.Matrix4.inverse(
    Cesium.Transforms.eastNorthUpToFixedFrame(targetCartesian),
    new Cesium.Matrix4()
  );
  const localCamera = Cesium.Matrix4.multiplyByPoint(
    inverseEnu,
    cameraCartesian,
    new Cesium.Cartesian3()
  );

  return {
    east: localCamera.x,
    north: localCamera.y,
    up: localCamera.z,
  };
}

function setDesiredCameraPose(pose = {}) {
  if (Number.isFinite(Number(pose.lon))) {
    cinematicController.desired.lon = Number(pose.lon);
  }
  if (Number.isFinite(Number(pose.lat))) {
    cinematicController.desired.lat = Number(pose.lat);
  }
  if (Number.isFinite(Number(pose.altitude))) {
    cinematicController.desired.altitude = Number(pose.altitude);
  }
}

function snapCinematicPositionToPose(pose = {}) {
  const lon = Number(pose?.lon);
  const lat = Number(pose?.lat);
  const altitude = Number(pose?.altitude ?? pose?.height);

  if (![lon, lat, altitude].every(Number.isFinite)) {
    return;
  }

  cinematicController.desired.lon = lon;
  cinematicController.desired.lat = lat;
  cinematicController.desired.altitude = altitude;
  cinematicController.current.lon = lon;
  cinematicController.current.lat = lat;
  cinematicController.current.altitude = altitude;
  cinematicController.velocity.lon = 0;
  cinematicController.velocity.lat = 0;
  cinematicController.velocity.altitude = 0;
}

function setDesiredLookAtTarget(options = {}) {
  const { bankHint = 0 } = options;
  const target = normalizeCameraTarget();
  const lookAt = getLookAtOrientation(
    {
      lon: cinematicController.desired.lon,
      lat: cinematicController.desired.lat,
      altitude: cinematicController.desired.altitude,
    },
    target
  );

  cinematicController.desired.heading = lookAt.heading;
  cinematicController.desired.pitch = clamp(lookAt.pitch, -90, -5);
  cinematicController.desired.roll = clamp(bankHint, -4, 4);
  cinematicController.desired.distance = clamp(
    lookAt.distance,
    MIN_CINEMATIC_DISTANCE,
    MAX_CINEMATIC_DISTANCE
  );
}

function buildMotionDronePose(pose = {}, options = {}) {
  const target = normalizeCameraTarget();
  const lon = Number(pose?.lon);
  const lat = Number(pose?.lat);
  const altitude = Number(pose?.altitude ?? pose?.height);

  if (![lon, lat, altitude].every(Number.isFinite)) {
    return null;
  }

  const lookAt = getLookAtOrientation({ lon, lat, altitude }, target);
  const bankHint = Number(options?.bankHint);
  const heading = Number.isFinite(Number(pose?.heading))
    ? wrapHeading(Number(pose.heading))
    : wrapHeading(lookAt.heading);
  const pitch = Number.isFinite(Number(pose?.pitch))
    ? clamp(Number(pose.pitch), -90, 89)
    : clamp(lookAt.pitch, -90, 89);
  const roll = Number.isFinite(bankHint)
    ? clamp(bankHint, -8, 8)
    : clamp(Number(pose?.roll) || 0, -8, 8);

  return {
    lon,
    lat,
    altitude,
    heading,
    pitch,
    roll,
  };
}

function emitMotionPathUpdate(force = false) {
  const now = performance.now();
  if (!force && now - lastMotionPathEmitAt < MOTION_PATH_EMIT_INTERVAL_MS) {
    return;
  }

  lastMotionPathEmitAt = now;
  emit('motion-path-update', {
    path: motionPathPoints.value.map((point) => ({ ...point })),
    dronePose: motionDronePose.value ? { ...motionDronePose.value } : null,
  });
}

function appendMotionPathPoint(pose, options = {}) {
  const normalizedPose = buildMotionDronePose(pose, options);
  if (!normalizedPose) {
    return null;
  }

  motionDronePose.value = { ...normalizedPose };
  const lastPoint = motionPathPoints.value[motionPathPoints.value.length - 1] || null;
  const isDuplicate = Boolean(
    lastPoint &&
    Math.abs(lastPoint.lon - normalizedPose.lon) <= 0.0000006 &&
    Math.abs(lastPoint.lat - normalizedPose.lat) <= 0.0000006 &&
    Math.abs(lastPoint.altitude - normalizedPose.altitude) <= 0.3
  );

  if (!isDuplicate || options.force) {
    motionPathPoints.value = [...motionPathPoints.value, { ...normalizedPose }].slice(-MOTION_PATH_LIMIT);
  }

  emitMotionPathUpdate(options.forceEmit === true);
  return normalizedPose;
}

function clearMotionPath(options = {}) {
  const { emitUpdate = true } = options;
  motionPathPoints.value = [];
  motionDronePose.value = null;
  cameraPositionMode.value = 'anchor';
  lastMotionPathEmitAt = 0;
  if (emitUpdate) {
    emitMotionPathUpdate(true);
  }
}

function isPhysicalDroneMotionActive() {
  return orbitActive.value || trackingActive.value || dollyActive.value;
}

function beginPhysicalMotionPath(startPose) {
  if (!hasGeneratedMotionPathInSession) {
    clearMotionPath({ emitUpdate: false });
    hasGeneratedMotionPathInSession = true;
  }

  cameraPositionMode.value = 'motion';
  snapCinematicPositionToPose(startPose);

  appendMotionPathPoint({
    lon: startPose?.lon,
    lat: startPose?.lat,
    altitude: startPose?.altitude ?? startPose?.height,
  }, {
    force: true,
    forceEmit: true,
  });
}

/**
 * 构建从终点位置出发的无人机起始位姿
 * 用于环绕/推拉/平移等物理运动，确保无人机从终点处开始运动而非终点上方
 */
function buildEndpointStartPose(target = normalizeCameraTarget()) {
  return {
    lon: target.lon,
    lat: target.lat,
    altitude: target.altitude,
    heading: cinematicController.current.heading ?? -90,
    pitch: cinematicController.current.pitch ?? -40,
    roll: cinematicController.current.roll ?? 0,
  };
}

function buildMotionDronePoseSnapshot() {
  if (motionDronePose.value) {
    return { ...motionDronePose.value };
  }

  if (cameraPositionMode.value !== 'motion') {
    const target = normalizeCameraTarget();
    const currentView = getDesiredCameraView();
    return buildMotionDronePose({
      lon: target.lon,
      lat: target.lat,
      altitude: target.altitude,
      heading: wrapHeading(currentView.heading),
      pitch: clamp(currentView.pitch, -90, -5),
      roll: clamp(currentView.roll, -5, 5),
    });
  }

  const target = normalizeCameraTarget();
  const currentView = getDesiredCameraView();
  const fixedView = normalizeFixedCameraView(props.endpointCameraView);
  const referenceView = {
    ...fixedView,
    heading: wrapHeading(currentView.heading),
    pitch: clamp(currentView.pitch, -90, -5),
    roll: clamp(currentView.roll, -5, 5),
    fovV: clamp(currentView.fovV, 20, 80),
    distance: clamp(currentView.distance, MIN_CINEMATIC_DISTANCE, MAX_CINEMATIC_DISTANCE),
  };

  return buildMotionDronePose(
    getCameraPositionFromTargetView(target, referenceView)
  );
}

function normalizeCameraTrack(track = []) {
  if (!Array.isArray(track)) {
    return [];
  }

  return track
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry, index) => {
      const offsetMs = Number(entry.offsetMs ?? entry.elapsedMs ?? entry.timeMs);

      return {
        id: entry.id || `camera-track-${index}-${Date.now()}`,
        type: entry.type || 'camera-action',
        label: entry.label || `镜头动作 ${index + 1}`,
        source: entry.source || 'panel',
        recordedAt: entry.recordedAt || new Date().toISOString(),
        offsetMs: Number.isFinite(offsetMs) ? Math.max(0, offsetMs) : 0,
        details: entry.details && typeof entry.details === 'object'
          ? { ...entry.details }
          : {},
        pose: entry.pose && typeof entry.pose === 'object'
          ? { ...entry.pose }
          : null,
        dronePose: entry.dronePose && typeof entry.dronePose === 'object'
          ? { ...entry.dronePose }
          : null,
      };
    })
    .sort((a, b) => a.offsetMs - b.offsetMs);
}

function syncMotionPathFromTrack(track = []) {
  const normalizedTrack = normalizeCameraTrack(track);
  const latestMotionPathEntry = [...normalizedTrack]
    .reverse()
    .find((entry) => Array.isArray(entry.details?.motionPath) && entry.details.motionPath.length > 0);

  const pathSource = latestMotionPathEntry
    ? latestMotionPathEntry.details.motionPath
    : normalizedTrack.map((entry) => entry.dronePose || entry.details?.dronePose || null);

  const nextPath = [];
  pathSource.forEach((point) => {
    const normalizedPoint = buildMotionDronePose(point);
    const lastPoint = nextPath[nextPath.length - 1] || null;
    const isDuplicate = Boolean(
      normalizedPoint &&
      lastPoint &&
      Math.abs(lastPoint.lon - normalizedPoint.lon) <= 0.0000006 &&
      Math.abs(lastPoint.lat - normalizedPoint.lat) <= 0.0000006 &&
      Math.abs(lastPoint.altitude - normalizedPoint.altitude) <= 0.3
    );

    if (normalizedPoint && !isDuplicate) {
      nextPath.push(normalizedPoint);
    }
  });

  motionPathPoints.value = nextPath;
  motionDronePose.value = nextPath[nextPath.length - 1] || null;
  cameraPositionMode.value = nextPath.length > 0 ? 'motion' : 'anchor';
  emitMotionPathUpdate(true);
}

function syncCameraTrackFromProps(track = [], options = {}) {
  const { resetSession = false } = options;
  const normalizedTrack = normalizeCameraTrack(track);
  cameraTrackEntries.value = normalizedTrack;
  syncMotionPathFromTrack(normalizedTrack);
  if (resetSession) {
    cameraTrackSessionStartedAt = Date.now();
    hasGeneratedMotionPathInSession = false;
  }
}

function buildCameraTrackPoseSnapshot() {
  const resolvedPose = normalizeFixedCameraView(props.endpointCameraView);
  const currentView = getDesiredCameraView();
  const pose = cinematicController.pose;
  const range = Number.isFinite(Number(pose?.range))
    ? Number(pose.range)
    : clamp(currentView.distance * 2.05, 40, 180);

  return {
    lon: resolvedPose.lon,
    lat: resolvedPose.lat,
    altitude: resolvedPose.altitude,
    heading: wrapHeading(Number.isFinite(Number(pose?.heading)) ? Number(pose.heading) : currentView.heading),
    pitch: clamp(Number.isFinite(Number(pose?.pitch)) ? Number(pose.pitch) : currentView.pitch, -90, -4),
    roll: clamp(Number.isFinite(Number(pose?.roll)) ? Number(pose.roll) : currentView.roll, -5, 5),
    fovV: clamp(Number.isFinite(Number(pose?.fovV)) ? Number(pose.fovV) : currentView.fovV, 20, 80),
    distance: clamp(
      Number.isFinite(Number(pose?.distance)) ? Number(pose.distance) : currentView.distance,
      MIN_CINEMATIC_DISTANCE,
      MAX_CINEMATIC_DISTANCE
    ),
    range,
  };
}

function recordCameraTrackEntry(entry = {}, options = {}) {
  const {
    coalesceKey = '',
    coalesceWindowMs = 420,
    includeMotionPath = false,
  } = options;
  const now = Date.now();
  const details = entry.details && typeof entry.details === 'object'
    ? { ...entry.details }
    : {};

  if (includeMotionPath && motionPathPoints.value.length >= 2) {
    details.motionPath = motionPathPoints.value.map((point) => ({ ...point }));
  }

  const nextEntry = {
    id: entry.id || `camera-track-${now}-${Math.random().toString(36).slice(2, 8)}`,
    type: entry.type || 'camera-action',
    label: entry.label || '镜头动作',
    source: entry.source || 'panel',
    recordedAt: new Date(now).toISOString(),
    offsetMs: Math.max(0, now - cameraTrackSessionStartedAt),
    details,
    pose: buildCameraTrackPoseSnapshot(),
    dronePose: entry.dronePose && typeof entry.dronePose === 'object'
      ? buildMotionDronePose(entry.dronePose)
      : buildMotionDronePoseSnapshot(),
  };

  let nextTrack = [...cameraTrackEntries.value];
  const lastEntry = nextTrack[nextTrack.length - 1];
  const canCoalesce = Boolean(
    coalesceKey &&
    lastEntry &&
    lastEntry.details?.coalesceKey === coalesceKey &&
    now - new Date(lastEntry.recordedAt).getTime() <= coalesceWindowMs
  );

  if (canCoalesce) {
    nextTrack[nextTrack.length - 1] = {
      ...lastEntry,
      ...nextEntry,
      id: lastEntry.id,
      offsetMs: lastEntry.offsetMs,
      details: {
        ...nextEntry.details,
        coalesceKey,
      },
    };
  } else {
    nextTrack.push({
      ...nextEntry,
      details: {
        ...nextEntry.details,
        coalesceKey: coalesceKey || undefined,
      },
    });
  }

  if (nextTrack.length > CAMERA_TRACK_LIMIT) {
    nextTrack = nextTrack.slice(-CAMERA_TRACK_LIMIT);
  }

  cameraTrackEntries.value = nextTrack.map((item) => ({
    ...item,
    details: Object.fromEntries(
      Object.entries(item.details || {}).filter(([key, value]) => key !== 'coalesceKey' && value !== undefined)
    ),
  }));

  emit('camera-track-update', {
    track: cameraTrackEntries.value,
    latestEntry: cameraTrackEntries.value[cameraTrackEntries.value.length - 1] || null,
    motionPath: motionPathPoints.value.map((point) => ({ ...point })),
    dronePose: motionDronePose.value ? { ...motionDronePose.value } : null,
  });
}

function resetCinematicVelocities() {
  Object.keys(cinematicController.velocity).forEach((key) => {
    cinematicController.velocity[key] = 0;
  });
}

function syncCinematicControllerFromProps(options = {}) {
  const { hard = false, emitImmediately = false } = options;

  const view = props.endpointCameraView;
  const normalizedView = normalizeCameraView(view);
  const resolvedPose = resolveCameraPoseFromView(view);

  cinematicController.desired.lon = resolvedPose.lon;
  cinematicController.desired.lat = resolvedPose.lat;
  cinematicController.desired.altitude = resolvedPose.altitude;
  cinematicController.desired.heading = wrapHeading(normalizedView.heading);
  cinematicController.desired.pitch = clamp(normalizedView.pitch, -90, -5);
  cinematicController.desired.roll = clamp(normalizedView.roll, -5, 5);
  cinematicController.desired.fovV = normalizedView.fovV;
  cinematicController.desired.distance = clamp(
    normalizedView.distance,
    MIN_CINEMATIC_DISTANCE,
    MAX_CINEMATIC_DISTANCE
  );

  if (hard || !Number.isFinite(cinematicController.current.lon)) {
    cinematicController.current.lon = cinematicController.desired.lon;
    cinematicController.current.lat = cinematicController.desired.lat;
    cinematicController.current.altitude = cinematicController.desired.altitude;
    cinematicController.current.heading = cinematicController.desired.heading;
    cinematicController.current.pitch = cinematicController.desired.pitch;
    cinematicController.current.roll = cinematicController.desired.roll;
    cinematicController.current.fovV = cinematicController.desired.fovV;
    cinematicController.current.distance = cinematicController.desired.distance;
    cinematicController.current.compX = DEFAULT_COMPOSITION_X;
    cinematicController.current.compY = DEFAULT_COMPOSITION_Y;
    cinematicController.compositionSide = Math.sign(DEFAULT_COMPOSITION_X) || -1;
    cinematicController.pose = null;
    resetCinematicVelocities();
  }

  if (emitImmediately) {
    cinematicController.lastEmittedPose = null;
  }
}

function startCameraAnimationLoop() {
  if (cinematicController.frameId || !cameraViewer || !cameraReady.value) {
    return;
  }

  cinematicController.lastTimestamp = 0;
  cinematicController.frameId = requestAnimationFrame(stepCinematicCamera);
}

function stopCameraAnimationLoop() {
  if (cinematicController.frameId) {
    cancelAnimationFrame(cinematicController.frameId);
  }

  cinematicController.frameId = null;
  cinematicController.lastTimestamp = 0;
}

function getCompositionTargets(timeSec) {
  if (cinematicController.desired.pitch <= -89.5) {
    return { x: 0, y: 0 };
  }

  const xDrift = layeredNoise(timeSec + cinematicController.noiseSeed * 0.013, {
    seed: 2.1,
    frequency: 0.055,
    amplitude: 0.018,
  });
  const yDrift = layeredNoise(timeSec + cinematicController.noiseSeed * 0.017, {
    seed: 5.3,
    frequency: 0.042,
    amplitude: 0.012,
  });

  return {
    x: clamp(cinematicController.compositionSide * 0.11 + xDrift, -0.18, 0.18),
    y: clamp(DEFAULT_COMPOSITION_Y + yDrift, -0.02, 0.1),
  };
}

function easeTrajectory01(t) {
  const next = clamp(t, 0, 1);
  return next * next * (3 - 2 * next);
}

function updateOrbitTrajectory(dt, timeSec) {
  const target = normalizeCameraTarget();
  const dir = orbitDirection.value === 'cw' ? -1 : 1;
  const angularRateDeg = 8 + orbitSpeed.value * 2.4;
  const elapsed = Math.max(0, timeSec - trajectoryState.orbitStartSec);
  const nextAngle = trajectoryState.orbitAngleDeg + dir * angularRateDeg * dt;
  const upOffset = trajectoryState.orbitBaseHeight + orbitHeightRate.value * elapsed;
  const targetCartesian = Cesium.Cartesian3.fromDegrees(target.lon, target.lat, target.altitude);
  const cameraCartesian = enuOffsetToCartesian(
    targetCartesian,
    new Cesium.Cartesian3(
      Math.cos(Cesium.Math.toRadians(nextAngle)) * trajectoryState.orbitBaseRadius,
      Math.sin(Cesium.Math.toRadians(nextAngle)) * trajectoryState.orbitBaseRadius,
      upOffset
    )
  );
  const pose = cartesianToDegrees(cameraCartesian);
  const bankHint = dir * Math.min(3.6, orbitSpeed.value * 0.18);

  trajectoryState.orbitAngleDeg = nextAngle;
  setDesiredCameraPose(pose);
  setDesiredLookAtTarget({ bankHint });
  appendMotionPathPoint(pose, { bankHint });
  cinematicController.compositionSide = dir > 0 ? 1 : -1;
}

function updateTrackingTrajectory(timeSec) {
  const target = normalizeCameraTarget();
  const elapsed = Math.max(0, timeSec - trajectoryState.trackingStartSec);
  const duration = Math.max(0.001, trajectoryState.trackingDuration);
  const progress = clamp(elapsed / duration, 0, 1);
  const eased = easeTrajectory01(progress);
  const dir = trajectoryState.trackingDirection === 'left' ? -1 : 1;
  const lateralMeters = dir * trackingSpan.value * eased;
  const curveMeters = trackingCurve.value * Math.sin(eased * Math.PI);
  const upOffset = trajectoryState.trackingStartOffset.up + trackingHeightRate.value * elapsed;
  const axisHeading = Cesium.Math.toRadians(trajectoryState.trackingAxisHeading);
  const forwardHeading = Cesium.Math.toRadians(trajectoryState.trackingForwardHeading);
  const east = trajectoryState.trackingStartOffset.east
    + Math.sin(axisHeading) * lateralMeters
    + Math.sin(forwardHeading) * curveMeters;
  const north = trajectoryState.trackingStartOffset.north
    + Math.cos(axisHeading) * lateralMeters
    + Math.cos(forwardHeading) * curveMeters;
  const targetCartesian = Cesium.Cartesian3.fromDegrees(target.lon, target.lat, target.altitude);
  const cameraCartesian = enuOffsetToCartesian(
    targetCartesian,
    new Cesium.Cartesian3(east, north, upOffset)
  );
  const pose = cartesianToDegrees(cameraCartesian);
  const bankHint = dir * Math.min(3.2, trackingSpeed.value * 0.14);

  setDesiredCameraPose(pose);
  setDesiredLookAtTarget({ bankHint });
  appendMotionPathPoint(pose, { bankHint });
  cinematicController.compositionSide = dir > 0 ? 1 : -1;

  if (progress >= 1) {
    stopTracking({ completed: true, record: true });
  }
}

function updateDollyTrajectory(timeSec) {
  const target = normalizeCameraTarget();
  const elapsed = Math.max(0, timeSec - trajectoryState.dollyStartSec);
  const duration = Math.max(0.001, trajectoryState.dollyDuration);
  const progress = clamp(elapsed / duration, 0, 1);
  const eased = easeTrajectory01(progress);
  const startOffset = trajectoryState.dollyStartOffset || { east: 0, north: 0, up: DEFAULT_CINEMATIC_DISTANCE };
  const startDistance = Math.max(0.001, Math.hypot(startOffset.east, startOffset.north, startOffset.up));
  const nextDistance = lerp(startDistance, trajectoryState.dollyEndDistance, eased);
  const scale = nextDistance / startDistance;
  const targetCartesian = Cesium.Cartesian3.fromDegrees(target.lon, target.lat, target.altitude);
  const cameraCartesian = enuOffsetToCartesian(
    targetCartesian,
    new Cesium.Cartesian3(
      startOffset.east * scale,
      startOffset.north * scale,
      startOffset.up * scale
    )
  );
  const pose = cartesianToDegrees(cameraCartesian);

  setDesiredCameraPose(pose);
  setDesiredLookAtTarget();
  appendMotionPathPoint(pose);
  cinematicController.compositionSide = trajectoryState.dollyDirection === 'in' ? 1 : -1;

  if (progress >= 1) {
    stopDolly({ completed: true, record: true });
  }
}

function updateDesiredMotionTargets(dt, timeSec) {
  if (applyActiveMotionPlan(timeSec)) {
    cinematicController.desired.pitch = clamp(cinematicController.desired.pitch, -90, -5);
    cinematicController.desired.fovV = clamp(cinematicController.desired.fovV, 20, 80);
    cinematicController.desired.distance = clamp(
      cinematicController.desired.distance,
      MIN_CINEMATIC_DISTANCE,
      MAX_CINEMATIC_DISTANCE
    );
    return;
  }

  const movePulse = breathingEnvelope(timeSec + 1.2, {
    cycle: 5.9,
    pauseRatio: 0.14,
    floor: 0.28,
  });

  if (orbitActive.value) {
    updateOrbitTrajectory(dt, timeSec);
    return;
  }

  if (trackingActive.value) {
    updateTrackingTrajectory(timeSec);
    return;
  }

  if (dollyActive.value) {
    updateDollyTrajectory(timeSec);
    return;
  }

  switch (motionInput.moveDirection) {
    case 'forward':
      cinematicController.desired.pitch += 19 * movePulse * dt;
      break;
    case 'backward':
      cinematicController.desired.pitch -= 19 * movePulse * dt;
      break;
    case 'left':
      cinematicController.desired.heading = wrapHeading(
        cinematicController.desired.heading - 26 * movePulse * dt
      );
      cinematicController.compositionSide = -1;
      break;
    case 'right':
      cinematicController.desired.heading = wrapHeading(
        cinematicController.desired.heading + 26 * movePulse * dt
      );
      cinematicController.compositionSide = 1;
      break;
    default:
      break;
  }

  const hybridDistance = recommendedDistanceForFov(cinematicController.desired.fovV);
  cinematicController.desired.distance = clamp(
    cinematicController.desired.distance + (hybridDistance - cinematicController.desired.distance) * Math.min(1, dt * 0.7),
    MIN_CINEMATIC_DISTANCE,
    MAX_CINEMATIC_DISTANCE
  );
  cinematicController.desired.pitch = clamp(cinematicController.desired.pitch, -90, -5);
}

function updateCinematicSprings(dt, timeSec) {
  const compositionTarget = getCompositionTargets(timeSec);
  const positionFields = [
    ['lon', cinematicController.desired.lon],
    ['lat', cinematicController.desired.lat],
    ['altitude', cinematicController.desired.altitude],
  ];
  const cameraFields = [
    ['heading', cinematicController.desired.heading, { ...CAMERA_SPRING, angle: true }],
    ['pitch', cinematicController.desired.pitch, CAMERA_SPRING],
    ['roll', cinematicController.desired.roll, CAMERA_SPRING],
    ['fovV', cinematicController.desired.fovV, CAMERA_SPRING],
    ['distance', cinematicController.desired.distance, { stiffness: 12, damping: 6.2 }],
  ];
  const compositionFields = [
    ['compX', compositionTarget.x],
    ['compY', compositionTarget.y],
  ];

  positionFields.forEach(([field, targetValue]) => {
    const next = springStep(
      cinematicController.current[field],
      targetValue,
      cinematicController.velocity[field],
      dt,
      TARGET_SPRING
    );
    cinematicController.current[field] = next.value;
    cinematicController.velocity[field] = next.velocity;
  });

  cameraFields.forEach(([field, targetValue, config]) => {
    const next = springStep(
      cinematicController.current[field],
      targetValue,
      cinematicController.velocity[field],
      dt,
      config
    );
    cinematicController.current[field] = next.value;
    cinematicController.velocity[field] = next.velocity;
  });

  compositionFields.forEach(([field, targetValue]) => {
    const next = springStep(
      cinematicController.current[field],
      targetValue,
      cinematicController.velocity[field],
      dt,
      COMPOSITION_SPRING
    );
    cinematicController.current[field] = next.value;
    cinematicController.velocity[field] = next.velocity;
  });
}

function buildCinematicPose(timeSec, forceLookAtTarget = false) {
  const aspectRatio = getCameraAspectRatio();
  const baseFovV = clamp(cinematicController.current.fovV, 20, 80);
  const droneMotionActive = forceLookAtTarget || isPhysicalDroneMotionActive();

  // 固定机位模式锁定在终点；物理运动模式使用同一套 current 位姿驱动小窗和主地图视锥体。
  const anchorPos = normalizeCameraTarget();
  const controllerPosition = {
    lon: cinematicController.current.lon,
    lat: cinematicController.current.lat,
    altitude: cinematicController.current.altitude,
  };
  const useMotionPosition = cameraPositionMode.value === 'motion';
  const currentPosition = useMotionPosition
    ? {
        lon: Number.isFinite(controllerPosition.lon) ? controllerPosition.lon : anchorPos.lon,
        lat: Number.isFinite(controllerPosition.lat) ? controllerPosition.lat : anchorPos.lat,
        altitude: Number.isFinite(controllerPosition.altitude) ? controllerPosition.altitude : anchorPos.altitude,
      }
    : {
        lon: Number.isFinite(anchorPos.lon) ? anchorPos.lon : controllerPosition.lon,
        lat: Number.isFinite(anchorPos.lat) ? anchorPos.lat : controllerPosition.lat,
        altitude: Number.isFinite(anchorPos.altitude) ? anchorPos.altitude : controllerPosition.altitude,
      };
  const fovH = computeHorizontalFov(baseFovV, aspectRatio);

  if (droneMotionActive) {
    const target = normalizeCameraTarget();
    const lookAt = getLookAtOrientation(currentPosition, target);

    // 物理运动时位置使用 current，朝向直接 lookAt 目标，避免位置在环绕而画面仍滞后抖动。
    return {
      ...currentPosition,
      heading: wrapHeading(lookAt.heading),
      pitch: clamp(lookAt.pitch, -90, 30),
      roll: clamp(cinematicController.current.roll, -4, 4),
      fovV: baseFovV,
      fovH,
      range: clamp(lookAt.distance * 2.05, 40, 180),
      distance: clamp(lookAt.distance, MIN_CINEMATIC_DISTANCE, MAX_CINEMATIC_DISTANCE),
    };
  }

  const isTopDownView = cinematicController.desired.pitch <= -89.5 && cinematicController.current.pitch <= -89.5;
  const fovV = clamp(
    baseFovV + layeredNoise(timeSec + cinematicController.noiseSeed * 0.041, {
      seed: 31.1,
      frequency: 0.058,
      amplitude: 0.12,
    }),
    20,
    80
  );
  const animatedFovH = computeHorizontalFov(fovV, aspectRatio);
  const heading = wrapHeading(
    cinematicController.current.heading
    + (isTopDownView ? 0 : cinematicController.current.compX * animatedFovH)
    + (isTopDownView
      ? 0
      : layeredNoise(timeSec + cinematicController.noiseSeed * 0.047, {
        seed: 41.9,
        frequency: 0.102,
        amplitude: 0.36,
      }))
  );
  const pitch = clamp(
    cinematicController.current.pitch
    + (isTopDownView ? 0 : cinematicController.current.compY * fovV)
    + (isTopDownView
      ? 0
      : layeredNoise(timeSec + cinematicController.noiseSeed * 0.053, {
        seed: 53.7,
        frequency: 0.094,
        amplitude: 0.28,
      })),
    -90,
    -4
  );
  const roll = isTopDownView
    ? 0
    : clamp(
      layeredNoise(timeSec + cinematicController.noiseSeed * 0.061, {
        seed: 67.1,
        frequency: 0.118,
        amplitude: 0.9,
      }),
      -2.6,
      2.6
    );

  return {
    ...currentPosition,
    heading,
    pitch,
    roll,
    fovV,
    fovH: animatedFovH,
    range: clamp(cinematicController.current.distance * 2.05, 40, 180),
    distance: cinematicController.current.distance,
  };
}

function isPoseDifferentEnough(nextPose, prevPose = cinematicController.lastEmittedPose) {
  if (!prevPose) {
    return true;
  }

  return (
    Math.abs(nextPose.heading - prevPose.heading) >= 0.22 ||
    Math.abs(nextPose.pitch - prevPose.pitch) >= 0.18 ||
    Math.abs(nextPose.fovV - prevPose.fovV) >= 0.2 ||
    Math.abs(nextPose.altitude - prevPose.altitude) >= 0.6 ||
    Math.abs(nextPose.lon - prevPose.lon) >= 0.0000025 ||
    Math.abs(nextPose.lat - prevPose.lat) >= 0.0000025
  );
}

function maybeEmitCinematicPose(pose, timestamp, force = false) {
  if (!force && timestamp - cinematicController.lastEmitAt < CAMERA_EMIT_INTERVAL_MS) {
    return;
  }

  if (!force && !isPoseDifferentEnough(pose)) {
    return;
  }

  cinematicController.lastEmitAt = timestamp;
  cinematicController.lastEmittedPose = { ...pose };
  emitConfigUpdate(pose);
}

function stepCinematicCamera(timestamp) {
  if (!cameraViewer || !cameraReady.value || !props.endpointCameraView?.enabled) {
    stopCameraAnimationLoop();
    return;
  }

  const previousTimestamp = cinematicController.lastTimestamp || timestamp;
  const dt = clamp((timestamp - previousTimestamp) / 1000, 1 / 120, 0.05);
  const timeSec = timestamp / 1000;

  cinematicController.lastTimestamp = timestamp;
  const hadPhysicalDroneMotion = isPhysicalDroneMotionActive();
  updateDesiredMotionTargets(dt, timeSec);
  updateCinematicSprings(dt, timeSec);

  const pose = buildCinematicPose(timeSec, hadPhysicalDroneMotion);
  cinematicController.pose = pose;
  applyViewToViewer(pose);

  maybeEmitCinematicPose(pose, timestamp);

  cinematicController.frameId = requestAnimationFrame(stepCinematicCamera);
}

function initCameraViewer() {
  if (!cameraContainerRef.value || !cameraViewportRef.value) return;

  if (cameraViewer) {
    stopCameraAnimationLoop();
    cameraViewer.destroy();
    cameraViewer = null;
  }

  cameraViewportRef.value.innerHTML = '';

  const rect = cameraContainerRef.value.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);

  if (w < 10 || h < 10) {
    console.warn(`⚠️ 终点相机容器尺寸过小(${w}×${h})，延迟初始化...`);
    setTimeout(() => initCameraViewer(), 200);
    return;
  }

  try {
    cameraViewer = new Cesium.Viewer(cameraViewportRef.value, {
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
      shouldAnimate: true,
      scene3DOnly: true,
      contextOptions: {
        webgl: {
          preserveDrawingBuffer: true,
        },
      },
    });

    cameraViewer.cesiumWidget.creditContainer.style.display = 'none';

    const toolbar = cameraViewportRef.value.querySelector('.cesium-viewer-toolbar');
    if (toolbar) toolbar.style.display = 'none';

    const cesiumWidget = cameraViewportRef.value.querySelector('.cesium-widget');
    if (cesiumWidget) {
      cesiumWidget.style.width = w + 'px';
      cesiumWidget.style.height = h + 'px';
    }

    const cesiumCanvas = cameraViewportRef.value.querySelector('canvas');
    if (cesiumCanvas) {
      cesiumCanvas.style.width = w + 'px';
      cesiumCanvas.style.height = h + 'px';
    }

    const canvasEl = cameraViewer.scene.canvas;
    canvasEl.style.pointerEvents = 'none';

    loadCameraTiles();

    cameraViewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(116.4, 39.9, 15000000),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 }
    });

    cameraReady.value = true;
    updateCameraToEndpoint({ hard: true, emitImmediately: true });
    startCameraAnimationLoop();
    console.log(`📷 终点相机Cesium Viewer已初始化 (${w}×${h})`);

    if (cameraResizeObserver) { cameraResizeObserver.disconnect(); }
    cameraResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const newW = Math.round(entry.contentRect.width);
        const newH = Math.round(entry.contentRect.height);
        if (newW > 10 && newH > 10 && cameraViewer && !cameraViewer.isDestroyed()) {
          cameraViewer.resize(newW, newH);
          const widget = cameraViewportRef.value?.querySelector('.cesium-widget');
          if (widget) { widget.style.width = newW + 'px'; widget.style.height = newH + 'px'; }
        }
      }
    });
    cameraResizeObserver.observe(cameraContainerRef.value);
  } catch (error) {
    console.error('❌ 终点相机Cesium Viewer初始化失败:', error);
    cameraReady.value = false;
  }
}

/**
 * 销毁终点相机的独立Cesium Viewer
 */
function destroyCameraViewer() {
  stopCameraAnimationLoop();
  if (cameraResizeObserver) {
    cameraResizeObserver.disconnect();
    cameraResizeObserver = null;
  }
  if (cameraTileset && cameraViewer && !cameraViewer.isDestroyed()) {
    cameraViewer.scene.primitives.remove(cameraTileset);
  }
  cameraTileset = null;
  if (cameraViewer && !cameraViewer.isDestroyed()) {
    cameraViewer.destroy();
  }
  cameraViewer = null;
  if (cameraViewportRef.value) {
    cameraViewportRef.value.innerHTML = '';
  }
  cameraReady.value = false;
  console.log('📷 终点相机Viewer已销毁');
}

/**
 * 加载与主视图相同的3D Tiles模型
 */
async function loadCameraTiles() {
  if (!cameraViewer || !props.tilesUrl?.trim()) {
    console.warn('📷 小窗缺少可用的 3D Tiles URL');
    return;
  }

  try {
    if (cameraTileset && !cameraViewer.isDestroyed()) {
      cameraViewer.scene.primitives.remove(cameraTileset);
      cameraTileset = null;
    }

    cameraTileset = await Cesium.Cesium3DTileset.fromUrl(props.tilesUrl.trim(), {
      maximumScreenSpaceError: 16,
      maximumMemoryUsage: 512,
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

    cameraViewer.scene.primitives.add(cameraTileset);
    cameraTileset.style = new Cesium.Cesium3DTileStyle({ show: true });

    cameraTileset.allTilesLoaded.addEventListener(() => {
      cameraViewer?.scene?.requestRender();
      console.log('📷 终点相机 3D Tiles 瓦片加载完成');
    });

    cameraTileset.tileFailed.addEventListener((error) => {
      console.error('📷 终点相机瓦片加载失败:', error);
    });

    await cameraViewer.zoomTo(cameraTileset, new Cesium.HeadingPitchRange(
      0,
      Cesium.Math.toRadians(-45),
      0
    ));

    console.log('📷 终点相机3D Tiles加载成功:', props.tilesUrl);
    updateCameraToEndpoint({ hard: true, emitImmediately: true });
    cameraViewer.scene.requestRender();
  } catch (e) {
    cameraTileset = null;
    console.warn('📷 加载小窗 3D Tiles 失败:', e);
  }
}

function updateCameraToEndpoint(options = {}) {
  if (!cameraViewer || !props.endpointCameraView) return;

  const { hard = false, emitImmediately = false } = options;

  if (hard) {
    stopMotionPlan();
  }

  syncCinematicControllerFromProps({ hard, emitImmediately });

  if (hard) {
    const pose = buildCinematicPose(performance.now() / 1000);
    cinematicController.pose = pose;
    applyViewToViewer(pose);
    if (emitImmediately) {
      maybeEmitCinematicPose(pose, performance.now(), true);
    }
  }

  startCameraAnimationLoop();
}

function applyViewToViewer(view) {
  if (!cameraViewer) return;

  const lon = view.lon;
  const lat = view.lat;
  const alt = view.altitude;
  const heading = view.heading;
  const pitch = view.pitch;
  const roll = view.roll;
  const fovV = view.fovV;

  // 更新 FOV
  if (Number.isFinite(fovV) && cameraViewer.camera?.frustum) {
    cameraViewer.camera.frustum.fov = Cesium.Math.toRadians(fovV);
  }

  const destination = Cesium.Cartesian3.fromDegrees(lon, lat, alt);
  cameraViewer.camera.setView({
    destination,
    orientation: {
      heading: Cesium.Math.toRadians(heading),
      pitch: Cesium.Math.toRadians(pitch),
      roll: Cesium.Math.toRadians(roll),
    },
  });

  cameraHeading.value = heading;
  cameraPitch.value = pitch;
  cameraRoll.value = roll;
  cameraLon.value = lon;
  cameraLat.value = lat;
  cameraHeight.value = alt;
  cameraFovV.value = fovV;
  cameraDistance.value = Number.isFinite(Number(view.distance))
    ? clamp(Number(view.distance), MIN_CINEMATIC_DISTANCE, MAX_CINEMATIC_DISTANCE)
    : cameraDistance.value;

  // 强制触发渲染，确保运动画面逐帧更新
  cameraViewer.scene.requestRender();
}

// ==================== 运镜操作函数 ====================

function setCameraMode(modeId) {
  currentMode.value = modeId;
  stopAllMotion();
  if (!isDroneMotionMode(modeId)) {
    cameraPositionMode.value = 'anchor';
    motionDronePose.value = null;
    snapCinematicPositionToPose(normalizeCameraTarget());
    emitConfigUpdate({ ...normalizeCameraTarget(), ...getDesiredCameraView() });
  }

  const mode = cameraModes.find((item) => item.id === modeId);
  recordCameraTrackEntry({
    type: 'mode-switch',
    label: mode ? `切换到${mode.name}` : '切换运镜模式',
    details: {
      modeId,
      controlMode: isDroneMotionMode(modeId) ? 'drone-position' : 'lens-only',
      summary: mode?.desc || modeId,
    },
  });
}

function handleToggleEndpointCamera(enabled) {
  emit('toggle-endpoint-camera', enabled);
  recordCameraTrackEntry({
    type: enabled ? 'endpoint-camera-enabled' : 'endpoint-camera-disabled',
    label: enabled ? '启用终点视角' : '关闭终点视角',
    details: {
      enabled,
      summary: enabled ? '终点相机画面已启用' : '终点相机画面已关闭',
    },
  });
}

async function handleCaptureSnapshot() {
  if (!cameraViewer || !cameraReady.value || !cameraViewer.scene?.canvas) {
    alert('终点相机画面尚未就绪，请稍后重试');
    return;
  }

  try {
    cameraViewer.scene.requestRender();
    cameraViewer.render();

    await new Promise((resolve) => requestAnimationFrame(() => resolve()));

    const dataUrl = cameraViewer.scene.canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `endpoint_camera_${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
    console.log('📸 终点相机截图已保存');
  } catch (error) {
    console.error('❌ 终点相机截图失败:', error);
    alert(`终点相机截图失败: ${error.message}`);
  }
}

function handleResetCamera() {
  stopAllMotion();
  stopCameraAnimationLoop();
  clearMotionPath();
  hasGeneratedMotionPathInSession = false;

  const target = normalizeCameraTarget();
  const currentView = resolveCameraPoseFromView(props.endpointCameraView);
  const nextHeading = wrapHeading(
    Number.isFinite(cinematicController.desired.heading)
      ? cinematicController.desired.heading
      : currentView.heading
  );
  const nextDistance = clamp(
    Number.isFinite(cinematicController.current.distance)
      ? cinematicController.current.distance
      : currentView.distance,
    MIN_CINEMATIC_DISTANCE,
    MAX_CINEMATIC_DISTANCE
  );
  const resetView = {
    heading: nextHeading,
    pitch: -90,
    roll: 0,
    fovV: currentView.fovV,
    distance: nextDistance,
  };
  const resetPose = {
    ...resetView,
    ...getCameraPositionFromTargetView(target, resetView),
  };

  cinematicController.desired.lon = resetPose.lon;
  cinematicController.desired.lat = resetPose.lat;
  cinematicController.desired.altitude = resetPose.altitude;
  cinematicController.desired.heading = resetPose.heading;
  cinematicController.desired.pitch = resetPose.pitch;
  cinematicController.desired.roll = resetPose.roll;
  cinematicController.desired.fovV = resetPose.fovV;
  cinematicController.desired.distance = resetPose.distance;

  cinematicController.current.lon = resetPose.lon;
  cinematicController.current.lat = resetPose.lat;
  cinematicController.current.altitude = resetPose.altitude;
  cinematicController.current.heading = resetPose.heading;
  cinematicController.current.pitch = resetPose.pitch;
  cinematicController.current.roll = resetPose.roll;
  cinematicController.current.fovV = resetPose.fovV;
  cinematicController.current.distance = resetPose.distance;
  cinematicController.current.compX = 0;
  cinematicController.current.compY = 0;
  cinematicController.compositionSide = Math.sign(DEFAULT_COMPOSITION_X) || -1;
  tiltPitch.value = -90;
  resetCinematicVelocities();

  cinematicController.pose = resetPose;
  cinematicController.lastEmittedPose = { ...resetPose };
  cinematicController.lastEmitAt = performance.now();

  if (cameraViewer) {
    applyViewToViewer(resetPose);
  } else {
    cameraHeading.value = resetPose.heading;
    cameraPitch.value = resetPose.pitch;
    cameraRoll.value = resetPose.roll;
    cameraLon.value = resetPose.lon;
    cameraLat.value = resetPose.lat;
    cameraHeight.value = resetPose.altitude;
    cameraFovV.value = resetPose.fovV;
    cameraDistance.value = resetPose.distance;
  }

  emitConfigUpdate(resetPose);
  recordCameraTrackEntry({
    type: 'camera-reset',
    label: '重置为俯拍镜头',
    details: {
      summary: '相机已重置到终点俯拍状态，视锥体朝下',
      heading: resetPose.heading,
      pitch: resetPose.pitch,
      fovV: resetPose.fovV,
    },
  });
  emit('reset');
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function applyPanelFrame(position = panelPosition.value, size = panelSize.value) {
  if (!panelRef.value) return;

  panelRef.value.style.left = `${position.x}px`;
  panelRef.value.style.top = `${position.y}px`;
  panelRef.value.style.width = `${size.width}px`;
  panelRef.value.style.height = `${size.height}px`;
}

function getPanelBounds(size = panelSize.value) {
  return {
    maxX: Math.max(PANEL_MARGIN, window.innerWidth - size.width - PANEL_MARGIN),
    maxY: Math.max(PANEL_MARGIN, window.innerHeight - size.height - PANEL_MARGIN),
  };
}

function getPanelSizeBounds(position = panelPosition.value) {
  const viewportMaxWidth = Math.max(320, window.innerWidth - PANEL_MARGIN * 2);
  const viewportMaxHeight = Math.max(260, window.innerHeight - PANEL_MARGIN * 2);
  const minWidth = Math.min(MIN_PANEL_WIDTH, viewportMaxWidth);
  const minHeight = Math.min(MIN_PANEL_HEIGHT, viewportMaxHeight);

  return {
    minWidth,
    minHeight,
    maxWidth: Math.max(minWidth, window.innerWidth - position.x - PANEL_MARGIN),
    maxHeight: Math.max(minHeight, window.innerHeight - position.y - PANEL_MARGIN),
  };
}

function getClampedPanelPosition(nextPosition = panelPosition.value, size = panelSize.value) {
  const bounds = getPanelBounds(size);
  return {
    x: clamp(nextPosition.x, PANEL_MARGIN, bounds.maxX),
    y: clamp(nextPosition.y, PANEL_MARGIN, bounds.maxY),
  };
}

function clampPanelToViewport(nextPosition = panelPosition.value, size = panelSize.value) {
  panelPosition.value = getClampedPanelPosition(nextPosition, size);
  applyPanelFrame(panelPosition.value, size);
}

function getClampedPanelSize(nextSize = panelSize.value, position = panelPosition.value) {
  const bounds = getPanelSizeBounds(position);
  return {
    width: Math.round(clamp(nextSize.width, bounds.minWidth, bounds.maxWidth)),
    height: Math.round(clamp(nextSize.height, bounds.minHeight, bounds.maxHeight)),
  };
}

function clampPanelSize(nextSize = panelSize.value, position = panelPosition.value) {
  panelSize.value = getClampedPanelSize(nextSize, position);
  applyPanelFrame(position, panelSize.value);
}

function placePanelNearViewportCorner() {
  panelSize.value = getClampedPanelSize(
    { width: DEFAULT_PANEL_WIDTH, height: DEFAULT_PANEL_HEIGHT },
    { x: PANEL_MARGIN, y: PANEL_MARGIN }
  );
  const bounds = getPanelBounds(panelSize.value);
  panelPosition.value = {
    x: bounds.maxX,
    y: bounds.maxY,
  };
  hasPlacedPanel.value = true;
  applyPanelFrame(panelPosition.value, panelSize.value);
}

function handleWindowResize() {
  if (!hasPlacedPanel.value) {
    placePanelNearViewportCorner();
    return;
  }

  const clampedPosition = getClampedPanelPosition(panelPosition.value, panelSize.value);
  const clampedSize = getClampedPanelSize(panelSize.value, clampedPosition);
  panelSize.value = clampedSize;
  panelPosition.value = getClampedPanelPosition(clampedPosition, clampedSize);
  applyPanelFrame(panelPosition.value, panelSize.value);
}

function isInteractiveDragBlocker(target) {
  return target?.closest?.('.close-btn');
}

function beginDrag(clientX, clientY) {
  const rect = panelRef.value?.getBoundingClientRect?.();
  const left = rect?.left ?? panelPosition.value.x;
  const top = rect?.top ?? panelPosition.value.y;

  stopResize();
  isDragging.value = true;
  dragOffset.value = {
    x: clientX - left,
    y: clientY - top,
  };
}

function updateDragPosition(clientX, clientY) {
  clampPanelToViewport({
    x: clientX - dragOffset.value.x,
    y: clientY - dragOffset.value.y,
  });
}

function startDrag(event) {
  const target = event.target instanceof Element ? event.target : null;

  if (event.button !== 0 || isResizing.value || isInteractiveDragBlocker(target)) {
    return;
  }

  beginDrag(event.clientX, event.clientY);
  activeDragPointerId.value = event.pointerId;
  document.addEventListener('pointermove', onDrag, true);
  document.addEventListener('pointerup', stopDrag, true);
  document.addEventListener('pointercancel', stopDrag, true);

  try {
    event.currentTarget?.setPointerCapture?.(event.pointerId);
  } catch (error) {
    console.warn('⚠️ 标题栏 pointer capture 失败，已回退到 window 监听:', error);
  }

  event.preventDefault();
}

function startDragMouse(event) {
  const target = event.target instanceof Element ? event.target : null;

  if ('PointerEvent' in window || event.button !== 0 || isResizing.value || isInteractiveDragBlocker(target)) {
    return;
  }

  beginDrag(event.clientX, event.clientY);
  document.addEventListener('mousemove', onDragMouse, true);
  document.addEventListener('mouseup', stopDragMouse, true);
  event.preventDefault();
}

function onDrag(event) {
  if (!isDragging.value || event.pointerId !== activeDragPointerId.value) return;
  updateDragPosition(event.clientX, event.clientY);
}

function onDragMouse(event) {
  if (!isDragging.value) return;
  updateDragPosition(event.clientX, event.clientY);
}

function stopDrag() {
  activeDragPointerId.value = null;
  isDragging.value = false;
  document.removeEventListener('pointermove', onDrag, true);
  document.removeEventListener('pointerup', stopDrag, true);
  document.removeEventListener('pointercancel', stopDrag, true);
}

function stopDragMouse() {
  isDragging.value = false;
  document.removeEventListener('mousemove', onDragMouse, true);
  document.removeEventListener('mouseup', stopDragMouse, true);
}

function beginResize(clientX, clientY) {
  stopDrag();
  stopDragMouse();
  isResizing.value = true;
  resizeOrigin.value = {
    mouseX: clientX,
    mouseY: clientY,
    width: panelSize.value.width,
    height: panelSize.value.height,
  };
}

function updateResize(clientX, clientY) {
  const nextSize = {
    width: resizeOrigin.value.width + (clientX - resizeOrigin.value.mouseX),
    height: resizeOrigin.value.height + (clientY - resizeOrigin.value.mouseY),
  };

  clampPanelSize(nextSize);
}

function startResize(event) {
  if (event.button !== 0) {
    return;
  }

  beginResize(event.clientX, event.clientY);
  activeResizePointerId.value = event.pointerId;
  document.addEventListener('pointermove', onResize, true);
  document.addEventListener('pointerup', stopResize, true);
  document.addEventListener('pointercancel', stopResize, true);

  try {
    event.currentTarget?.setPointerCapture?.(event.pointerId);
  } catch (error) {
    console.warn('⚠️ 缩放手柄 pointer capture 失败，已回退到 window 监听:', error);
  }

  event.preventDefault();
}

function startResizeMouse(event) {
  if ('PointerEvent' in window || event.button !== 0) {
    return;
  }

  beginResize(event.clientX, event.clientY);
  document.addEventListener('mousemove', onResizeMouse, true);
  document.addEventListener('mouseup', stopResizeMouse, true);
  event.preventDefault();
}

function onResize(event) {
  if (!isResizing.value || event.pointerId !== activeResizePointerId.value) return;
  updateResize(event.clientX, event.clientY);
}

function onResizeMouse(event) {
  if (!isResizing.value) return;
  updateResize(event.clientX, event.clientY);
}

function stopResize() {
  activeResizePointerId.value = null;
  isResizing.value = false;
  document.removeEventListener('pointermove', onResize, true);
  document.removeEventListener('pointerup', stopResize, true);
  document.removeEventListener('pointercancel', stopResize, true);
}

function stopResizeMouse() {
  isResizing.value = false;
  document.removeEventListener('mousemove', onResizeMouse, true);
  document.removeEventListener('mouseup', stopResizeMouse, true);
}

function wrapHeading(value) {
  if (!Number.isFinite(value)) return -90;

  let next = value % 360;
  if (next > 180) next -= 360;
  if (next <= -180) next += 360;
  return next;
}

function getDesiredCameraView() {
  return {
    heading: cinematicController.desired.heading,
    pitch: cinematicController.desired.pitch,
    roll: cinematicController.desired.roll,
    fovV: cinematicController.desired.fovV,
    distance: cinematicController.desired.distance,
  };
}

function getScaledMotionPlanStepDuration(step = {}) {
  const baseDuration = Math.max(0.35, Number(step.duration) || 0.8);
  const holdFactor = step.hold ? MOTION_PLAN_HOLD_SCALE : 1;
  return baseDuration * MOTION_PLAN_DURATION_SCALE * holdFactor;
}

function getMotionPlanDuration(plan) {
  return (plan?.steps || []).reduce((total, step) => total + getScaledMotionPlanStepDuration(step), 0);
}

function easeMotionPlan(t) {
  const next = clamp(t, 0, 1);
  return next < 0.5
    ? 4 * next * next * next
    : 1 - Math.pow(-2 * next + 2, 3) / 2;
}

function interpolateMotionPlanHeading(step, t) {
  const progress = clamp(t, 0, 1);
  const fromHeadingRaw = Number.isFinite(step?.from?.headingRaw)
    ? step.from.headingRaw
    : step?.from?.heading;
  const toHeadingRaw = Number.isFinite(step?.to?.headingRaw)
    ? step.to.headingRaw
    : step?.to?.heading;

  return wrapHeading(lerp(fromHeadingRaw, toHeadingRaw, progress));
}

function buildMotionPlanSteps(plan, baseView) {
  let cursor = {
    ...baseView,
    headingRaw: baseView.heading,
    compositionSide: cinematicController.compositionSide,
  };
  let elapsed = 0;

  return (plan?.steps || []).map((step) => {
    const duration = getScaledMotionPlanStepDuration(step);
    const from = { ...cursor };
    const to = { ...cursor };

    if (!step.hold) {
      if (Number.isFinite(step.headingBy)) {
        to.headingRaw = cursor.headingRaw + step.headingBy;
        to.heading = wrapHeading(to.headingRaw);
      }
      if (Number.isFinite(step.pitchBy)) {
        to.pitch = clamp(cursor.pitch + step.pitchBy, -90, -5);
      }
      if (Number.isFinite(step.rollBy)) {
        to.roll = clamp(cursor.roll + step.rollBy, -5, 5);
      }
      if (Number.isFinite(step.fovBy)) {
        to.fovV = clamp(cursor.fovV + step.fovBy, 20, 80);
      }
      if (Number.isFinite(step.distanceBy)) {
        to.distance = clamp(cursor.distance + step.distanceBy, MIN_CINEMATIC_DISTANCE, MAX_CINEMATIC_DISTANCE);
      }
    }

    if (!Number.isFinite(to.headingRaw)) {
      to.headingRaw = cursor.headingRaw;
    }

    if (step.compositionSide === -1 || step.compositionSide === 1) {
      to.compositionSide = step.compositionSide;
    }

    const builtStep = {
      ...step,
      duration,
      from,
      to,
      startAt: elapsed,
      endAt: elapsed + duration,
    };

    elapsed += duration;
    cursor = { ...to };
    return builtStep;
  });
}

function stopMotionPlan(options = {}) {
  const {
    completed = false,
    record = completed,
    reason = completed ? 'completed' : 'stopped',
  } = options;
  const completedPlan = motionPlanState.plan;

  motionPlanState.active = false;
  motionPlanState.plan = null;
  motionPlanState.steps = [];
  motionPlanState.startedAtSec = 0;
  motionPlanState.totalDuration = 0;
  motionPlanState.finalTarget = null;
  activeMotionPlanId.value = '';

  if (record && completedPlan) {
    recordCameraTrackEntry({
      type: completed ? 'motion-plan-completed' : 'motion-plan-stopped',
      label: completed ? `${completedPlan.name} 完成` : `${completedPlan.name} 停止`,
      details: {
        planId: completedPlan.id,
        reason,
        summary: completed ? '预设运镜已执行完成' : '预设运镜已停止',
      },
    });
  }

  if (completed && completedPlan) {
    activeMotionPlanName.value = completedPlan.name;
    motionPlanProgress.value = 100;
    motionPlanStepLabel.value = '镜头流程已完成，已停在最终镜头。';
    return;
  }

  activeMotionPlanName.value = '待命';
  motionPlanProgress.value = 0;
  motionPlanStepLabel.value = '点击预设，一键执行旋转、推拉和停顿组合镜头。';
}

function playMotionPlan(plan) {
  if (!plan || !props.endpointCameraView?.enabled || !cameraReady.value) {
    return;
  }

  if (activeMotionPlanId.value === plan.id) {
    stopMotionPlan({ reason: 'toggle-stop', record: true });
    return;
  }

  stopAllMotion();
  cameraPositionMode.value = 'anchor';
  motionDronePose.value = null;
  snapCinematicPositionToPose(normalizeCameraTarget());
  emitConfigUpdate({ ...normalizeCameraTarget(), ...getDesiredCameraView() });

  const baseView = getDesiredCameraView();
  const steps = buildMotionPlanSteps(plan, baseView);

  if (steps.length === 0) {
    return;
  }

  motionPlanState.active = true;
  motionPlanState.plan = plan;
  motionPlanState.steps = steps;
  motionPlanState.startedAtSec = performance.now() / 1000;
  motionPlanState.totalDuration = steps[steps.length - 1].endAt;
  motionPlanState.finalTarget = { ...steps[steps.length - 1].to };

  activeMotionPlanId.value = plan.id;
  activeMotionPlanName.value = plan.name;
  motionPlanProgress.value = 0;
  motionPlanStepLabel.value = steps[0].label || `${plan.name} 开始`;
  recordCameraTrackEntry({
    type: 'motion-plan-start',
    label: `启动${plan.name}`,
    details: {
      planId: plan.id,
      durationMs: Math.round(motionPlanState.totalDuration * 1000),
      steps: steps.map((step) => step.label),
      summary: `${plan.name} 已启动，预计 ${motionPlanState.totalDuration.toFixed(1)}s`,
    },
  });
  startCameraAnimationLoop();
}

function applyActiveMotionPlan(timeSec) {
  if (!motionPlanState.active || !motionPlanState.plan || motionPlanState.steps.length === 0) {
    return false;
  }

  const elapsed = Math.max(0, timeSec - motionPlanState.startedAtSec);
  const total = Math.max(0.001, motionPlanState.totalDuration);

  if (elapsed >= total) {
    const finalTarget = motionPlanState.finalTarget || motionPlanState.steps[motionPlanState.steps.length - 1]?.to;
    if (finalTarget) {
      cinematicController.desired.heading = finalTarget.heading;
      cinematicController.desired.pitch = finalTarget.pitch;
      cinematicController.desired.roll = finalTarget.roll;
      cinematicController.desired.fovV = finalTarget.fovV;
      cinematicController.desired.distance = finalTarget.distance;
      cinematicController.compositionSide = finalTarget.compositionSide ?? cinematicController.compositionSide;
    }

    stopMotionPlan({ completed: true });
    return true;
  }

  const step = motionPlanState.steps.find((item) => elapsed <= item.endAt) || motionPlanState.steps[motionPlanState.steps.length - 1];
  const localElapsed = clamp(elapsed - step.startAt, 0, step.duration);
  const progress = step.duration <= 0 ? 1 : localElapsed / step.duration;
  const eased = step.hold ? 1 : easeMotionPlan(progress);

  cinematicController.desired.heading = interpolateMotionPlanHeading(step, eased);
  cinematicController.desired.pitch = lerp(step.from.pitch, step.to.pitch, eased);
  cinematicController.desired.roll = lerp(step.from.roll, step.to.roll, eased);
  cinematicController.desired.fovV = lerp(step.from.fovV, step.to.fovV, eased);
  cinematicController.desired.distance = lerp(step.from.distance, step.to.distance, eased);
  cinematicController.compositionSide = eased < 0.5
    ? step.from.compositionSide
    : step.to.compositionSide;

  motionPlanProgress.value = Math.round((elapsed / total) * 100);
  motionPlanStepLabel.value = step.label || motionPlanState.plan.name;
  return true;
}

function commitCameraView(changes = {}, options = {}) {
  if (!props.endpointCameraView?.enabled) return;

  const {
    stopMotion = true,
    syncDistanceWithFov = changes.distance === undefined,
    compositionSide = null,
  } = options;

  if (stopMotion) {
    stopAllMotion();
  }

  const current = getDesiredCameraView();
  const nextFov = changes.fovV !== undefined
    ? clamp(changes.fovV, 20, 80)
    : current.fovV;
  const nextDistance = changes.distance !== undefined
    ? clamp(changes.distance, MIN_CINEMATIC_DISTANCE, MAX_CINEMATIC_DISTANCE)
    : (
      syncDistanceWithFov && changes.fovV !== undefined
        ? clamp(
          current.distance * 0.35 + recommendedDistanceForFov(nextFov) * 0.65,
          MIN_CINEMATIC_DISTANCE,
          MAX_CINEMATIC_DISTANCE
        )
        : current.distance
    );

  cinematicController.desired.heading = changes.heading !== undefined
    ? wrapHeading(changes.heading)
    : current.heading;
  cinematicController.desired.pitch = changes.pitch !== undefined
    ? clamp(changes.pitch, -90, -5)
    : current.pitch;
  cinematicController.desired.roll = changes.roll !== undefined
    ? clamp(changes.roll, -5, 5)
    : current.roll;
  cinematicController.desired.fovV = nextFov;
  cinematicController.desired.distance = nextDistance;

  if (compositionSide === -1 || compositionSide === 1) {
    cinematicController.compositionSide = compositionSide;
  }

  startCameraAnimationLoop();
}

function applyShotPreset(preset) {
  if (!preset) return;

  commitCameraView({
    pitch: preset.pitch,
    fovV: preset.fovV,
    distance: recommendedDistanceForFov(preset.fovV),
  });
  recordCameraTrackEntry({
    type: 'shot-preset',
    label: `镜头预设:${preset.name}`,
    details: {
      presetId: preset.id,
      summary: preset.desc || `${preset.name} 已应用`,
    },
  });
}

function runQuickAction(actionId) {
  const current = getDesiredCameraView();
  const actionMeta = getQuickActionMeta(actionId);

  switch (actionId) {
    case 'yaw-left':
      commitCameraView(
        { heading: current.heading - 12 },
        { compositionSide: -1 }
      );
      break;
    case 'yaw-right':
      commitCameraView(
        { heading: current.heading + 12 },
        { compositionSide: 1 }
      );
      break;
    case 'truck-left':
      commitCameraView(
        { heading: current.heading - 24 },
        { compositionSide: -1 }
      );
      break;
    case 'truck-right':
      commitCameraView(
        { heading: current.heading + 24 },
        { compositionSide: 1 }
      );
      break;
    case 'rise':
      commitCameraView({ pitch: current.pitch + 14 });
      break;
    case 'lower':
      commitCameraView({ pitch: current.pitch - 14 });
      break;
    case 'push-forward':
      commitCameraView({
        fovV: current.fovV - 6,
        distance: current.distance - 7,
      });
      break;
    case 'pull-back':
      commitCameraView({
        fovV: current.fovV + 6,
        distance: current.distance + 7,
      });
      break;
    case 'tilt-up':
      commitCameraView({ pitch: current.pitch + 8 });
      break;
    case 'tilt-down':
      commitCameraView({ pitch: current.pitch - 8 });
      break;
    case 'widen':
      commitCameraView({ fovV: current.fovV + 8 });
      break;
    case 'tighten':
      commitCameraView({ fovV: current.fovV - 8 });
      break;
    default:
      break;
  }

  if (actionMeta) {
    recordCameraTrackEntry({
      type: 'quick-action',
      label: `快捷运镜:${actionMeta.name}`,
      details: {
        actionId,
        summary: actionMeta.desc || actionMeta.name,
      },
    });
  }
}

function applyFov() {
  commitCameraView({ fovV: cameraFovV.value });
  recordCameraTrackEntry({
    type: 'fov-adjust',
    label: '调整 FOV',
    details: {
      fovV: cameraFovV.value,
      summary: `FOV 调整为 ${Number(cameraFovV.value).toFixed(0)}°`,
    },
  }, {
    coalesceKey: 'fov-adjust',
    coalesceWindowMs: 500,
  });
}

function setLensPreset(fovV) {
  commitCameraView({ fovV });
  const preset = lensPresets.find((item) => item.value === fovV);
  recordCameraTrackEntry({
    type: 'lens-preset',
    label: `镜头焦段:${preset?.name || `${fovV}°`}`,
    details: {
      fovV,
      summary: preset ? `${preset.name} 镜头已应用` : `镜头切换为 ${fovV}°`,
    },
  });
}

// ---- 云台朝向 ----
function startMove(direction) {
  stopMotionPlan();
  stopOrbit();
  stopDolly();
  motionInput.moveDirection = direction;
  recordCameraTrackEntry({
    type: 'move-start',
    label: `云台${direction === 'forward' ? '上仰' : direction === 'backward' ? '下压' : direction === 'left' ? '左摇' : '右摇'}`,
    details: {
      direction,
      summary: `云台开始${direction === 'forward' ? '上仰' : direction === 'backward' ? '下压' : direction === 'left' ? '向左摇镜' : '向右摇镜'}`,
    },
  });
  startCameraAnimationLoop();
}

function stopMove() {
  if (moveInterval) {
    clearInterval(moveInterval);
    moveInterval = null;
  }
  motionInput.moveDirection = null;
}

// ---- 环绕运镜 ----
function setOrbitDirection(dir) {
  orbitDirection.value = dir;
  cinematicController.compositionSide = dir === 'cw' ? -1 : 1;
  recordCameraTrackEntry({
    type: 'orbit-direction',
    label: dir === 'cw' ? '环绕方向:顺时针' : '环绕方向:逆时针',
    details: {
      direction: dir,
      summary: dir === 'cw' ? '环绕方向已切换为顺时针' : '环绕方向已切换为逆时针',
    },
  });
}

function toggleOrbit() {
  if (orbitActive.value) {
    stopOrbit({ record: true, reason: 'manual-stop' });
  } else {
    startOrbit();
  }
}

function startOrbit() {
  stopMotionPlan();
  stopMove();
  stopTracking();
  stopDolly();
  const target = normalizeCameraTarget();
  const currentPose = getCurrentCameraPoseSnapshot();
  const currentOffset = getTargetLocalOffsetFromPose(currentPose, target);
  const currentRadius = Math.hypot(currentOffset.east, currentOffset.north);
  const currentView = getDesiredCameraView();
  const fallbackAngleDeg = -wrapHeading(currentView.heading) - 90;
  const startPose = currentPose && [currentPose.lon, currentPose.lat, currentPose.altitude].every(Number.isFinite)
    ? currentPose
    : buildEndpointStartPose(target);

  orbitActive.value = true;
  // 基于当前真实相机相对目标的偏移启动环绕，避免从终点中心跳变到环绕轨道。
  trajectoryState.orbitAngleDeg = currentRadius > 0.5
    ? Cesium.Math.toDegrees(Math.atan2(currentOffset.north, currentOffset.east))
    : fallbackAngleDeg;
  trajectoryState.orbitStartSec = performance.now() / 1000;
  trajectoryState.orbitBaseRadius = clamp(
    currentRadius > 0.5
      ? currentRadius
      : (orbitRadius.value || DEFAULT_CINEMATIC_DISTANCE * 0.6),
    12,
    MAX_CINEMATIC_DISTANCE
  );
  trajectoryState.orbitBaseHeight = Number.isFinite(currentOffset.up) ? currentOffset.up : 0;
  cinematicController.compositionSide = orbitDirection.value === 'cw' ? -1 : 1;
  beginPhysicalMotionPath(startPose);
  recordCameraTrackEntry({
    type: 'orbit-start',
    label: orbitDirection.value === 'cw' ? '开始顺时针环绕' : '开始逆时针环绕',
    details: {
      direction: orbitDirection.value,
      speed: orbitSpeed.value,
      radius: trajectoryState.orbitBaseRadius,
      heightRate: orbitHeightRate.value,
      summary: `${orbitDirection.value === 'cw' ? '顺时针' : '逆时针'}环绕已开始，半径 ${trajectoryState.orbitBaseRadius.toFixed(0)}m`,
    },
  });
  startCameraAnimationLoop();
}

function stopOrbit(options = {}) {
  const { record = false, reason = 'stopped' } = options;
  const wasActive = orbitActive.value;
  if (orbitInterval) {
    clearInterval(orbitInterval);
    orbitInterval = null;
  }
  orbitActive.value = false;
  if (record && wasActive) {
    recordCameraTrackEntry({
      type: 'orbit-stop',
      label: '停止环绕',
      details: {
        reason,
        summary: '环绕运镜已停止',
      },
    }, {
      includeMotionPath: true,
    });
  }
}

// ---- 平移运镜 ----
function startTracking(direction) {
  stopMotionPlan();
  stopMove();
  stopOrbit();
  stopTracking();
  stopDolly();

  const target = normalizeCameraTarget();
  
  // 使用当前无人机位置作为起点（而非终点位置），支持连续运动
  // 优先级：motionDronePose（已有运动轨迹时） > 终点坐标（首次运动）
  const currentDronePos = motionDronePose.value;
  let startPose;
  
  if (currentDronePos && Number.isFinite(currentDronePos.lon)) {
    // 已有运动轨迹：从当前位置继续
    startPose = {
      lon: currentDronePos.lon,
      lat: currentDronePos.lat,
      altitude: currentDronePos.altitude,
      heading: currentDronePos.heading ?? (cinematicController.current.heading ?? -90),
      pitch: -90, // 平移时保持朝下
      roll: currentDronePos.roll ?? 0,
    };
  } else {
    // 首次运动或无 motionDronePose：从终点开始
    startPose = buildEndpointStartPose(target);
  }

  const offsetFromTarget = getTargetLocalOffsetFromPose(startPose, target);
  const lookAt = getLookAtOrientation(startPose, target);

  trackingActive.value = true;
  trajectoryState.trackingDirection = direction;
  trajectoryState.trackingStartSec = performance.now() / 1000;
  trajectoryState.trackingDuration = Math.max(0.6, trackingSpan.value / Math.max(1, trackingSpeed.value));
  // 从当前位置相对目标的偏移开始（而非从0）
  trajectoryState.trackingStartOffset = offsetFromTarget;
  trajectoryState.trackingAxisHeading = wrapHeading(
    lookAt.heading + (direction === 'left' ? -90 : 90)
  );
  trajectoryState.trackingForwardHeading = lookAt.heading;
  cinematicController.compositionSide = direction === 'left' ? -1 : 1;
  beginPhysicalMotionPath(startPose);

  recordCameraTrackEntry({
    type: 'tracking-start',
    label: direction === 'left' ? '开始左向平移' : '开始右向平移',
    details: {
      direction,
      speed: trackingSpeed.value,
      span: trackingSpan.value,
      curve: trackingCurve.value,
      heightRate: trackingHeightRate.value,
      summary: `${direction === 'left' ? '左向' : '右向'}平移已开始，行程 ${trackingSpan.value}m`,
    },
  });
  startCameraAnimationLoop();
}

function stopTracking(options = {}) {
  const { completed = false, record = false, reason = completed ? 'completed' : 'stopped' } = options;
  const wasActive = trackingActive.value;

  trackingActive.value = false;

  if (record && wasActive) {
    recordCameraTrackEntry({
      type: completed ? 'tracking-completed' : 'tracking-stop',
      label: completed ? '平移完成' : '停止平移',
      details: {
        reason,
        summary: completed ? '平移运镜已执行完成' : '平移运镜已停止',
      },
    }, {
      includeMotionPath: true,
    });
  }
}

// ---- 推拉运镜 ----
function startDolly(direction) {
  stopMotionPlan();
  stopMove();
  stopOrbit();
  stopTracking();
  stopDolly();

  const target = normalizeCameraTarget();
  // 使用终点位置作为无人机运动的起始位置（而非相机当前位置）
  // 推拉从终点正上方小距离开始
  const startOffsetUp = Math.max(MIN_CINEMATIC_DISTANCE * 0.3, 15);
  const alignedStartOffset = { east: 0, north: 0, up: startOffsetUp };

  const startDistance = Math.max(0.001, startOffsetUp);
  const directionFactor = direction === 'in' ? -1 : 1;
  const endDistance = clamp(
    startDistance + directionFactor * dollyTravel.value,
    MIN_CINEMATIC_DISTANCE,
    MAX_CINEMATIC_DISTANCE
  );

  if (Math.abs(endDistance - startDistance) < 0.8) {
    return;
  }

  dollyActive.value = true;
  trajectoryState.dollyDirection = direction;
  trajectoryState.dollyStartSec = performance.now() / 1000;
  trajectoryState.dollyDuration = Math.max(0.6, Math.abs(endDistance - startDistance) / Math.max(1, dollySpeed.value));
  trajectoryState.dollyStartOffset = alignedStartOffset;
  trajectoryState.dollyEndDistance = endDistance;

  // 用对齐后的位置作为起点位姿（从终点正上方开始）
  const alignedPose = buildAlignedVerticalPose(target, alignedStartOffset.up);
  beginPhysicalMotionPath(alignedPose);

  recordCameraTrackEntry({
    type: 'dolly-start',
    label: direction === 'in' ? '开始前推' : '开始拉远',
    details: {
      direction,
      speed: dollySpeed.value,
      travel: Math.abs(endDistance - startDistance),
      summary: direction === 'in'
        ? `镜头开始前推，目标推进 ${Math.abs(endDistance - startDistance).toFixed(0)}m`
        : `镜头开始拉远，目标拉远 ${Math.abs(endDistance - startDistance).toFixed(0)}m`,
    },
  });
  startCameraAnimationLoop();
}

// 构建目标正上方垂直线上的位姿（用于推拉对齐）
function buildAlignedVerticalPose(target, altitudeAboveTarget) {
  if (!target || !Number.isFinite(altitudeAboveTarget)) return null;

  const targetAlt = Number(target.altitude);
  const droneAlt = targetAlt + altitudeAboveTarget;

  return {
    lon: target.lon,
    lat: target.lat,
    altitude: droneAlt,
    heading: cinematicController.current.heading ?? -90,
    pitch: -90,
    roll: 0,
  };
}

function stopDolly(options = {}) {
  const { completed = false, record = false, reason = completed ? 'completed' : 'stopped' } = options;
  const wasActive = dollyActive.value;
  if (dollyInterval) {
    clearInterval(dollyInterval);
    dollyInterval = null;
  }
  dollyActive.value = false;
  trajectoryState.dollyDirection = null;

  if (record && wasActive) {
    recordCameraTrackEntry({
      type: completed ? 'dolly-completed' : 'dolly-stop',
      label: completed ? '推拉完成' : '停止推拉',
      details: {
        reason,
        summary: completed ? '推拉运镜已执行完成' : '推拉运镜已停止',
      },
    }, {
      includeMotionPath: true,
    });
  }
}

// ---- 倾斜运镜 ----
function applyTilt() {
  if (!cameraViewer) return;
  commitCameraView({ pitch: tiltPitch.value });
  recordCameraTrackEntry({
    type: 'tilt-apply',
    label: '应用俯仰角',
    details: {
      pitch: tiltPitch.value,
      summary: `俯仰角调整为 ${Number(tiltPitch.value).toFixed(0)}°`,
    },
  });
}

// ---- 通用停止 ----
function stopAllMotion() {
  stopMove();
  stopOrbit();
  stopTracking();
  stopDolly();
  stopMotionPlan();
  if (tiltInterval) {
    clearInterval(tiltInterval);
    tiltInterval = null;
  }
}

// ---- 辅助 ----
function formatAngle(deg) {
  return wrapHeading(deg).toFixed(1);
}

function formatTrackOffset(offsetMs) {
  const seconds = Math.max(0, Number(offsetMs) || 0) / 1000;
  return `${seconds.toFixed(1)}s`;
}

function emitConfigUpdate(changes) {
  suppressExternalViewSyncUntil = Date.now() + 180;
  emit('camera-config-update', {
    ...props.endpointCameraView,
    ...changes,
    positionMode: cameraPositionMode.value,
  });
}

onUnmounted(() => {
  stopAllMotion();
  stopDrag();
  stopDragMouse();
  stopResize();
  stopResizeMouse();
  window.removeEventListener('resize', handleWindowResize);
  destroyCameraViewer();
});
</script>

<style scoped>
.drone-camera-panel {
  position: fixed;
  width: 760px;
  height: 420px;
  min-width: 620px;
  min-height: 340px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 56px);
  background: rgba(18, 18, 22, 0.95);
  border: 1px solid rgba(80, 180, 255, 0.25);
  border-radius: 12px;
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.6), 0 0 24px rgba(64, 156, 255, 0.08);
  z-index: 900;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  backdrop-filter: blur(16px);
  font-size: 13px;
  color: #d0dae8;
  user-select: none;
  will-change: left, top, width, height;
}
.drone-camera-panel.dragging {
  cursor: grabbing;
  box-shadow: 0 18px 56px rgba(0, 0, 0, 0.72), 0 0 28px rgba(64, 156, 255, 0.16);
}
.drone-camera-panel.resizing {
  cursor: nwse-resize;
  box-shadow: 0 18px 56px rgba(0, 0, 0, 0.72), 0 0 32px rgba(64, 156, 255, 0.22);
}

/* ====== Header ====== */
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  background: linear-gradient(135deg, rgba(32, 48, 72, 0.9), rgba(18, 26, 42, 0.95));
  border-bottom: 1px solid rgba(80, 160, 255, 0.15);
  cursor: grab;
  touch-action: none;
}
.drone-camera-panel.dragging .panel-header { cursor: grabbing; }
.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 13.5px;
  color: #7ec8ff;
}
.header-left i { color: #50b4ff; }
.header-btns {
  display: flex;
  gap: 4px;
  align-items: center;
}

.header-minimize,
.close-btn {
  background: none;
  border: none;
  color: #8899aa;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
  transition: all .2s;
}

.header-minimize:hover { color: #7ec8ff; background: rgba(80,180,255,.12); }
.close-btn:hover { color: #ff5566; background: rgba(255,85,102,.1); }

/* ====== Body ====== */
.panel-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.panel-resize-handle {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 22px;
  height: 22px;
  cursor: nwse-resize;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  z-index: 9;
  background: linear-gradient(135deg, transparent 0%, transparent 40%, rgba(80, 180, 255, 0.12) 100%);
  touch-action: none;
}
.resize-grip {
  width: 12px;
  height: 12px;
  margin: 0 4px 4px 0;
  border-right: 2px solid rgba(126, 200, 255, 0.45);
  border-bottom: 2px solid rgba(126, 200, 255, 0.45);
  border-bottom-right-radius: 2px;
}

/* ====== Camera View Section ====== */
.camera-view-section {
  flex: 1 1 auto;
  width: auto;
  display: flex;
  flex-direction: column;
  border-right: 1px solid rgba(80, 160, 255, 0.1);
  min-width: 0;
}
.camera-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  background: #0a0f1a;
}
.camera-preview-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.camera-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  background: rgba(0,0,0,.25);
}
.camera-label { font-size: 11.5px; color: #8ab4e0; font-weight: 600; display: flex; align-items: center; gap: 5px; }
.camera-label i { font-size: 10px; }
.view-mode-badge {
  display: inline-block;
  font-size: 9px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 3px;
  letter-spacing: 0.5px;
}
.drone-mode {
  background: rgba(255, 120, 50, 0.25);
  color: #ff9060;
  border: 1px solid rgba(255, 120, 50, 0.35);
}
.endpoint-mode {
  background: rgba(80, 160, 220, 0.2);
  color: #7ec8ff;
  border: 1px solid rgba(80, 160, 220, 0.3);
}
.toggle-label {
  display: flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  font-size: 11px;
  color: #99bbdd;
}
.toggle-label input[type="checkbox"] {
  accent-color: #409eff;
  width: 14px; height: 14px;
}
.toggle-label input:checked + span { color: #66c; }

.camera-cesium-container {
  flex: 1;
  position: relative;
  overflow: hidden;
  background: #0a0f1a;
  min-height: 200px;
}
.camera-cesium-viewport {
  position: absolute;
  inset: 0;
}

/* 相机 HUD 叠加层 */
.fpv-hud-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 8;
}
.fpv-corner {
  position: absolute;
  width: 18px;
  height: 18px;
  border-color: rgba(255, 100, 40, 0.7);
  border-style: solid;
  border-width: 0;
}
.fpv-corner--tl { top: 6px; left: 6px; border-top-width: 2px; border-left-width: 2px; }
.fpv-corner--tr { top: 6px; right: 6px; border-top-width: 2px; border-right-width: 2px; }
.fpv-corner--bl { bottom: 6px; left: 6px; border-bottom-width: 2px; border-left-width: 2px; }
.fpv-corner--br { bottom: 6px; right: 6px; border-bottom-width: 2px; border-right-width: 2px; }
.fpv-crosshair {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}
.fpv-crosshair-h, .fpv-crosshair-v {
  position: absolute;
  background: rgba(255, 100, 40, 0.5);
}
.fpv-crosshair-h { width: 20px; height: 1px; top: 0; left: -10px; }
.fpv-crosshair-v { width: 1px; height: 20px; top: -10px; left: 0; }
.fpv-label {
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 2px;
  color: rgba(255, 100, 40, 0.7);
  text-shadow: 0 0 6px rgba(255, 60, 0, 0.5);
}
.fpv-data {
  position: absolute;
  bottom: 6px;
  left: 8px;
  display: flex;
  gap: 10px;
  font-size: 9px;
  font-family: monospace;
  color: rgba(255, 140, 60, 0.75);
  letter-spacing: 0.5px;
}

.camera-loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: #5588aa;
  font-size: 12px;
  z-index: 5;
  background: rgba(8, 12, 20, 0.75);
}
.camera-loading i { font-size: 22px; color: #50a0ee; }

.camera-info-bar {
  padding: 5px 10px;
  background: rgba(0,0,0,.35);
  font-size: 11px;
  color: #88aacc;
  font-family: monospace;
}
.info-placeholder { color: #556677; }
.info-tag {
  font-size: 9px;
  padding: 0 5px;
  border-radius: 3px;
  margin-left: 6px;
  font-weight: 600;
  background: rgba(255,120,50,.15);
  color: #ff9060;
}
.camera-sidebar {
  width: 144px;
  border-left: 1px solid rgba(80, 160, 255, 0.12);
  background:
    linear-gradient(180deg, rgba(14, 22, 34, 0.96), rgba(11, 17, 28, 0.94));
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  overflow-y: auto;
}
.camera-side-group {
  background: rgba(255,255,255,.03);
  border: 1px solid rgba(80,140,220,.12);
  border-radius: 8px;
  padding: 8px;
}
.camera-side-title {
  margin-bottom: 6px;
  font-size: 11px;
  color: #89bce0;
  text-transform: uppercase;
  letter-spacing: .05em;
}
.sidebar-plan-grid {
  grid-template-columns: 1fr;
}
.sidebar-action-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.sidebar-chip {
  border: 1px solid rgba(126, 200, 255, 0.22);
  background: rgba(10, 22, 34, 0.78);
  color: #d5ecff;
  border-radius: 8px;
  padding: 8px 6px;
  font-size: 10.5px;
  min-height: 46px;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
  transition: all .18s;
}
.sidebar-chip:hover:not(:disabled) {
  background: rgba(26, 68, 110, 0.86);
  border-color: rgba(126, 200, 255, 0.45);
}
.sidebar-chip:disabled {
  cursor: not-allowed;
  opacity: .42;
}
.sidebar-chip i {
  font-size: 11px;
}

/* ====== Controls Section ====== */
.controls-section {
  flex: 0 0 272px;
  width: 272px;
  min-width: 272px;
  padding: 8px 10px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  scroll-padding-top: 8px;
}

.control-group {
  background: rgba(255,255,255,.03);
  border: 1px solid rgba(80,140,220,.1);
  border-radius: 8px;
  padding: 8px;
}
.control-group h4 {
  margin: 0 0 6px;
  font-size: 11.5px;
  color: #89bce0;
  text-transform: uppercase;
  letter-spacing: .04em;
}
.track-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.track-header-row h4 {
  margin-bottom: 0;
}
.track-count {
  font-size: 10px;
  color: #7e9fbb;
}
.track-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 164px;
  overflow-y: auto;
  padding-right: 2px;
}
.track-item {
  padding: 7px 8px;
  border-radius: 7px;
  background: rgba(9, 18, 30, 0.72);
  border: 1px solid rgba(80, 140, 220, 0.12);
}
.track-item-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.track-item-label {
  font-size: 11px;
  color: #d8ecff;
  font-weight: 600;
}
.track-item-time {
  font-size: 10px;
  color: #6f97ba;
  font-family: monospace;
}
.track-item-meta {
  margin-top: 4px;
  font-size: 10px;
  line-height: 1.45;
  color: #88a9c4;
}
.track-empty {
  font-size: 10.5px;
  line-height: 1.6;
  color: #6f88a1;
}
.track-list::-webkit-scrollbar {
  width: 4px;
}
.track-list::-webkit-scrollbar-thumb {
  background: rgba(80, 140, 220, 0.2);
  border-radius: 999px;
}

/* Mode Buttons */
.mode-groups {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.mode-group {
  background: rgba(255,255,255,.025);
  border: 1px solid rgba(80,140,220,.1);
  border-radius: 8px;
  overflow: hidden;
}
.mode-group-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px 4px;
  background: linear-gradient(180deg, rgba(32,48,72,0.9), rgba(18,26,42,0.95));
  border-bottom: 1px solid rgba(80,140,220,.12);
}
.mode-group-header i { font-size: 11px; }
.mode-group-header span:first-child {
  font-size: 11.5px;
  font-weight: 600;
  color: #7ec8ff;
}
.mode-group-desc {
  font-size: 9.5px;
  color: #6a8caa;
  margin-left: auto;
  opacity: 0.8;
}
.mode-buttons {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 6px 8px 8px;
}
.mode-buttons--compact {
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
  padding: 5px 8px 6px;
}
.preset-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.plan-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.motion-plan-group {
  position: static;
  top: auto;
  z-index: auto;
  background: rgba(255,255,255,.03);
  box-shadow: none;
}
.quick-move-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.mode-btn {
  padding: 6px 4px;
  border: 1px solid rgba(80,140,220,.15);
  background: rgba(255,255,255,.02);
  color: #99bbdd;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11.5px;
  transition: all .2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.mode-btn:hover { background: rgba(60,130,210,.12); color: #c0deff; }
.mode-btn.active {
  background: rgba(56,132,240,.18);
  border-color: rgba(56,132,240,.5);
  color: #7ec8ff;
  box-shadow: 0 0 8px rgba(56,132,220,.12);
}
.mode-btn i { font-size: 12px; }

.preset-btn,
.plan-btn,
.quick-move-btn,
.lens-btn {
  padding: 8px 7px;
  border: 1px solid rgba(80,140,220,.15);
  background: linear-gradient(180deg, rgba(255,255,255,.04), rgba(255,255,255,.02));
  color: #a8c9e8;
  border-radius: 7px;
  cursor: pointer;
  font-size: 11px;
  transition: all .18s;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 36px;
}
.preset-btn:hover,
.plan-btn:hover,
.quick-move-btn:hover,
.lens-btn:hover {
  background: rgba(56,132,240,.18);
  border-color: rgba(86,160,240,.4);
  color: #f0f8ff;
}
.preset-btn i,
.plan-btn i,
.quick-move-btn i {
  font-size: 11px;
}
.plan-btn {
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  text-align: left;
  min-height: 58px;
  gap: 4px;
}
.plan-btn span {
  font-size: 11px;
  font-weight: 600;
}
.plan-btn small {
  color: #7ea3c9;
  font-size: 10px;
  font-family: monospace;
}
.plan-btn.active {
  background: rgba(56,132,240,.22);
  border-color: rgba(86,160,240,.48);
  color: #f0f8ff;
  box-shadow: 0 0 10px rgba(64, 156, 255, 0.16);
}
.plan-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
.quick-move-btn {
  flex-direction: column;
  gap: 3px;
  padding: 7px 4px;
  min-height: 42px;
}

.plan-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.plan-header-row h4 {
  margin-bottom: 0;
}
.plan-stop-btn {
  padding: 4px 8px;
  border: 1px solid rgba(230,80,90,.28);
  background: rgba(230,80,90,.12);
  color: #ff8a96;
  border-radius: 999px;
  cursor: pointer;
  font-size: 10.5px;
  transition: all .18s;
}
.plan-stop-btn:hover {
  background: rgba(230,80,90,.2);
  color: #ffd9de;
}
.plan-status {
  margin-top: 8px;
  padding: 8px;
  border-radius: 7px;
  background: rgba(7, 16, 26, 0.48);
  border: 1px solid rgba(80, 140, 220, 0.1);
}
.plan-status.active {
  border-color: rgba(86,160,240,.28);
  box-shadow: inset 0 0 0 1px rgba(86,160,240,.08);
}
.plan-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.plan-status-name {
  color: #d9ecff;
  font-size: 11px;
  font-weight: 600;
}
.plan-status-progress {
  color: #7ec8ff;
  font-size: 10.5px;
  font-family: monospace;
}
.plan-progress-track {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: rgba(255,255,255,.06);
  overflow: hidden;
  margin-bottom: 7px;
}
.plan-progress-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(90, 214, 255, 0.78), rgba(64, 158, 255, 0.96));
  box-shadow: 0 0 10px rgba(64, 158, 255, 0.28);
  transition: width .18s ease-out;
}
.plan-status-text {
  margin: 0;
  color: #93afca;
  font-size: 10.5px;
  line-height: 1.45;
}

/* Joystick */
.joystick-grid {
  position: relative;
  width: 110px;
  height: 110px;
  margin: 0 auto;
}
.joystick-btn {
  position: absolute;
  width: 34px; height: 34px;
  border: 1px solid rgba(80,140,220,.2);
  background: rgba(40,70,110,.35);
  color: #aaccee;
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  transition: all .15s;
}
.joystick-btn:hover, .jooystick-btn:active {
  background: rgba(56,132,240,.35);
  border-color: rgba(56,132,240,.5);
  color: #fff;
}
.j-up { top: 0; left: 38px; }
.j-down { bottom: 0; left: 38px; }
.j-left { top: 38px; left: 0; }
.j-right { top: 38px; right: 0; }
.joystick-center {
  position: absolute;
  top: 38px; left: 38px;
  width: 34px; height: 34px;
  background: rgba(56,132,240,.1);
  border: 1px dashed rgba(80,160,255,.25);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #5588aa;
  pointer-events: none;
}

/* Slider Row */
.slider-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  font-size: 11px;
  color: #99bbcc;
}
.slider-row label { white-space: nowrap; min-width: 36px; }
.slider-row input[type="range"] {
  flex: 1;
  accent-color: #409eff;
  height: 4px;
}
.slider-row span { min-width: 28px; text-align: right; font-family: monospace; color: #7799bb; }
.lens-presets {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

/* Direction Toggle */
.direction-toggle {
  display: flex;
  gap: 4px;
  flex: 1;
}
.direction-toggle button {
  flex: 1;
  padding: 4px 6px;
  border: 1px solid rgba(80,140,220,.15);
  background: rgba(255,255,255,.02);
  color: #99bbdd;
  border-radius: 5px;
  cursor: pointer;
  font-size: 10.5px;
  transition: all .2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
}
.direction-toggle button.active {
  background: rgba(56,132,240,.18);
  border-color: rgba(56,132,240,.5);
  color: #7ec8ff;
}

/* Action Button */
.action-btn {
  padding: 6px 12px;
  border: 1px solid rgba(80,140,220,.2);
  background: rgba(40,70,110,.35);
  color: #aaccee;
  border-radius: 6px;
  cursor: pointer;
  font-size: 11.5px;
  transition: all .2s;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.action-btn:hover { background: rgba(60,130,210,.25); color: #fff; }
.action-btn.primary { background: rgba(56,132,240,.25); border-color: rgba(56,132,240,.45); color: #7ec8ff; }
.action-btn.danger { background: rgba(230,80,90,.15); border-color: rgba(230,80,90,.3); color: #ff7788; }
.action-btn.success { background: rgba(52,180,105,.15); border-color: rgba(52,180,105,.3); color: #5cd67c; }
.action-btn.warning { background: rgba(220,165,50,.15); border-color: rgba(220,165,50,.3); color: #e8b84a; }
.action-btn.active { opacity: 1 !important; box-shadow: 0 0 8px currentColor; }

.dolly-btns { display: flex; gap: 6px; margin-top: 4px; }
.dolly-btns .action-btn { flex: 1; justify-content: center; }

.actions-row {
  display: flex;
  gap: 6px;
  justify-content: center;
  margin-top: auto;
  padding-top: 6px;
}

@media (max-width: 1100px) {
  .drone-camera-panel {
    min-width: 320px;
    min-height: 280px;
  }

  .panel-body {
    flex-direction: column;
  }

  .camera-view-section,
  .controls-section {
    width: 100%;
    min-width: 0;
  }

  .camera-view-section {
    border-right: none;
    border-bottom: 1px solid rgba(80, 160, 255, 0.1);
    min-height: 240px;
  }

  .camera-stage {
    flex-direction: column;
  }

  .camera-sidebar {
    width: 100%;
    border-left: none;
    border-top: 1px solid rgba(80, 160, 255, 0.12);
    max-height: 210px;
  }

  .quick-move-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .plan-grid {
    grid-template-columns: 1fr 1fr;
  }

  .sidebar-plan-grid {
    grid-template-columns: 1fr 1fr;
  }
}
.actions-row .action-btn {
  width: 36px; height: 34px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}

/* Params Display */
.param-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}
.param-item {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  padding: 2px 4px;
  background: rgba(0,0,0,.15);
  border-radius: 4px;
}
.param-item label { color: #7788aa; }
.param-item span { font-family: monospace; color: #99bbdd; }

/* ====== Scoped Deep Selectors for Cesium ====== */
.camera-cesium-container {
  width: 100%;
  height: 100%;
  position: relative;
}

/* 使用 :deep() 穿透 scoped — Cesium 动态生成的 DOM 没有 data-v 属性 */
:deep(.camera-cesium-container .cesium-widget),
:deep(.camera-cesium-container .cesium-viewer) {
  width: 100% !important;
  height: 100% !important;
}

:deep(.camera-cesium-container .cesium-widget-credits) {
  display: none !important;
}

:deep(.camera-cesium-container .cesium-viewer-toolbar) {
  display: none !important;
}

/* ====== Scrollbar ====== */
.controls-section::-webkit-scrollbar { width: 4px; }
.controls-section::-webkit-scrollbar-track { background: transparent; }
.controls-section::-webkit-scrollbar-thumb { background: rgba(80,140,220,.2); border-radius: 4px; }
.camera-sidebar::-webkit-scrollbar { width: 4px; }
.camera-sidebar::-webkit-scrollbar-track { background: transparent; }
.camera-sidebar::-webkit-scrollbar-thumb { background: rgba(80,140,220,.18); border-radius: 4px; }
</style>
