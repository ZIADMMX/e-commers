import { z } from 'zod';
import { stripControlCharacters, sanitizeString } from './sanitizer';

const passwordRegex =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;

// Helper for sanitized and safe string inputs
const sanitizedString = (minLen: number = 0, errMsg?: string) =>
  z
    .string()
    .transform((val) => sanitizeString(stripControlCharacters(val.trim())))
    .refine((val) => val.length >= minLen, { message: errMsg });

export const registerSchema = z.object({
  name: sanitizedString(2, 'الاسم يجب أن يكون حرفين على الأقل'),
  email: z
    .string()
    .trim()
    .email('البريد الإلكتروني غير صحيح')
    .transform((val) => val.toLowerCase()),
  password: z
    .string()
    .transform((val) => stripControlCharacters(val))
    .refine((val) => val.length >= 8, { message: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' })
    .refine((val) => passwordRegex.test(val), {
      message: 'كلمة المرور يجب أن تحتوي على حرف كبير، حرف صغير، رقم، ورمز خاص (!@#$%^&*)',
    }),
  phone: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'RECEPTIONIST', 'CASHIER', 'TRAINER']).optional(),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('البريد الإلكتروني غير صحيح')
    .transform((val) => val.toLowerCase()),
  password: z.string().transform((val) => stripControlCharacters(val)),
  totpCode: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional(),
});

export const createMemberSchema = z.object({
  name: sanitizedString(2, 'اسم العضو مطلوب'),
  phone: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('بريد إلكتروني غير صحيح')
    .or(z.literal(''))
    .optional()
    .nullable(),
  gender: z.enum(['MALE', 'FEMALE']).optional().nullable(),
  dateOfBirth: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
  qrCode: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
});

export const createSubscriptionSchema = z.object({
  name: sanitizedString(2, 'اسم الخطة مطلوب'),
  durationDays: z.number().int().positive('عدد الأيام يجب أن يكون رقماً موجباً'),
  price: z.number().positive('السعر يجب أن يكون رقماً موجباً'),
  description: z
    .string()
    .transform((val) => sanitizeString(val))
    .optional()
    .nullable(),
});

export const updateSubscriptionSchema = z.object({
  name: sanitizedString(2, 'اسم الخطة غير صالح').optional(),
  durationDays: z.number().int().positive('عدد الأيام يجب أن يكون رقماً موجباً').optional(),
  price: z.number().positive('السعر يجب أن يكون رقماً موجباً').optional(),
  description: z
    .string()
    .transform((val) => sanitizeString(val))
    .optional()
    .nullable(),
  isActive: z.boolean().optional(),
});

export const checkInSchema = z
  .object({
    memberId: z
      .string()
      .transform((val) => stripControlCharacters(val.trim()))
      .optional(),
    qrCode: z
      .string()
      .transform((val) => stripControlCharacters(val.trim()))
      .optional(),
    notes: z
      .string()
      .transform((val) => sanitizeString(val))
      .optional()
      .nullable(),
  })
  .refine((data) => data.memberId || data.qrCode, {
    message: 'يجب توفير إما رقم العضو (memberId) أو رمز الـ QR لتسجيل الحضور',
    path: ['memberId'],
  });

export const setup2FASchema = z.object({
  token: z.string().transform((val) => stripControlCharacters(val.trim())),
});

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .email('البريد الإلكتروني غير صحيح')
    .transform((val) => val.toLowerCase()),
});

