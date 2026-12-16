
export async function onRequestGet({ env }) {
  try {
    const result = await env.DB.prepare(
      "SELECT id, title, slug, excerpt, body, status, created_at FROM articles ORDER BY created_at DESC"
    ).all();

    return Response.json({
      success: true,
      articles: result.results
    });
  } catch (error) {
    return Response.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const data = await request.json();

    if (!data.title || !data.title.trim() || !data.body || !data.body.trim()) {
      return Response.json({
        success: false,
        error: "عنوان المقال ومحتواه مطلوبان"
      }, { status: 400 });
    }

    const id = crypto.randomUUID();
    const slug = data.slug && data.slug.trim()
      ? data.slug.trim()
      : id;

    const status = ["draft", "published"].includes(data.status)
      ? data.status : "draft";

    await env.DB.prepare(
      "INSERT INTO articles (id, title, slug, excerpt, body, status) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(
      id,
      data.title.trim(),
      slug,
      data.excerpt || "",
      data.body.trim(),
      status
    ).run();

    return Response.json({
      success: true,
      message: "تم حفظ المقال بنجاح",
      id
    });
  } catch (error) {
    return Response.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
