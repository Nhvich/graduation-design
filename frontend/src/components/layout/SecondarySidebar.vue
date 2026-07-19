<template>
  <aside id="secondary-sidebar" :class="{ collapsed }">
    <div class="sidebar-header">
      <div v-show="!collapsed" class="header-copy">
        <h3>航线库</h3>
        <span>{{ filteredRoutes.length }} 条结果</span>
      </div>
      <button
        class="collapse-btn"
        :title="collapsed ? '展开侧边栏' : '收起侧边栏'"
        @click="collapsed = !collapsed"
      >
        <i :class="collapsed ? 'fa-solid fa-chevron-right' : 'fa-solid fa-chevron-left'"></i>
      </button>
    </div>

    <template v-if="!collapsed">
      <div class="sidebar-toolbar">
        <label class="search-box">
          <i class="fa-solid fa-search"></i>
          <input v-model.trim="searchQuery" type="text" placeholder="搜索航线名称" />
        </label>
        <button class="sort-btn" type="button" @click="toggleSortMode">
          <i class="fa-solid fa-arrow-down-wide-short"></i>
          {{ sortModeLabel }}
        </button>
      </div>

      <div class="sidebar-content">
        <div v-if="filteredRoutes.length === 0" class="empty-state">
          <i class="fa-solid fa-route"></i>
          <p>没有匹配的航线</p>
        </div>

        <div v-else class="route-list">
          <article
            v-for="route in filteredRoutes"
            :key="route.id"
            class="route-card"
            :class="{ active: selectedId === route.id }"
            @click="selectRoute(route.id)"
          >
            <div class="route-card-top">
              <div class="route-card-copy">
                <strong class="route-name">{{ route.name }}</strong>
                <span class="route-time">{{ formatRouteTimestamp(route.createdAt) }}</span>
              </div>
              <button
                class="route-action-btn"
                :class="{ active: routeVisibility[route.id] !== false }"
                :title="routeVisibility[route.id] !== false ? '隐藏航线' : '显示航线'"
                @click.stop="toggleVisibility(route.id)"
              >
                <i :class="routeVisibility[route.id] !== false ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash'"></i>
              </button>
            </div>

            <div class="route-tag-row">
              <span v-for="tag in buildRouteTags(route)" :key="tag" class="route-tag">
                {{ tag }}
              </span>
            </div>

            <div class="route-metrics">
              <span>
                <i class="fa-solid fa-location-dot"></i>
                {{ route.waypoints?.length || 0 }} 个航点
              </span>
              <span v-if="route.takeoff_point">
                <i class="fa-solid fa-plane-departure"></i>
                含起飞点
              </span>
            </div>

            <div class="route-actions">
              <button class="route-action-link" type="button" @click.stop="downloadKML(route)">
                <i class="fa-solid fa-download"></i>
                下载
              </button>
              <button class="route-action-link danger" type="button" @click.stop="deleteRoute(route.id)">
                <i class="fa-solid fa-trash"></i>
                删除
              </button>
            </div>
          </article>
        </div>
      </div>

      <div class="sidebar-footer">
        <button class="full-width-btn primary-btn" @click="handleCreateRoute">
          <i class="fa-solid fa-plus"></i>
          创建新航线
        </button>
      </div>
    </template>
  </aside>
</template>

<script setup>
import { computed, ref } from 'vue';
import { buildRouteTags, formatRouteTimestamp } from '@/utils/planningUi';

const props = defineProps({
  routes: {
    type: Array,
    default: () => [],
  },
  selectedId: {
    type: [String, Number],
    default: null,
  },
});

const emit = defineEmits(['select', 'create', 'toggle-visibility', 'download-kml', 'delete']);

const collapsed = ref(false);
const routeVisibility = ref({});
const searchQuery = ref('');
const sortMode = ref('latest');

const sortModeLabel = computed(() => (sortMode.value === 'latest' ? '最新优先' : '名称排序'));

const filteredRoutes = computed(() => {
  const keyword = searchQuery.value.toLowerCase();
  const matched = props.routes.filter((route) => {
    if (!keyword) {
      return true;
    }

    return String(route.name || '').toLowerCase().includes(keyword);
  });

  return [...matched].sort((left, right) => {
    if (sortMode.value === 'name') {
      return String(left.name || '').localeCompare(String(right.name || ''), 'zh-CN');
    }

    const leftTime = new Date(left.createdAt || 0).getTime();
    const rightTime = new Date(right.createdAt || 0).getTime();
    return rightTime - leftTime;
  });
});

function selectRoute(id) {
  emit('select', id);
}

function toggleSortMode() {
  sortMode.value = sortMode.value === 'latest' ? 'name' : 'latest';
}

function toggleVisibility(id) {
  routeVisibility.value[id] = routeVisibility.value[id] === false;
  emit('toggle-visibility', id, routeVisibility.value[id]);
}

