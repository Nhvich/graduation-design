/**
 * 无人机路径计算 / 航线导出 API
 * 
 * 后端: /api/drone/path-compute/*
 */
const BASE_URL = '/api/drone/path-compute';

/**
 * 通用请求封装（与 api.js 风格一致）
 */
async function request(url, options = {}) {
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  };

  const response = await fetch(url, config);

  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.json();
    } catch (e) {
      errorData = { message: response.statusText };
    }
    throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
  }

  // 对于非 JSON 响应（如文件下载），直接返回 response
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json') || contentType.includes('text/')) {
    try {
      return await response.json();
    } catch {
      return response;
    }
  }
  
  return response;
}

export const dronePathComputeApi = {
  /**
   * 创建新的航线计算任务
   * POST /api/drone/path-compute/tasks
   */
  async createTask(data) {
    return request(`${BASE_URL}/tasks`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * 获取所有任务列表
   * GET /api/drone/path-compute/tasks
   */
  async getAllTasks() {
    const res = await request(`${BASE_URL}/tasks`);
    return res.data || [];
  },

  /**
   * 获取单个任务详情
   * GET /api/drone/path-compute/tasks/:id
   */
  async getTaskById(id) {
    const res = await request(`${BASE_URL}/tasks/${id}`);
    return res.data || null;
  },

  /**
   * 删除任务
   * DELETE /api/drone/path-compute/tasks/:id
   */
  async deleteTask(id) {
    return request(`${BASE_URL}/tasks/${id}`, { method: 'DELETE' });
  },

  /**
   * 设置起飞点
   * PATCH /api/drone/path-compute/tasks/:id/start-point
   */
  async setStartPoint(id, startLon, startLat, startAlt) {
    const res = await request(`${BASE_URL}/tasks/${id}/start-point`, {
      method: 'PATCH',
      body: JSON.stringify({ startLon, startLat, startAlt }),
    });
    return res.data || null;
  },

  /**
   * 导出 KMZ 文件（返回 Blob 用于下载）
   * GET /api/drone/path-compute/tasks/:id/export/kmz
   */
  async exportKmz(id, flightSpeed = 6.0) {
    return fetch(`${BASE_URL}/tasks/${id}/export/kmz?flightSpeed=${flightSpeed}`);
  },

  /**
   * 导出 WPML 文件
   * GET /api/drone/path-compute/tasks/:id/export/wpml
   */
  async exportWpml(id, flightSpeed = 6.0) {
    return fetch(`${BASE_URL}/tasks/${id}/export/wpml?flightSpeed=${flightSpeed}`);
  },

  /**
   * 导出 Template KML 文件
   * GET /api/drone/path-compute/tasks/:id/export/template-kml
   */
  async exportTemplateKml(id, flightSpeed = 7.0) {
    return fetch(`${BASE_URL}/tasks/${id}/export/template-kml?flightSpeed=${flightSpeed}`);
  },

  /**
   * 获取任务的导出图层列表
   * GET /api/drone/path-compute/tasks/:id/export-layers
   */
  async getExportLayers(id) {
    const res = await request(`${BASE_URL}/tasks/${id}/export-layers`);
    return res.data || [];
  },
};

export default dronePathComputeApi;
