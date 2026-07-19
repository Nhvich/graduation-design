import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GridModel } from './entities/grid-model.entity';

@Injectable()
export class GridModelsService {
  constructor(
    @InjectRepository(GridModel)
    private readonly gridModelsRepository: Repository<GridModel>,
  ) {}

  private sanitizeKey(key: string) {
    const normalizedKey = String(key || '').trim().toLowerCase();
    if (!/^[a-z0-9_-]+$/.test(normalizedKey)) {
      throw new BadRequestException(
        'grid model key must contain only lowercase letters, numbers, "_" or "-".',
      );
    }
    return normalizedKey;
  }

  private validateGeoJson(geoJson: Record<string, unknown>) {
    if (
      geoJson?.type !== 'FeatureCollection' ||
      !Array.isArray(geoJson?.features)
    ) {
      throw new BadRequestException(
        'grid model payload must be a GeoJSON FeatureCollection.',
      );
    }
  }

  async findOne(key: string) {
    const safeKey = this.sanitizeKey(key);
    const gridModel = await this.gridModelsRepository.findOne({
      where: { key: safeKey },
    });

    if (!gridModel) {
      throw new NotFoundException(`Grid model "${key}" not found.`);
    }

    return {
      key: gridModel.key,
      savedAt: gridModel.updated_at.toISOString(),
      geoJson: gridModel.geo_json,
    };
  }

  async save(
    key: string,
    payload: { geoJson?: Record<string, unknown> } | Record<string, unknown>,
  ) {
    const safeKey = this.sanitizeKey(key);
    const geoJson = (payload as { geoJson?: Record<string, unknown> })?.geoJson
      ? (payload as { geoJson: Record<string, unknown> }).geoJson
      : (payload as Record<string, unknown>);

    this.validateGeoJson(geoJson);
    const existingRecord = await this.gridModelsRepository.findOne({
      where: { key: safeKey },
    });

    const record = this.gridModelsRepository.create({
      id: existingRecord?.id,
      key: safeKey,
      geo_json: geoJson,
    });

    const savedRecord = await this.gridModelsRepository.save(record);

    return {
      key: savedRecord.key,
      savedAt: savedRecord.updated_at.toISOString(),
      featureCount: Array.isArray(savedRecord.geo_json.features)
        ? savedRecord.geo_json.features.length
        : 0,
      metadata: savedRecord.geo_json.metadata ?? null,
    };
  }

  async remove(key: string) {
    const safeKey = this.sanitizeKey(key);
    const gridModel = await this.gridModelsRepository.findOne({
      where: { key: safeKey },
    });

    if (!gridModel) {
      throw new NotFoundException(`Grid model "${key}" not found.`);
    }

    await this.gridModelsRepository.remove(gridModel);
    return {
      key: safeKey,
      deleted: true,
    };
  }
}
