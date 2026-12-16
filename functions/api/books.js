
import { requireAuth } from "./auth.js";

export async function onRequestGet({ request, env }) {
  const user = await requireAuth(request, env);

  if (!user) {
    return Response.json(
      { success: false, error: "غير مصرح بالدخول" },
      { status: 401 }
    );
  }

  try {
    const result = await env.DB.prepare(
      "SELECT id, title, author, description, pdf_access, status, created_at FROM books ORDER BY created_at DESC"
    ).all();

    return Response.json({
      success: true,
      books: result.results
    });
  } catch (error) {
    return Response.json({
      success: false,
      error: "تعذر جلب الكتب",
      details: error.message
    }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  const user = await requireAuth(request, env);

  if (!user) {
    return Response.json(
      { success: false, error: "غير مصرح بالدخول" },
      { status: 401 }
    );
  }

  try {
    const data = await request.json();

    if (!data.title || !data.title.trim()) {
      return Response.json({
        success: false,
        error: "عنوان الكتاب مطلوب"
      }, { status: 400 });
    }

    const id = crypto.randomUUID();

    const access = ["private", "read", "download"].includes(data.pdf_access)
      ? data.pdf_access
      : "private";

    const status = ["draft", "published"].includes(data.status)
      ? data.status
      : "draft";

    await env.DB.prepare(
      "INSERT INTO books (id, title, author, description, pdf_access, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(
      id,
      data.title.trim(),
      data.author || "",
      data.description || "",
      access,
      status,
      user.id
    ).run();

    return Response.json({
      success: true,
      message: "تم حفظ الكتاب بنجاح",
      id
    });
  } catch (error) {
    return Response.json({
      success: false,
      error: "تعذر حفظ الكتاب",
      details: error.message
    }, { status: 500 });
  }
}
