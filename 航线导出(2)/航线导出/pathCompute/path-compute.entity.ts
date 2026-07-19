import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('drone_path_compute_tasks')
export class PathComputeTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  taskName: string;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true, comment: '设备ID（数据来源设备）' })
  device_id: string;

  @Column({ type: 'jsonb' })
  boundary: {
    coordinates: [number, number][]; // [lat, lon]
  };

  @Column({ type: 'jsonb' })
  flightParams: {
    relativeAltitude: number;
    overlapFront: number;
    overlapSide: number;
    baseSafetyDistance: number;
  };

  @Column({ type: 'jsonb' })
  droneParams: {
    maxClimbRate: number;
    turnRadius: number;
    enduranceTime: number;
    maxSpeed: number;
    droneSize: [number, number, number];
  };

  @Column({ type: 'jsonb' })
  cameraParams: {
    focalLength: number;
    sensorWidth: number;
    sensorHeight: number;
    pixelSizeX: number;
    pixelSizeY: number;
    imageWidth: number;
    imageHeight: number;
  };

  @Column({ type: 'varchar', length: 500, nullable: true })
  demFilePath: string;

  @Column({ type: 'varchar', length: 20, default: 'automatic' })
  executionMode: 'automatic' | 'stepwise';

  @Column({ type: 'varchar', length: 50, default: 'pending' })
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'partial';

  @Column({ type: 'jsonb', nullable: true })
  result: {
    waypoints: any[];
    statistics: any;
    coverageArea: any;
  };

  @Column({ type: 'jsonb', nullable: true })
  stepDetails: {
    currentStep: number;
    totalSteps: number;
    steps: Array<{
      step: number;
      name: string;
      status: 'pending' | 'executing' | 'completed' | 'failed' | 'skipped';
      timestamp?: string;
      error?: string;
      result?: any;
    }>;
  };

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'int', default: 0 })
  progress: number; // 0-100

  @Column({ type: 'double precision', nullable: true })
  startLon: number; // 起飞点经度

  @Column({ type: 'double precision', nullable: true })
  startLat: number; // 起飞点纬度

  @Column({ type: 'double precision', nullable: true })
  startAlt: number; // 起飞点高程（米）

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
