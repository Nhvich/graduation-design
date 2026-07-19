/**
 * 航线管理 Store
 */
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

export const useRouteStore = defineStore('route', () => {
  // 航线列表
  const routes = ref([]);
  
  // 当前选中的航线
  const selectedRouteId = ref(null);
  
  // 规划模式状态
  const isPlanning = ref(false);
  const planningMode = ref('point'); // 'point' | 'auto'
  const isDrawing = ref(false);
  
  // 当前规划的航点
  const currentWaypoints = ref([]);
  const selectedWaypointIndex = ref(-1);
  
  // 智能规划状态
  const takeoffPoint = ref(null);
  const startPoint = ref(null);
  const goalPoint = ref(null);
  const plannedPath = ref(null);
  const planningStatus = ref('idle'); // 'idle' | 'picking-takeoff' | 'picking-start' | 'picking-goal' | 'planning' | 'done'
  
  // 默认高度
  const defaultAltitude = ref(80);

  // 计算属性
  const selectedRoute = computed(() => 
    routes.value.find(r => r.id === selectedRouteId.value)
  );

  const waypointCount = computed(() => currentWaypoints.value.length);

  // 航线 CRUD
  function addRoute(route) {
    const newRoute = {
      id: route.id || `route-${Date.now()}`,
      name: route.name || `航线 ${routes.value.length + 1}`,
      waypoints: route.waypoints || [],
      createdAt: route.createdAt || new Date().toISOString(),
      type: route.type || 'all', // ✅ 添加默认类型
      ...route
    };
    routes.value.push(newRoute);
    console.log('📦 Store: 添加航线', newRoute);
    console.log('📦 Store: 当前航线列表', routes.value.length);
    return newRoute;
  }

  function updateRoute(id, updates) {
    const index = routes.value.findIndex(r => r.id === id);
    if (index !== -1) {
      routes.value[index] = { ...routes.value[index], ...updates };
      console.log('📦 Store: 更新航线', id, updates);
    }
  }

  function deleteRoute(id) {
    const index = routes.value.findIndex(r => r.id === id);
    if (index !== -1) {
      routes.value.splice(index, 1);
      if (selectedRouteId.value === id) {
        selectedRouteId.value = null;
      }
      console.log('📦 Store: 删除航线', id);
    }
  }

  function selectRoute(id) {
    selectedRouteId.value = id;
    console.log('📦 Store: 选中航线', id);
    const route = routes.value.find(r => r.id === id);
    if (route) {
      currentWaypoints.value = [...route.waypoints];
      takeoffPoint.value = route.takeoff_point
        ? { ...route.takeoff_point }
        : null;
      console.log('📦 Store: 加载航点', currentWaypoints.value.length);
    }
  }

  // 规划模式
  function startPlanning(mode = 'point') {
    isPlanning.value = true;
    planningMode.value = mode;
    currentWaypoints.value = [];
    selectedWaypointIndex.value = -1;
    takeoffPoint.value = null;
    startPoint.value = null;
    goalPoint.value = null;
    plannedPath.value = null;
    planningStatus.value = 'idle';
  }

  function stopPlanning() {
    isPlanning.value = false;
    isDrawing.value = false;
    currentWaypoints.value = [];
    selectedWaypointIndex.value = -1;
    takeoffPoint.value = null;
    planningStatus.value = 'idle';
  }

  // 航点操作
  function addWaypoint(lon, lat, altitude = null) {
    const wp = {
      lon,
      lat,
      altitude: altitude ?? defaultAltitude.value,
      id: `wp-${Date.now()}`
    };
    currentWaypoints.value.push(wp);
    return wp;
  }

  function updateWaypoint(index, updates) {
    if (index >= 0 && index < currentWaypoints.value.length) {
      currentWaypoints.value[index] = { 
        ...currentWaypoints.value[index], 
        ...updates 
      };
    }
  }

  function deleteWaypoint(index) {
    if (index >= 0 && index < currentWaypoints.value.length) {
      currentWaypoints.value.splice(index, 1);
      if (selectedWaypointIndex.value >= currentWaypoints.value.length) {
        selectedWaypointIndex.value = currentWaypoints.value.length - 1;
      }
    }
  }

  function selectWaypoint(index) {
    selectedWaypointIndex.value = index;
  }

  function clearWaypoints() {
    currentWaypoints.value = [];
    selectedWaypointIndex.value = -1;
  }

  // 保存当前规划的航线
  function saveCurrentRoute(name) {
    if (currentWaypoints.value.length < 2) return null;
    
    const route = addRoute({
      name: name || `航线 ${routes.value.length + 1}`,
      waypoints: [...currentWaypoints.value]
    });
    
    return route;
  }

  // 智能规划
  function setTakeoffPoint(lon, lat, altitude = null) {
    if (
      lon === null || lon === undefined || lon === '' ||
      lat === null || lat === undefined || lat === ''
    ) {
      takeoffPoint.value = null;
    } else {
      takeoffPoint.value = {
        lon: Number(lon),
        lat: Number(lat),
        altitude: Number.isFinite(Number(altitude)) ? Number(altitude) : 0,
      };
    }
    planningStatus.value = 'idle';
  }

  function setStartPoint(lon, lat) {
    startPoint.value =
      lon === null || lon === undefined || lon === '' ||
      lat === null || lat === undefined || lat === ''
        ? null
        : { lon, lat };
    planningStatus.value = 'idle';
  }

  function setGoalPoint(lon, lat) {
    goalPoint.value =
      lon === null || lon === undefined || lon === '' ||
      lat === null || lat === undefined || lat === ''
        ? null
        : { lon, lat };
    planningStatus.value = 'idle';
  }

  function setPlanningStatus(status) {
    planningStatus.value = status;
  }

  function setPlannedPath(path) {
    plannedPath.value = path;
    if (path && path.length > 0) {
      currentWaypoints.value = path.map((p, i) => ({
        lon: p.lon,
        lat: p.lat,
        altitude: p.altitude || defaultAltitude.value,
        id: `path-${i}`
      }));
    }
  }

  // 设置拾取模式
  function setPickingTakeoff() {
    planningStatus.value = 'picking-takeoff';
  }

  function setPickingStart() {
    planningStatus.value = 'picking-start';
  }

  function setPickingGoal() {
    planningStatus.value = 'picking-goal';
  }

  return {
    // State
    routes,
    selectedRouteId,
    isPlanning,
    planningMode,
    isDrawing,
    currentWaypoints,
    selectedWaypointIndex,
    takeoffPoint,
    startPoint,
    goalPoint,
    plannedPath,
    planningStatus,
    defaultAltitude,
    
    // Computed
    selectedRoute,
    waypointCount,
    
    // Actions
    addRoute,
    updateRoute,
    deleteRoute,
    selectRoute,
    startPlanning,
    stopPlanning,
    addWaypoint,
    updateWaypoint,
    deleteWaypoint,
    selectWaypoint,
    clearWaypoints,
    saveCurrentRoute,
    setTakeoffPoint,
    setStartPoint,
    setGoalPoint,
    setPlanningStatus,
    setPlannedPath,
    setPickingTakeoff,
    setPickingStart,
    setPickingGoal
  };
});
