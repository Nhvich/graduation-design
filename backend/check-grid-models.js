/**
 * 检查 grid_models 表中的数据
 * 运行方式: node check-grid-models.js
 */

const { Pool } = require('pg');
require('dotenv').config();

async function checkGridModels() {
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5433'),
    database: process.env.DB_NAME || 'route planning',
    user: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || '123456',
  });

  try {
    console.log('🔍 检查 grid_models 表...\n');

    // 查询所有栅格模型
    const result = await pool.query(`
      SELECT 
        key,
        created_at,
        updated_at,
        jsonb_array_length(geo_json->'features') as feature_count,
        geo_json->'metadata'->>'nx' as nx,
        geo_json->'metadata'->>'ny' as ny,
        geo_json->'metadata'->>'resolutionMeters' as resolution,
        geo_json->'metadata'->>'semanticRiskEnabled' as has_risk_data,
        geo_json->'metadata'->>'noFlyCount' as no_fly_count
      FROM grid_models
      ORDER BY updated_at DESC
    `);

    if (result.rows.length === 0) {
      console.log('⚠️  grid_models 表为空，没有任何栅格模型数据\n');
      console.log('📋 建议:');
      console.log('1. 启动前端应用');
      console.log('2. 加载3D Tiles模型');
      console.log('3. 等待系统自动执行栅格建模');
      console.log('4. 或者点击"栅格可视化"按钮手动触发');
      return;
    }

    console.log(`✅ 找到 ${result.rows.length} 个栅格模型:\n`);

    for (const row of result.rows) {
      console.log(`📁 Key: ${row.key}`);
      console.log(`   创建时间: ${row.created_at}`);
      console.log(`   更新时间: ${row.updated_at}`);
      console.log(`   栅格大小: ${row.nx} x ${row.ny}`);
      console.log(`   总栅格数: ${row.feature_count}`);
      console.log(`   分辨率: ${row.resolution}m`);
      console.log(`   有风险数据: ${row.has_risk_data === 'true' ? '✅ 是' : '❌ 否'}`);
      console.log(`   禁飞区数量: ${row.no_fly_count || 0}`);
      console.log('');
    }

    // 检查特定栅格的详细信息
    const detailedResult = await pool.query(`
      SELECT 
        key,
        geo_json->'metadata' as metadata,
        jsonb_array_length(geo_json->'features') as feature_count
      FROM grid_models
      WHERE key = 'scenic-grid-default'
      LIMIT 1
    `);

    if (detailedResult.rows.length > 0) {
      console.log('\n📊 默认栅格模型详细信息:');
      const metadata = detailedResult.rows[0].metadata;
      console.log(JSON.stringify(metadata, null, 2));

      // 检查第一个feature的风险属性
      const firstFeature = await pool.query(`
        SELECT 
          geo_json->'features'->0->'properties' as properties
        FROM grid_models
        WHERE key = 'scenic-grid-default'
        LIMIT 1
      `);

      if (firstFeature.rows.length > 0) {
        console.log('\n🔍 第一个栅格单元的属性:');
        console.log(JSON.stringify(firstFeature.rows[0].properties, null, 2));
      }
    }

  } catch (error) {
    console.error('❌ 查询失败:', error.message);
    
    if (error.code === '42P01') {
      console.log('\n⚠️  grid_models 表不存在');
      console.log('请先运行数据库迁移创建表结构');
    } else if (error.code === 'ECONNREFUSED') {
      console.log('\n⚠️  无法连接到数据库');
      console.log('请检查数据库是否运行，以及连接配置是否正确');
    }
  } finally {
    await pool.end();
  }
}

checkGridModels();
