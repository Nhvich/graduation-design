import { Entity, Column, PrimaryGeneratedColumn, Index } from 'typeorm';

/**
 * KMZ导出几何数据表 - 存储用于WPML导出的航点几何数据
 */
@Entity('drone_path_compute_kmz_export_geometry')
export class DronePathComputeKmzExportGeometry {
  @PrimaryGeneratedColumn('uuid', { comment: '几何记录唯一ID' })
  id: string;

  @Column('uuid', { comment: '图层ID，对应drone_path_compute_kmz_export表' })
  @Index()
  layer_id: string;

  @Column({ 
    type: 'geometry', 
    spatialFeatureType: 'MultiPointZ', 
    srid: 4326,
    nullable: false,
    comment: '空间几何数据(MultiPoint，支持3D坐标)' 
  })
  geom: any;

  @Column({ type: 'jsonb', nullable: true, comment: '属性数据(JSON格式)' })
  properties: Record<string, any>;
}
