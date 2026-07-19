# 风险栅格数据检查与使用指南

## 📊 当前状态总结

### ✅ 风险栅格数据已正确保存到数据库

**数据库信息**:
- 数据库名: `route planning`
- 端口: 5433
- 表名: `grid_models`
- Key: `scenic-grid-default`

**数据完整性**: ✅ 完整
- 栅格大小: 224 x 174 (38,976个栅格)
- 有风险数据: ✅ 是
- 禁飞区数量: 28,610个
- 最后更新: 2026-03-31 22:07:36

### 🎯 A*路径规划所需数据

风险栅格数据已包含所有规划所需的字段：

| 字段名 | 用途 | 状态 |
|--------|------|------|
| `planningRiskCost` | A*算法使用的风险代价 | ✅ 已保存 |
| `noFlyZone` | 禁飞区标记 | ✅ 已保存 |
| `landType` | 地物类型 | ✅ 已保存 |
| `riskLevel` | 风险等级 (1-6) | ✅ 已保存 |
| `planningObstacleMap` | 规划用障碍物地图 | ✅ 已保存 |
| `planningRiskMap` | 规划用风险地图 | ✅ 已保存 |

## 🚀 快速验证方法

### 方法1: 在浏览器控制台运行调试工具

1. **启动前端应用**
   ```bash
   cd frontend
   npm run dev
   ```

2. **打开浏览器控制台**
   - 按 F12 打开开发者工具
   - 切换到 Console 标签

3. **加载调试工具**
   - 复制 `frontend/debug-tools.js` 的全部内容
   - 粘贴到控制台并按回车

4. **运行检查命令**
   ```javascript
   // 检查栅格模型状态
   checkGridModel()
   
   // 检查指定栅格单元
   checkCell(100, 50)
   
   // 分析风险分布
   analyzeRiskDistribution()
   
   // 分析地物类型
   analyzeLandTypes()
   
   // 测试路径规划
   await testPathPlanning()
   ```

### 方法2: 在前端界面测试

1. **启动前后端服务**
   ```bash
   # 终端1: 启动后端
   cd backend
   npm run start:dev
   
   # 终端2: 启动前端
   cd frontend
   npm run dev
   ```

2. **打开前端应用**
   - 访问 http://localhost:5173

3. **测试路径规划**
   - 点击左侧工具栏的"智能规划"按钮
   - 在右侧面板切换到"智能规划"模式
   - 点击"示例规划"按钮加载测试点
   - 点击"开始规划"按钮执行路径规划

4. **查看控制台日志**
   ```
   ✅ 栅格模型加载成功
   ✅ 栅格模型数据完整，无需重新计算风险数据
   📌 加载示例规划起点和终点
   ✅ 示例点已加载
   🎯 开始智能路径规划
   ✅ A*规划结果
   ```

### 方法3: 检查数据库

1. **运行检查脚本**
   ```bash
   cd backend
   node check-grid-models.js
   ```

2. **预期输出**
   ```
   ✅ 找到 1 个栅格模型:
   
   📁 Key: scenic-grid-default
      栅格大小: 224 x 174
      总栅格数: 38976
      分辨率: 9m
      有风险数据: ✅ 是
      禁飞区数量: 28610
   ```

## 🔧 数据流程说明

### 数据保存流程

```
1. 栅格建模 (gridModeling.js)
   ↓
2. 坡度数据加载 (slopeRaster.js)
   ↓
3. 语义风险分析 (semanticRiskModel.js)
   - 分类地物类型
   - 计算风险等级 (1-6)
   - 生成 planningRiskMap
   - 生成 planningObstacleMap
   ↓
4. 序列化为GeoJSON (gridModelToGeoJson)
   - 保存所有风险属性到每个栅格单元
   ↓
5. 保存到数据库 (gridModelStore.saveGridModel)
   - POST /api/grid-models/scenic-grid-default
   - 存储到 grid_models 表
```

### 数据加载流程

```
1. 从数据库加载 (gridModelStore.loadGridModel)
   - GET /api/grid-models/scenic-grid-default
   ↓
2. 反序列化GeoJSON (gridModelFromGeoJson)
   - 重建 planningRiskMap
   - 重建 planningObstacleMap
   - 重建 riskLevelMap
   - 重建 landTypeMap
   ↓
3. 检查数据完整性
   - 如果缺少风险数据，自动重新计算
   ↓
4. 提供给A*算法使用 (pathPlanning.js)
   - 使用 planningRiskMap 作为风险权重
   - 使用 planningObstacleMap 作为障碍物
```

## 📊 风险分类系统

### 6级风险等级

| 等级 | 颜色 | 地物类型 | 风险描述 |
|------|------|---------|---------|
| 1 | 🟢 深绿 | 大型水域、平地绿地 | 最低风险 |
| 2 | 🟢 浅绿 | 小型水域、缓坡绿地 | 低风险 |
| 3 | 🟡 黄色 | 陡坡绿地、空地 | 中等风险 |
| 4 | 🟠 橙色 | 低层建筑 (<15m) | 较高风险 |
| 5 | 🔴 红色 | 中层建筑 (15-40m) | 高风险 |
| 6 | 🔴 深红 | 道路、高层建筑 (>40m) | 极高风险/禁飞 |

