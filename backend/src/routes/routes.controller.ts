import { Controller, Get, Post, Body, Patch, Param, Delete, Res, StreamableFile, UseInterceptors, UploadedFile, Query } from '@nestjs/common';
import { RoutesService } from './routes.service';
import { CreateRouteDto } from './dto/create-route.dto';
import { UpdateRouteDto } from './dto/update-route.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { RoutesExportService } from './routes-export.service';

@Controller(['routes', 'api/routes'])
export class RoutesController {
  constructor(
    private readonly routesService: RoutesService,
    private readonly routesExportService: RoutesExportService,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  create(@Body() createRouteDto: CreateRouteDto, @UploadedFile() file: Express.Multer.File) {
    return this.routesService.create(createRouteDto, file);
  }

  @Post('simple')
  createSimple(@Body() createRouteDto: CreateRouteDto) {
    return this.routesService.create(createRouteDto, null);
  }

  @Get()
  findAll() {
    return this.routesService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    // This returns the route metadata including file_data (careful with large files)
    // For listing, use findAll. For details, use this.
    // However, usually we want to download the file separately.
    const route = await this.routesService.findOne(id);
    // Remove binary data from JSON response to keep it light if just checking details
    // But if we want to download, we should use a separate endpoint or handle it here.
    // For simplicity, let's create a specific download endpoint.
    const { file_data, ...result } = route;
    return result;
  }

  @Get(':id/file')
  async downloadFile(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const route = await this.routesService.findOne(id);
    
    if (route.file_data) {
        const filename = this.routesExportService.normalizeDownloadFilename(
          route.filename || 'route.kml',
          '.kml',
        );
        const isKmz = filename.toLowerCase().endsWith('.kmz');
        
        res.set({
            'Content-Type': isKmz ? 'application/vnd.google-earth.kmz' : 'application/vnd.google-earth.kml+xml',
            'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        });
        return new StreamableFile(route.file_data);
    } else {
        return { message: 'No file data found for this route' };
    }
  }

  @Get(':id/export/template-kml')
  async exportTemplateKml(
    @Param('id') id: string,
    @Query('flightSpeed') flightSpeed: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const route = await this.routesService.findOne(id);
    const safeFlightSpeed = this.routesExportService.normalizeFlightSpeed(flightSpeed, 7);
    const data = await this.routesExportService.exportRouteToTemplateKml(route, safeFlightSpeed);

    res.set({
      'Content-Type': this.routesExportService.getTemplateKmlMimeType(),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(
        this.routesExportService.createTemplateKmlFilename(route.name),
      )}`,
      'Content-Length': data.length,
    });

    return new StreamableFile(data);
  }

  @Get(':id/export/wpml')
  async exportWpml(
    @Param('id') id: string,
    @Query('flightSpeed') flightSpeed: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const route = await this.routesService.findOne(id);
    const safeFlightSpeed = this.routesExportService.normalizeFlightSpeed(flightSpeed, 7);
    const data = await this.routesExportService.exportRouteToWpml(route, safeFlightSpeed);

    res.set({
      'Content-Type': this.routesExportService.getWpmlMimeType(),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(
        this.routesExportService.createWpmlFilename(route.name),
      )}`,
      'Content-Length': data.length,
    });

    return new StreamableFile(data);
  }

  @Get(':id/export/kmz')
  async exportKmz(
    @Param('id') id: string,
    @Query('flightSpeed') flightSpeed: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const route = await this.routesService.findOne(id);
    const safeFlightSpeed = this.routesExportService.normalizeFlightSpeed(flightSpeed, 7);
    const data = await this.routesExportService.exportRouteToKmz(route, safeFlightSpeed);

    res.set({
      'Content-Type': this.routesExportService.getKmzMimeType(),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(
        this.routesExportService.createKmzFilename(route.name),
      )}`,
      'Content-Length': data.length,
    });

    return new StreamableFile(data);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateRouteDto: UpdateRouteDto) {
    return this.routesService.update(id, updateRouteDto);
  }

  @Post(':id/duplicate')
  duplicate(@Param('id') id: string) {
    return this.routesService.duplicate(id);
  }

  @Post('migrate-waypoints')
  async migrateWaypoints() {
    return await this.routesService.migrateWaypoints();
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.routesService.remove(id);
  }
}
