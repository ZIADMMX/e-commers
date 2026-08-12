type RateLimitRecord = {
  count: number;
  resetTime: number;
  lockedUntil?: number;
};

type IpBanRecord = {
  count: number;
  resetTime: number;
  bannedUntil?: number;
};

const store = new Map<string, RateLimitRecord>();
const ipStore = new Map<string, IpBanRecord>();

/**
 * استخراج عنوان IP العميل بأمان من ترويسة الطلب (Request Headers)
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  return '127.0.0.1';
}

/**
 * الفحص عما إذا كان عنوان IP محظوراً حالياً بسبب هجمات التخمين والهجمات العشوائية
 */
export function isIpBanned(ip: string): { isBanned: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const record = ipStore.get(ip);

  if (!record || !record.bannedUntil) {
    return { isBanned: false, retryAfterSeconds: 0 };
  }

  if (now < record.bannedUntil) {
    const retryAfterSeconds = Math.ceil((record.bannedUntil - now) / 1000);
    return { isBanned: true, retryAfterSeconds };
  }

  // انقضاء فترة الحظر ومسح السجل
  ipStore.delete(ip);
  return { isBanned: false, retryAfterSeconds: 0 };
}

/**
 * تسجيل محاولة فاشلة لعنوان IP معين.
 * إذا تجاوز IP الحد الأقصى للمحاولات (افتراضياً: 10) خلال النافذة الزمنية، يتم حظر الـ IP لمدة ساعة.
 */
export function recordIpFailedAttempt(
  ip: string,
  maxIpAttempts: number = 10,
  windowMs: number = 10 * 60 * 1000, // نافذة زمنية 10 دقائق
  banDurationMs: number = 60 * 60 * 1000 // مدة الحظر ساعة واحدة
) {
  const now = Date.now();
  let record = ipStore.get(ip);

  if (!record || now > record.resetTime) {
    record = {
      count: 1,
      resetTime: now + windowMs,
    };
    ipStore.set(ip, record);
  } else {
    record.count += 1;
  }

  if (record.count >= maxIpAttempts) {
    record.bannedUntil = now + banDurationMs;
    console.warn(
      `[تنبيه أمني] تم حظر عنوان الـ IP التالي: ${ip} لمدة ${banDurationMs / 60000} دقيقة بسبب نشاط عشوائي مريب!`
    );
  }
}

/**
 * الفحص عما إذا كان مفتاح الطلب (IP أو مستخدم) قد تجاوز حد معدل الطلبات (Rate Limit)
 * @param key مفتاح فريد (مثل `login:user@example.com` أو `ip:192.168.1.1`)
 * @param maxAttempts الحد الأقصى المسموح للمحاولات الفاشلة (افتراضياً: 5)
 * @param windowMs النافذة الزمنية بالمللي ثانية (افتراضياً: 15 دقيقة)
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number = 5,
  windowMs: number = 15 * 60 * 1000
): { isAllowed: boolean; remainingAttempts: number; retryAfterSeconds: number } {
  const now = Date.now();
  const record = store.get(key);

  if (!record) {
    return { isAllowed: true, remainingAttempts: maxAttempts, retryAfterSeconds: 0 };
  }

  // فحص حالة الإغلاق الحالية
  if (record.lockedUntil && now < record.lockedUntil) {
    const retryAfterSeconds = Math.ceil((record.lockedUntil - now) / 1000);
    return { isAllowed: false, remainingAttempts: 0, retryAfterSeconds };
  }

  // إعادة ضبط النافذة الزمنية عند انتهائها
  if (now > record.resetTime) {
    store.delete(key);
    return { isAllowed: true, remainingAttempts: maxAttempts, retryAfterSeconds: 0 };
  }

  if (record.count >= maxAttempts) {
    // إغلاق وتأمين الحساب/المفتاح للفترة الزمنية المحددة
    record.lockedUntil = now + windowMs;
    const retryAfterSeconds = Math.ceil(windowMs / 1000);
    return { isAllowed: false, remainingAttempts: 0, retryAfterSeconds };
  }

  return {
    isAllowed: true,
    remainingAttempts: maxAttempts - record.count,
    retryAfterSeconds: 0,
  };
}

/**
 * تسجيل محاولة فاشلة لمفتاح محدد
 */
export function recordFailedAttempt(key: string, windowMs: number = 15 * 60 * 1000) {
  const now = Date.now();
  const record = store.get(key);

  if (!record || now > record.resetTime) {
    store.set(key, {
      count: 1,
      resetTime: now + windowMs,
    });
  } else {
    record.count += 1;
  }
}

/**
 * مسح وتصفير المحاولات الفاشلة عند تسجيل الدخول الناجح
 */
export function clearRateLimit(key: string) {
  store.delete(key);
}
