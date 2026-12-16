
import { requireAuth } from "./_auth.js";

export async function onRequestGet({ request, env }) {
  const user = await requireAuth(request, env);

  if (!user) {
    return Response.json({ success: false, error: "غير مصرح بالدخول" }, { status: 401 });
  }

  try {
    const result = await env.DB.prepare(
      "SELECT id, title, slug, excerpt, body, status, created_at FROM articles ORDER BY created_at DESC"
    ).all();

    return Response.json({ success: true, articles: result.results });
  } catch (error) {
    return Response.json({ success: false, error: "تعذر جلب المقالات" }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  const user = await requireAuth(request, env);

  if (!user) {
    return Response.json({ success: false, error: "غير مصرح بالدخول" }, { status: 401 });
  }

  try {
    const data = await request.json();

    if (!data.title?.trim() || !data.body?.trim()) {
      return Response.json({
        success: false,
        error: "عنوان المقال ومحتواه مطلوبان"
      }, { status: 400 });
    }

    const id = crypto.randomUUID();
    const slug = data.slug?.trim() || id;
    const status = ["draft", "published"].includes(data.status)
      ? data.status : "draft";

    await env.DB.prepare(
      "INSERT INTO articles (id, title, slug, excerpt, body, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(
      id, data.title.trim(), slug,
      data.excerpt || "", data.body.trim(),
      status, user.id
    ).run();

    return Response.json({
      success: true,
      message: "تم حفظ المقال بنجاح",
      id
    });
  } catch (error) {
    return Response.json({
      success: false,
      error: "تعذر حفظ المقال"
    }, { status: 500 });
  }
}
