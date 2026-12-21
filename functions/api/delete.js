import { requireAuth } from "./auth.js";

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireAuth(request, env);
    if (!user) {
      return Response.json({ success: false, message: "غير مصرح" }, { status: 401 });
    }
    if (user.role !== "owner") {
      return Response.json({ success: false, message: "الحذف للمالك فقط" }, { status: 403 });
    }

    const data = await request.json();
    const id = typeof data.id === "string" ? data.id.trim() : "";
    const type = data.type;

    if (!id || !["books", "quotes", "articles"].includes(type)) {
      return Response.json({ success: false, message: "طلب حذف غير صالح" }, { status: 400 });
    }

    if (type === "books") {
      const book = await env.DB.prepare(
        "SELECT pdf_key,cover_key FROM books WHERE id=?"
      ).bind(id).first();

      if (!book) {
        return Response.json({ success: false, message: "الكتاب غير موجود" }, { status: 404 });
      }

      const deleted = await env.DB.prepare(
        "DELETE FROM books WHERE id=?"
      ).bind(id).run();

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
    }

    const table = type === "quotes" ? "quotes" : "articles";
    const deleted = await env.DB.prepare(
      `DELETE FROM ${table} WHERE id=?`
    ).bind(id).run();

    if (!deleted.meta?.changes) {
      return Response.json({ success: false, message: "العنصر غير موجود" }, { status: 404 });
    }

    return Response.json({
      success: true,
      message: type === "quotes" ? "تم حذف الاقتباس" : "تم حذف المقال"
    });
  } catch (error) {
    console.error("CONTENT_DELETE_ERROR", error);
    return Response.json({ success: false, message: "تعذر تنفيذ الحذف" }, { status: 500 });
  }
}
