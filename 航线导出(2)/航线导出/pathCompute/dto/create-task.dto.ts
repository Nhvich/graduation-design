import { IsString, IsNotEmpty, IsObject, IsOptional, IsNumber, ValidateNested, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

class BoundaryDto {
  @IsNotEmpty()
  coordinates: [number, number][];
}

class FlightParamsDto {
  @IsNumber()
  relativeAltitude: number;

  @IsNumber()
  overlapFront: number;

  @IsNumber()
  overlapSide: number;

  @IsNumber()
  baseSafetyDistance: number;
}

class DroneParamsDto {
  @IsNumber()
  maxClimbRate: number;

  @IsNumber()
  turnRadius: number;

  @IsNumber()
  enduranceTime: number;

  @IsNumber()
  maxSpeed: number;

  @IsNotEmpty()
  droneSize: [number, number, number];
}

class CameraParamsDto {
  @IsNumber()
  focalLength: number;

  @IsNumber()
  sensorWidth: number;

  @IsNumber()
  sensorHeight: number;

  @IsNumber()
  pixelSizeX: number;

  @IsNumber()
  pixelSizeY: number;

  @IsNumber()
  imageWidth: number;

  @IsNumber()
  imageHeight: number;
}

class AlgorithmParamsDto {
  @IsNumber()
  @IsOptional()
  gaussianSigma?: number;

  @IsNumber()
  @IsOptional()
  diffusionIterations?: number;

  @IsNumber()
  @IsOptional()
  minContourLength?: number;

  @IsNumber()
  @IsOptional()
  simplificationTolerance?: number;

  @IsNumber()
  @IsOptional()
  contourSmoothingFactor?: number;

  @IsNumber()
  @IsOptional()
  slopeThreshold?: number;

  @IsNumber()
  @IsOptional()
  minFacadeArea?: number;

  @IsNumber()
  @IsOptional()
  morphologyKernelSize?: number;

  @IsNumber()
  @IsOptional()
  regionGrowThreshold?: number;

  @IsNumber()
  @IsOptional()
  pathSmoothingFactor?: number;
}

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty()
  taskName: string;

  @ValidateNested()
  @Type(() => BoundaryDto)
  boundary: BoundaryDto;

  @ValidateNested()
  @Type(() => FlightParamsDto)
  flightParams: FlightParamsDto;

  @ValidateNested()
  @Type(() => DroneParamsDto)
  droneParams: DroneParamsDto;

  @ValidateNested()
  @Type(() => CameraParamsDto)
  cameraParams: CameraParamsDto;

  @ValidateNested()
  @Type(() => AlgorithmParamsDto)
  @IsOptional()
  algorithmParams?: AlgorithmParamsDto;

  @IsString()
  @IsOptional()
  demFilePath?: string;

  @IsString()
  @IsIn(['automatic', 'stepwise'])
  @IsOptional()
  executionMode?: 'automatic' | 'stepwise';
}
