import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DronePathComputeKmzExport } from './drone-path-compute-kmz-export.entity';
import { DronePathComputeKmzExportGeometry } from './drone-path-compute-kmz-export-geometry.entity';
import { DronePathComputeShpLayer } from './drone-path-compute-shp-layer.entity';
import { DronePathComputeShpLayerGeometry } from './drone-path-compute-shp-layer-geometry.entity';
import { PathComputeTask } from './path-compute.entity';
import { spawn } from 'child_process';
import { join } from 'path';
import * as fs from 'fs';
import * as archiver from 'archiver';

@Injectable()
export class PathComputeExportService {
  constructor(
    @InjectRepository(DronePathComputeKmzExport)
    private kmzExportRepository: Repository<DronePathComputeKmzExport>,
    @InjectRepository(DronePathComputeKmzExportGeometry)
    private kmzExportGeometryRepository: Repository<DronePathComputeKmzExportGeometry>,
    @InjectRepository(DronePathComputeShpLayer)
    private shpLayerRepository: Repository<DronePathComputeShpLayer>,
    @InjectRepository(DronePathComputeShpLayerGeometry)
    private shpLayerGeometryRepository: Repository<DronePathComputeShpLayerGeometry>,
    @InjectRepository(PathComputeTask)
    private taskRepository: Repository<PathComputeTask>,
  ) {}

  /**
   * 检查并复制航点数据到导出表
   */
  async ensureExportDataExists(taskId: string): Promise<void> {
    console.log(`[ExportService] Checking export data for task ${taskId}`);
    
    // 先检查任务状态
    const task = await this.taskRepository.findOne({ where: { id: taskId } });
    if (!task) {
      throw new Error(`任务 ${taskId} 不存在`);
    }
    
    console.log(`[ExportService] Task status: ${task.status}`);
    
    if (task.status !== 'completed') {
      throw new Error(`任务尚未完成，当前状态: ${task.status}。请等待任务完成后再导出。`);
    }
    
    // 检查是否已有导出数据
    const existingExport = await this.kmzExportRepository.findOne({
      where: { task_id: taskId, type: 'waypoint' },
      order: { created_at: 'DESC' },
    });

    if (existingExport) {
      console.log(`[ExportService] Task ${taskId} already has export data, skipping copy`);
      return;
    }

    console.log(`[ExportService] Task ${taskId} has no export data, copying from shp_layer`);
    
    // 从shp_layer复制数据到kmz_export
    await this.copyShpLayerToKmzExport(taskId);
  }

