import { prisma } from './prisma';
import { redis } from './redis';

const CACHE_KEY = 'saas:license:pro_enabled';
const CACHE_TTL_SECONDS = 60;

/**
 * فحص ما إذا كانت باقة البرو (Pro Tier Features) مفعّلة بواسطة السوبر أدمن (Super Admin)
 * يعتمد على ذاكرة Redis التخزينية الفائقة لمنع التأثير على سرعة الاستجابة
 */
export async function isProTierEnabled(): Promise<boolean> {
  try {
    // 1. القراءة من كاش Redis
    const cachedStatus = await redis.get(CACHE_KEY);
    if (cachedStatus !== null) {
      return cachedStatus === 'true';
    }

    // 2. القراءة من قاعدة البيانات إذا لم تكن مخزنة كاش
    let license = await prisma.tenantLicense.findUnique({
      where: { id: 'system_license' },
    });

    if (!license) {
      // إنشاء السجل الأولي الافتراضي بالباقة العادية (BASIC)
      license = await prisma.tenantLicense.create({
        data: {
          id: 'system_license',
          plan: 'BASIC',
          proFeaturesEnabled: false,
        },
      });
    }

    const isEnabled = license.proFeaturesEnabled && license.plan !== 'BASIC';

    // 3. تخزين النتيجة في Redis
    await redis.set(CACHE_KEY, isEnabled ? 'true' : 'false', 'EX', CACHE_TTL_SECONDS);

    return isEnabled;
  } catch (error) {
    console.error('خطأ في فحص صلاحية باقة الـ Pro:', error);
    // التدهور الآمن (Graceful Degradation): إغلاق ميزات البرو في حال حدوث خطأ طارئ
    return false;
  }
}

/**
 * تحديث كاش ترخيص الباقة عند تغيير السوبر أدمن لتفعيل أو إلغاء باقة البرو
 */
export async function clearProLicenseCache(): Promise<void> {
  try {
    await redis.del(CACHE_KEY);
  } catch (error) {
    console.warn('فشل في مسح كاش الترخيص:', error);
  }
}
