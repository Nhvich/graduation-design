import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('routes')
export class Route {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  // 航点数据 - JSON格式存储
  @Column({ type: 'jsonb', nullable: true })
  waypoints: Array<{ lon: number; lat: number; altitude: number }>;

  @Column({ type: 'jsonb', nullable: true })
  camera_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  camera_track: Array<Record<string, any>>;

  @Column({ type: 'jsonb', nullable: true })
  motion_path: Array<Record<string, any>>;

  @Column({ type: 'jsonb', nullable: true })
  takeoff_point: { lon: number; lat: number; altitude: number };

  // 'bytea' is used in PostgreSQL for storing binary data
  @Column({ type: 'bytea', nullable: true })
  file_data: Buffer;

  @Column({ nullable: true })
  filename: string;

  @Column({ default: false })
  is_locked: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
