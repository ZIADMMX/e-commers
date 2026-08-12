import { PrismaClient } from '../app/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:25112010@localhost:5432/signal_db?schema=public';
const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 بدء عملية بذر بيانات قاعدة البيانات لنظام Signal...');

  // 1. تشفير كلمات المرور للمستخدمين الافتراضيين
  const adminPasswordHash = await bcrypt.hash('Admin@123456', 10);
  const cashierPasswordHash = await bcrypt.hash('Cashier@123456', 10);
  const trainerPasswordHash = await bcrypt.hash('Trainer@123456', 10);

  // 2. إنشاء / تحديث مستخدمي النظام (SuperAdmin, Cashier, Trainer)
  console.log('👤 بذر مستخدمي النظام الأوليين...');
  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@signal.com' },
    update: {
      passwordHash: adminPasswordHash,
      role: 'SUPER_ADMIN',
    },
    create: {
      name: 'مدير النظام (Super Admin)',
      email: 'admin@signal.com',
      passwordHash: adminPasswordHash,
      phone: '+201000000001',
      role: 'SUPER_ADMIN',
      isActive: true,
    },
  });

  const cashierUser = await prisma.user.upsert({
    where: { email: 'cashier@signal.com' },
    update: {
      passwordHash: cashierPasswordHash,
      role: 'CASHIER',
    },
    create: {
      name: 'كاشير الاستقبال الرئيسي',
      email: 'cashier@signal.com',
      passwordHash: cashierPasswordHash,
      phone: '+201000000002',
      role: 'CASHIER',
      isActive: true,
    },
  });

  const trainerUser = await prisma.user.upsert({
    where: { email: 'trainer@signal.com' },
    update: {
      passwordHash: trainerPasswordHash,
      role: 'TRAINER',
    },
    create: {
      name: 'كابتن أحمد علي',
      email: 'trainer@signal.com',
      passwordHash: trainerPasswordHash,
      phone: '+201000000003',
      role: 'TRAINER',
      isActive: true,
    },
  });

  console.log(`✅ تم بذر مستخدمي النظام بنجاح:
   - مدير النظام (SuperAdmin): admin@signal.com (كلمة السر: Admin@123456)
   - كاشير الاستقبال (Cashier): cashier@signal.com (كلمة السر: Cashier@123456)
   - المدرب (Trainer): trainer@signal.com (كلمة السر: Trainer@123456)`);

  // 3. بذر باقات الاشتراكات الأساسية
  console.log('📦 بذر باقات الاشتراكات...');
  const subMonthly = await prisma.subscription.upsert({
    where: { id: 'sub-monthly-standard' },
    update: { price: 500.0, durationDays: 30 },
    create: {
      id: 'sub-monthly-standard',
      name: 'اشتراك شهري عادي (Standard Monthly)',
      durationDays: 30,
      price: 500.0,
      description: 'دخول مفتوح للأجهزة والجيم طوال الشهر + استخدام الدواليب',
      isActive: true,
    },
  });

  const subQuarterly = await prisma.subscription.upsert({
    where: { id: 'sub-quarterly-gold' },
    update: { price: 1350.0, durationDays: 90 },
    create: {
      id: 'sub-quarterly-gold',
      name: 'اشتراك ربع سنوي (Quarterly Gold)',
      durationDays: 90,
      price: 1350.0,
      description: 'دخول لمدة 3 أشهر خصم 10% + 2 حصة تقييم بدني مجاناً',
      isActive: true,
    },
  });

  const subAnnualVip = await prisma.subscription.upsert({
    where: { id: 'sub-annual-vip' },
    update: { price: 4500.0, durationDays: 365 },
    create: {
      id: 'sub-annual-vip',
      name: 'اشتراك سنوي VIP (Annual VIP All-Access)',
      durationDays: 365,
      price: 4500.0,
      description: 'دخول شامل طوال السنة + ساونا وبخار + دعوات أصدقاء شهرياً',
      isActive: true,
    },
  });

  console.log('✅ تم بذر باقات الاشتراكات (شهري، ربع سنوي، وسنوي VIP).');

  // 4. بذر أقسام ومنتجات نقطة البيع (POS)
  console.log('🛒 بذر أقسام ومنتجات المخزن المبيعات...');
  const suppCategory = await prisma.category.upsert({
    where: { id: 'cat-supplements' },
    update: { name: 'مكملات غذائية (Supplements)' },
    create: {
      id: 'cat-supplements',
      name: 'مكملات غذائية (Supplements)',
    },
  });

  const snackCategory = await prisma.category.upsert({
    where: { id: 'cat-snacks-beverages' },
    update: { name: 'مشروبات وسناكس (Beverages & Snacks)' },
    create: {
      id: 'cat-snacks-beverages',
      name: 'مشروبات وسناكس (Beverages & Snacks)',
    },
  });

  // المنتجات
  await prisma.product.upsert({
    where: { id: 'prod-whey-protein' },
    update: { stock: 15, price: 2200.0 },
    create: {
      id: 'prod-whey-protein',
      categoryId: suppCategory.id,
      name: 'Whey Protein Gold Standard 2kg',
      price: 2200.0,
      stock: 15,
      barcode: '629100100201',
      isAvailable: true,
    },
  });

  await prisma.product.upsert({
    where: { id: 'prod-creatine-300g' },
    update: { stock: 25, price: 750.0 },
    create: {
      id: 'prod-creatine-300g',
      categoryId: suppCategory.id,
      name: 'Creatine Monohydrate 300g',
      price: 750.0,
      stock: 25,
      barcode: '629100100202',
      isAvailable: true,
    },
  });

  await prisma.product.upsert({
    where: { id: 'prod-protein-bar' },
    update: { stock: 50, price: 60.0 },
    create: {
      id: 'prod-protein-bar',
      categoryId: snackCategory.id,
      name: 'Protein Bar Double Chocolate',
      price: 60.0,
      stock: 50,
      barcode: '629100100204',
      isAvailable: true,
    },
  });

  await prisma.product.upsert({
    where: { id: 'prod-energy-drink' },
    update: { stock: 100, price: 35.0 },
    create: {
      id: 'prod-energy-drink',
      categoryId: snackCategory.id,
      name: 'Isotonic Energy Drink 500ml',
      price: 35.0,
      stock: 100,
      barcode: '629100100205',
      isAvailable: true,
    },
  });

  console.log('✅ تم بذر الأقسام والمنتجات بنجاح.');

  // 5. بذر الأعضاء التجريبيين والمحافظ المالية
  console.log('🏋️‍♂️ بذر الأعضاء والمحافظ المالية للتجربة...');
  const staticQrUuid = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
  const dynamicQrSecret = crypto.randomBytes(20).toString('hex');

  const member1 = await prisma.member.upsert({
    where: { id: 'member-mohamed-ahmed' },
    update: {},
    create: {
      id: 'member-mohamed-ahmed',
      name: 'محمد أحمد السيد',
      phone: '+201112223334',
      email: 'mohamed.ahmed@example.com',
      gender: 'MALE',
      dateOfBirth: new Date('1995-05-15'),
      status: 'ACTIVE',
      qrCode: staticQrUuid,
      qrSecret: dynamicQrSecret,
      wallet: {
        create: {
          balance: 350.0,
        },
      },
    },
  });

  // ربط اشتراك نشط للعضو الأول
  const existingSub1 = await prisma.memberSubscription.findFirst({
    where: { memberId: member1.id },
  });

  if (!existingSub1) {
    await prisma.memberSubscription.create({
      data: {
        memberId: member1.id,
        subscriptionId: subMonthly.id,
        createdByUserId: cashierUser.id,
        startDate: new Date(),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // +30 يوماً
        status: 'ACTIVE',
        paidAmount: 500.0,
        notes: 'اشتراك شهري عند الافتتاح',
      },
    });
  }

  const member2 = await prisma.member.upsert({
    where: { id: 'member-sara-ali' },
    update: {},
    create: {
      id: 'member-sara-ali',
      name: 'سارة محمود علي',
      phone: '+201115556667',
      email: 'sara.ali@example.com',
      gender: 'FEMALE',
      dateOfBirth: new Date('1998-09-20'),
      status: 'ACTIVE',
      qrCode: 'b2c3d4e5-f6a7-8901-bcde-f23456789012',
      qrSecret: crypto.randomBytes(20).toString('hex'),
      wallet: {
        create: {
          balance: 600.0,
        },
      },
    },
  });

  const existingSub2 = await prisma.memberSubscription.findFirst({
    where: { memberId: member2.id },
  });

  if (!existingSub2) {
    await prisma.memberSubscription.create({
      data: {
        memberId: member2.id,
        subscriptionId: subAnnualVip.id,
        createdByUserId: superAdmin.id,
        startDate: new Date(),
        endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // +365 يوماً
        status: 'ACTIVE',
        paidAmount: 4500.0,
        notes: 'اشتراك سنوي VIP شامل',
      },
    });
  }

  console.log('✅ تم بذر الأعضاء والمحافظ المالية بنجاح.');

  // 6. بذر التمارين والحصص الجماعية
  console.log('🧘‍♀️ بذر الحصص والتمارين الجماعية...');
  const tomorrowMorning = new Date();
  tomorrowMorning.setDate(tomorrowMorning.getDate() + 1);
  tomorrowMorning.setHours(9, 0, 0, 0);

  const tomorrowEnd = new Date(tomorrowMorning);
  tomorrowEnd.setHours(10, 30, 0, 0);

  await prisma.gymClass.upsert({
    where: { id: 'class-crossfit-morning' },
    update: {},
    create: {
      id: 'class-crossfit-morning',
      title: 'CrossFit Morning Blast 🏋️‍♂️',
      trainerId: trainerUser.id,
      capacity: 15,
      startTime: tomorrowMorning,
      endTime: tomorrowEnd,
      location: 'صالة اللياقة الرئيسية Zone A',
    },
  });

  console.log('🎉 تمت عملية بذر البيانات بنجاح تام!');
}

main()
  .then(async () => {
    await prisma.$disconnect();
    await pool.end();
  })
  .catch(async (e) => {
    console.error('❌ خطأ أثناء عملية البذر:', e);
    await prisma.$disconnect();
    await pool.end();
    process.exit(1);
  });
