import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PathComputeController } from './path-compute.controller';
import { PathComputeService } from './path-compute.service';
import { PathComputeExportService } from './path-compute-export.service';
import { PathComputeTask } from './path-compute.entity';
import { DronePathComputeShpLayer } from './drone-path-compute-shp-layer.entity';
import { DronePathComputeShpLayerGeometry } from './drone-path-compute-shp-layer-geometry.entity';
import { DronePathComputeKmzExport } from './drone-path-compute-kmz-export.entity';
import { DronePathComputeKmzExportGeometry } from './drone-path-compute-kmz-export-geometry.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PathComputeTask,
      DronePathComputeShpLayer,
      DronePathComputeShpLayerGeometry,
      DronePathComputeKmzExport,
      DronePathComputeKmzExportGeometry,
    ])
  ],
  controllers: [PathComputeController],
  providers: [PathComputeService, PathComputeExportService],
  exports: [PathComputeService, PathComputeExportService],
})
export class PathComputeModule {}
