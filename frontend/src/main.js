import { createApp } from 'vue';
import router from './router';
import pinia from './stores';
import App from './App.vue';
import './style.css';
import 'cesium/Build/Cesium/Widgets/widgets.css';

// 创建Vue应用实例
const app = createApp(App);

// 使用Pinia状态管理
app.use(pinia);

// 使用Vue Router
app.use(router);

// 挂载应用
app.mount('#app');

console.log('Vue应用已启动');
