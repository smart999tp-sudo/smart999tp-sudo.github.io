export async function onRequestGet({ env }) {
  try {
    if (!env.DB) {
      return Response.json(
        { success: false, message: "قاعدة البيانات غير متاحة" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [books, quotes, articles] = await Promise.all([
      env.DB.prepare(
        "SELECT id,title,author,description,pdf_access,cover_key,created_at FROM books WHERE status='published' ORDER BY created_at DESC LIMIT 30"
      ).all(),
      env.DB.prepare(
        "SELECT id,quote_text,quote_type,book_title,book_author,commentary,created_at FROM quotes WHERE status='published' ORDER BY created_at DESC LIMIT 60"
      ).all(),
      env.DB.prepare(
        "SELECT id,title,slug,excerpt,body,created_at FROM articles WHERE status='published' ORDER BY created_at DESC LIMIT 12"
      ).all()
    ]);

    const publicBooks = (books.results || []).map(book => ({
      id: book.id,
      title: book.title,
      author: book.author,
      description: book.description,
      pdf_access: book.pdf_access,
      has_cover: Boolean(book.cover_key),
      created_at: book.created_at
    }));

    return Response.json(
      {
        success: true,
        books: publicBooks,
        quotes: quotes.results || [],
        articles: articles.results || []
      },
      {
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=60",
          "X-Content-Type-Options": "nosniff"
        }
      }
    );
  } catch (error) {
    console.error("PUBLIC_CONTENT_ERROR", error);
    return Response.json(
      { success: false, message: "تعذر تحميل محتوى الموقع" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