  /**
   * 从shp_layer复制数据到kmz_export
   */
  private async copyShpLayerToKmzExport(taskId: string): Promise<void> {
    // 1. 复制航点图层元数据
    console.log(`[ExportService] Searching for waypoint layer in shp_layer table for task ${taskId}`);
    
    const shpLayer = await this.shpLayerRepository.findOne({
      where: { task_id: taskId, type: 'waypoint' },
      order: { step_number: 'DESC' },
    });

    if (!shpLayer) {
      // 列出所有的图层用于调试
      const allLayers = await this.shpLayerRepository.find({
        where: { task_id: taskId },
        order: { step_number: 'DESC' },
      });
      console.error(`[ExportService] No waypoint layer found. All layers for task:`, 
        allLayers.map(l => ({ id: l.id, type: l.type, step_number: l.step_number, name: l.name })));
      throw new Error(`No waypoint layer found in shp_layer table for task ${taskId}`);
    }

    console.log(`[ExportService] Found shp_layer: ${shpLayer.id}, type: ${shpLayer.type}, name: ${shpLayer.name}`);

    // 创建导出图层记录（不指定id，让数据库自动生成）
    const exportLayer = this.kmzExportRepository.create({
      task_id: taskId,
      name: '航点图层（导出）',
      type: 'waypoint',
      step_number: 9,
      visible: true,
      description: '用于WPML导出的航点数据',
    });

    await this.kmzExportRepository.save(exportLayer);
    console.log(`[ExportService] Created export_layer: ${exportLayer.id}`);

    // 2. 复制几何数据 - 通过shp_layer的id查找对应的geometry
    console.log(`[ExportService] Searching for geometry in shp_layer_geometry table for layer ${shpLayer.id}`);
    
    const shpGeom = await this.shpLayerGeometryRepository.findOne({
      where: { layer_id: shpLayer.id },
    });

    if (shpGeom) {
      console.log(`[ExportService] Found shp_layer_geometry: ${shpGeom.id}`);
      console.log(`[ExportService] Geometry has properties:`, shpGeom.properties ? 'YES' : 'NO');
      
      try {
        // 使用 INSERT SELECT 直接从源表复制几何数据（保留3D坐标）
        const result = await this.kmzExportGeometryRepository.query(
          `INSERT INTO "drone_path_compute_kmz_export_geometry" ("layer_id", "geom", "properties") 
           SELECT $1, geom, properties 
           FROM "drone_path_compute_shp_layer_geometry" 
           WHERE id = $2 
           RETURNING "id"`,
          [
            exportLayer.id,
            shpGeom.id,
          ]
        );
        
        console.log(`[ExportService] Created export_layer_geometry using INSERT SELECT: ${result[0].id}`);
      } catch (error) {
        console.error(`[ExportService] ERROR: Failed to save geometry:`, error.message);
        console.error(`[ExportService] ERROR details:`, error);
        throw new Error(`Failed to save geometry data: ${error.message}`);
      }
    } else {
      console.error(`[ExportService] WARNING: No geometry found for layer ${shpLayer.id}`);
      console.error(`[ExportService] Please check drone_path_compute_shp_layer_geometry table`);
      throw new Error(`No geometry found in shp_layer_geometry for layer ${shpLayer.id}`);
    }

    console.log(`[ExportService] Successfully copied waypoint data for task ${taskId}`);
  }

  /**
   * 导出航线为Template.kml格式（航点飞行模式）
   */
  async exportToTemplateKml(taskId: string, flightSpeed: number = 7.0): Promise<Buffer> {
    const task = await this.getTaskById(taskId);

    // 检查并确保导出数据存在
    await this.ensureExportDataExists(taskId);

    // 获取导出的航点数据
    const exportLayer = await this.kmzExportRepository.findOne({
      where: { task_id: taskId, type: 'waypoint' },
      order: { created_at: 'DESC' },
    });

    if (!exportLayer) {
      throw new Error('No waypoint export layer found');
    }

    // 获取几何数据
    const geometryEntity = await this.kmzExportGeometryRepository.findOne({
      where: { layer_id: exportLayer.id },
    });

    if (!geometryEntity) {
      throw new Error('No waypoint geometry data found');
    }

    // 使用原生查询获取GeoJSON格式的几何数据
    const result = await this.kmzExportGeometryRepository
      .createQueryBuilder('geom')
      .select('ST_AsGeoJSON(geom.geom)', 'geojson')
      .where('geom.layer_id = :layerId', { layerId: exportLayer.id })
      .getRawOne();

    let geojson = result ? JSON.parse(result.geojson) : null;
    const storedProperties = geometryEntity.properties || {};

    // 解析航点数据
    const waypoints = [];
    if (geojson && geojson.type && geojson.type === 'MultiPoint') {
      const coordinates = geojson.coordinates;
      const waypointsList = storedProperties.waypoints || [];

      for (let idx = 0; idx < coordinates.length; idx++) {
        const coord = coordinates[idx]; // [lon, lat, altitude]
        const wpData = waypointsList[idx] || {};

        waypoints.push({
          waypoint_id: wpData.waypoint_id || idx,
          contour_id: wpData.contour_id,
          prev_waypoint_id: wpData.prev_waypoint_id,
          next_waypoint_id: wpData.next_waypoint_id,
          latitude: coord[1],
          longitude: coord[0],
          altitude: coord[2],
          gsd: wpData.gsd || 0,
          gimbal_pitch: wpData.gimbal_pitch || 90.0,
          direction: wpData.direction || 0.0,
          is_contour_closed: wpData.is_contour_closed || false,
          globalShootHeight: wpData.globalShootHeight || 50.0,
          AGLheight: wpData.AGLheight || coord[2],
        });
      }
    }

    // 获取起飞点
    const start_point = {
      longitude: task.startLon || 0,
      latitude: task.startLat || 0,
      altitude: task.startAlt || 0,
    };

    // 调用Python脚本生成Template.kml
    const scriptPath = join(
      process.cwd(),
      'scripts',
      'components',
      'dronePathCompute',
      'generate_template_kml.py',
    );

    const tempDir = join(process.cwd(), 'temp', 'path-compute');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const inputFile = join(tempDir, `${taskId}_template_kml_input.json`);
    const outputFile = join(tempDir, `${taskId}_template.kml`);

    // 准备输入数据
    const inputData = {
      waypoints: waypoints,
      start_point: start_point,
      task_name: task.taskName,
      mission_config: {
        flyToWaylineMode: 'safely',
        finishAction: 'goHome',
        exitOnRCLost: 'executeLostAction',
        executeRCLostAction: 'goBack',
        takeOffSecurityHeight: 20.0,
        globalTransitionalSpeed: flightSpeed,
        waypointSpeed: flightSpeed,
        autoFlightSpeed: flightSpeed,
      },
    };

    fs.writeFileSync(inputFile, JSON.stringify(inputData, null, 2), { encoding: 'utf-8' });

    // 执行Python脚本
    return new Promise((resolve, reject) => {
      const pythonProcess = spawn('python3', [
        scriptPath,
        inputFile,
        outputFile,
        task.taskName,
      ]);

      let stderrData = '';

      pythonProcess.stderr.on('data', (data) => {
        stderrData += data.toString();
        console.error('[Python stderr]', data.toString());
      });

      pythonProcess.on('close', async (code) => {
        if (code === 0) {
          try {
            const kmlData = fs.readFileSync(outputFile);
            fs.unlinkSync(inputFile);
            fs.unlinkSync(outputFile);
            resolve(kmlData);
          } catch (err) {
            reject(new Error(`Failed to read template.kml file: ${err.message}`));
          }
        } else {
          reject(new Error(`Python process failed with code ${code}: ${stderrData}`));
        }
      });

      pythonProcess.on('error', (err) => {
        reject(new Error(`Failed to start Python process: ${err.message}`));
      });
    });
  }

