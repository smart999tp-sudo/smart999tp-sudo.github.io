
import { requireAuth } from "./_auth.js";

export async function onRequestGet({ request, env }) {
  const user = await requireAuth(request, env);

  if (!user) {
    return Response.json({ success: false, error: "غير مصرح بالدخول" }, { status: 401 });
  }

  try {
    const result = await env.DB.prepare(
      "SELECT id, quote_text, quote_type, book_title, book_author, commentary, status, created_at FROM quotes ORDER BY created_at DESC"
    ).all();

    return Response.json({ success: true, quotes: result.results });
  } catch (error) {
    return Response.json({ success: false, error: "تعذر جلب الاقتباسات" }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  const user = await requireAuth(request, env);

  if (!user) {
    return Response.json({ success: false, error: "غير مصرح بالدخول" }, { status: 401 });
  }

  try {
    const data = await request.json();

    if (!data.quote_text || !data.quote_text.trim()) {
      return Response.json({ success: false, error: "نص الاقتباس مطلوب" }, { status: 400 });
    }

    const type = ["my_work", "reading"].includes(data.quote_type)
      ? data.quote_type : "my_work";

    const status = ["draft", "published"].includes(data.status)
      ? data.status : "draft";

    const id = crypto.randomUUID();

    await env.DB.prepare(
      "INSERT INTO quotes (id, quote_text, quote_type, book_title, book_author, commentary, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(
      id, data.quote_text.trim(), type,
      data.book_title || "", data.book_author || "",
      data.commentary || "", status, user.id
    ).run();

    return Response.json({
      success: true,
      message: "تم حفظ الاقتباس بنجاح",
      id
    });
  } catch (error) {
    return Response.json({ success: false, error: "تعذر حفظ الاقتباس" }, { status: 500 });
  }
}
