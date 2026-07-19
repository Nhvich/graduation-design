import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Res,
  Query,
  HttpStatus,
  HttpException,
  Header,
  UseGuards,
  Req,
} from '@nestjs/common';
import { Response } from 'express';
import { PathComputeService } from './path-compute.service';
import { PathComputeExportService } from './path-compute-export.service';
import { CreateTaskDto } from './dto/create-task.dto';

@Controller('api/drone/path-compute')
export class PathComputeController {
  constructor(
    private readonly pathComputeService: PathComputeService,
    private readonly pathComputeExportService: PathComputeExportService,
  ) {}

  /**
   * 创建新的航线计算任务
   * POST /api/drone/path-compute/tasks
   */
  @Post('tasks')
  async createTask(@Req() req: any, @Body() createTaskDto: CreateTaskDto) {
    try {
      const deviceId = req.deviceId;
      const task = await this.pathComputeService.createTask(createTaskDto, deviceId);
      return {
        success: true,
        message: 'Task created successfully',
        data: task,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  /**
   * 获取所有任务列表
   * GET /api/drone/path-compute/tasks
   */
  @Get('tasks')
  async getAllTasks(@Req() req: any) {
    try {
      const deviceId = req.deviceId;
      const tasks = await this.pathComputeService.getAllTasks(deviceId);
      return {
        success: true,
        data: tasks,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * 获取单个任务详情
   * GET /api/drone/path-compute/tasks/:id
   */
  @Get('tasks/:id')
  async getTaskById(@Param('id') id: string) {
    try {
      const task = await this.pathComputeService.getTaskById(id);
      return {
        success: true,
        data: task,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.NOT_FOUND,
      );
    }
  }

  /**
   * 删除任务
   * DELETE /api/drone/path-compute/tasks/:id
   */
  @Delete('tasks/:id')
  async deleteTask(@Param('id') id: string) {
    try {
      await this.pathComputeService.deleteTask(id);
      return {
        success: true,
        message: 'Task deleted successfully',
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.NOT_FOUND,
      );
    }
  }

  /**
   * 执行单个步骤（分步执行模式）
   * POST /api/drone/path-compute/tasks/:id/steps/:stepNumber/execute
   */
  @Post('tasks/:id/steps/:stepNumber/execute')
  async executeStep(
    @Param('id') id: string,
    @Param('stepNumber') stepNumber: string,
  ) {
    try {
      const result = await this.pathComputeService.executeStep(
        id,
        parseInt(stepNumber, 10),
      );
      return {
        success: result.success,
        message: result.message,
        data: result.success ? { taskId: id, stepNumber: parseInt(stepNumber, 10) } : null,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  /**
   * 获取步骤状态
   * GET /api/drone/path-compute/tasks/:id/steps/:stepNumber
   */
  @Get('tasks/:id/steps/:stepNumber')
  async getStepStatus(
    @Param('id') id: string,
    @Param('stepNumber') stepNumber: string,
  ) {
    try {
      const task = await this.pathComputeService.getTaskById(id);
      const step = task.stepDetails?.steps?.[parseInt(stepNumber, 10) - 1];

      if (!step) {
        throw new Error(`Step ${stepNumber} not found`);
      }

      return {
        success: true,
        data: step,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.NOT_FOUND,
      );
    }
  }

  /**
   * 导出航线为Template.kml格式（航点飞行模式）
   * GET /api/drone/path-compute/tasks/:id/export/template-kml
   */
  @Get('tasks/:id/export/template-kml')
  async exportToTemplateKml(
    @Param('id') id: string,
    @Query('flightSpeed') flightSpeed: string,
    @Res() res: Response,
  ) {
    try {
      const task = await this.pathComputeService.getTaskById(id);
      
      // 检查任务状态
      if (task.status !== 'completed') {
        throw new HttpException(
          {
            success: false,
            message: `任务尚未完成，当前状态: ${task.status}`,
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      
      const speed = flightSpeed ? parseFloat(flightSpeed) : 7.0; // 默认7.0 m/s
      const wpmlData = await this.pathComputeExportService.exportToTemplateKml(id, speed);
      
      // 使用URL编码处理中文文件名
      const encodedFilename = encodeURIComponent(`${task.taskName}_template.kml`);

      res.set({
        'Content-Type': 'application/vnd.google-earth.kml+xml',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodedFilename}`,
        'Content-Length': wpmlData.length,
      });

      res.send(wpmlData);
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * 获取任务的shp图层列表
   * GET /api/drone/path-compute/tasks/:id/layers
   */
  @Get('tasks/:id/layers')
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate')
  @Header('Pragma', 'no-cache')
  @Header('Expires', '0')
  async getTaskLayers(@Param('id') id: string) {
    try {
      const layers = await this.pathComputeService.getTaskLayers(id);
      return {
        success: true,
        data: layers,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.NOT_FOUND,
      );
    }
  }

  /**
   * 设置起飞点
   * PATCH /api/drone/path-compute/tasks/:id/start-point
   */
  @Patch('tasks/:id/start-point')
  async setStartPoint(
    @Param('id') id: string,
    @Body() body: { startLon: number; startLat: number; startAlt: number },
  ) {
    try {
      const task = await this.pathComputeService.setStartPoint(
        id,
        body.startLon,
        body.startLat,
        body.startAlt,
      );
      return {
        success: true,
        message: '起飞点设置成功',
        data: { id: task.id, startLon: task.startLon, startLat: task.startLat, startAlt: task.startAlt },
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  /**
   * 导出航线为WPML格式
   * GET /api/drone/path-compute/tasks/:id/export/wpml
   */
  @Get('tasks/:id/export/wpml')
  async exportToWpml(
    @Param('id') id: string,
    @Query('flightSpeed') flightSpeed: string,
    @Res() res: Response,
  ) {
    try {
      const task = await this.pathComputeService.getTaskById(id);
      
      // 检查任务状态
      if (task.status !== 'completed') {
        throw new HttpException(
          {
            success: false,
            message: `任务尚未完成，当前状态: ${task.status}`,
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      
      const speed = flightSpeed ? parseFloat(flightSpeed) : 6.0; // 默认6.0 m/s
      const wpmlData = await this.pathComputeExportService.exportToWpml(id, speed);
      
      // 使用URL编码处理中文文件名
      const encodedFilename = encodeURIComponent(`${task.taskName}_waylines.wpml`);

      res.set({
        'Content-Type': 'application/xml',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodedFilename}`,
        'Content-Length': wpmlData.length,
      });

      res.send(wpmlData);
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * 获取任务的导出图层列表
   * GET /api/drone/path-compute/tasks/:id/export-layers
   */
  @Get('tasks/:id/export-layers')
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate')
  @Header('Pragma', 'no-cache')
  @Header('Expires', '0')
  async getExportLayers(@Param('id') id: string) {
    try {
      // 先检查并确保导出数据存在
      await this.pathComputeExportService.ensureExportDataExists(id);
      
      // 然后获取导出图层
      const layers = await this.pathComputeExportService.getExportLayers(id);
      return {
        success: true,
        data: layers,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * 导出任务为KMZ格式
   * GET /api/drone/path-compute/tasks/:id/export/kmz
   */
  @Get('tasks/:id/export/kmz')
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate')
  @Header('Pragma', 'no-cache')
  @Header('Expires', '0')
  async exportTaskToKmz(@Param('id') id: string, @Query('flightSpeed') flightSpeed: number = 6.0, @Res() res: Response) {
    try {
      const task = await this.pathComputeService.getTaskById(id);
      
      // 检查任务状态
      if (task.status !== 'completed') {
        throw new HttpException(
          {
            success: false,
            message: `任务尚未完成，当前状态: ${task.status}`,
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      
      const kmzData = await this.pathComputeExportService.exportToKmz(id, flightSpeed);

      // 使用URL编码处理中文文件名
      const encodedFilename = encodeURIComponent(`${task.taskName}.kmz`);

      res.setHeader('Content-Type', 'application/vnd.google-earth.kmz');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedFilename}`);
      res.setHeader('Content-Length', kmzData.length);

      res.send(kmzData);
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: error.message,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