  /**
   * 导出航线为WPML格式
   */
  async exportToWpml(taskId: string, flightSpeed: number = 6.0): Promise<Buffer> {
    const task = await this.getTaskById(taskId);

    // 检查并确保导出数据存在
    await this.ensureExportDataExists(taskId);

    // 获取导出的航点数据
    const exportLayer = await this.kmzExportRepository.findOne({
      where: { task_id: taskId, type: 'waypoint' },
      order: { created_at: 'DESC' },
    });

    if (!exportLayer) {
      throw new Error('No waypoint export layer found');
    }

    // 获取几何数据
    const geometryEntity = await this.kmzExportGeometryRepository.findOne({
      where: { layer_id: exportLayer.id },
    });

    if (!geometryEntity) {
      throw new Error('No waypoint geometry data found');
    }

    // 使用原生查询获取GeoJSON格式的几何数据
    const result = await this.kmzExportGeometryRepository
      .createQueryBuilder('geom')
      .select('ST_AsGeoJSON(geom.geom)', 'geojson')
      .where('geom.layer_id = :layerId', { layerId: exportLayer.id })
      .getRawOne();

    let geojson = result ? JSON.parse(result.geojson) : null;
    const storedProperties = geometryEntity.properties || {};

    // 解析航点数据
    const waypoints = [];
    if (geojson && geojson.type && geojson.type === 'MultiPoint') {
      const coordinates = geojson.coordinates;
      const waypointsList = storedProperties.waypoints || [];

      for (let idx = 0; idx < coordinates.length; idx++) {
        const coord = coordinates[idx]; // [lon, lat, altitude]
        const wpData = waypointsList[idx] || {};

        waypoints.push({
          waypoint_id: wpData.waypoint_id || idx,
          contour_id: wpData.contour_id,
          prev_waypoint_id: wpData.prev_waypoint_id,
          next_waypoint_id: wpData.next_waypoint_id,
          latitude: coord[1],
          longitude: coord[0],
          altitude: coord[2],
          gsd: wpData.gsd || 0,
          gimbal_pitch: wpData.gimbal_pitch || 90.0,
          direction: wpData.direction || 0.0,
          is_contour_closed: wpData.is_contour_closed || false,
        });
      }
    }

    // 获取起飞点
    const start_point = {
      longitude: task.startLon || 0,
      latitude: task.startLat || 0,
      altitude: task.startAlt || 0,
    };

    // 调用Python脚本生成WPML
    const scriptPath = join(
      process.cwd(),
      'scripts',
      'components',
      'dronePathCompute',
      'generate_waylines_wpml.py',
    );

    const tempDir = join(process.cwd(), 'temp', 'path-compute');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const inputFile = join(tempDir, `${taskId}_wpml_input.json`);
    const outputFile = join(tempDir, `${taskId}_waylines.wpml`);

    // 准备输入数据
    const inputData = {
      waypoints: waypoints,
      start_point: start_point,
      task_name: task.taskName,
      mission_config: {
        flyToWaylineMode: 'safely',
        finishAction: 'goHome',
        exitOnRCLost: 'executeLostAction',
        executeRCLostAction: 'goBack',
        takeOffSecurityHeight: 20.0,
        globalTransitionalSpeed: flightSpeed,
        waypointSpeed: flightSpeed,
        autoFlightSpeed: flightSpeed,
      },
    };

    fs.writeFileSync(inputFile, JSON.stringify(inputData, null, 2), { encoding: 'utf-8' });

    // 执行Python脚本
    return new Promise((resolve, reject) => {
      const pythonProcess = spawn('python3', [
        scriptPath,
        inputFile,
        outputFile,
        task.taskName,
      ]);

      let stderrData = '';

      pythonProcess.stderr.on('data', (data) => {
        stderrData += data.toString();
        console.error('[Python stderr]', data.toString());
      });

      pythonProcess.on('close', async (code) => {
        if (code === 0) {
          try {
            const wpmlData = fs.readFileSync(outputFile);
            fs.unlinkSync(inputFile);
            fs.unlinkSync(outputFile);
            resolve(wpmlData);
          } catch (err) {
            reject(new Error(`Failed to read WPML file: ${err.message}`));
          }
        } else {
          reject(new Error(`Python process failed with code ${code}: ${stderrData}`));
        }
      });

      pythonProcess.on('error', (err) => {
        reject(new Error(`Failed to start Python process: ${err.message}`));
      });
    });
  }

