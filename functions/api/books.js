
import { requireAuth } from "./auth.js";

export async function onRequestGet({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, message: "غير مصرح" }, { status: 401 });

  const result = await env.DB.prepare(
    user.role === "assistant"
      ? "SELECT id,title,author,description,pdf_access,status,pdf_key,cover_key,created_at FROM books WHERE status = 'published' ORDER BY created_at DESC"
      : "SELECT id,title,author,description,pdf_access,status,pdf_key,cover_key,created_at FROM books ORDER BY created_at DESC"
  ).all();

  return Response.json({ success: true, books: result.results });
}

export async function onRequestPost({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, message: "غير مصرح" }, { status: 401 });
  if (!["owner", "editor"].includes(user.role)) {
    return Response.json({ success: false, message: "صلاحية الإضافة والتعديل غير متاحة لهذا الحساب" }, { status: 403 });
  }


  try {
    const d = await request.json();

    if (!d.title?.trim()) {
      return Response.json({ success: false, message: "عنوان الكتاب مطلوب" }, { status: 400 });
    }

    const id = crypto.randomUUID();
    const access = ["private", "read", "download"].includes(d.pdf_access) ? d.pdf_access : "private";
    const status = ["draft", "published"].includes(d.status) ? d.status : "draft";

    await env.DB.prepare(
      "INSERT INTO books (id,title,author,description,pdf_access,status,created_by) VALUES (?,?,?,?,?,?,?)"
    ).bind(id, d.title.trim(), d.author || "", d.description || "", access, status, user.id).run();

    return Response.json({ success: true, id, message: "تم حفظ الكتاب بنجاح" });
  } catch {
    return Response.json({ success: false, message: "تعذر حفظ الكتاب" }, { status: 500 });
  }
}

export async function onRequestPut({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, message: "غير مصرح" }, { status: 401 });
  if (!["owner", "editor"].includes(user.role)) {
    return Response.json({ success: false, message: "صلاحية الإضافة والتعديل غير متاحة لهذا الحساب" }, { status: 403 });
  }


  try {
    const d = await request.json();
    if (!d.id || !d.title?.trim()) {
      return Response.json({ success: false, message: "البيانات ناقصة" }, { status: 400 });
    }

    const access = ["private", "read", "download"].includes(d.pdf_access) ? d.pdf_access : "private";
    const status = ["draft", "published"].includes(d.status) ? d.status : "draft";

    const result = await env.DB.prepare(
      "UPDATE books SET title=?,author=?,description=?,pdf_access=?,status=? WHERE id=?"
    ).bind(d.title.trim(), d.author || "", d.description || "", access, status, d.id).run();

    if (!result.meta.changes) {
      return Response.json({ success: false, message: "الكتاب غير موجود" }, { status: 404 });
    }

    return Response.json({ success: true, message: "تم تحديث الكتاب" });
  } catch {
    return Response.json({ success: false, message: "تعذر تحديث الكتاب" }, { status: 500 });
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const user = await requireAuth(request, env);
    if (!user) return Response.json({ success: false, message: "غير مصرح" }, { status: 401 });
    if (user.role !== "owner") return Response.json({ success: false, message: "الحذف للمالك فقط" }, { status: 403 });

    const d = await request.json();
    const id = typeof d.id === "string" ? d.id.trim() : "";
    if (!id) return Response.json({ success: false, message: "معرّف الكتاب مطلوب" }, { status: 400 });

    const book = await env.DB.prepare(
      "SELECT pdf_key,cover_key FROM books WHERE id=?"
    ).bind(id).first();

    if (!book) return Response.json({ success: false, message: "الكتاب غير موجود" }, { status: 404 });

    // Delete the database record first. Storage cleanup must not block deletion.
    const deleted = await env.DB.prepare("DELETE FROM books WHERE id=?").bind(id).run();
    if (!deleted.meta?.changes) {
      return Response.json({ success: false, message: "تعذر حذف سجل الكتاب" }, { status: 500 });
    }

    const keys = [book.pdf_key, book.cover_key].filter(Boolean);
    let cleanupFailed = false;

    if (keys.length) {
      if (!env.BOOKS) {
        cleanupFailed = true;
      } else {
        const results = await Promise.allSettled(keys.map(key => env.BOOKS.delete(key)));
        cleanupFailed = results.some(result => result.status === "rejected");
      }
    }

    if (cleanupFailed) console.error("BOOK_DELETE_STORAGE_CLEANUP_FAILED", { id });

    return Response.json({
      success: true,
      message: cleanupFailed
        ? "تم حذف الكتاب، وتعذر حذف بعض ملفاته من التخزين"
        : "تم حذف الكتاب",
      warning: cleanupFailed
    });
  } catch (error) {
    console.error("BOOK_DELETE_ERROR", error);
    return Response.json({ success: false, message: "تعذر حذف الكتاب" }, { status: 500 });
  }
}
