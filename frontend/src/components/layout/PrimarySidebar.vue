<template>
  <nav id="primary-sidebar">
    <div
      v-for="item in navItems"
      :key="item.id"
      class="nav-item"
      :class="{ active: activeNav === item.id }"
      :title="item.title"
      @click="handleNavClick(item.id)"
    >
      <i :class="item.icon"></i>
    </div>

    <div class="nav-spacer"></div>
  </nav>
</template>

<script setup>
import { ref } from 'vue';

const activeNav = ref('project');

const emit = defineEmits(['nav-change', 'planning-start']);

const navItems = [
  { id: 'project', title: '项目', icon: 'fa-solid fa-folder-open' },
  { id: 'route', title: '航线', icon: 'fa-solid fa-route' },
];

const handleNavClick = (navId) => {
  activeNav.value = navId;
  emit('nav-change', navId);
  
  // 点击航线导航时触发规划模式
  if (navId === 'route') {
    emit('planning-start');
  }
};



</script>

<style scoped>
#primary-sidebar {
  width: 60px;
  background: #1a1f2e;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 0;
  box-shadow: 2px 0 8px rgba(0, 0, 0, 0.3);
}

.nav-item {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  color: #8b92a5;
  margin-bottom: 8px;
}

.nav-item:hover {
  background: rgba(59, 130, 246, 0.1);
  color: #3b82f6;
}

.nav-item.active {
  background: rgba(59, 130, 246, 0.15);
  color: #3b82f6;
  box-shadow: inset 3px 0 0 #3b82f6;
}

.nav-spacer {
  flex: 1;
}

.nav-item i {
  font-size: 18px;
}
</style>
