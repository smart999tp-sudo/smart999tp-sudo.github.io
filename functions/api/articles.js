
import { requireAuth } from "./auth.js";

export async function onRequestGet({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, error: "غير مصرح" }, { status: 401 });

  try {
    const result = await env.DB.prepare(
      user.role === "assistant"
        ? "SELECT id,title,slug,excerpt,body,status,created_at FROM articles WHERE status = 'published' ORDER BY created_at DESC"
        : "SELECT id,title,slug,excerpt,body,status,created_at FROM articles ORDER BY created_at DESC"
    ).all();

    return Response.json({ success: true, articles: result.results });
  } catch {
    return Response.json({ success: false, error: "تعذر جلب المقالات" }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, error: "غير مصرح" }, { status: 401 });
  if (!["owner", "editor"].includes(user.role)) {
    return Response.json({ success: false, message: "صلاحية الإضافة والتعديل غير متاحة لهذا الحساب" }, { status: 403 });
  }


  try {
    const d = await request.json();
    if (!d.title?.trim() || !d.body?.trim()) {
      return Response.json({ success: false, error: "العنوان والمحتوى مطلوبان" }, { status: 400 });
    }

    const id = crypto.randomUUID();
    const status = ["draft", "published"].includes(d.status) ? d.status : "draft";

    await env.DB.prepare(
      "INSERT INTO articles (id,title,slug,excerpt,body,status,created_by) VALUES (?,?,?,?,?,?,?)"
    ).bind(id, d.title.trim(), d.slug?.trim() || id, d.excerpt || "", d.body.trim(), status, user.id).run();

    return Response.json({ success: true, id, message: "تم حفظ المقال" });
  } catch {
    return Response.json({ success: false, error: "تعذر حفظ المقال" }, { status: 500 });
  }
}

export async function onRequestPut({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, error: "غير مصرح" }, { status: 401 });
  if (!["owner", "editor"].includes(user.role)) {
    return Response.json({ success: false, message: "صلاحية الإضافة والتعديل غير متاحة لهذا الحساب" }, { status: 403 });
  }


  try {
    const d = await request.json();
    if (!d.id || !d.title?.trim() || !d.body?.trim()) {
      return Response.json({ success: false, error: "البيانات ناقصة" }, { status: 400 });
    }

    const status = ["draft", "published"].includes(d.status) ? d.status : "draft";

    const result = await env.DB.prepare(
      "UPDATE articles SET title=?,slug=?,excerpt=?,body=?,status=? WHERE id=?"
    ).bind(d.title.trim(), d.slug?.trim() || d.id, d.excerpt || "", d.body.trim(), status, d.id).run();

    if (!result.meta.changes) {
      return Response.json({ success: false, error: "المقال غير موجود" }, { status: 404 });
    }

    return Response.json({ success: true, message: "تم تحديث المقال" });
  } catch {
    return Response.json({ success: false, error: "تعذر تحديث المقال" }, { status: 500 });
  }
}

export async function onRequestDelete({ request, env }) {
  const user = await requireAuth(request, env);
  if (!user) return Response.json({ success: false, error: "غير مصرح" }, { status: 401 });
  if (user.role !== "owner") {
    return Response.json({ success: false, error: "الحذف للمالك فقط" }, { status: 403 });
  }

  try {
    const d = await request.json();
    if (!d.id) return Response.json({ success: false, error: "المعرّف مطلوب" }, { status: 400 });

    const result = await env.DB.prepare(
      "DELETE FROM articles WHERE id=?"
    ).bind(d.id).run();

    if (!result.meta.changes) {
      return Response.json({ success: false, error: "المقال غير موجود" }, { status: 404 });
    }

    return Response.json({ success: true, message: "تم حذف المقال" });
  } catch {
    return Response.json({ success: false, error: "تعذر حذف المقال" }, { status: 500 });
  }
}
