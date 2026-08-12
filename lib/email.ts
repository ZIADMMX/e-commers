import nodemailer from 'nodemailer';

/**
 * إعداد ناقل البريد الإلكتروني (Transporter) بناءً على متغيرات البيئة (SMTP / Gmail)
 */
function createTransporter() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 465,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS.replace(/\s+/g, ''),
      },
    });
  }

  // وضع المحاكاة والتطوير: طباعة البريد في الشاشات إذا لم تتوافر بيانات الـ SMTP
  return null;
}

const FROM_EMAIL = process.env.EMAIL_FROM || '"Signal Gym SaaS Security" <no-reply@signalgym.com>';

/**
 * إرسال بريد إعادة تعيين كلمة المرور بقالب HTML متجاوب
 */
export async function sendPasswordResetEmail(
  toEmail: string,
  resetToken: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const resetLink = `${appUrl}/reset-password?token=${resetToken}`;

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>إعادة تعيين كلمة المرور - Signal Gym SaaS</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a; color: #f8fafc; margin: 0; padding: 0; direction: rtl; }
        .container { max-width: 600px; margin: 40px auto; background-color: #1e293b; border-radius: 12px; border: 1px solid #334155; padding: 32px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
        .header { text-align: center; padding-bottom: 24px; border-bottom: 1px solid #334155; }
        .logo { font-size: 24px; font-weight: bold; color: #38bdf8; text-decoration: none; }
        .content { padding: 24px 0; text-align: right; }
        .btn { display: inline-block; background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%); color: #ffffff !important; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: bold; font-size: 16px; margin: 20px 0; text-align: center; }
        .warning { background-color: #451a03; border-right: 4px solid #f97316; padding: 12px 16px; border-radius: 6px; margin-top: 20px; font-size: 14px; color: #fdba74; }
        .footer { text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #334155; padding-top: 20px; margin-top: 24px; }
        .token-box { background-color: #0f172a; padding: 12px; border-radius: 6px; font-family: monospace; font-size: 14px; word-break: break-all; color: #38bdf8; margin: 10px 0; text-align: left; dir: ltr; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <a href="${appUrl}" class="logo">⚡ Signal Gym SaaS</a>
        </div>
        <div class="content">
          <h2>طلب إعادة تعيين كلمة المرور 🔐</h2>
          <p>أهلاً بك، لقد تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابك المرتبط بالبريد الإلكتروني (<strong>${toEmail}</strong>).</p>
          <p>يرجى الضغط على الزر أدناه لإتمام عملية الضبط واختيار كلمة مرور جديدة:</p>
          
          <div style="text-align: center;">
            <a href="${resetLink}" class="btn" target="_blank">إعادة تعيين كلمة المرور الآن</a>
          </div>

          <p>أو يمكنك نسخ الرابط التالي وضعه في متصفحك:</p>
          <div class="token-box">${resetLink}</div>

          <div class="warning">
            ⚠️ <strong>ملاحظة أمنية:</strong> هذا الرابط صالحة لمدة <strong>15 دقيقة فقط</strong>. إذا لم تطلب إعادة تعيين كلمة المرور بنفسك، يرجى تجاهل هذه الرسالة ولن يتم تغيير أي شيء في حسابك.
          </div>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} Signal Gym SaaS - جميع الحقوق محفوظة.
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const transporter = createTransporter();

    if (transporter) {
      await transporter.sendMail({
        from: FROM_EMAIL,
        to: toEmail,
        subject: '🔐 طلب إعادة تعيين كلمة المرور - Signal Gym SaaS',
        html: htmlContent,
      });
      console.log(`[نجاح البريد] تم إرسال رسالة تعيين كلمة المرور إلى ${toEmail}`);
      return true;
    } else {
      // وضع محاكاة الطباعة في الطرفية لبيئة التطوير
      console.log('====================================================');
      console.log(`[وضع محاكاة البريد الإلكتروني] رابط التعين لـ ${toEmail}:`);
      console.log(`الرابط: ${resetLink}`);
      console.log('====================================================');
      return true;
    }
  } catch (error) {
    console.error('[خطأ البريد] فشل في إرسال بريد إعادة التعيين:', error);
    return false;
  }
}
