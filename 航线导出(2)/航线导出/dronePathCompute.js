import axios from 'axios';
import { API_BASE_URL } from './config.js'

const BASE_URL = `${API_BASE_URL}/api/drone/path-compute`;

/**
 * 创建航线计算任务
 */
export const createPathComputeTask = async (taskData) => {
  const response = await axios.post(`${BASE_URL}/tasks`, taskData);
  return response.data;
};

/**
 * 获取所有任务列表
 */
export const getPathComputeTasks = async () => {
  const response = await axios.get(`${BASE_URL}/tasks`);
  return response.data;
};

/**
 * 获取单个任务详情
 */
export const getPathComputeTask = async (taskId) => {
  const response = await axios.get(`${BASE_URL}/tasks/${taskId}`);
  return response.data;
};

/**
 * 删除任务
 */
export const deletePathComputeTask = async (taskId) => {
  const response = await axios.delete(`${BASE_URL}/tasks/${taskId}`);
  return response.data;
};

/**
 * 导出任务为KMZ格式
 */
export const exportTaskToKmz = async (taskId, flightSpeed) => {
  const response = await axios.get(`${BASE_URL}/tasks/${taskId}/export/kmz`, {
    responseType: 'blob',
    params: { flightSpeed }
  });
  return response.data;
};

/**
 * 导出任务为WPML格式
 */
export const exportTaskToWpml = async (taskId, flightSpeed) => {
  const response = await axios.get(`${BASE_URL}/tasks/${taskId}/export/wpml`, {
    responseType: 'blob',
    params: { flightSpeed }
  });
  return response.data;
};

/**
 * 导出任务为Template.kml格式（航点飞行模式）
 */
export const exportTaskToTemplateKml = async (taskId, flightSpeed) => {
  const response = await axios.get(`${BASE_URL}/tasks/${taskId}/export/template-kml`, {
    responseType: 'blob',
    params: { flightSpeed }
  });
  return response.data;
};

/**
 * 获取任务的导出图层列表
 */
export const getTaskExportLayers = async (taskId) => {
  const response = await axios.get(`${BASE_URL}/tasks/${taskId}/export-layers`);
  return response.data;
};

/**
 * 执行单个步骤
 */
export const executePathComputeStep = async (taskId, stepNumber) => {
  const response = await axios.post(`${BASE_URL}/tasks/${taskId}/steps/${stepNumber}/execute`);
  return response.data;
};

/**
 * 获取步骤状态
 */
export const getPathComputeStepStatus = async (taskId, stepNumber) => {
  const response = await axios.get(`${BASE_URL}/tasks/${taskId}/steps/${stepNumber}`);
  return response.data;
};

/**
 * 获取所有绘制的区域（多边形）
 */
export const getDrawnPolygons = async () => {
  const response = await axios.get(`${API_BASE_URL}/api/draw/polygons`);
  return response.data;
};

/**
 * 获取任务的shp图层列表（禁用缓存）
 */
export const getTaskLayers = async (taskId) => {
  const response = await axios.get(`${BASE_URL}/tasks/${taskId}/layers`, {
    params: { _t: Date.now() },  // 添加时间戳参数避免浏览器缓存
    headers: {
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache'
    }
  });
  return response.data;
};

/**
 * 设置任务起飞点
 */
export const setTaskStartPoint = async (taskId, { startLon, startLat, startAlt }) => {
  const response = await axios.patch(`${BASE_URL}/tasks/${taskId}/start-point`, {
    startLon,
    startLat,
    startAlt,
  });
  return response.data;
};
