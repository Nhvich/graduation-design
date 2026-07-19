import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PathComputeTask } from './path-compute.entity';
import { DronePathComputeShpLayer } from './drone-path-compute-shp-layer.entity';
import { DronePathComputeShpLayerGeometry } from './drone-path-compute-shp-layer-geometry.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { spawn } from 'child_process';
import { join } from 'path';
import * as fs from 'fs';

@Injectable()
export class PathComputeService {
  constructor(
    @InjectRepository(PathComputeTask)
    private taskRepository: Repository<PathComputeTask>,
    @InjectRepository(DronePathComputeShpLayer)
    private droneShpLayerRepository: Repository<DronePathComputeShpLayer>,
    @InjectRepository(DronePathComputeShpLayerGeometry)
    private droneShpLayerGeometryRepository: Repository<DronePathComputeShpLayerGeometry>,
  ) {}

  /**
   * 创建新的航线计算任务
   */
  async createTask(createTaskDto: CreateTaskDto, deviceId?: string): Promise<PathComputeTask> {
    const executionMode = createTaskDto.executionMode || 'automatic';
    
    const task = this.taskRepository.create({
      taskName: createTaskDto.taskName,
      boundary: createTaskDto.boundary,
      flightParams: createTaskDto.flightParams,
      droneParams: createTaskDto.droneParams,
      cameraParams: createTaskDto.cameraParams,
      demFilePath: createTaskDto.demFilePath,
      status: 'pending',
      device_id: deviceId,
      progress: 0,
      executionMode,
      stepDetails: {
        currentStep: 0,
        totalSteps: 3,
        steps: this.initializeStepsStatus()
      }
    });

    const savedTask = await this.taskRepository.save(task);

    // 初始化工作目录
    this.initializeWorkDir(savedTask.id, {
      taskId: savedTask.id,
      boundary: createTaskDto.boundary,
      flightParams: createTaskDto.flightParams,
      droneParams: createTaskDto.droneParams,
      cameraParams: createTaskDto.cameraParams,
      algorithmParams: createTaskDto.algorithmParams || {},
      demFilePath: createTaskDto.demFilePath,
    });

    // 如果是自动执行模式，立即开始执行
    if (executionMode === 'automatic') {
      this.executeComputation(savedTask.id).catch(err => {
        console.error('Task computation failed:', err);
        this.updateTaskStatus(savedTask.id, 'failed', err.message);
      });
    }

    return savedTask;
  }

  /**
   * 初始化步骤状态
   */
  private initializeStepsStatus() {
    const stepNames = [
      '飞行区域分析',
      '等高线提取',
      '航点生成'
    ];

    return stepNames.map((name, index) => ({
      step: index + 1,
      name,
      status: 'pending' as const,
      timestamp: null,
      error: null,
      result: null
    }));
  }

  /**
   * 初始化工作目录
   */
  private initializeWorkDir(taskId: string, inputData: any) {
    const tempDir = join(process.cwd(), 'temp', 'path-compute');
    const workDir = join(tempDir, taskId);
    
    // 创建任务工作目录
    if (!fs.existsSync(workDir)) {
      fs.mkdirSync(workDir, { recursive: true });
    }

    // 在任务工作目录下创建 input.json
    const inputFile = join(workDir, 'input.json');
    fs.writeFileSync(inputFile, JSON.stringify(inputData, null, 2), { encoding: 'utf-8' });
  }

  /**
   * 获取所有任务列表
   */
  async getAllTasks(deviceId?: string): Promise<PathComputeTask[]> {
    const queryBuilder = this.taskRepository.createQueryBuilder('task');
    
    // 如果提供了设备ID，只返回该设备的数据
    if (deviceId) {
      queryBuilder.where('task.device_id = :deviceId', { deviceId });
    }
    
    return await queryBuilder
      .orderBy('task.createdAt', 'DESC')
      .getMany();
  }

