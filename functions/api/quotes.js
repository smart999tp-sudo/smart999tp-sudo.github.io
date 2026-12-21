
import { requireAuth } from "./auth.js";

export async function onRequestGet({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, message: "غير مصرح" }, { status: 401 });

  const result = await env.DB.prepare(
    user.role === "assistant"
      ? "SELECT id,quote_text,quote_type,book_title,book_author,commentary,status,created_at FROM quotes WHERE status = 'published' ORDER BY created_at DESC"
      : "SELECT id,quote_text,quote_type,book_title,book_author,commentary,status,created_at FROM quotes ORDER BY created_at DESC"
  ).all();

  return Response.json({ success: true, quotes: result.results });
}

export async function onRequestPost({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, message: "غير مصرح" }, { status: 401 });
  if (!["owner", "editor"].includes(user.role)) {
    return Response.json({ success: false, message: "صلاحية الإضافة والتعديل غير متاحة لهذا الحساب" }, { status: 403 });
  }


  try {
    const d = await request.json();
    if (!d.quote_text?.trim()) {
      return Response.json({ success: false, message: "نص الاقتباس مطلوب" }, { status: 400 });
    }

    const id = crypto.randomUUID();
    const type = ["my_work", "reading"].includes(d.quote_type) ? d.quote_type : "my_work";
    const status = ["draft", "published"].includes(d.status) ? d.status : "draft";

    await env.DB.prepare(
      "INSERT INTO quotes (id,quote_text,quote_type,book_title,book_author,commentary,status,created_by) VALUES (?,?,?,?,?,?,?,?)"
    ).bind(id, d.quote_text.trim(), type, d.book_title || "", d.book_author || "", d.commentary || "", status, user.id).run();

    return Response.json({ success: true, id, message: "تم حفظ الاقتباس" });
  } catch {
    return Response.json({ success: false, message: "تعذر حفظ الاقتباس" }, { status: 500 });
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
    if (!d.id || !d.quote_text?.trim()) {
      return Response.json({ success: false, message: "البيانات ناقصة" }, { status: 400 });
    }

    const type = ["my_work", "reading"].includes(d.quote_type) ? d.quote_type : "my_work";
    const status = ["draft", "published"].includes(d.status) ? d.status : "draft";

    const result = await env.DB.prepare(
      "UPDATE quotes SET quote_text=?,quote_type=?,book_title=?,book_author=?,commentary=?,status=? WHERE id=?"
    ).bind(d.quote_text.trim(), type, d.book_title || "", d.book_author || "", d.commentary || "", status, d.id).run();

    if (!result.meta.changes) {
      return Response.json({ success: false, message: "الاقتباس غير موجود" }, { status: 404 });
    }

    return Response.json({ success: true, message: "تم تحديث الاقتباس" });
  } catch {
    return Response.json({ success: false, message: "تعذر تحديث الاقتباس" }, { status: 500 });
  }
}

export async function onRequestDelete({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, message: "غير مصرح" }, { status: 401 });
  if (user.role !== "owner") {
    return Response.json({ success: false, message: "الحذف للمالك فقط" }, { status: 403 });
  }

  try {
    const d = await request.json();
    if (!d.id) return Response.json({ success: false, message: "المعرّف مطلوب" }, { status: 400 });

    const result = await env.DB.prepare(
      "DELETE FROM quotes WHERE id=?"
    ).bind(d.id).run();

    if (!result.meta.changes) {
      return Response.json({ success: false, message: "الاقتباس غير موجود" }, { status: 404 });
    }

    return Response.json({ success: true, message: "تم حذف الاقتباس" });
  } catch {
    return Response.json({ success: false, message: "تعذر حذف الاقتباس" }, { status: 500 });
  }
}
