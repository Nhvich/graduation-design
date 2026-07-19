import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

/**
 * KMZ导出图层表 - 存储用于WPML导出的航点图层元数据
 */
@Entity('drone_path_compute_kmz_export')
export class DronePathComputeKmzExport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', comment: '关联的任务ID' })
  task_id: string;

  @Column({ type: 'varchar', length: 100, comment: '图层名称' })
  name: string;

  @Column({ type: 'varchar', length: 20, comment: '图层类型: waypoint(航点)' })
  type: string;

  @Column({ type: 'int', comment: '步骤编号' })
  step_number: number;

  @Column({ type: 'boolean', default: true, comment: '是否可见' })
  visible: boolean;

  @Column({ type: 'text', nullable: true, comment: '图层描述' })
  description: string;

  @CreateDateColumn({ comment: '创建时间' })
  created_at: Date;

  @UpdateDateColumn({ comment: '更新时间' })
  updated_at: Date;
}