  /**
   * 获取单个任务详情
   */
  /**
   * 设置任务的起飞点
   */
  async setStartPoint(id: string, startLon: number, startLat: number, startAlt: number): Promise<PathComputeTask> {
    const task = await this.taskRepository.findOne({ where: { id } });
    if (!task) {
      throw new NotFoundException(`Task with ID ${id} not found`);
    }
    await this.taskRepository.update(id, { startLon, startLat, startAlt });
    return this.taskRepository.findOne({ where: { id } });
  }

  async getTaskById(id: string): Promise<PathComputeTask> {
    const task = await this.taskRepository.findOne({ where: { id } });
    if (!task) {
      throw new NotFoundException(`Task with ID ${id} not found`);
    }
    
    // 对于分步执行模式，先尝试从工作目录的 steps_status.json 读取最新状态
    if (task.executionMode === 'stepwise') {
      const statusFile = join(
        process.cwd(),
        'temp',
        'path-compute',
        id,
        'steps_status.json'
      );
      
      if (fs.existsSync(statusFile)) {
        try {
          const stepsStatus = JSON.parse(
            fs.readFileSync(statusFile, 'utf-8')
          );
          
          // 将步骤状态转换为 stepDetails 格式
          const steps = Object.values(stepsStatus).map((stepStatus: any) => ({
            step: stepStatus.step,
            name: stepStatus.name,
            status: stepStatus.status,
            timestamp: stepStatus.timestamp,
            error: stepStatus.error,
            result: stepStatus.result
          }));
          
          task.stepDetails = {
            currentStep: steps.findIndex(s => s.status !== 'completed' && s.status !== 'failed') + 1,
            totalSteps: 3,
            steps: steps
          };
          
          // 计算总体进度
          const completedSteps = steps.filter(s => s.status === 'completed').length;
          task.progress = Math.floor((completedSteps / 3) * 100);
          
          console.log(`[Task ${id}] Updated from steps_status.json: ${completedSteps}/3 completed`);
        } catch (error) {
          console.error('Failed to read steps_status.json:', error);
        }
      }
    }
    
    // 如果任务正在处理中，也读取旧的进度文件（兼容性）
    if (task.status === 'processing') {
      const progressFile = join(
        process.cwd(),
        'temp',
        'path-compute',
        `${id}_output_progress.json`
      );
      
      if (fs.existsSync(progressFile)) {
        try {
          const progressData = JSON.parse(
            fs.readFileSync(progressFile, 'utf-8')
          );
          task.stepDetails = progressData;
          
          // 计算总体进度
          const completedSteps = progressData.steps.filter(s => s.status === 'completed').length;
          task.progress = Math.floor((completedSteps / progressData.totalSteps) * 100);
        } catch (error) {
          console.error('Failed to read progress file:', error);
        }
      }
    }

    return task;
  }

  /**
   * 删除任务（级联删除关联的shp_layer和geometry数据）
   */
  async deleteTask(id: string): Promise<void> {
    console.log(`[DELETE] Starting to delete task ${id} and related data...`);
    
    // 1. 查找该任务关联的所有shp_layer记录
    const shpLayers = await this.droneShpLayerRepository.find({
      where: { task_id: id }
    });
    
    console.log(`[DELETE] Found ${shpLayers.length} shp layers for task ${id}`);

    if (shpLayers.length > 0) {
      // 2. 获取所有layer的ID
      const layerIds = shpLayers.map(layer => layer.id);
      console.log(`[DELETE] Layer IDs to delete: ${layerIds.join(', ')}`);
      
      // 3. 删除每个layer关联的geometry记录
      for (const layerId of layerIds) {
        const geometryResult = await this.droneShpLayerGeometryRepository.delete({ layer_id: layerId });
        console.log(`[DELETE] Deleted ${geometryResult.affected || 0} geometry records for layer ${layerId}`);
      }
      
      // 4. 删除所有shp_layer记录
      const layerResult = await this.droneShpLayerRepository.delete({ task_id: id });
      console.log(`[DELETE] Deleted ${layerResult.affected || 0} shp layer records for task ${id}`);
    } else {
      console.log(`[DELETE] No shp layers found for task ${id}`);
    }

    // 5. 删除任务记录
    const taskResult = await this.taskRepository.delete(id);
    if (taskResult.affected === 0) {
      throw new NotFoundException(`Task with ID ${id} not found`);
    }
    
    console.log(`[DELETE] Successfully deleted task ${id} and all related data`);
  }

