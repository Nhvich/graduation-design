import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateRouteDto } from './dto/create-route.dto';
import { UpdateRouteDto } from './dto/update-route.dto';
import { Route } from './entities/route.entity';
import { extractWaypointsFromFile } from '../utils/kml-parser';

@Injectable()
export class RoutesService {
  constructor(
    @InjectRepository(Route)
    private readonly routesRepository: Repository<Route>,
  ) {}

  async create(createRouteDto: CreateRouteDto, file?: Express.Multer.File | null) {
    const route = this.routesRepository.create({
      ...createRouteDto,
      file_data: file ? file.buffer : undefined,
      filename: file ? file.originalname : undefined,
    });
    return await this.routesRepository.save(route);
  }

  async findAll() {
    // Select all columns EXCEPT file_data to reduce payload size
    return await this.routesRepository.find({
      select: ['id', 'name', 'description', 'waypoints', 'camera_config', 'camera_track', 'motion_path', 'takeoff_point', 'filename', 'created_at', 'updated_at'],
      order: { created_at: 'DESC' },
    });
  }

  async findOne(id: string) {
    const route = await this.routesRepository.findOne({ where: { id } });
    if (!route) {
      throw new NotFoundException(`Route with ID ${id} not found`);
    }
    return route;
  }

  async update(id: string, updateRouteDto: UpdateRouteDto) {
    const route = await this.findOne(id);
    
    // Check lock status
    if (route.is_locked && !updateRouteDto['unlock_override']) {
        // If locked, allow ONLY 'is_locked' update (to unlock)
        const keys = Object.keys(updateRouteDto);
        const isOnlyLockUpdate = keys.length === 1 && keys[0] === 'is_locked';
        
        if (!isOnlyLockUpdate) {
             throw new Error('Route is locked and cannot be modified.');
        }
    }
    
    // Clean up internal flag
    const { unlock_override, ...dataToUpdate } = updateRouteDto as any;

    await this.routesRepository.update(id, dataToUpdate);
    return this.findOne(id);
  }

  async remove(id: string) {
    const route = await this.findOne(id);
    if (route.is_locked) {
        throw new Error('Route is locked and cannot be deleted.');
    }
    return await this.routesRepository.delete(id);
  }

  async duplicate(id: string) {
    const original = await this.findOne(id);
    const newRoute = this.routesRepository.create({
        ...original,
        id: undefined, // Let DB generate new ID
        name: `${original.name} (Copy)`,
        created_at: undefined,
        updated_at: undefined,
        is_locked: false // Reset lock on copy
    });
    return await this.routesRepository.save(newRoute);
  }

  /**
   * 迁移所有航线的航点数据（从KML/KMZ文件中提取）
   */
  async migrateWaypoints() {
    const routes = await this.routesRepository.find({
      where: { waypoints: null as any }, // 只处理没有航点数据的航线
    });

    const results: Array<{
      id: string;
      name: string;
      waypointsCount: number;
      success: boolean;
      error?: string;
    }> = [];
    
    for (const route of routes) {
      if (route.file_data && route.filename) {
        try {
          console.log(`正在解析航线: ${route.name} (${route.filename})`);
          
          const waypoints = await extractWaypointsFromFile(
            route.file_data,
            route.filename
          );

          if (waypoints.length > 0) {
            route.waypoints = waypoints;
            await this.routesRepository.save(route);
            
            results.push({
              id: route.id,
              name: route.name,
              waypointsCount: waypoints.length,
              success: true,
            });
            
            console.log(`✅ 成功提取 ${waypoints.length} 个航点`);
          } else {
            results.push({
              id: route.id,
              name: route.name,
              waypointsCount: 0,
              success: false,
              error: '无法从文件中提取航点',
            });
          }
        } catch (error) {
          console.error(`❌ 解析失败: ${route.name}`, error);
          results.push({
            id: route.id,
            name: route.name,
            waypointsCount: 0,
            success: false,
            error: error.message,
          });
        }
      }
    }

    return {
      total: routes.length,
      processed: results.length,
      results,
    };
  }
}
