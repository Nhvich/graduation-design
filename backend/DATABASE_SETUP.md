# 数据库配置说明

## 环境变量配置

在 `backend` 目录下创建 `.env` 文件：

```env
# 数据库配置
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=your_password
DB_NAME=cesium_planning

# 服务端口
PORT=3000
```

## PostgreSQL 数据库设置

### 1. 创建数据库

```sql
CREATE DATABASE cesium_planning;
```

### 2. 数据表自动同步

项目使用 TypeORM 的 `synchronize: true` 配置，会自动创建/更新数据表结构。

**注意**：生产环境应设置为 `false`，使用迁移脚本。

### 3. 数据表结构

#### routes 表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 主键 |
| name | VARCHAR | 航线名称 |
| description | VARCHAR | 描述 |
| waypoints | JSONB | 航点数据 |
| file_data | BYTEA | 文件数据（可选） |
| filename | VARCHAR | 文件名 |
| is_locked | BOOLEAN | 是否锁定 |
| created_at | TIMESTAMP | 创建时间 |
| updated_at | TIMESTAMP | 更新时间 |

## 启动服务

### 后端服务

```bash
cd backend
npm install
npm run start:dev
```

后端服务运行在 `http://localhost:3000`

### 前端服务

```bash
cd frontend
npm install
npm run dev
```

前端服务运行在 `http://localhost:5173`

## API 端点

### 航线管理

- `GET /api/routes` - 获取所有航线
- `POST /api/routes/simple` - 创建航线（仅数据）
- `POST /api/routes` - 创建航线（带文件上传）
- `GET /api/routes/:id` - 获取航线详情
- `PATCH /api/routes/:id` - 更新航线
- `DELETE /api/routes/:id` - 删除航线
- `GET /api/routes/:id/file` - 下载航线文件

### 路径规划

- `POST /api/planning/plan` - 执行路径规划
- `GET /api/grid-models/status` - 获取网格模型状态

## 测试数据库连接

```bash
# 进入后端目录
cd backend

# 启动开发服务器（会自动连接数据库）
npm run start:dev
```

查看控制台日志，如果看到类似以下信息表示连接成功：

```
[Nest] LOG [TypeOrmModule] Database connection established
```

## 常见问题

### 1. 数据库连接失败

检查：
- PostgreSQL 服务是否启动
- `.env` 中的数据库配置是否正确
- 数据库是否已创建

### 2. 数据表未创建

确保 `app.module.ts` 中 `synchronize: true` 已设置（开发环境）。

### 3. 前端无法访问API

检查 `frontend/vite.config.js` 中的代理配置：

```javascript
server: {
  proxy: {
    '/api': {
      target: 'http://localhost:3000',
      changeOrigin: true
    }
  }
}
```
