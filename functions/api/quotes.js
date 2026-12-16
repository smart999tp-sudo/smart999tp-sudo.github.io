
export async function onRequestGet({ env }) {
  try {
    const result = await env.DB.prepare(
      "SELECT id, quote_text, quote_type, book_title, book_author, commentary, status, created_at FROM quotes ORDER BY created_at DESC"
    ).all();

    return Response.json({
      success: true,
      quotes: result.results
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

    if (!data.quote_text || !data.quote_text.trim()) {
      return Response.json({
        success: false,
        error: "نص الاقتباس مطلوب"
      }, { status: 400 });
    }

    const type = ["my_work", "reading"].includes(data.quote_type)
      ? data.quote_type : "my_work";

    const status = ["draft", "published"].includes(data.status)
      ? data.status : "draft";

    const id = crypto.randomUUID();

    await env.DB.prepare(
      "INSERT INTO quotes (id, quote_text, quote_type, book_title, book_author, commentary, status) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(
      id,
      data.quote_text.trim(),
      type,
      data.book_title || "",
      data.book_author || "",
      data.commentary || "",
      status
    ).run();

    return Response.json({
      success: true,
      message: "تم حفظ الاقتباس بنجاح",
      id
    });
  } catch (error) {
    return Response.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
