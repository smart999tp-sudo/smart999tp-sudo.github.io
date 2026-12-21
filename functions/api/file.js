
import { requireAuth } from "./auth.js";

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const bookId = url.searchParams.get("book_id");
    const kind = url.searchParams.get("kind");

    if (!bookId || !["pdf", "cover"].includes(kind)) {
      return new Response("طلب غير صالح", { status: 400 });
    }

    const book = await env.DB.prepare(
      "SELECT id,title,status,pdf_access,pdf_key,cover_key FROM books WHERE id=?"
    ).bind(bookId).first();

    if (!book) return new Response("غير موجود", { status: 404 });

    const user = await requireAuth(request, env);

    const canManageFiles = user && ["owner", "editor"].includes(user.role);

    if (book.status !== "published" && !canManageFiles) {
      return new Response("غير موجود", { status: 404 });
    }

    if (kind === "pdf" && book.pdf_access === "private" && !canManageFiles) {
      return new Response("يتطلب حساباً مخولاً", { status: 401 });
    }

    const key = kind === "pdf" ? book.pdf_key : book.cover_key;
    if (!key) return new Response("الملف غير موجود", { status: 404 });

    const result = await env.BOOKS.getWithMetadata(key, {
      type: "stream"
    });

    if (!result || !result.value) {
      return new Response("الملف غير موجود", { status: 404 });
    }

    const isPdf = kind === "pdf";
    const disposition =
      isPdf && book.pdf_access === "download" ? "attachment" : "inline";

    const filename = encodeURIComponent(
      (book.title || "book").replace(/[\\/:*?"<>|]/g, "_") +
      (isPdf ? ".pdf" : ".jpg")
    );

    return new Response(result.value, {
      headers: {
        "Content-Type": isPdf
          ? "application/pdf"
          : (result.metadata?.contentType || "image/jpeg"),
        "Content-Disposition": `${disposition}; filename*=UTF-8''${filename}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store"
      }
    });
  } catch {
    return new Response("حدث خطأ أثناء فتح الملف", { status: 500 });
  }
}
