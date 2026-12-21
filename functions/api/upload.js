import { requireAuth } from "./auth.js";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function hasValidSignature(bytes, kind, type) {
  if (kind === "pdf") {
    return type === "application/pdf" &&
      bytes.length >= 5 &&
      bytes[0] === 0x25 && bytes[1] === 0x50 &&
      bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
  }

  if (type === "image/jpeg") {
    return bytes.length >= 3 &&
      bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (type === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 &&
      bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a &&
      bytes[6] === 0x1a && bytes[7] === 0x0a;
  }

  if (type === "image/webp") {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }

  return false;
}

export async function onRequestPost({ request, env }) {
  let uploadedKey = null;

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

    if (!env.DB || !env.BOOKS) {
      return Response.json(
        { success: false, message: "قاعدة البيانات أو مساحة التخزين غير متاحة" },
        { status: 503 }
      );
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > MAX_FILE_SIZE + 65536) {
      return Response.json(
        { success: false, message: "الحد الأقصى لحجم الملف 5 ميجابايت" },
        { status: 413 }
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    const bookId = form.get("book_id");
    const kind = form.get("kind");

    if (!(file instanceof File) || typeof bookId !== "string" ||
        !bookId.trim() || !["pdf", "cover"].includes(kind)) {
      return Response.json(
        { success: false, message: "بيانات الملف غير مكتملة" },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return Response.json(
        { success: false, message: "الحد الأقصى لحجم الملف 5 ميجابايت" },
        { status: 413 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasValidSignature(bytes, kind, file.type)) {
      return Response.json(
        { success: false, message: "محتوى الملف لا يطابق نوع الملف المسموح" },
        { status: 415 }
      );
    }

    const book = await env.DB.prepare(
      "SELECT id,pdf_key,cover_key FROM books WHERE id = ?"
    ).bind(bookId.trim()).first();

    if (!book) {
      return Response.json(
        { success: false, message: "الكتاب غير موجود" },
        { status: 404 }
      );
    }

    const key = `books/${book.id}/${kind}/${crypto.randomUUID()}`;
    uploadedKey = key;

    await env.BOOKS.put(key, bytes, {
      metadata: {
        contentType: file.type,
        fileName: file.name.slice(0, 180)
      }
    });

    const column = kind === "pdf" ? "pdf_key" : "cover_key";
    const oldKey = kind === "pdf" ? book.pdf_key : book.cover_key;

    await env.DB.prepare(
      `UPDATE books SET ${column} = ? WHERE id = ?`
    ).bind(key, book.id).run();

    uploadedKey = null;

    if (oldKey && oldKey !== key) {
      try {
        await env.BOOKS.delete(oldKey);
      } catch (cleanupError) {
        console.error("OLD_BOOK_FILE_CLEANUP_FAILED", { bookId: book.id, kind });
      }
    }

    return Response.json({
      success: true,
      message: "تم التحقق من الملف ورفعه وحفظه بنجاح"
    });

  } catch (error) {
    if (uploadedKey && env.BOOKS) {
      try {
        await env.BOOKS.delete(uploadedKey);
      } catch (cleanupError) {
        console.error("UPLOAD_ROLLBACK_FAILED");
      }
    }

    console.error("BOOK_UPLOAD_ERROR", error);
    return Response.json(
      { success: false, message: "تعذر رفع الملف. تحقق من اتصالك ثم أعد المحاولة." },
      { status: 500 }
    );
  }
}
