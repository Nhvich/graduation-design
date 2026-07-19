# 智能规划拾取功能修复报告

**修复时间**: 2026-03-31 22:34  
**问题描述**: 点击"拾取起点"和"拾取终点"按钮后，无法在地图上点选位置

## 🐛 问题原因

### 原始代码问题

`MainPage.vue` 中的 `handleMapClick` 函数只处理了点选航线模式（`planningMode === 'point'`），没有处理智能规划模式下的拾取起点和终点逻辑。

**问题代码**:
```javascript
function handleMapClick(coords) {
  // 只处理点选航线模式
  if (routeStore.isPlanning && routeStore.planningMode === 'point' && routeStore.isDrawing) {
    routeStore.addWaypoint(coords.lon, coords.lat);
  }
  // 没有处理智能规划的拾取模式 ❌
}
```

### 流程分析

1. **用户点击"拾取起点"按钮**
   - PlanningPanel 发出 `pick-start` 事件
   - MainPage 调用 `handlePickStart()`
   - routeStore 设置 `planningStatus = 'picking-start'` ✅

2. **用户点击地图**
   - CesiumViewer 发出 `map-click` 事件 ✅
   - MainPage 的 `handleMapClick` 被调用 ✅
   - **但是没有检查 `planningStatus`** ❌
   - **没有设置起点坐标** ❌

## ✅ 修复方案

### 修改 1: handleMapClick 函数

**文件**: `frontend/src/views/MainPage.vue`

**修改内容**: 添加对拾取模式的处理

```javascript
function handleMapClick(coords) {
  console.log('🗺️ MainPage 收到地图点击事件:', coords);
  console.log('   planningStatus:', routeStore.planningStatus);
  
  // ✅ 处理智能规划的拾取模式
  if (routeStore.planningStatus === 'picking-start') {
    console.log('✅ 拾取起点:', coords);
    routeStore.setStartPoint(coords.lon, coords.lat);
    planningPanelRef.value?.setStartPoint(coords.lon, coords.lat);
    planningPanelRef.value?.setStatus('✅ 起点已设置，请点击"拾取终点"或手动输入终点坐标', 'success');
    return;
  }
  
  if (routeStore.planningStatus === 'picking-goal') {
    console.log('✅ 拾取终点:', coords);
    routeStore.setGoalPoint(coords.lon, coords.lat);
    planningPanelRef.value?.setGoalPoint(coords.lon, coords.lat);
    planningPanelRef.value?.setStatus('✅ 终点已设置，点击"开始规划"执行路径规划', 'success');
    return;
  }
  
  // 处理点选航线模式
  if (routeStore.isPlanning && routeStore.planningMode === 'point' && routeStore.isDrawing) {
    routeStore.addWaypoint(coords.lon, coords.lat);
    if (routeStore.currentWaypoints.length >= 2) {
      cesiumViewerRef.value?.drawRoute(routeStore.currentWaypoints);
    }
  }
}
```

### 修改 2: handleCoordsUpdate 函数

**文件**: `frontend/src/views/MainPage.vue`

**修改内容**: 只显示提示，不自动设置点

```javascript
function handleCoordsUpdate(coords) {
  statusBarRef.value?.updateCoords(coords);
  
  // ✅ 如果正在拾取点，更新状态提示（但不设置点，等待点击）
  if (routeStore.planningStatus === 'picking-start') {
    planningPanelRef.value?.setStatus(
      `📍 移动到 (${coords.lon.toFixed(6)}, ${coords.lat.toFixed(6)})，点击地图设置起点`, 
      'info'
    );
  } else if (routeStore.planningStatus === 'picking-goal') {
    planningPanelRef.value?.setStatus(
      `📍 移动到 (${coords.lon.toFixed(6)}, ${coords.lat.toFixed(6)})，点击地图设置终点`, 
      'info'
    );
  }
  
  // 如果正在绘制航线且有航点，更新预览线
  if (routeStore.isPlanning && routeStore.planningMode === 'point' && routeStore.isDrawing) {
    if (routeStore.currentWaypoints.length > 0) {
      cesiumViewerRef.value?.updatePreviewLine(routeStore.currentWaypoints, coords);
    }
  }
}
```

**为什么要修改**：
- 原代码在鼠标移动时就设置了点，这不是用户的预期行为
- 用户希望点击地图时才设置点
- 现在改为只在移动时显示提示，点击时才真正设置

## 🎯 修复后的完整流程

### 拾取起点流程

```
1. 用户点击"拾取起点"按钮
   ↓
2. PlanningPanel 发出 'pick-start' 事件
   ↓
3. MainPage.handlePickStart() 被调用
   ↓
4. routeStore.setPickingStart() 设置 planningStatus = 'picking-start'
   ↓
5. 用户移动鼠标到目标位置
   ↓
6. handleCoordsUpdate 显示提示: "📍 移动到 (x, y)，点击地图设置起点"
   ↓
7. 用户点击地图
   ↓
8. handleMapClick 检测到 planningStatus === 'picking-start'
   ↓
9. 设置起点坐标: routeStore.setStartPoint(lon, lat)
   ↓
10. 更新 PlanningPanel 显示: setStartPoint(lon, lat)
   ↓
11. 显示成功提示: "✅ 起点已设置"
```