  /**
   * 获取任务的导出图层列表
   */
  async getExportLayers(taskId: string): Promise<any[]> {
    const layers = await this.kmzExportRepository
      .createQueryBuilder('layer')
      .where('layer.task_id = :taskId', { taskId })
      .orderBy('layer.step_number', 'ASC')
      .getMany();

    // 获取每个图层的几何数据
    const layersWithGeometry = await Promise.all(
      layers.map(async (layer) => {
        const geometryEntity = await this.kmzExportGeometryRepository.findOne({
          where: { layer_id: layer.id },
        });

        if (!geometryEntity) {
          return {
            id: layer.id,
            task_id: layer.task_id,
            name: layer.name,
            type: layer.type,
            step_number: layer.step_number,
            visible: layer.visible,
            description: layer.description,
            created_at: layer.created_at,
            geojson: null,
            properties: {},
          };
        }

        // 使用原生查询获取GeoJSON格式的几何数据
        const result = await this.kmzExportGeometryRepository
          .createQueryBuilder('geom')
          .select('ST_AsGeoJSON(geom.geom)', 'geojson')
          .where('geom.layer_id = :layerId', { layerId: layer.id })
          .getRawOne();

        let geojson = result ? JSON.parse(result.geojson) : null;
        const storedProperties = geometryEntity.properties || {};

        // 将MultiPoint转换为FeatureCollection
        if (geojson && geojson.type && geojson.type === 'MultiPoint') {
          const features = [];
          const waypointsList = storedProperties.waypoints || [];
          const coordinates = geojson.coordinates;

          for (let idx = 0; idx < coordinates.length; idx++) {
            const coord = coordinates[idx]; // [lon, lat, altitude]
            const wpData = waypointsList[idx] || {};

            features.push({
              type: 'Feature',
              geometry: {
                type: 'Point',
                coordinates: coord,
              },
              properties: {
                waypoint_id: wpData.waypoint_id || idx,
                contour_id: wpData.contour_id,
                latitude: coord[1],
                longitude: coord[0],
                altitude: coord[2],
                gsd: wpData.gsd || 0,
                gimbal_pitch: wpData.gimbal_pitch || 90.0,
                direction: wpData.direction || 0.0,
                is_contour_closed: wpData.is_contour_closed || false,
              },
            });
          }

          // 转换为FeatureCollection
          geojson = {
            type: 'FeatureCollection',
            features: features,
          };
        }

        return {
          id: layer.id,
          task_id: layer.task_id,
          name: layer.name,
          type: layer.type,
          step_number: layer.step_number,
          visible: layer.visible,
          description: layer.description,
          created_at: layer.created_at,
          geojson: geojson,
          properties: storedProperties,
        };
      }),
    );

    return layersWithGeometry;
  }

