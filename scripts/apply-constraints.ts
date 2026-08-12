import 'dotenv/config';
import { prisma } from '../lib/prisma';

async function applyDbConstraints() {
  try {
    console.log('🔒 Applying PostgreSQL Check Constraints...');
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS stock_non_negative;
      ALTER TABLE "Product" ADD CONSTRAINT stock_non_negative CHECK (stock >= 0);
    `);
    console.log('✅ PostgreSQL constraint [stock_non_negative] applied successfully!');
  } catch (error) {
    console.error('❌ Failed to apply constraint:', error);
  } finally {
    await prisma.$disconnect();
  }
}

applyDbConstraints();
