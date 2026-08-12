/**
 * مكتبة الحماية من ثغرات الحقن وتطهير المدخلات (Anti-Injection & Sanitization)
 *
 * توفر دوال حماية عميقة لمنع:
 * - حقن استعلامات SQL (تشفير رموز % و _ وحذف النول بايت \0)
 * - حقن الأوامر وأحرف التحكم (حذف الأحرف غير القابلة للطباعة)
 * - ثغرات XSS وحقن اكواد HTML
 */

/**
 * دالة حذف أحرف التحكم والرموز الخبيثة (\0) التي تعطل مفسرات الأوامر
 */
export function stripControlCharacters(input: string): string {
  if (typeof input !== 'string') return input;
  // حذف النول بايت وأحرف التحكم غير القابلة للطباعة باستثناء السطر الجديد والتبويب
  return input.replace(/[\0\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

/**
 * دالة ترميز رموز HTML الخاصة للحماية من ثغرات XSS وحقن السكريبتات
 */
export function sanitizeHtml(input: string): string {
  if (typeof input !== 'string') return input;
  return stripControlCharacters(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * دالة تطهير النصوص: إزالة الفراغات الفائضة، حذف رموز التحكم، وترميز نصوص HTML
 */
export function sanitizeString(input: string): string {
  if (typeof input !== 'string') return input;
  return sanitizeHtml(input.trim());
}

/**
 * دالة إلغاء تفعيل الرموز الخاصة في استعلامات البحث (LIKE Wildcards: % و _) لمنع هجمات التعطيل والبحث العشوائي
 */
export function escapeSqlLike(input: string): string {
  if (typeof input !== 'string') return input;
  const clean = stripControlCharacters(input);
  return clean.replace(/[%_\\]/g, '\\$&');
}
