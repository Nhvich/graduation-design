import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GridModelsController } from './grid-models.controller';
import { GridModelsService } from './grid-models.service';
import { GridModel } from './entities/grid-model.entity';

@Module({
  imports: [TypeOrmModule.forFeature([GridModel])],
  controllers: [GridModelsController],
  providers: [GridModelsService],
})
export class GridModelsModule {}
