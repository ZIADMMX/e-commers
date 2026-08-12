import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { isProTierEnabled } from '@/lib/feature-guard';
import { subDays } from 'date-fns';

export interface ChurnMemberInsight {
  id: string;
  name: string;
  phone: string | null;
  status: string;
  attendancesLast30Days: number;
  attendancesLast14Days: number;
  churnRisk: 'HIGH' | 'MEDIUM' | 'LOW';
  recommendation: string;
  subscriptionEndDate: string | null;
}

/**
 * محرك التنبؤ بالذكاء الاصطناعي والإحصائي لخطر انقطاع الأعضاء (AI Member Churn Risk Predictor API)
 * ميزة محصنة ومتاحة فقط عند تفعيل باقة الـ Pro بواسطة السوبر أدمن
 */
export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'CASHIER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    // فحص ترخيص باقة البرو المكتسبة من السوبر أدمن
    const isPro = await isProTierEnabled();
    if (!isPro) {
      return NextResponse.json(
        {
          error:
            'عفواً! ميزة التنبؤ بالذكاء الاصطناعي لخطر انقطاع الأعضاء حصرية لباقة الـ Pro. يلزم تفعيل الباقة بواسطة السوبر أدمن أولاً.',
          proRequired: true,
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const fourteenDaysAgo = subDays(now, 14);
    const thirtyDaysAgo = subDays(now, 30);

    // 1. جلب جميع الأعضاء النشطين مع سجلات حضورهم في آخر 30 يوماً واشتراكاتهم النشطة
    const activeMembers = await prisma.member.findMany({
      where: { status: 'ACTIVE' },
      include: {
        attendances: {
          where: {
            checkIn: { gte: thirtyDaysAgo },
          },
        },
        subscriptions: {
          where: { status: 'ACTIVE' },
          orderBy: { endDate: 'desc' },
          take: 1,
        },
      },
    });

    const insights: ChurnMemberInsight[] = [];

    for (const member of activeMembers) {
      const attendances30 = member.attendances.length;
      const attendances14 = member.attendances.filter(
        (a) => new Date(a.checkIn) >= fourteenDaysAgo
      ).length;

      let churnRisk: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';
      let recommendation = 'العضو منتظم ويرتاد الجيم بشكل طبيعي';

      if (attendances30 >= 4 && attendances14 <= 1) {
        churnRisk = 'HIGH';
        recommendation =
          '⚠️ انخفاض حاد في الحضور! يوصى بالإتصال التليفوني الترويجي لتحديد سبب الغياب والتجديد';
      } else if (attendances14 === 0 && attendances30 > 0) {
        churnRisk = 'HIGH';
        recommendation =
          '⚠️ انقطاع تكراري خلال الأسبوعين الأخيرين، إرسال تذكير بالتدريب والحفاظ على اللياقة';
      } else if (attendances14 <= 2 && attendances30 >= 5) {
        churnRisk = 'MEDIUM';
        recommendation = 'ملاحظة تراجع في المعدل الأسبوعي، يفضل التواصل للاطمئنان على العضو';
      }

      const activeSub = member.subscriptions[0];

      insights.push({
        id: member.id,
        name: member.name,
        phone: member.phone,
        status: member.status,
        attendancesLast30Days: attendances30,
        attendancesLast14Days: attendances14,
        churnRisk,
        recommendation,
        subscriptionEndDate: activeSub?.endDate
          ? activeSub.endDate.toISOString().split('T')[0]
          : null,
      });
    }

    const highRiskCount = insights.filter((i) => i.churnRisk === 'HIGH').length;
    const mediumRiskCount = insights.filter((i) => i.churnRisk === 'MEDIUM').length;

    insights.sort((a, b) => {
      const priority = { HIGH: 3, MEDIUM: 2, LOW: 1 };
      return priority[b.churnRisk] - priority[a.churnRisk];
    });

    return NextResponse.json({
      summary: {
        totalAnalyzed: activeMembers.length,
        highRiskCount,
        mediumRiskCount,
        healthyCount: activeMembers.length - highRiskCount - mediumRiskCount,
      },
      insights,
    });
  } catch (error) {
    console.error('خطأ في حساب مؤشر انقطاع الأعضاء:', error);
    return NextResponse.json({ error: 'فشل في حساب مؤشرات انقطاع الأعضاء' }, { status: 500 });
  }
}
