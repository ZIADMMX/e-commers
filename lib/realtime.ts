import { redisPublisher } from './redis';

export const REDIS_CHANNELS = {
  RECEPTION: 'gym:reception',
  ADMIN: 'gym:admin',
  POS: 'gym:pos',
} as const;

export const REALTIME_EVENTS = {
  ATTENDANCE_CHECKIN: 'attendance:checkin',
  ATTENDANCE_CHECKOUT: 'attendance:checkout',
  GATE_ALERT: 'gate:alert',
  POS_NEW_SALE: 'pos:sale_completed',
  WALLET_TOPUP: 'wallet:topup',
  OCCUPANCY_UPDATE: 'occupancy:update',
} as const;

/**
 * دالة مساعدة محصنة لإرسال الأحداث اللحظية مع الدعم التلقائي لإيقاف البث الوهمي أثناء الاختبارات (Mocking Redis Pub/Sub)
 */
async function safePublish(channel: string, payload: any): Promise<void> {
  if (process.env.NODE_ENV === 'test' || process.env.MOCK_REDIS === 'true') {
    // 🔇 التجاوز الوهمي الهادئ دون الحاجة لاتصال Redis أثناء الـ Unit Tests
    return;
  }
  try {
    await redisPublisher.publish(channel, payload);
  } catch (error) {
    console.warn(`[Realtime Publish Warning] Failed to publish on channel ${channel}:`, error);
  }
}

/**
 * بث حدث تسجيل حضور عضو إلى شاشة الاستقبال وغرفة الأدمن
 */
export async function publishCheckIn(memberData: Record<string, any>) {
  const eventPayload = {
    event: REALTIME_EVENTS.ATTENDANCE_CHECKIN,
    timestamp: new Date().toISOString(),
    data: memberData,
  };

  await Promise.all([
    safePublish(REDIS_CHANNELS.RECEPTION, eventPayload),
    safePublish(REDIS_CHANNELS.ADMIN, eventPayload),
  ]);
}

/**
 * بث حدث تسجيل انصراف عضو إلى شاشة الاستقبال وغرفة الأدمن
 */
export async function publishCheckOut(memberData: Record<string, any>) {
  const eventPayload = {
    event: REALTIME_EVENTS.ATTENDANCE_CHECKOUT,
    timestamp: new Date().toISOString(),
    data: memberData,
  };

  await Promise.all([
    safePublish(REDIS_CHANNELS.RECEPTION, eventPayload),
    safePublish(REDIS_CHANNELS.ADMIN, eventPayload),
  ]);
}

/**
 * بث تنبيهات البوابات الإلكترونية ومحاولات الدخول إلى الاستقبال
 */
export async function publishGateAlert(alertData: Record<string, any>) {
  const eventPayload = {
    event: REALTIME_EVENTS.GATE_ALERT,
    timestamp: new Date().toISOString(),
    data: alertData,
  };

  await safePublish(REDIS_CHANNELS.RECEPTION, eventPayload);
}

/**
 * بث حدث عملية بيع جديدة من الكاشير إلى غرفة POS وغرفة الأدمن
 */
export async function publishNewSale(saleData: Record<string, any>) {
  const eventPayload = {
    event: REALTIME_EVENTS.POS_NEW_SALE,
    timestamp: new Date().toISOString(),
    data: saleData,
  };

  await Promise.all([
    safePublish(REDIS_CHANNELS.POS, eventPayload),
    safePublish(REDIS_CHANNELS.ADMIN, eventPayload),
  ]);
}

/**
 * بث حدث شحن محفظة عضو إلى غرفة الأدمن
 */
export async function publishWalletTopup(topupData: Record<string, any>) {
  const eventPayload = {
    event: REALTIME_EVENTS.WALLET_TOPUP,
    timestamp: new Date().toISOString(),
    data: topupData,
  };

  await safePublish(REDIS_CHANNELS.ADMIN, eventPayload);
}

/**
 * بث تحديث السعة ونسبة التكدس اللحظية لصالة الجيم
 */
export async function publishOccupancyUpdate(occupancyData: Record<string, any>) {
  const eventPayload = {
    event: REALTIME_EVENTS.OCCUPANCY_UPDATE,
    timestamp: new Date().toISOString(),
    data: occupancyData,
  };

  await Promise.all([
    safePublish(REDIS_CHANNELS.RECEPTION, eventPayload),
    safePublish(REDIS_CHANNELS.ADMIN, eventPayload),
  ]);
}
