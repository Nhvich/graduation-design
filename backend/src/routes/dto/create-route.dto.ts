import { IsString, IsOptional, IsArray, ValidateNested, IsObject } from 'class-validator';
import { Type } from 'class-transformer';

class WaypointDto {
  lon: number;
  lat: number;
  altitude: number;
}

class TakeoffPointDto {
  lon: number;
  lat: number;
  altitude: number;
}

export class CreateRouteDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WaypointDto)
  waypoints?: Array<{ lon: number; lat: number; altitude: number }>;

  @IsOptional()
  @IsObject()
  camera_config?: Record<string, any>;

  @IsOptional()
  @IsArray()
  camera_track?: Array<Record<string, any>>;

  @IsOptional()
  @IsArray()
  motion_path?: Array<Record<string, any>>;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TakeoffPointDto)
  takeoff_point?: { lon: number; lat: number; altitude: number };
}
