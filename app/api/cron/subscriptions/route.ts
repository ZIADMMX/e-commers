import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { redisPublisher } from '@/lib/redis';

const CRON_SECRET = process.env.CRON_SECRET || 'signal_cron_secret_token_2026';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authHeader = req.headers.get('authorization');
    const secretQuery = searchParams.get('secret');

    // 1. Authenticate Cron Job Trigger (Bearer Token or Query Parameter)
    const isAuthorized = authHeader === `Bearer ${CRON_SECRET}` || secretQuery === CRON_SECRET;

    if (!isAuthorized && process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        { error: 'غير مصرح لطلب العمليات المجدولة (Unauthorized Cron Request)' },
        { status: 401 }
      );
    }

    // حماية التوقيت المحلي لمنع تعليق اشتراكات الأعضاء في منتصف يوم عملهم
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // 2. البحث عن جميع الاشتراكات النشطة التي انتهت صلاحيتها قبل بداية اليوم الحالي
    const expiredSubscriptions = await prisma.memberSubscription.findMany({
      where: {
        status: 'ACTIVE',
        endDate: {
          lt: todayStart,
        },
      },
      select: {
        id: true,
        memberId: true,
        member: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (expiredSubscriptions.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'لا توجد اشتراكات جديدة منتهية الصلاحية اليوم',
        expiredSubscriptionsCount: 0,
        updatedMembersCount: 0,
        timestamp: new Date().toISOString(),
      });
    }

    const expiredSubIds = expiredSubscriptions.map((s) => s.id);
    const expiredMemberIds = Array.from(new Set(expiredSubscriptions.map((s) => s.memberId)));

    // 3. تحديث حالة الاشتراكات إلى EXPIRED في قاعدة البيانات
    await prisma.memberSubscription.updateMany({
      where: {
        id: {
          in: expiredSubIds,
        },
      },
      data: {
        status: 'EXPIRED',
      },
    });

    // 4. تحديث حالة العضو إلى INACTIVE إذا لم يمتلك أي اشتراك نشط آخر
    let updatedMembersCount = 0;

    for (const memberId of expiredMemberIds) {
      const remainingActiveSub = await prisma.memberSubscription.findFirst({
        where: {
          memberId,
          status: 'ACTIVE',
          endDate: {
            gte: todayStart,
          },
        },
      });

      if (!remainingActiveSub) {
        await prisma.member.update({
          where: { id: memberId },
          data: { status: 'INACTIVE' },
        });
        updatedMembersCount++;
      }

      // تفريغ كاش العضو من Redis
      try {
        await redis.del(`member:${memberId}`);
        await redis.del(`member:qr:${memberId}`);
      } catch (cacheErr) {
        console.warn(`[Redis Cache Eviction Warning]: Failed for member ${memberId}`, cacheErr);
      }
    }

    // 5. بث إشعار البث اللحظي للوحة تحكم الأدمن عبر Redis Pub/Sub
    try {
      await redisPublisher.publish('gym:admin', {
        event: 'cron:subscriptions_expired',
        timestamp: new Date().toISOString(),
        data: {
          expiredSubscriptionsCount: expiredSubscriptions.length,
          updatedMembersCount,
          affectedMembers: expiredSubscriptions.map((s) => ({
            id: s.member.id,
            name: s.member.name,
          })),
        },
      });
    } catch (pubErr) {
      console.warn('[Redis PubSub Warning]: Failed to send cron event to admin', pubErr);
    }

    return NextResponse.json({
      success: true,
      message: `تم إنهاء صلاحية ${expiredSubscriptions.length} اشتراك وتحديث ${updatedMembersCount} عضو بنجاح`,
      expiredSubscriptionsCount: expiredSubscriptions.length,
      updatedMembersCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('❌ [Cron Subscriptions Error]:', error);
    return NextResponse.json(
      { error: 'حدث خطأ أثناء معالجة المهمة المجدولة للاشتراكات' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  return GET(req);
}
