import 'dotenv/config';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcryptjs';

/**
 * بذور بيانات الاختبارات الشاملة (Test Database Seeding Script) 🌱
 * يقوم بحقن قاعدة البيانات بـ 50 عضو، 20 اشتراك، و 100 عملية بيع مبيعات واقعية لاختبار التقارير والواجهات بسرعة وفاعلية
 */
async function seedTestData() {
  console.log('🌱 [Test Seeder] Starting Test Database Seeding Process...');

  try {
    const passwordHash = await bcrypt.hash('Test@123456', 10);

    // 1. إنشاء فروع الاختبارات (Test Branches)
    await prisma.branch.upsert({
      where: { code: 'TEST_CAIRO' },
      update: {},
      create: {
        name: 'فرع القاهرة (اختبارات)',
        code: 'TEST_CAIRO',
        address: 'شارع النصر - مدينة نصر',
        phone: '01000000001',
        isActive: true,
      },
    });

    // 2. إنشاء مستخدمي الاختبارات (Test Users)
    const testAdmin = await prisma.user.upsert({
      where: { email: 'test.admin@signal.com' },
      update: {},
      create: {
        name: 'مدير الاختبارات (Test Admin)',
        email: 'test.admin@signal.com',
        passwordHash,
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });

    const testCashier = await prisma.user.upsert({
      where: { email: 'test.cashier@signal.com' },
      update: {},
      create: {
        name: 'كاشير الاختبارات (Test Cashier)',
        email: 'test.cashier@signal.com',
        passwordHash,
        role: 'CASHIER',
        isActive: true,
      },
    });

    // 3. إنشاء باقة اشتراك اختبارية
    const testSubPlan = await prisma.subscription.upsert({
      where: { id: 'test-sub-monthly-id' },
      update: {},
      create: {
        id: 'test-sub-monthly-id',
        name: 'اشتراك شهري تجريبي',
        price: 500,
        durationDays: 30,
        isActive: true,
      },
    });

    // 4. حقن 50 عضو تجريبي بأرقام هاتف ومحافظ مالية
    console.log('📦 Injecting 50 Test Members & Wallets...');
    for (let i = 0; i < 50; i++) {
      const isInactive = i % 10 === 0;
      const createdMember = await prisma.member.create({
        data: {
          name: `عضو اختبار رقم ${i + 1}`,
          email: `member${i + 1}_${Date.now()}@test.com`,
          phone: `01${Math.floor(100000000 + Math.random() * 900000000)}`,
          qrCode: `TEST-QR-${i + 1}-${Date.now()}`,
          status: isInactive ? 'INACTIVE' : 'ACTIVE',
          wallet: {
            create: {
              balance: Math.floor(Math.random() * 500),
            },
          },
        },
      });

      // إنشاء اشتراك لكل عضو
      await prisma.memberSubscription.create({
        data: {
          memberId: createdMember.id,
          subscriptionId: testSubPlan.id,
          startDate: new Date(),
          endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          paidAmount: 500,
          status: 'ACTIVE',
          createdByUserId: testAdmin.id,
        },
      });
    }

    // 5. حقن قسم ومنتجات للمتجر
    const testCat = await prisma.category.create({
      data: {
        name: `مكملات اختبارية ${Date.now()}`,
      },
    });

    const testProd = await prisma.product.create({
      data: {
        name: `واي بروتين تجريبي ${Date.now()}`,
        price: 1200,
        stock: 50,
        categoryId: testCat.id,
      },
    });

    // 6. حقن 100 عملية بيع مبيعات اختبارية
    console.log('🛒 Injecting 100 Test Sales & Transactions...');
    for (let i = 0; i < 100; i++) {
      await prisma.sale.create({
        data: {
          totalAmount: 1200,
          paymentMethod: i % 2 === 0 ? 'CASH' : 'CARD',
          staffId: testCashier.id,
          items: {
            create: {
              productId: testProd.id,
              quantity: 1,
              unitPrice: 1200,
              subtotal: 1200,
            },
          },
        },
      });
    }

    console.log('🎉 [Test Seeder] Test Database Seeding Completed Successfully!');
  } catch (error) {
    console.error('❌ [Test Seeder Error]:', error);
  } finally {
    await prisma.$disconnect();
  }
}

seedTestData();
