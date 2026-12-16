
export async function onRequestGet({ env }) {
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
      error: error.message
    }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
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
      ? data.pdf_access : "private";
    const status = ["draft", "published"].includes(data.status)
      ? data.status : "draft";

    await env.DB.prepare(
      "INSERT INTO books (id, title, author, description, pdf_access, status) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(
      id,
      data.title.trim(),
      data.author || "",
      data.description || "",
      access,
      status
    ).run();

    return Response.json({
      success: true,
      message: "تم حفظ الكتاب بنجاح",
      id
    });
  } catch (error) {
    return Response.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
