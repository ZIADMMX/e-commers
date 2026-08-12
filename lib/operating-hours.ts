import { prisma } from './prisma';
import { redis } from './redis';

const CACHE_KEY = 'saas:gym_operating_hours';
const CACHE_TTL_SECONDS = 60;

export interface GymOperatingHoursConfig {
  openingTime: string; // e.g. "06:00"
  closingTime: string; // e.g. "23:00"
  enforceOperatingHours: boolean;
  allowEarlyShiftClose: boolean;
  overridePin: string;
}

/**
 * جلب مواعيد عمل الجيم الرسمية وكود التجاوز الطارئ المسجل بواسطة مالك الجيم
 */
export async function getGymOperatingHours(): Promise<GymOperatingHoursConfig> {
  try {
    const cached = await redis.get(CACHE_KEY);
    if (cached) {
      return JSON.parse(cached);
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
          openingTime: '06:00',
          closingTime: '23:00',
          enforceOperatingHours: true,
          allowEarlyShiftClose: false,
          overridePin: '9999',
        },
      });
    }

    const config: GymOperatingHoursConfig = {
      openingTime: license.openingTime || '06:00',
      closingTime: license.closingTime || '23:00',
      enforceOperatingHours: license.enforceOperatingHours ?? true,
      allowEarlyShiftClose: license.allowEarlyShiftClose ?? false,
      overridePin: license.overridePin || '9999',
    };

    await redis.set(CACHE_KEY, JSON.stringify(config), 'EX', CACHE_TTL_SECONDS);
    return config;
  } catch (error) {
    console.error('خطأ في جلب مواعيد العمل الرسمية:', error);
    return {
      openingTime: '06:00',
      closingTime: '23:00',
      enforceOperatingHours: true,
      allowEarlyShiftClose: false,
      overridePin: '9999',
    };
  }
}

/**
 * مسح كاش مواعيد العمل فور قيام الأدمن بتحديثها
 */
export async function clearOperatingHoursCache(): Promise<void> {
  try {
    await redis.del(CACHE_KEY);
  } catch (error) {
    console.warn('فشل في مسح كاش مواعيد العمل:', error);
  }
}

/**
 * التحقق من كود الاستثناء الطارئ الممنوح من المالك (Manager Override PIN Verification)
 */
export async function validateManagerOverridePin(inputPin: string): Promise<boolean> {
  if (!inputPin || typeof inputPin !== 'string') return false;
  const config = await getGymOperatingHours();
  return inputPin.trim() === config.overridePin;
}

/**
 * فحص ما إذا كان الوقت الحالي يقع ضمن مواعيد عمل الجيم الرسمية
 */
export async function isWithinOperatingHours(date: Date = new Date()): Promise<{
  isOpen: boolean;
  openingTime: string;
  closingTime: string;
}> {
  const config = await getGymOperatingHours();
  if (!config.enforceOperatingHours) {
    return { isOpen: true, openingTime: config.openingTime, closingTime: config.closingTime };
  }

  const currentMinutes = date.getHours() * 60 + date.getMinutes();

  const [openH, openM] = config.openingTime.split(':').map(Number);
  const [closeH, closeM] = config.closingTime.split(':').map(Number);

  const openMinutes = openH * 60 + (openM || 0);
  const closeMinutes = closeH * 60 + (closeM || 0);

  let isOpen = false;
  if (closeMinutes > openMinutes) {
    isOpen = currentMinutes >= openMinutes && currentMinutes <= closeMinutes;
  } else {
    isOpen = currentMinutes >= openMinutes || currentMinutes <= closeMinutes;
  }

  return { isOpen, openingTime: config.openingTime, closingTime: config.closingTime };
}

/**
 * حماية عدم إغلاق الوردية مبكراً مع دعم كود التجاوز الطارئ (Manager Override PIN Support)
 */
export async function checkEarlyShiftCloseAllowed(
  userRole: string,
  overridePin?: string
): Promise<{
  allowed: boolean;
  isOverrideUsed?: boolean;
  reason?: string;
  closingTime?: string;
}> {
  // 1. مالك الجيم والـ SUPER_ADMIN مسموح له بإغلاق الوردية في أي وقت
  if (userRole === 'SUPER_ADMIN' || userRole === 'ADMIN') {
    return { allowed: true };
  }

  const config = await getGymOperatingHours();
  if (!config.enforceOperatingHours || config.allowEarlyShiftClose) {
    return { allowed: true };
  }

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const [closeH, closeM] = config.closingTime.split(':').map(Number);
  const closeMinutes = closeH * 60 + (closeM || 0);

  // 2. إذا حاول الكاشير تقفيل الوردية قبل الموعد الرسمي للإغلاق
  if (currentMinutes < closeMinutes) {
    // فحص كود التجاوز الطارئ (Manager Override PIN)
    if (overridePin && (await validateManagerOverridePin(overridePin))) {
      return { allowed: true, isOverrideUsed: true };
    }

    return {
      allowed: false,
      reason: `عفواً! غير مسموح بإغلاق الوردية قبل موعد إغلاق الجيم الرسمي (${config.closingTime}). يلزم إدخال كود التجاوز الطارئ (Manager PIN) الممنوح من مالك الجيم.`,
      closingTime: config.closingTime,
    };
  }

  return { allowed: true };
}
