/**
 * محرك الرادار الخفي لمراقبة وتتبع الأخطاء البرمجية (Error Observability & Sentry Integration Helper) 📡
 * يقوم بالتقاط أي استثناء غير معالج (Unhandled Exception) وتسجيل السياق الكامل لحل الأخطاء فوراً
 */

export interface ErrorLogContext {
  userId?: string;
  userRole?: string;
  route?: string;
  action?: string;
  metadata?: Record<string, any>;
}

export function logError(error: unknown, context: ErrorLogContext = {}): void {
  const errorObj = error instanceof Error ? error : new Error(String(error));

  const errorReport = {
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    name: errorObj.name,
    message: errorObj.message,
    stack: errorObj.stack,
    context: {
      userId: context.userId || 'anonymous',
      userRole: context.userRole || 'none',
      route: context.route || 'unknown',
      action: context.action || 'system',
      ...context.metadata,
    },
  };

  // 1. التدوين في السجل المحلي المنظم (Structured JSON Log)
  console.error('📡 [SIGNAL ERROR OBSERVABILITY]:', JSON.stringify(errorReport, null, 2));

  // 2. إذا كان مفتاح Sentry_DSN متوفراً في البيئة، يتم إرسال التقرير تلقائياً لـ Sentry Dashboard
  if (process.env.SENTRY_DSN) {
    try {
      // إرسال هادئ بدون تعطيل التطبيق الأساسي
      fetch(process.env.SENTRY_DSN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(errorReport),
      }).catch(() => {});
    } catch {
      // التجاهل الآمن في حال التعثر الشبكي
    }
  }
}
