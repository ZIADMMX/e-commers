import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { clearOperatingHoursCache, getGymOperatingHours } from '@/lib/operating-hours';
import { createAuditLog } from '@/lib/audit';

/**
 * المحرك المحصن لإدارة مواعيد فتح وإغلاق الجيم الرسمية وحماية الوردية (Gym Operating Hours & Shift Lock API)
 */
export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const config = await getGymOperatingHours();
    return NextResponse.json({ config });
  } catch (error) {
    console.error('Fetch Operating Hours Error:', error);
    return NextResponse.json({ error: 'فشل في جلب مواعيد عمل الجيم' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // 1. فحص الصلاحيات: متاح لـ SUPER_ADMIN و ADMIN فقط (صاحب الجيم)
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json(
        { error: 'غير مصرح لك بتعديل مواعيد فتح وإغلاق الجيم الرسمية (مالك الجيم فقط)' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const openingTime = body.openingTime || '06:00';
    const closingTime = body.closingTime || '23:00';
    const enforceOperatingHours = body.enforceOperatingHours ?? true;
    const allowEarlyShiftClose = body.allowEarlyShiftClose ?? false;
    const overridePin = body.overridePin ? String(body.overridePin).trim() : '9999';

    // 2. تحديث الإعدادات في قاعدة البيانات
    const updated = await prisma.tenantLicense.upsert({
      where: { id: 'system_license' },
      update: {
        openingTime,
        closingTime,
        enforceOperatingHours,
        allowEarlyShiftClose,
        overridePin,
      },
      create: {
        id: 'system_license',
        plan: 'BASIC',
        openingTime,
        closingTime,
        enforceOperatingHours,
        allowEarlyShiftClose,
        overridePin,
      },
    });

    // 3. مسح كاش Redis لتنفيذ المواعيد الجديدة فوراً
    await clearOperatingHoursCache();

    // 4. تدوين الحركة في سجل التدقيق الأمني Audit Log
    await createAuditLog({
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: 'UPDATE',
      entity: 'GymOperatingHours',
      details: `تم تحديث مواعيد فتح وإغلاق الجيم الرسمية: من (${openingTime}) حتى (${closingTime}). كود الاستثناء الطارئ (PIN): ****`,
    });

    return NextResponse.json({
      message: `تم تحديث مواعيد فتح وإغلاق الجيم وتحديث كود الاستثناء الطارئ (Manager PIN) بنجاح!`,
      config: {
        openingTime: updated.openingTime,
        closingTime: updated.closingTime,
        enforceOperatingHours: updated.enforceOperatingHours,
        allowEarlyShiftClose: updated.allowEarlyShiftClose,
        overridePin: updated.overridePin,
      },
    });
  } catch (error) {
    console.error('Update Operating Hours Error:', error);
    return NextResponse.json({ error: 'فشل في تحديث مواعيد العمل الرسمية' }, { status: 500 });
  }
}