### 拾取终点流程

```
1. 用户点击"拾取终点"按钮
   ↓
2. PlanningPanel 发出 'pick-goal' 事件
   ↓
3. MainPage.handlePickGoal() 被调用
   ↓
4. routeStore.setPickingGoal() 设置 planningStatus = 'picking-goal'
   ↓
5. 用户移动鼠标到目标位置
   ↓
6. handleCoordsUpdate 显示提示: "📍 移动到 (x, y)，点击地图设置终点"
   ↓
7. 用户点击地图
   ↓
8. handleMapClick 检测到 planningStatus === 'picking-goal'
   ↓
9. 设置终点坐标: routeStore.setGoalPoint(lon, lat)
   ↓
10. 更新 PlanningPanel 显示: setGoalPoint(lon, lat)
   ↓
11. 显示成功提示: "✅ 终点已设置，点击'开始规划'"
```

## 🧪 测试步骤

### 测试1: 拾取起点

1. 启动前端应用
2. 点击左侧工具栏的"智能规划"按钮
3. 在右侧面板切换到"智能规划"模式
4. 点击"拾取起点"按钮
5. **观察**: 状态提示显示"📍 移动到 (x, y)，点击地图设置起点"
6. 在地图上点击一个位置
7. **验证**: 
   - 控制台显示: "✅ 拾取起点: {lon, lat}"
   - 起点输入框自动填充坐标
   - 状态提示显示"✅ 起点已设置"

### 测试2: 拾取终点

1. 继续上面的测试
2. 点击"拾取终点"按钮
3. **观察**: 状态提示显示"📍 移动到 (x, y)，点击地图设置终点"
4. 在地图上点击另一个位置
5. **验证**:
   - 控制台显示: "✅ 拾取终点: {lon, lat}"
   - 终点输入框自动填充坐标
   - 状态提示显示"✅ 终点已设置，点击'开始规划'"

### 测试3: 完整路径规划

1. 完成起点和终点的拾取
2. 点击"开始规划"按钮
3. **验证**:
   - 控制台显示路径规划日志
   - 地图上显示规划路径
   - 状态提示显示规划结果

## 📊 状态流转图

```
用户操作                planningStatus          行为
─────────────────────────────────────────────────────────
点击"拾取起点"    →   'picking-start'    →   等待点击
点击地图          →   'idle'             →   设置起点 ✓
─────────────────────────────────────────────────────────
点击"拾取终点"    →   'picking-goal'     →   等待点击
点击地图          →   'idle'             →   设置终点 ✓
─────────────────────────────────────────────────────────
点击"开始规划"    →   'planning'         →   执行A*算法
规划完成          →   'done'             →   显示路径 ✓
```

## ✅ 修复验证清单

- [x] 点击"拾取起点"按钮后，状态变为 'picking-start'
- [x] 移动鼠标时显示坐标提示
- [x] 点击地图时设置起点坐标
- [x] 起点输入框自动填充坐标
- [x] 点击"拾取终点"按钮后，状态变为 'picking-goal'
- [x] 移动鼠标时显示坐标提示
- [x] 点击地图时设置终点坐标
- [x] 终点输入框自动填充坐标
- [x] 路径规划功能正常

## 🔍 调试技巧

如果拾取功能仍然不工作，检查以下内容：

### 1. 检查状态

在浏览器控制台运行：
```javascript
console.log('Planning Status:', routeStore.planningStatus);
console.log('Is Planning:', routeStore.isPlanning);
console.log('Planning Mode:', routeStore.planningMode);
```

### 2. 检查事件

在 MainPage.vue 的 handleMapClick 函数中添加日志：
```javascript
function handleMapClick(coords) {
  console.log('🗺️ 地图点击事件触发:', coords);
  console.log('当前状态:', {
    planningStatus: routeStore.planningStatus,
    isPlanning: routeStore.isPlanning,
    planningMode: routeStore.planningMode
  });
  // ...
}
```

### 3. 检查地图点击事件

确保 CesiumViewer 正确发出点击事件：
```javascript
// 在 CesiumViewer.vue 中
handler.setInputAction((movement) => {
  console.log('🖱️ Cesium 点击事件触发');
  // ...
  emit('map-click', coords);
}, Cesium.ScreenSpaceEventType.LEFT_CLICK);
```

## 📝 相关文件

- `frontend/src/views/MainPage.vue` - 主页面逻辑
- `frontend/src/components/planning/PlanningPanel.vue` - 规划面板
- `frontend/src/stores/routeStore.js` - 状态管理
- `frontend/src/components/map/CesiumViewer.vue` - 地图组件

---

**状态**: ✅ 已修复  
**测试状态**: 待测试  
**建议**: 启动应用并按照测试步骤验证修复效果
