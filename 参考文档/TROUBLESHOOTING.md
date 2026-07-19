# 🔍 航线显示问题诊断指南

## 问题：前端没有显示航线数据

### 📋 诊断步骤

#### 1. 使用调试工具页面

访问：**http://localhost:5173/debug.html**

这个页面会自动：
- ✅ 测试后端API连接
- ✅ 显示所有航线数据
- ✅ 检查航点数据是否存在
- ✅ 支持手动执行数据迁移

#### 2. 检查浏览器控制台

1. 打开前端页面：http://localhost:5173
2. 按 F12 打开开发者工具
3. 切换到 Console 标签
4. 查看以下日志：

**应该看到的日志：**
```
🚀 开始从数据库加载航线数据...
✅ API返回数据: [...]
📊 共获取 7 条航线
🗑️ 已清空现有航线

📍 处理航线 1: 新航线11
   - ID: 15b03b7e-fd08-4a8b-bba3-60bc54bdea1c
   - 航点数量: 6
   - 航点数据: [...]
   ✅ 已添加到 store, ID: ...

✅ 航线加载完成！
📊 routeStore.routes: [...]
📊 routeStore.routes.length: 7
```

**如果有错误：**
- ❌ 从数据库加载航线失败 → API连接问题
- ❌ route.waypoints 为 null → 数据迁移问题
- ❌ 未找到航线 → Store数据问题

#### 3. 测试航线选择

在左侧边栏点击任意航线，查看控制台：

**应该看到：**
```
🖱️ 点击航线，ID: xxx
📍 找到航线: {...}
✅ 航线有 6 个航点，准备绘制
📍 航点数据: [...]
🎨 drawRoute 被调用
   - viewer: ✅ 已初始化
   - waypoints: [...]
   - waypoints.length: 6
✅ 开始绘制航线...
✅ 航线已添加到地图
✅ 航点标记已添加: 6 个
🎉 航线绘制完成！
```

#### 4. 检查网络请求

在开发者工具中：
1. 切换到 **Network** 标签
2. 刷新页面
3. 查找 `/api/routes` 请求
4. 检查响应状态和数据

**期望结果：**
- Status: 200 OK
- Response: 包含航线数组的JSON
- Size: ~4-5KB

---

## 🛠️ 常见问题解决

### 问题 1: API 连接失败

**症状：**
```
❌ 从数据库加载航线失败
⚠️ 使用示例数据
```

**解决方案：**
```bash
# 检查后端是否运行
curl http://localhost:3000/routes

# 如果没有响应，启动后端
cd backend
npm run start:dev
```

### 问题 2: 航线数据为空

**症状：**
```
⚠️ 数据库为空，加载示例数据
```

**解决方案：**
访问调试页面执行迁移：
```
http://localhost:5173/debug.html
点击 "执行数据迁移" 按钮
```

或使用API：
```bash
curl -X POST http://localhost:3000/routes/migrate-waypoints
```

### 问题 3: 航点数据为 null

**症状：**
```
❌ route.waypoints 为 null/undefined
```

**解决方案：**
同问题2，执行数据迁移。

### 问题 4: 点击航线无反应

**症状：**
点击左侧航线列表，地图上没有显示

**检查步骤：**
1. 查看控制台是否有 `🖱️ 点击航线` 日志
2. 查看是否有 `🎨 drawRoute 被调用` 日志
3. 检查 `cesiumViewerRef` 是否正确绑定

**可能原因：**
- Cesium viewer 未初始化完成
- 航点数据格式错误
- 坐标超出有效范围

---

## 📊 数据验证

### 检查单条航线数据

在浏览器控制台运行：

```javascript
// 获取所有航线
fetch('/api/routes')
  .then(r => r.json())
  .then(routes => {
    console.log('航线总数:', routes.length);
    routes.forEach(r => {
      console.log(`${r.name}: ${r.waypoints?.length || 0} 个航点`);
    });
  });
```

### 检查航点坐标

```javascript
// 查看第一条航线的航点
fetch('/api/routes')
  .then(r => r.json())
  .then(routes => {
    const first = routes[0];
    if (first.waypoints) {
      console.table(first.waypoints);
    } else {
      console.error('没有航点数据');
    }
  });
```

---

## ✅ 验证清单

- [ ] 后端服务运行在 3000 端口
- [ ] 前端服务运行在 5173 端口
- [ ] 数据库连接成功（7条航线）
- [ ] 航点数据已迁移（44个航点）
- [ ] API 返回正确数据
- [ ] 前端控制台无错误
- [ ] 左侧边栏显示航线列表
- [ ] 点击航线后地图显示航线和航点

---

## 🆘 仍无法解决？

如果以上步骤都无法解决问题，请提供：

1. **浏览器控制台完整日志**（从页面加载开始）
2. **Network 标签中 `/api/routes` 的响应数据**
3. **调试页面 http://localhost:5173/debug.html 的截图**

将这些信息发给我，我会帮你进一步诊断！
