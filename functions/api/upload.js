
import { requireAuth } from "./auth.js";

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireAuth(request, env);

    if (!user) {
      return Response.json(
        { success: false, message: "غير مصرح بالدخول" },
        { status: 401 }
      );
    }

    if (!["owner", "editor"].includes(user.role)) {
      return Response.json(
        { success: false, message: "صلاحية رفع الملفات غير متاحة لهذا الحساب" },
        { status: 403 }
      );
    }

    if (!env.BOOKS) {
      return Response.json(
        { success: false, message: "مساحة التخزين غير مربوطة" },
        { status: 500 }
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    const bookId = form.get("book_id");
    const kind = form.get("kind");

    if (!(file instanceof File) || !bookId || !["pdf", "cover"].includes(kind)) {
      return Response.json(
        { success: false, message: "بيانات الملف غير مكتملة" },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      return Response.json(
        { success: false, message: "الحد الأقصى 5 ميجابايت" },
        { status: 400 }
      );
    }

    const valid = kind === "pdf"
      ? file.type === "application/pdf"
      : ["image/jpeg", "image/png", "image/webp"].includes(file.type);

    if (!valid) {
      return Response.json(
        { success: false, message: "نوع الملف غير مسموح" },
        { status: 400 }
      );
    }

    const book = await env.DB.prepare(
      "SELECT id FROM books WHERE id = ?"
    ).bind(bookId).first();

    if (!book) {
      return Response.json(
        { success: false, message: "الكتاب غير موجود" },
        { status: 404 }
      );
    }

    const key = `books/${bookId}/${kind}/${crypto.randomUUID()}`;

    await env.BOOKS.put(key, await file.arrayBuffer(), {
      metadata: {
        contentType: file.type,
        fileName: file.name
      }
    });

    const column = kind === "pdf" ? "pdf_key" : "cover_key";

    await env.DB.prepare(
      `UPDATE books SET ${column} = ? WHERE id = ?`
    ).bind(key, bookId).run();

    return Response.json({
      success: true,
      message: "تم رفع الملف وحفظه بنجاح"
    });

  } catch (error) {
    return Response.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}
