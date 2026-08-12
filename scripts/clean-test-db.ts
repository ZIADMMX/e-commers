import { prisma } from '../lib/prisma';

/**
 * 🗑️ السكربت الآمن لتنظيف وعزل قاعدة بيانات الاختبارات (Test DB Isolation & Truncate Script)
 * يضمن عدم المساس بقاعدة بيانات التطوير (Dev DB) وتنظيف كافة الجداول بين الاختبارات التكاملية
 */
export async function cleanTestDatabase() {
  if (process.env.NODE_ENV !== 'test') {
    console.warn(
      '⚠️ [DB Clean Warning]: Cleaning database is only allowed when NODE_ENV === "test"!'
    );
    return;
  }

  try {
    const tablenames = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename NOT LIKE '_prisma%';
    `;

    for (const { tablename } of tablenames) {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${tablename}" CASCADE;`);
    }
    console.log('✨ [Test DB Clean]: All test tables truncated successfully!');
  } catch (error) {
    console.error('❌ [Test DB Clean Error]: Failed to truncate tables:', error);
  }
}

if (require.main === module) {
  cleanTestDatabase().then(() => prisma.$disconnect());
}
