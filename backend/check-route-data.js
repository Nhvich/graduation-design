/**
 * 检查航线数据详情
 */
const { Client } = require('pg');
require('dotenv').config();

async function checkRouteData() {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    user: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    await client.connect();
    console.log('✅ 数据库连接成功\n');

    // 查询所有航线
    const result = await client.query(`
      SELECT 
        id, 
        name, 
        description,
        waypoints,
        filename,
        created_at
      FROM routes
      ORDER BY created_at DESC
    `);

    console.log(`📊 数据库中共有 ${result.rows.length} 条航线\n`);
    console.log('='.repeat(80));

    result.rows.forEach((route, index) => {
      console.log(`\n航线 ${index + 1}:`);
      console.log(`  ID: ${route.id}`);
      console.log(`  名称: ${route.name}`);
      console.log(`  描述: ${route.description || '无'}`);
      console.log(`  文件名: ${route.filename || '无'}`);
      console.log(`  创建时间: ${route.created_at}`);
      
      if (route.waypoints) {
        console.log(`  ✅ 航点数据: ${route.waypoints.length} 个航点`);
        console.log(`  航点详情:`, JSON.stringify(route.waypoints, null, 2));
      } else {
        console.log(`  ❌ 航点数据: null（无法显示在地图上）`);
      }
      
      console.log('-'.repeat(80));
    });

    console.log('\n📋 分析结果:');
    const routesWithWaypoints = result.rows.filter(r => r.waypoints && r.waypoints.length > 0);
    const routesWithoutWaypoints = result.rows.filter(r => !r.waypoints || r.waypoints.length === 0);
    
    console.log(`  有航点数据: ${routesWithWaypoints.length} 条`);
    console.log(`  无航点数据: ${routesWithoutWaypoints.length} 条 ⚠️`);
    
    if (routesWithoutWaypoints.length > 0) {
      console.log('\n💡 问题诊断:');
      console.log('  这些航线只存储了KML/KMZ文件，没有航点数据');
      console.log('  前端无法在地图上显示这些航线');
      console.log('\n🔧 解决方案:');
      console.log('  1. 使用前端重新绘制航线并保存');
      console.log('  2. 或者开发KML解析功能，从文件中提取航点');
    }

  } catch (error) {
    console.error('❌ 查询失败:', error.message);
  } finally {
    await client.end();
  }
}

checkRouteData();
