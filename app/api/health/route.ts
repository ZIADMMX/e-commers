import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';

export async function GET() {
  const startTime = Date.now();
  const services: { database: 'ok' | 'error'; redis: 'ok' | 'error' } = {
    database: 'error',
    redis: 'error',
  };
  const latency: { databaseMs?: number; redisMs?: number; totalMs?: number } = {};

  // 1. Check PostgreSQL Database Connectivity
  const dbStart = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    services.database = 'ok';
    latency.databaseMs = Date.now() - dbStart;
  } catch (error) {
    console.error('❌ Health Check DB Error:', error);
  }

  // 2. Check Redis Connectivity
  const redisStart = Date.now();
  try {
    const pingRes = await redis.ping();
    if (pingRes === 'PONG') {
      services.redis = 'ok';
      latency.redisMs = Date.now() - redisStart;
    }
  } catch (error) {
    console.error('❌ Health Check Redis Error:', error);
  }

  latency.totalMs = Date.now() - startTime;

  // 3. System Memory Usage Statistics
  const memoryUsage = process.memoryUsage();
  const memoryStats = {
    rssMb: (memoryUsage.rss / 1024 / 1024).toFixed(2),
    heapTotalMb: (memoryUsage.heapTotal / 1024 / 1024).toFixed(2),
    heapUsedMb: (memoryUsage.heapUsed / 1024 / 1024).toFixed(2),
  };

  const isHealthy = services.database === 'ok' && services.redis === 'ok';

  return NextResponse.json(
    {
      status: isHealthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSec: Math.floor(process.uptime()),
      services,
      latency,
      memory: memoryStats,
    },
    { status: isHealthy ? 200 : 503 }
  );
}