  /**
   * 获取任务详情（辅助方法）
   */
  private async getTaskById(taskId: string): Promise<PathComputeTask> {
    const task = await this.taskRepository.findOne({ where: { id: taskId } });
    if (!task) {
      throw new NotFoundException(`Task with ID ${taskId} not found`);
    }
    
    return task;
  }

  /**
   * 导出航线为KMZ格式（包含waylines.wpml和template.kml）
   */
  async exportToKmz(taskId: string, flightSpeed: number = 6.0): Promise<Buffer> {
    const task = await this.getTaskById(taskId);

    // 检查并确保导出数据存在
    await this.ensureExportDataExists(taskId);

    // 创建临时目录结构
    const tempDir = join(process.cwd(), 'temp', 'path-compute');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    // 创建wpmz文件夹
    const wpmzDir = join(tempDir, 'wpmz');
    if (fs.existsSync(wpmzDir)) {
      // 清理旧的wpmz文件夹
      fs.rmSync(wpmzDir, { recursive: true, force: true });
    }
    fs.mkdirSync(wpmzDir, { recursive: true });

    // 生成waylines.wpml
    const wpmlData = await this.exportToWpml(taskId, flightSpeed);
    const wpmlPath = join(wpmzDir, 'waylines.wpml');
    fs.writeFileSync(wpmlPath, wpmlData);

    // 生成template.kml
    const templateData = await this.exportToTemplateKml(taskId, flightSpeed);
    const templatePath = join(wpmzDir, 'template.kml');
    fs.writeFileSync(templatePath, templateData);

    // 生成KMZ文件（使用zip格式）
    const kmzOutputPath = join(tempDir, `${task.taskName}.kmz`);

    // 使用Promise来等待压缩完成
    await new Promise<void>((resolve, reject) => {
      const output = fs.createWriteStream(kmzOutputPath);
      const archive = archiver.create('zip', {
        zlib: { level: 9 } // 最大压缩级别
      });

      let resolved = false;

      // 管道输出
      output.on('close', function() {
        console.log(archive.pointer() + ' total bytes');
        console.log('KMZ file created successfully');
        if (!resolved) {
          resolved = true;
          resolve();
        }
      });

      output.on('end', function() {
        console.log('Data has been drained');
      });

      archive.on('warning', function(err) {
        if (err.code === 'ENOENT') {
          console.warn(err);
        } else {
          if (!resolved) {
            resolved = true;
            reject(err);
          }
        }
      });

      archive.on('error', function(err) {
        if (!resolved) {
          resolved = true;
          reject(err);
        }
      });

      archive.pipe(output);

      // 添加wpmz文件夹及其内容
      archive.directory(wpmzDir, 'wpmz');

      // 完成归档
      archive.finalize();
    });

    // 等待一小段时间确保文件写入完成
    await new Promise(resolve => setTimeout(resolve, 100));

    // 读取KMZ文件
    const kmzData = fs.readFileSync(kmzOutputPath);

    // 清理临时文件
    fs.unlinkSync(wpmlPath);
    fs.unlinkSync(templatePath);
    fs.rmSync(wpmzDir, { recursive: true, force: true });
    fs.unlinkSync(kmzOutputPath);

    return kmzData;
  }
}