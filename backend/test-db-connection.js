/**
 * 数据库连接测试脚本
 * 运行: node test-db-connection.js
 */

const { Client } = require('pg');
require('dotenv').config();

async function testConnection() {
  console.log('='.repeat(60));
  console.log('数据库连接测试');
  console.log('='.repeat(60));
  
  console.log('\n📋 配置信息:');
  console.log(`  主机: ${process.env.DB_HOST}`);
  console.log(`  端口: ${process.env.DB_PORT}`);
  console.log(`  用户: ${process.env.DB_USERNAME}`);
  console.log(`  数据库: ${process.env.DB_NAME}`);
  console.log(`  密码: ${'*'.repeat(process.env.DB_PASSWORD?.length || 0)}`);
  
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    user: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    console.log('\n🔌 正在连接数据库...');
    await client.connect();
    console.log('✅ 数据库连接成功！');

    // 测试查询
    const result = await client.query('SELECT NOW()');
    console.log('\n📊 测试查询成功:');
    console.log(`  当前时间: ${result.rows[0].now}`);

    // 检查 routes 表是否存在
    const tableCheck = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'routes'
      );
    `);
    
    console.log('\n🔍 检查 routes 表:');
    if (tableCheck.rows[0].exists) {
      console.log('  ✅ routes 表已存在');
      
      // 查询表结构
      const columns = await client.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = 'routes'
        ORDER BY ordinal_position;
      `);
      
      console.log('\n  📝 表结构:');
      columns.rows.forEach(col => {
        console.log(`    - ${col.column_name}: ${col.data_type}`);
      });

      // 查询数据数量
      const count = await client.query('SELECT COUNT(*) FROM routes');
      console.log(`\n  📊 数据数量: ${count.rows[0].count} 条航线`);
    } else {
      console.log('  ⚠️  routes 表不存在');
      console.log('  💡 启动后端服务时会自动创建（synchronize: true）');
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ 数据库配置正确，可以启动后端服务！');
    console.log('='.repeat(60));
    console.log('\n启动命令:');
    console.log('  cd backend');
    console.log('  npm run start:dev');
    console.log('');

  } catch (error) {
    console.error('\n❌ 数据库连接失败！');
    console.error('\n错误信息:');
    console.error(`  ${error.message}`);
    
    console.error('\n🔧 请检查:');
    console.error('  1. PostgreSQL 服务是否运行');
    console.error('  2. .env 文件配置是否正确');
    console.error('  3. 数据库是否存在');
    console.error('  4. 用户名密码是否正确');
    console.error('  5. 端口号是否正确（默认 5432，你的配置是 5433）');
    console.error('');
    
    process.exit(1);
  } finally {
    await client.end();
  }
}

testConnection();
