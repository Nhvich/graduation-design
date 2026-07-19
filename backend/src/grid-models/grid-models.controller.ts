import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { GridModelsService } from './grid-models.service';

@Controller('grid-models')
export class GridModelsController {
  constructor(private readonly gridModelsService: GridModelsService) {}

  @Get(':key')
  findOne(@Param('key') key: string) {
    return this.gridModelsService.findOne(key);
  }

  @Post(':key')
  save(
    @Param('key') key: string,
    @Body() payload: { geoJson?: Record<string, unknown> } | Record<string, unknown>,
  ) {
    return this.gridModelsService.save(key, payload);
  }

  @Delete(':key')
  remove(@Param('key') key: string) {
    return this.gridModelsService.remove(key);
  }
}
