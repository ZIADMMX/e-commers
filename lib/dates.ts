import { addDays, differenceInDays, isBefore, format } from 'date-fns';
import { ar } from 'date-fns/locale';

/**
 * حساب تاريخ نهاية الاشتراك بدقة حتى نهاية اليوم المحلي (23:59:59) لمنع تعليق الاشتراكات في منتصف اليوم
 */
export function calculateSubscriptionEndDate(
  startDate: Date | string = new Date(),
  durationDays: number
): Date {
  const start = typeof startDate === 'string' ? new Date(startDate) : startDate;
  const targetEnd = addDays(start, durationDays);
  targetEnd.setHours(23, 59, 59, 999); // ضبط التاريخ لليوم النهائي الساعة 23:59:59 بتوقيت الجيم المحلي
  return targetEnd;
}

/**
 * حساب الأيام المتبقية لاشتراك نشط
 */
export function getRemainingSubscriptionDays(endDate: Date | string): number {
  const end = typeof endDate === 'string' ? new Date(endDate) : endDate;
  const now = new Date();
  const remaining = differenceInDays(end, now);
  return remaining > 0 ? remaining : 0;
}

/**
 * الفحص عما إذا كان الاشتراك قد انتهت صلاحيته
 */
export function isSubscriptionExpired(endDate: Date | string): boolean {
  const end = typeof endDate === 'string' ? new Date(endDate) : endDate;
  return isBefore(end, new Date());
}

/**
 * تنسيق التاريخ للعرض بالعربية في واجهات الجيم (مثال: "10 أغسطس 2026")
 */
export function formatGymDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return format(d, 'd MMMM yyyy', { locale: ar });
}

/**
 * تنسيق الوقت للعرض بالعربية في واجهات الجيم (مثال: "03:45 م")
 */
export function formatGymTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return format(d, 'hh:mm a', { locale: ar });
}

/**
 * تحويل مدة الدقائق إلى نص عربي سهل القراءة (مثال: "1 ساعة و 30 دقيقة")
 */
export function formatGymDuration(durationMinutes: number): string {
  if (durationMinutes <= 0) return 'أقل من دقيقة';

  const hours = Math.floor(durationMinutes / 60);
  const mins = durationMinutes % 60;

  if (hours > 0 && mins > 0) {
    return `${hours} ساعة و ${mins} دقيقة`;
  } else if (hours > 0) {
    return `${hours} ساعة`;
  } else {
    return `${mins} دقيقة`;
  }
}