### 地物细分类型

**建筑**:
- `building_low` - 低层建筑 (<15m) → 风险等级 4
- `building_mid` - 中层建筑 (15-40m) → 风险等级 5
- `building_high` - 高层建筑 (>40m) → 风险等级 6

**绿地**:
- `green_flat` - 平地绿地 (坡度<5°) → 风险等级 1
- `green_slope` - 缓坡绿地 (坡度5-15°) → 风险等级 2
- `green_steep` - 陡坡绿地 (坡度>15°) → 风险等级 3

**水域**:
- `lake` - 大型水域 (≥20个连接栅格) → 风险等级 1
- `lake_small` - 小型水域 (<20个连接栅格) → 风险等级 2

## 🐛 故障排查

### 问题1: 栅格模型未加载

**症状**: 
- 点击"智能规划"提示"请先加载栅格模型"
- 控制台显示 `gridModelStore.gridModel = null`

**解决方案**:
```javascript
// 重新加载栅格模型
await gridModelStore.loadGridModel()

// 或重启前端应用，等待自动加载
```

### 问题2: 风险数据缺失

**症状**:
- 控制台显示 `⚠️ 栅格模型缺少风险数据，需要重新计算`
- `planningRiskMap` 或 `planningObstacleMap` 为 undefined

**解决方案**:
```javascript
// 系统会自动重新计算风险数据
// 如果自动计算失败，手动触发：
import { applySemanticRiskToGridModel } from '@/semanticRiskModel.js';
applySemanticRiskToGridModel(gridModelStore.gridModel);

// 保存到数据库
await gridModelStore.saveGridModel();
```

### 问题3: 路径规划失败

**症状**:
- 点击"开始规划"后无反应或报错
- 控制台显示错误信息

**解决方案**:
1. **检查起点和终点**
   ```javascript
   // 使用示例规划功能
   planningPanelRef.value?.setStatus('点击"示例规划"加载测试点', 'info');
   ```

2. **检查栅格范围**
   ```javascript
   // 确保坐标在栅格范围内
   const bounds = gridModelStore.gridModel.bounds;
   console.log('栅格范围:', bounds);
   ```

3. **检查数据完整性**
   ```javascript
   // 运行调试工具
   checkGridModel();
   ```

### 问题4: 数据库连接失败

**症状**:
- 控制台显示网络错误
- 无法加载栅格模型

**解决方案**:
1. **检查后端服务**
   ```bash
   cd backend
   npm run start:dev
   ```

2. **检查数据库配置**
   ```bash
   # 查看 backend/.env
   DB_HOST=localhost
   DB_PORT=5433
   DB_USERNAME=postgres
   DB_PASSWORD=123456
   DB_NAME=route planning
   ```

3. **检查数据库运行**
   ```bash
   # PostgreSQL 默认端口 5432
   # 当前项目使用 5433
   # 确保数据库服务正在运行
   ```

## 📝 维护说明

### 自动持久化机制

风险数据会在以下时机自动保存：

1. **栅格建模完成后**
   - 自动保存到数据库
   - 无需手动操作

2. **风险数据更新后**
   - `gridModelStore.loadGridModel()` 会自动检测缺失的风险数据
   - 自动计算并保存

3. **手动保存**
   ```javascript
   await gridModelStore.saveGridModel();
   ```

### 数据更新频率

- **首次加载**: 从数据库读取，检查数据完整性
- **数据缺失**: 自动重新计算风险数据
- **数据完整**: 直接使用，无需重新计算（6-10倍速度提升）

### 数据备份

```bash
# 导出栅格模型
pg_dump -h localhost -p 5433 -U postgres -d "route planning" -t grid_models > grid_models_backup.sql

# 恢复栅格模型
psql -h localhost -p 5433 -U postgres -d "route planning" < grid_models_backup.sql
```

## ✅ 检查清单

使用前请确认：

- [ ] 数据库服务正在运行 (端口 5433)
- [ ] 后端服务正在运行 (http://localhost:3000)
- [ ] 前端应用可以访问 (http://localhost:5173)
- [ ] 数据库中有栅格模型数据 (`scenic-grid-default`)
- [ ] 栅格模型包含风险数据 (`semanticRiskEnabled: true`)
- [ ] 前端能正确加载栅格模型
- [ ] A*路径规划功能可用

## 📞 获取帮助

如果遇到问题：

1. **查看控制台日志**
   - 前端控制台 (F12)
   - 后端控制台 (npm run start:dev)

2. **运行诊断工具**
   ```javascript
   // 在浏览器控制台运行
   checkGridModel();
   analyzeRiskDistribution();
   await testPathPlanning();
   ```

3. **检查数据库**
   ```bash
   cd backend
   node check-grid-models.js
   ```

4. **查看文档**
   - `DATABASE_STATUS_REPORT.md` - 数据库状态报告
   - `ASTAR_DIAGNOSTIC_REPORT.md` - A*算法诊断报告
   - `frontend/debug-tools.js` - 调试工具源码

---

**状态**: ✅ 风险栅格数据已正确保存到数据库，可以正常使用  
**更新时间**: 2026-03-31 22:30
