import { prisma } from './prisma';

/**
 * تفريغ وتنظيف قاعدة بيانات الاختبارات بالكامل (Test Database Truncate Utility) 🗑️
 * يضمن عزل الاختبارات (Test DB Isolation) وبداية كل اختبار ببيئة نظيفة ومضمونة
 */
export async function clearTestDatabase(): Promise<void> {
  if (process.env.NODE_ENV !== 'test' && process.env.ENABLE_TEST_DB_RESET !== 'true') {
    throw new Error(
      '❌ SAFETY GUARD: clearTestDatabase can only be executed in test environments!'
    );
  }

  try {
    const tablenames = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename != '_prisma_migrations';
    `;

    const tables = tablenames
      .map(({ tablename }) => `"${tablename}"`)
      .filter(Boolean)
      .join(', ');

    if (tables.length > 0) {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} CASCADE;`);
    }
  } catch (error) {
    console.error('❌ Failed to truncate test database:', error);
    throw error;
  }
}

/**
 * مساعد السفر عبر الزمن في الاختبارات (Time Traveling Helper) ⏱️
 * يتيح تسريع محاكاة الزمن لاختبار انتهاء صلاحية الاشتراكات والـ QR والتأكد من استجابة البوابات
 */
export function createMockTimeContext(targetDate: Date) {
  const originalDate = global.Date;

  return {
    enable() {
      const MockDate = function (this: any, ...args: any[]) {
        if (args.length > 0) {
          // @ts-ignore
          return new originalDate(...args);
        }
        return new originalDate(targetDate.getTime());
      } as any;

      MockDate.prototype = originalDate.prototype;
      MockDate.now = () => targetDate.getTime();
      MockDate.parse = originalDate.parse;
      MockDate.UTC = originalDate.UTC;

      global.Date = MockDate;
    },
    restore() {
      global.Date = originalDate;
    },
  };
}
