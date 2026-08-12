import { prisma } from './prisma';

export type AuditActionType =
  'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT' | 'REFUND' | 'PRICE_CHANGE';

export interface CreateAuditLogParams {
  userId?: string;
  userName?: string;
  userRole?: string;
  action: AuditActionType;
  entity: string;
  entityId?: string;
  details?: string;
  ipAddress?: string;
}

/**
 * تسجيل حركة أمنية في سجل التدقيق الأمني للشركات (Enterprise Audit Logging Helper)
 * يضمن تتبع جميع العمليات الحساسة (إنشاء، تعديل، حذف، تغيير أسعار، استرداد أموال) بمرونة عالية
 */
export async function createAuditLog(params: CreateAuditLogParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId || null,
        userName: params.userName || null,
        userRole: params.userRole || null,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId || null,
        details: params.details || null,
        ipAddress: params.ipAddress || null,
      },
    });
  } catch (error) {
    // عدم تجميع خطأ الحظر الأمني حتى لا يعطل عملية المعاملة الأساسية
    console.error('❌ [AuditLog Error]: Failed to persist audit log entry:', error);
  }
}