  /**
   * 执行单个步骤（分步执行模式）
   */
  async executeStep(taskId: string, stepNumber: number): Promise<{ success: boolean; message: string }> {
    // 获取最新的任务状态
    let task = await this.getTaskById(taskId);

    if (!task.stepDetails) {
      return { success: false, message: 'Task steps not initialized' };
    }

    const step = task.stepDetails.steps[stepNumber - 1];
    if (!step) {
      return { success: false, message: `Step ${stepNumber} not found` };
    }

    // 检查依赖，添加重试机制
    const dependencies = this.getStepDependencies(stepNumber);
    if (dependencies.length > 0) {
      const maxRetries = 30; // 最多重试30次，共30秒
      let retryCount = 0;
      
      while (retryCount < maxRetries) {
        task = await this.getTaskById(taskId); // 每次重新读取最新状态
        
        let allDependenciesCompleted = true;
        let incompleteStep = -1;
        
        for (const depStep of dependencies) {
          const depStepData = task.stepDetails.steps[depStep - 1];
          if (depStepData?.status !== 'completed') {
            allDependenciesCompleted = false;
            incompleteStep = depStep;
            break;
          }
        }
        
        if (allDependenciesCompleted) {
          console.log(`[Step ${stepNumber}] All dependencies are completed`);
          break;
        }
        
        if (retryCount === 0) {
          console.log(`[Step ${stepNumber}] Waiting for dependencies to complete (step ${incompleteStep} status: ${task.stepDetails.steps[incompleteStep - 1]?.status})`);
        }
        
        retryCount++;
        
        if (retryCount >= maxRetries) {
          return {
            success: false,
            message: `Cannot execute step ${stepNumber}: depends on step ${incompleteStep} which is not completed after ${maxRetries} retries`
          };
        }
        
        // 等待1秒后重试
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // 标记为执行中
    step.status = 'executing';
    step.timestamp = new Date().toISOString();
    await this.taskRepository.update(taskId, { stepDetails: task.stepDetails });

    // 异步执行Python脚本
    this.executeStepAsync(taskId, stepNumber).catch(err => {
      console.error(`Step ${stepNumber} execution failed:`, err);
    });

    return { success: true, message: `Step ${stepNumber} execution started` };
  }

  /**
   * 获取步骤依赖关系
   */
  private getStepDependencies(stepNumber: number): number[] {
    const dependencies: { [key: number]: number[] } = {
      1: [],
      2: [1],
      3: [2]
    };
    return dependencies[stepNumber] || [];
  }

  /**
   * 异步执行单个步骤
   */
  private async executeStepAsync(taskId: string, stepNumber: number): Promise<void> {
    const tempDir = join(process.cwd(), 'temp', 'path-compute');
    const workDir = join(tempDir, taskId);

    // 确保工作目录存在
    if (!fs.existsSync(workDir)) {
      fs.mkdirSync(workDir, { recursive: true });
    }

    // 执行Python脚本
    const scriptPath = join(
      process.cwd(),
      'scripts/components/dronePathCompute/main_pipeline_stepwise.py'
    );

    return new Promise((resolve) => {
      const pythonProcess = spawn('python3', [
        scriptPath,
        stepNumber.toString(),
        taskId,
        workDir
      ]);

      let stderrData = '';

      pythonProcess.stdout.on('data', (data) => {
        console.log(`[Step ${stepNumber} stdout]`, data.toString());
      });

      pythonProcess.stderr.on('data', (data) => {
        stderrData += data.toString();
        console.error(`[Step ${stepNumber} stderr]`, data.toString());
      });

      pythonProcess.on('close', async (code) => {
        const task = await this.getTaskById(taskId);
        const step = task.stepDetails.steps[stepNumber - 1];

        if (code === 0) {
          // 成功
          step.status = 'completed';
          step.timestamp = new Date().toISOString();

          // 尝试加载步骤结果
          const resultFile = join(workDir, `step${stepNumber}_result.pkl`);
          if (fs.existsSync(resultFile)) {
            step.result = { resultFile: resultFile, size: fs.statSync(resultFile).size };
          }

          // 检查是否所有步骤都完成
          const allCompleted = task.stepDetails.steps.every(s => s.status === 'completed');
          if (allCompleted) {
            await this.taskRepository.update(taskId, {
              status: 'completed',
              progress: 100,
              stepDetails: task.stepDetails
            });
          } else {
            await this.taskRepository.update(taskId, {
              stepDetails: task.stepDetails
            });
          }

          console.log(`[Step ${stepNumber}] Completed successfully`);
        } else {
          // 失败
          step.status = 'failed';
          step.error = stderrData || `Process exited with code ${code}`;
          step.timestamp = new Date().toISOString();

          await this.taskRepository.update(taskId, {
            stepDetails: task.stepDetails
          });

          console.error(`[Step ${stepNumber}] Failed: ${step.error}`);
        }

        resolve();
      });

      pythonProcess.on('error', async (err) => {
        const task = await this.getTaskById(taskId);
        const step = task.stepDetails.steps[stepNumber - 1];

        step.status = 'failed';
        step.error = err.message;
        step.timestamp = new Date().toISOString();

        await this.taskRepository.update(taskId, {
          stepDetails: task.stepDetails
        });

        console.error(`[Step ${stepNumber}] Error:`, err);
        resolve();
      });
    });
  }

  /**
   * 更新任务状态
   */
  private async updateTaskStatus(
    id: string,
    status: 'pending' | 'processing' | 'completed' | 'failed',
    errorMessage?: string,
  ): Promise<void> {
    await this.taskRepository.update(id, {
      status,
      errorMessage,
    });
  }

  /**
   * 更新任务进度
   */
  private async updateTaskProgress(taskId: string, progress: number, stepInfo?: any) {
    const updateData: any = { progress };
    
    if (stepInfo) {
      updateData.stepDetails = {
        currentStep: stepInfo.currentStep,
        totalSteps: stepInfo.totalSteps,
        steps: [] // 可以根据需要填充步骤列表
      };
    }

    await this.taskRepository.update(taskId, updateData);
  }

  /**
   * 执行Python脚本进行航线计算
   */
  private async executeComputation(taskId: string): Promise<void> {
    const task = await this.getTaskById(taskId);

    // 更新状态为处理中
    await this.updateTaskStatus(taskId, 'processing');
    await this.updateTaskProgress(taskId, 5);

    // 准备输入数据
    const inputData = {
      taskId: task.id,
      boundary: task.boundary,
      flightParams: task.flightParams,
      droneParams: task.droneParams,
      cameraParams: task.cameraParams,
      demFilePath: task.demFilePath,
    };

    // 保存输入数据到临时文件
    const tempDir = join(process.cwd(), 'temp', 'path-compute');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const inputFile = join(tempDir, `${taskId}_input.json`);
    const outputFile = join(tempDir, `${taskId}_output.json`);

    // ⚠️ 修复：确保UTF-8编码，避免中文路径乱码
    fs.writeFileSync(inputFile, JSON.stringify(inputData, null, 2), { encoding: 'utf-8' });

    // 执行Python脚本
    const scriptPath = join(process.cwd(), 'scripts', 'components', 'dronePathCompute', 'main_pipeline.py');
    const progressFile = join(tempDir, `${taskId}_progress.json`);

    return new Promise((resolve, reject) => {
      const pythonProcess = spawn('python3', [scriptPath, inputFile, outputFile]);

      let stdoutData = '';
      let stderrData = '';

      // 定时读取进度文件
      const progressInterval = setInterval(() => {
        if (fs.existsSync(progressFile)) {
          try {
            const progressData = JSON.parse(fs.readFileSync(progressFile, 'utf-8'));
            const { step, total, percentage, stepName, message } = progressData;
            
            console.log(`[PROGRESS] ${step}/${total} (${percentage}%): ${stepName} - ${message}`);
            
            // 更新任务进度和步骤详情
            this.updateTaskProgress(taskId, percentage, {
              currentStep: step,
              totalSteps: total,
              stepName,
              message,
            });
          } catch (err) {
            // 忽略JSON解析错误（文件可能正在写入）
          }
        }
      }, 500); // 每500ms检查一次进度

      pythonProcess.stdout.on('data', (data) => {
        const output = data.toString();
        stdoutData += output;
        console.log('[Python]', output);

        // 仍然解析[PROGRESS]标记的输出
        const progressMatch = output.match(/\[PROGRESS\] Step (\d+)\/(\d+) \((\d+)%\): (.+?) - (.+)/);
        if (progressMatch) {
          const [, step, total, percentage, stepName, message] = progressMatch;
          console.log(`进度: ${step}/${total} (${percentage}%) - ${stepName}`);
        }
      });

      pythonProcess.stderr.on('data', (data) => {
        stderrData += data.toString();
        console.error('[Python stderr]', data.toString());
      });

      pythonProcess.on('close', async (code) => {
        clearInterval(progressInterval); // 停止进度轮询

        if (code === 0) {
          // 成功（或部分成功），读取输出结果
          try {
            const resultData = JSON.parse(fs.readFileSync(outputFile, 'utf-8'));

            // 检查是否是部分完成
            const finalStatus = resultData.status === 'partial' ? 'partial' : 'completed';
            
            await this.taskRepository.update(taskId, {
              status: finalStatus,
              progress: finalStatus === 'completed' ? 100 : 75,
              result: resultData.waypoints ? {
                waypoints: resultData.waypoints,
                statistics: resultData.statistics,
                coverageArea: resultData.coverageArea,
              } : null,
              stepDetails: resultData.stepDetails || null,
              errorMessage: resultData.error || null,
            });

            // 清理临时文件
            fs.unlinkSync(inputFile);
            fs.unlinkSync(outputFile);
            if (fs.existsSync(progressFile)) {
              fs.unlinkSync(progressFile);
            }

            resolve();
          } catch (err) {
            await this.updateTaskStatus(taskId, 'failed', `Failed to parse output: ${err.message}`);
            reject(err);
          }
        } else {
          // Python进程以非0退出码结束
          // 尝试读取输出文件看是否有部分结果
          try {
            if (fs.existsSync(outputFile)) {
              const resultData = JSON.parse(fs.readFileSync(outputFile, 'utf-8'));
              
              if (resultData.partialResults || resultData.stepDetails) {
                // 有部分结果，保存为partial状态
                await this.taskRepository.update(taskId, {
                  status: 'partial',
                  progress: 50,
                  stepDetails: resultData.stepDetails || null,
                  errorMessage: resultData.error || stderrData,
                });
                
                console.log('[Info] Saved partial results for task', taskId);
                resolve(); // 部分成功，不reject
                return;
              }
            }
          } catch (parseErr) {
            console.error('[Error] Failed to parse partial results:', parseErr);
          }
          
          // 完全失败
          await this.updateTaskStatus(taskId, 'failed', `Python process exited with code ${code}: ${stderrData}`);
          reject(new Error(`Python process failed: ${stderrData}`));
        }
      });

      pythonProcess.on('error', async (err) => {
        clearInterval(progressInterval);
        await this.updateTaskStatus(taskId, 'failed', `Failed to start Python process: ${err.message}`);
        reject(err);
      });
    });
  }

  /**
   * 导出航线为KMZ格式
   */
  async exportToKmz(taskId: string): Promise<Buffer> {
    const task = await this.getTaskById(taskId);

    if (task.status !== 'completed') {
      throw new Error('Task is not completed yet');
    }

    // 调用Python脚本生成KMZ
    const scriptPath = join(process.cwd(), 'scripts', 'components', 'dronePathCompute', 'export_kmz.py');
    const tempDir = join(process.cwd(), 'temp', 'path-compute');
    const kmzFile = join(tempDir, `${taskId}.kmz`);

    const inputData = {
      waypoints: task.result.waypoints,
      taskName: task.taskName,
    };

    const inputFile = join(tempDir, `${taskId}_export.json`);
    fs.writeFileSync(inputFile, JSON.stringify(inputData, null, 2));

    return new Promise((resolve, reject) => {
      const pythonProcess = spawn('python3', [scriptPath, inputFile, kmzFile]);

      pythonProcess.on('close', (code) => {
        if (code === 0) {
          const kmzData = fs.readFileSync(kmzFile);
          fs.unlinkSync(inputFile);
          fs.unlinkSync(kmzFile);
          resolve(kmzData);
        } else {
          reject(new Error('Failed to generate KMZ file'));
        }
      });
    });
  }

  /**
   * 获取任务的shp图层列表
   */
  async getTaskLayers(taskId: string): Promise<any[]> {
    // 查找该任务的所有图层（禁用缓存，确保获取最新数据）
    const layers = await this.droneShpLayerRepository
      .createQueryBuilder('layer')
      .where('layer.task_id = :taskId', { taskId })
      .orderBy('layer.step_number', 'ASC')
      .cache(false)  // 禁用TypeORM查询缓存
      .getMany();

    // 获取每个图层的几何数据（使用ST_AsGeoJSON转换）
    const layersWithGeometry = await Promise.all(
      layers.map(async (layer) => {
        // 使用findOne获取完整的实体，包括正确解析的JSONB字段（禁用缓存）
        const geometryEntity = await this.droneShpLayerGeometryRepository.findOne({
          where: { layer_id: layer.id },
          cache: false  // 禁用缓存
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

        // 使用原生查询获取GeoJSON格式的几何数据（禁用缓存）
        const result = await this.droneShpLayerGeometryRepository
          .createQueryBuilder('geom')
          .select('ST_AsGeoJSON(geom.geom)', 'geojson')
          .where('geom.layer_id = :layerId', { layerId: layer.id })
          .cache(false)  // 禁用缓存
          .getRawOne();

        let geojson = result ? JSON.parse(result.geojson) : null;
        const storedProperties = geometryEntity.properties || {};

        // 将MultiPolygon/MultiLineString/MultiPoint转换为FeatureCollection
        if (geojson && geojson.type && geojson.type.startsWith('Multi')) {
          const features = [];
          const geometryType = geojson.type.replace('Multi', ''); // MultiPolygon -> Polygon

          // 根据类型获取对应的properties数组
          let propertiesArray = [];
          if (layer.type === 'facade' && storedProperties.facades) {
            propertiesArray = storedProperties.facades;
          } else if (layer.type === 'contour' && storedProperties.contours) {
            propertiesArray = storedProperties.contours;
          } else if (layer.type === 'waypoint' && storedProperties.waypoints) {
            propertiesArray = storedProperties.waypoints;
          } else if (layer.type === 'flight_path' && storedProperties.paths) {
            propertiesArray = storedProperties.paths;
          } else if (layer.type === 'expansion' && storedProperties.lines) {
            propertiesArray = storedProperties.lines;
          }

          // 将每个几何对象转换为Feature
          geojson.coordinates.forEach((coords, index) => {
            const featureProperties = propertiesArray[index] || { index };
            features.push({
              type: 'Feature',
              geometry: {
                type: geometryType,
                coordinates: coords
              },
              properties: featureProperties
            });
          });

          // 转换为FeatureCollection
          geojson = {
            type: 'FeatureCollection',
            features: features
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
}
