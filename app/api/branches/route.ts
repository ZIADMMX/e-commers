import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { sanitizeString, stripControlCharacters } from '@/lib/sanitizer';
import { isProTierEnabled } from '@/lib/feature-guard';

/**
 * محرك إدارة الفروع المتعددة والتنقل الموحد (Multi-Branch Management API)
 * ميزة محصنة ومتاحة فقط عند تفعيل باقة الـ Pro بواسطة السوبر أدمن
 */
export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const isPro = await isProTierEnabled();
    if (!isPro) {
      return NextResponse.json(
        {
          error:
            'عفواً! ميزة الفروع المتعددة حصرية لباقة الـ Pro. يلزم تفعيل الباقة بواسطة السوبر أدمن أولاً.',
          proRequired: true,
        },
        { status: 403 }
      );
    }

    const branches = await prisma.branch.findMany({
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json({ branches });
  } catch (error) {
    console.error('Fetch Branches Error:', error);
    return NextResponse.json({ error: 'فشل في جلب قائمة الفروع' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لك بإنشاء فروع جديدة' }, { status: 403 });
    }

    const isPro = await isProTierEnabled();
    if (!isPro) {
      return NextResponse.json(
        {
          error:
            'عفواً! إنشاء فروع متعددة حصرية لباقة الـ Pro. يلزم تفعيل الباقة بواسطة السوبر أدمن أولاً.',
          proRequired: true,
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const rawName = body.name || '';
    const rawCode = body.code || '';
    const rawAddress = body.address || '';
    const rawPhone = body.phone || '';

    const name = sanitizeString(rawName.trim());
    const code = stripControlCharacters(rawCode.trim()).toUpperCase();
    const address = sanitizeString(rawAddress.trim());
    const phone = stripControlCharacters(rawPhone.trim());

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'اسم الفرع يجب أن يكون حرفين على الأقل' }, { status: 400 });
    }

    if (!code || code.length < 2) {
      return NextResponse.json(
        { error: 'كود الفرع يجب أن يكون حرفين على الأقل (مثال: CAIRO_MAIN)' },
        { status: 400 }
      );
    }

    const existingCode = await prisma.branch.findUnique({ where: { code } });
    if (existingCode) {
      return NextResponse.json(
        { error: `كود الفرع (${code}) مكرر وموجود بالفعل` },
        { status: 400 }
      );
    }

    const newBranch = await prisma.branch.create({
      data: {
        name,
        code,
        address: address || null,
        phone: phone || null,
        isActive: true,
      },
    });

    return NextResponse.json(
      { message: `تم إنشاء الفرع الجديد (${name}) بنجاح`, branch: newBranch },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create Branch Error:', error);
    return NextResponse.json({ error: 'فشل في إنشاء الفرع الجديد' }, { status: 500 });
  }
}
