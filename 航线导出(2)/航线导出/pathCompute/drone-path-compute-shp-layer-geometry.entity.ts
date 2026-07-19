import { Entity, Column, PrimaryGeneratedColumn, Index } from 'typeorm';

/**
 * 无人机航线计算结果几何数据表 - 存储等高线和航点的几何数据
 */
@Entity('drone_path_compute_shp_layer_geometry')
export class DronePathComputeShpLayerGeometry {
  @PrimaryGeneratedColumn('uuid', { comment: '几何记录唯一ID' })
  id: string;

  @Column('uuid', { comment: '图层ID，对应drone_path_compute_shp_layer表' })
  @Index()
  layer_id: string;

  // 修改：使用GeometryZ以支持3D坐标（包含高程信息）
  @Column({ type: 'geometry', spatialFeatureType: 'GeometryZ', srid: 4326, comment: '空间几何数据(MultiLineStringZ或MultiPointZ)' })
  geom: any;

  @Column({ type: 'jsonb', nullable: true, comment: '属性数据(JSON格式)' })
  properties: Record<string, any>;
}
