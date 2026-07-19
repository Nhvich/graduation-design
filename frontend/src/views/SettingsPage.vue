<template>
  <div class="settings-page">
    <h1>系统设置</h1>
    <div class="settings-content">
      <p>设置页面 - 功能开发中</p>
      <router-link to="/">返回主页</router-link>
    </div>
  </div>
</template>

<script setup>
// 设置页面
</script>

<style scoped>
.settings-page {
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: #15202b;
  color: #ffffff;
}

.settings-content {
  margin-top: 20px;
  padding: 20px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 8px;
}

a {
  color: #3b82f6;
  text-decoration: none;
  margin-top: 10px;
  display: inline-block;
}

a:hover {
  text-decoration: underline;
}
</style>
