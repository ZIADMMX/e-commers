import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { sanitizeString, stripControlCharacters } from '@/lib/sanitizer';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // الحد الأقصى لحجم الملف: 5 ميجابايت لمنع هجمات Denial of Service (DoS)

/**
 * تطهير القيمة ضد ثغرات حشو الصيغ الخبيثة في ملفات Excel و CSV (CSV Formula Injection / DDE Attack Guard)
 * يمنع تنفيذ الماكرو والأوامر عند فتح الملف على أجهزة المدراء (يمنع البدء بـ = + - @)
 */
function sanitizeCsvCell(value: string): string {
  if (!value) return '';
  let cleaned = stripControlCharacters(value.trim());

  // تحييد الصيغ الخبيثة في Excel إذا بدأت بـ =, +, -, @, tab, carriage return
  if (/^[=\+\-@\t\r]/.test(cleaned)) {
    cleaned = `'${cleaned}`; // إضافة اقتباس أحادي لتحييد تنفيذ الماكرو في Excel
  }

  return sanitizeString(cleaned);
}

/**
 * محرك استيراد بيانات الأعضاء الآمن من ملفات CSV (Secure Member Data Import Engine)
 */
export async function POST(req: Request) {
  try {
    // 1. فحص الصلاحيات الأمني: يتاح للمدراء فقط (ADMIN & SUPER_ADMIN)
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لك باستيراد بيانات الأعضاء' }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'يرجى اختيار ملف CSV لاستيراد البيانات' }, { status: 400 });
    }

    // 2. الفحص الأمني للملف: الحجم والامتداد (Prevent Malicious Files)
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'حجم الملف يتجاوز الحد المسموح به (5 ميجابايت كحد أقصى)' },
        { status: 400 }
      );
    }

    const filename = file.name.toLowerCase();
    if (!filename.endsWith('.csv') && !filename.endsWith('.txt')) {
      return NextResponse.json(
        { error: 'امتداد الملف غير مدعوم! يرجى رفع ملفات بصيغة (.csv) فقط' },
        { status: 400 }
      );
    }

    // 3. قراءة محتوى الملف الآمن
    const textContent = await file.text();
    const lines = textContent.split(/\r?\n/).filter((line) => line.trim().length > 0);

    if (lines.length <= 1) {
      return NextResponse.json(
        { error: 'ملف CSV فارغ أو لا يحتوي على صفوف بيانات' },
        { status: 400 }
      );
    }

    // 4. قراءة الترويسة والصفوف
    const rows = lines.slice(1); // إغفال صف الترويسة Header

    let importedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    // استعلام أرقام الهواتف الموجودة مسبقاً لمنع التكرار
    const existingMembers = await prisma.member.findMany({ select: { phone: true, email: true } });
    const existingPhones = new Set(existingMembers.map((m) => m.phone).filter(Boolean));
    const existingEmails = new Set(existingMembers.map((m) => m.email).filter(Boolean));

    const newMembersToCreate: { name: string; phone?: string; email?: string; status: 'ACTIVE' }[] =
      [];

    for (let index = 0; index < rows.length; index++) {
      const line = rows[index];
      // تفكيك القيم بفصلة (,) مع تنظيف علامات الاقتباس
      const columns = line.split(',').map((col) => col.replace(/^"(.*)"$/, '$1'));

      const rawName = columns[0] || '';
      const rawPhone = columns[1] || '';
      const rawEmail = columns[2] || '';

      const name = sanitizeCsvCell(rawName);
      const phone = sanitizeCsvCell(rawPhone);
      const email = sanitizeCsvCell(rawEmail);

      // فحص صحة اسم العضو
      if (!name || name.length < 2) {
        skippedCount++;
        errors.push(`الصف ${index + 2}: تم التجاهل لعدم وجود اسم عضو صالح`);
        continue;
      }

      // فحص عدم تكرار الهاتف
      if (phone && existingPhones.has(phone)) {
        skippedCount++;
        errors.push(`الصف ${index + 2}: رقم الهاتف (${phone}) مكرر وموجود بالفعل`);
        continue;
      }

      // فحص عدم تكرار الإيميل
      if (email && existingEmails.has(email)) {
        skippedCount++;
        errors.push(`الصف ${index + 2}: البريد الإلكتروني (${email}) مكرر وموجود بالفعل`);
        continue;
      }

      if (phone) existingPhones.add(phone);
      if (email) existingEmails.add(email);

      newMembersToCreate.push({
        name,
        phone: phone || undefined,
        email: email || undefined,
        status: 'ACTIVE',
      });
    }

    // 5. إدخال البيانات المجمعة بحماية ومرونة (Batch Creation)
    if (newMembersToCreate.length > 0) {
      await prisma.member.createMany({
        data: newMembersToCreate,
        skipDuplicates: true,
      });
      importedCount = newMembersToCreate.length;
    }

    return NextResponse.json({
      message: `تمت عملية الاستيراد بنجاح! تم إضافة ${importedCount} عضو جديد`,
      summary: {
        totalRows: rows.length,
        importedCount,
        skippedCount,
      },
      errors: errors.slice(0, 20), // عرض أول 20 ملاحظة فقط
    });
  } catch (error) {
    console.error('خطأ في استيراد البيانات:', error);
    return NextResponse.json({ error: 'فشل في معالجة واستيراد ملف البيانات' }, { status: 500 });
  }
}