function downloadKML(route) {
  emit('download-kml', route);
}

function deleteRoute(id) {
  if (confirm('确定要删除这条航线吗？')) {
    emit('delete', id);
  }
}

function handleCreateRoute() {
  emit('create');
}
</script>

<style scoped>
#secondary-sidebar {
  width: 272px;
  min-width: 272px;
  display: flex;
  flex-direction: column;
  background:
    linear-gradient(180deg, rgba(10, 16, 28, 0.98), rgba(10, 16, 28, 0.94)),
    radial-gradient(circle at top left, rgba(47, 123, 255, 0.12), transparent 38%);
  border-right: 1px solid rgba(148, 163, 184, 0.12);
  transition: width 0.24s ease, min-width 0.24s ease;
}

#secondary-sidebar.collapsed {
  width: 48px;
  min-width: 48px;
}

.sidebar-header,
.sidebar-toolbar,
.sidebar-footer {
  padding: 12px 14px;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
}

.header-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.header-copy h3 {
  margin: 0;
  font-size: 16px;
  color: #f8fbff;
}

.header-copy span {
  font-size: 12px;
  color: #8ea3bd;
}

.collapse-btn {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.72);
  color: #9eb2cb;
  cursor: pointer;
  transition: all 0.2s ease;
}

.collapse-btn:hover {
  color: #ffffff;
  background: rgba(47, 123, 255, 0.2);
}

#secondary-sidebar.collapsed .sidebar-header {
  justify-content: center;
  padding-inline: 10px;
}

.sidebar-toolbar {
  display: flex;
  gap: 10px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.08);
}

.search-box {
  flex: 1;
  height: 36px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.74);
  border: 1px solid rgba(148, 163, 184, 0.12);
  color: #8ea3bd;
}

.search-box input {
  flex: 1;
  border: none;
  background: transparent;
  color: #f8fbff;
  outline: none;
  font-size: 13px;
}

.search-box input::placeholder {
  color: #64748b;
}

.sort-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 1px solid rgba(148, 163, 184, 0.12);
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.74);
  color: #d7e3f5;
  cursor: pointer;
  font-size: 12px;
}

.sidebar-content {
  flex: 1;
  overflow-y: auto;
  padding: 12px 14px;
}

.sidebar-content::-webkit-scrollbar {
  width: 6px;
}

.sidebar-content::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.16);
  border-radius: 999px;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 160px;
  color: #7d8fa8;
}

.route-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.route-card {
  position: relative;
  padding: 11px;
  border-radius: 16px;
  background: rgba(15, 23, 42, 0.68);
  border: 1px solid rgba(148, 163, 184, 0.12);
  cursor: pointer;
  transition: all 0.2s ease;
}

.route-card:hover,
.route-card.active {
  transform: translateY(-1px);
  border-color: rgba(47, 123, 255, 0.32);
  background: linear-gradient(180deg, rgba(17, 31, 57, 0.92), rgba(15, 23, 42, 0.82));
  box-shadow: 0 16px 28px rgba(2, 6, 23, 0.22);
}

.route-card-top,
.route-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.route-card-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.route-name {
  color: #f8fbff;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.route-time {
  color: #7d8fa8;
  font-size: 11px;
}

.route-tag-row,
.route-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.route-tag {
  padding: 3px 7px;
  border-radius: 999px;
  background: rgba(47, 123, 255, 0.14);
  border: 1px solid rgba(47, 123, 255, 0.18);
  color: #dbeafe;
  font-size: 10px;
}

.route-metrics {
  color: #9db0c8;
  font-size: 11px;
}

.route-metrics span,
.route-action-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.route-actions {
  position: relative;
  margin-top: 10px;
}

.route-action-btn,
.route-action-link {
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
}

.route-action-btn {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: rgba(6, 10, 18, 0.42);
  color: #a8bdd6;
}

.route-action-btn.active {
  color: #e8f1ff;
  background: rgba(47, 123, 255, 0.16);
}

.route-action-link {
  padding: 7px 10px;
  border-radius: 9px;
  background: rgba(6, 10, 18, 0.42);
  color: #d7e3f5;
  font-size: 11px;
}

.route-action-link.danger {
  color: #ffc2c4;
}

.route-action-btn:hover,
.route-action-link:hover {
  background: rgba(47, 123, 255, 0.16);
}

.route-action-link.danger:hover {
  background: rgba(239, 68, 68, 0.16);
}

.sidebar-footer {
  border-top: 1px solid rgba(148, 163, 184, 0.08);
}

.full-width-btn {
  width: 100%;
  height: 40px;
  border: none;
  border-radius: 12px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
}

.primary-btn {
  background: linear-gradient(135deg, #2f7bff, #215fcb);
  color: #ffffff;
}
</style>
