/**
 * API 服务 - 与后端通信
 */

const API_BASE_URL = '/api';

function formatApiErrorDetail(payload) {
  if (!payload) {
    return '';
  }

  if (typeof payload === 'string') {
    return payload.trim();
  }

  if (Array.isArray(payload)) {
    return payload.map((item) => String(item).trim()).filter(Boolean).join('；');
  }

  if (Array.isArray(payload.message)) {
    return payload.message.map((item) => String(item).trim()).filter(Boolean).join('；');
  }

  return String(payload.message || payload.error || payload.details || '').trim();
}

async function buildApiError(response, fallbackMessage) {
  const responseText = await response.text().catch(() => '');
  let payload = null;

  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      payload = responseText;
    }
  }

  const detail = formatApiErrorDetail(payload);
  const isLikelyBackendUnavailable = response.status >= 500 && !responseText.trim();

  const error = new Error(
    detail ||
      (isLikelyBackendUnavailable
        ? '后端服务不可用，可能未启动。请确认 backend 服务正在 http://localhost:3000 运行。'
        : fallbackMessage || `HTTP error! status: ${response.status}`)
  );

  error.status = response.status;
  error.responseText = responseText;
  error.payload = payload;
  return error;
}

async function fetchJson(path, options = {}, { allow404 = false, fallbackMessage = '' } = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch (error) {
    const wrappedError = new Error(
      `无法连接后端服务，请确认 backend 已启动并监听 http://localhost:3000。原始错误: ${error.message}`
    );
    wrappedError.cause = error;
    throw wrappedError;
  }

  if (!response.ok) {
    if (allow404 && response.status === 404) {
      return null;
    }

    throw await buildApiError(response, fallbackMessage);
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }

  return response.text();
}

function extractFilenameFromDisposition(contentDisposition) {
  if (!contentDisposition) {
    return null;
  }

  const utf8Match = contentDisposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"(.*)"$/, '$1'));
    } catch {
      return utf8Match[1].trim().replace(/^"(.*)"$/, '$1');
    }
  }

  const filenameMatch = contentDisposition.match(/filename\s*=\s*"?([^";]+)"?/i);
  if (!filenameMatch?.[1]) {
    return null;
  }

  try {
    return decodeURIComponent(filenameMatch[1].trim());
  } catch {
    return filenameMatch[1].trim();
  }
}

/**
 * 路径规划 API
 */
export const planningApi = {
  /**
   * 执行A*路径规划
   * @param {Object} params - 规划参数
   * @param {number} params.startLon - 起点经度
   * @param {number} params.startLat - 起点纬度
   * @param {number} params.goalLon - 终点经度
   * @param {number} params.goalLat - 终点纬度
   * @param {number} params.riskLambda - 风险权重系数
   * @param {number} params.flightHeightOffset - 飞行高度偏移
   * @returns {Promise<Object>} 规划结果
   */
  async planPath(params) {
    try {
      return await fetchJson('/planning/plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      }, {
        fallbackMessage: '路径规划请求失败',
      });
    } catch (error) {
      console.error('路径规划API调用失败:', error);
      throw error;
    }
  },

  /**
   * 获取网格模型状态
   */
  async getGridModelStatus() {
    try {
      return await fetchJson('/grid-models/status', {}, {
        fallbackMessage: '获取网格模型状态失败',
      });
    } catch (error) {
      console.error('获取网格模型状态失败:', error);
      throw error;
    }
  }
};

/**
 * 栅格模型 API
 */
export const gridModelsApi = {
  /**
   * 获取栅格模型
   * @param {string} key - 栅格模型的key
   * @returns {Promise<Object>} 栅格模型数据
   */
  async get(key) {
    try {
      return await fetchJson(`/grid-models/${key}`, {}, {
        allow404: true,
        fallbackMessage: `获取栅格模型失败 (${key})`,
      });
    } catch (error) {
      console.error('获取栅格模型失败:', error);
      throw error;
    }
  },

  /**
   * 保存栅格模型
   * @param {string} key - 栅格模型的key
   * @param {Object} geoJson - GeoJSON数据
   * @returns {Promise<Object>} 保存结果
   */
  async save(key, geoJson) {
    try {
      return await fetchJson(`/grid-models/${key}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ geoJson }),
      }, {
        fallbackMessage: `保存栅格模型失败 (${key})`,
      });
    } catch (error) {
      console.error('保存栅格模型失败:', error);
      throw error;
    }
  },

  /**
   * 删除栅格模型
   * @param {string} key - 栅格模型的key
   * @returns {Promise<Object>} 删除结果
   */
  async delete(key) {
    try {
      return await fetchJson(`/grid-models/${key}`, {
        method: 'DELETE',
      }, {
        fallbackMessage: `删除栅格模型失败 (${key})`,
      });
    } catch (error) {
      console.error('删除栅格模型失败:', error);
      throw error;
    }
  }
};

/**
 * 航线管理 API
 */
export const routesApi = {
  /**
   * 获取所有航线
   */
  async getAll() {
    try {
      return await fetchJson('/routes', {}, {
        fallbackMessage: '获取航线列表失败',
      });
    } catch (error) {
      console.error('获取航线列表失败:', error);
      throw error;
    }
  },

  /**
   * 创建航线
   */
  async create(routeData) {
    try {
      return await fetchJson('/routes/simple', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(routeData),
      }, {
        fallbackMessage: '创建航线失败',
      });
    } catch (error) {
      console.error('创建航线失败:', error);
      throw error;
    }
  },

  /**
   * 更新航线
   */
  async update(id, routeData) {
    try {
      return await fetchJson(`/routes/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(routeData),
      }, {
        fallbackMessage: `更新航线失败 (${id})`,
      });
    } catch (error) {
      console.error('更新航线失败:', error);
      throw error;
    }
  },

  /**
   * 删除航线
   */
  async delete(id) {
    try {
      await fetchJson(`/routes/${id}`, {
        method: 'DELETE',
      }, {
        fallbackMessage: `删除航线失败 (${id})`,
      });

      return true;
    } catch (error) {
      console.error('删除航线失败:', error);
      throw error;
    }
  },

  /**
   * 下载航线原始文件
   */
  async downloadFile(id) {
    try {
      let response;
      try {
        response = await fetch(`${API_BASE_URL}/routes/${id}/file`);
      } catch (error) {
        const wrappedError = new Error(
          `无法连接后端服务，请确认 backend 已启动并监听 http://localhost:3000。原始错误: ${error.message}`
        );
        wrappedError.cause = error;
        throw wrappedError;
      }

      if (!response.ok) {
        throw await buildApiError(response, `下载航线文件失败 (${id})`);
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.message || '该航线没有可下载的源文件');
      }

      return {
        blob: await response.blob(),
        contentType,
        filename: extractFilenameFromDisposition(response.headers.get('content-disposition')),
      };
    } catch (error) {
      console.error('下载航线文件失败:', error);
      throw error;
    }
  }
};