export const resetPasswordSchema = z.object({
  token: z.string().transform((val) => stripControlCharacters(val.trim())),
  newPassword: z
    .string()
    .transform((val) => stripControlCharacters(val))
    .refine((val) => val.length >= 8, { message: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' })
    .refine((val) => passwordRegex.test(val), {
      message: 'كلمة المرور يجب أن تحتوي على حرف كبير، حرف صغير، رقم، ورمز خاص (!@#$%^&*)',
    }),
});

export const topUpWalletSchema = z.object({
  memberId: z.string().transform((val) => stripControlCharacters(val.trim())),
  amount: z.number().positive('مبلغ الشحن يجب أن يكون رقماً موجباً'),
  description: z
    .string()
    .transform((val) => sanitizeString(val))
    .optional()
    .nullable(),
});

export const payWithWalletSchema = z.object({
  memberId: z.string().transform((val) => stripControlCharacters(val.trim())),
  amount: z.number().positive('مبلغ الدفع يجب أن يكون رقماً موجباً'),
  type: z.enum(['PURCHASE', 'SUBSCRIPTION_PAYMENT']),
  description: z
    .string()
    .transform((val) => sanitizeString(val))
    .optional()
    .nullable(),
});

export const subscribeMemberSchema = z.object({
  memberId: z.string().transform((val) => stripControlCharacters(val.trim())),
  subscriptionId: z.string().transform((val) => stripControlCharacters(val.trim())),
  paymentMethod: z.enum(['CASH', 'CARD', 'WALLET']),
  notes: z
    .string()
    .transform((val) => sanitizeString(val))
    .optional()
    .nullable(),
});

export const createSaleSchema = z.object({
  memberId: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
  paymentMethod: z.enum(['CASH', 'CARD', 'WALLET']),
  items: z
    .array(
      z.object({
        productId: z.string().transform((val) => stripControlCharacters(val.trim())),
        quantity: z.number().int().positive('الكمية يجب أن تكون أكبر من 0'),
      })
    )
    .min(1, 'يجب إضافة منتج واحد على الأقل للمبيعات'),
});

export const createCategorySchema = z.object({
  name: sanitizedString(2, 'اسم قسم المنتجات مطلوب').transform((val) => sanitizeString(val)),
});

export const createProductSchema = z.object({
  categoryId: z.string().transform((val) => stripControlCharacters(val.trim())),
  name: sanitizedString(2, 'اسم المنتج مطلوب').transform((val) => sanitizeString(val)),
  price: z.number().positive('سعر المنتج يجب أن يكون رقماً موجباً'),
  stock: z.number().int().min(0, 'الكمية في المخزن لا يمكن أن تكون بالسالب').default(0),
  barcode: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
  isAvailable: z.boolean().optional().default(true),
});

export const updateProductSchema = z.object({
  categoryId: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional(),
  name: sanitizedString(2, 'اسم المنتج غير صالح')
    .transform((val) => sanitizeString(val))
    .optional(),
  price: z.number().positive('سعر المنتج يجب أن يكون رقماً موجباً').optional(),
  stock: z.number().int().min(0, 'الكمية في المخزن لا يمكن أن تكون بالسالب').optional(),
  barcode: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
  isAvailable: z.boolean().optional(),
});

export const createGymClassSchema = z.object({
  title: sanitizedString(2, 'عنوان التمريينة / الحصة مطلوب').transform((val) =>
    sanitizeString(val)
  ),
  trainerId: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
  capacity: z.number().int().positive('السعة الاستيعابية يجب أن تكون رقماً موجباً').default(20),
  startTime: z.string().refine((val) => !isNaN(Date.parse(val)), 'تاريخ ووقت البداية غير صالح'),
  endTime: z.string().refine((val) => !isNaN(Date.parse(val)), 'تاريخ ووقت النهاية غير صالح'),
  location: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
});

export const updateGymClassSchema = z.object({
  title: sanitizedString(2, 'عنوان التمرينة غير صالح')
    .transform((val) => sanitizeString(val))
    .optional(),
  trainerId: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
  capacity: z.number().int().positive('السعة الاستيعابية يجب أن تكون رقماً موجباً').optional(),
  startTime: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), 'تاريخ البداية غير صالح')
    .optional(),
  endTime: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), 'تاريخ النهاية غير صالح')
    .optional(),
  location: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()))
    .optional()
    .nullable(),
});

export const bookClassSchema = z.object({
  memberId: z.string().transform((val) => stripControlCharacters(val.trim())),
});

export const freezeSubscriptionSchema = z.object({
  memberSubscriptionId: z.string().transform((val) => stripControlCharacters(val.trim())),
  daysCount: z.number().int().positive('عدد أيام التجميد يجب أن يكون رقماً موجباً'),
  reason: z
    .string()
    .transform((val) => sanitizeString(val))
    .optional()
    .nullable(),
  startDate: z.string().optional(),
});

export const unfreezeSubscriptionSchema = z.object({
  freezeId: z.string().transform((val) => stripControlCharacters(val.trim())),
});

export const createCouponSchema = z.object({
  code: z
    .string()
    .transform((val) => stripControlCharacters(val.trim()).toUpperCase())
    .refine((val) => val.length >= 3, 'رمز الكوبون يجب أن يكون 3 أحرف على الأقل'),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']).default('PERCENTAGE'),
  discountValue: z.number().positive('قيمة الخصم يجب أن تكون رقماً موجباً'),
  maxUses: z
    .number()
    .int()
    .positive('عدد مرات الاستخدام الأقصى يجب أن يكون رقماً موجباً')
    .default(100),
  minOrderAmount: z.number().positive().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

export const applyCouponSchema = z.object({
  code: z.string().transform((val) => stripControlCharacters(val.trim()).toUpperCase()),
  amount: z.number().positive('المبلغ يجب أن يكون رقماً موجباً'),
});
