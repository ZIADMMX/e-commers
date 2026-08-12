import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { clearProLicenseCache } from '@/lib/feature-guard';

/**
 * المحرك المحصن لإدارة ترخيص الباقات وتفعيل باقة الـ Pro (SUPER_ADMIN Only)
 * يضمن عدم قدرة أي مستخدم أو كاشير على الترقية أو الوصول لميزات البرو بدون إذن السوبر أدمن المباشر
 */
export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    let license = await prisma.tenantLicense.findUnique({
      where: { id: 'system_license' },
    });

    if (!license) {
      license = await prisma.tenantLicense.create({
        data: {
          id: 'system_license',
          plan: 'BASIC',
          proFeaturesEnabled: false,
        },
      });
    }

    return NextResponse.json({ license });
  } catch (error) {
    console.error('Fetch License Error:', error);
    return NextResponse.json({ error: 'فشل في جلب بيانات ترخيص النظام' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // 1. قيد حاسم: متاح حصرياً لـ SUPER_ADMIN فقط (أنت!)
    const session = await getAuthSession();
    if (!session || session.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        {
          error:
            'عفواً! لا يمتلك صلاحية تفعيل أو تعديل باقة الـ Pro سوى مالك النظام (SUPER_ADMIN) فقط',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const enablePro = Boolean(body.enablePro);
    const targetPlan = enablePro ? 'PRO' : 'BASIC';

    // 2. تحديث ترخيص النظام في قاعدة البيانات
    const updatedLicense = await prisma.tenantLicense.upsert({
      where: { id: 'system_license' },
      update: {
        plan: targetPlan,
        proFeaturesEnabled: enablePro,
        activatedBy: session.email,
        activatedAt: enablePro ? new Date() : null,
      },
      create: {
        id: 'system_license',
        plan: targetPlan,
        proFeaturesEnabled: enablePro,
        activatedBy: session.email,
        activatedAt: enablePro ? new Date() : null,
      },
    });

    // 3. مسح وتجديد كاش Redis فوراً ليتأثر النظام بالكامل في نفس اللحظة
    await clearProLicenseCache();

    return NextResponse.json({
      message: enablePro
        ? '🎉 تم تفعيل باقة الـ Pro وتفعيل كافة الميزات المتقدمة بنجاح بواسطة السوبر أدمن'
        : 'تم تعطيل ميزات باقة الـ Pro والعودة للباقة الأساسية (BASIC)',
      license: updatedLicense,
    });
  } catch (error) {
    console.error('Update License Error:', error);
    return NextResponse.json({ error: 'فشل في تحديث حالة ترخيص النظام' }, { status: 500 });
  }
}
