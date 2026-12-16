export async function onRequestGet({ env }) {
  try {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
    ).all();

    const tables = result.results
      .map(item => `<li>${item.name}</li>`)
      .join("");

    return new Response(`
      <html lang="ar" dir="rtl">
      <meta charset="UTF-8">
      <title>اختبار قاعدة البيانات</title>
      <body style="font-family:Arial;padding:25px">
        <h2>تم الاتصال بقاعدة البيانات بنجاح</h2>
        <h3>الجداول الموجودة:</h3>
        <ul>${tables}</ul>
      </body>
      </html>
    `, {
      headers: { "Content-Type": "text/html; charset=UTF-8" }
    });

  } catch (error) {
    return new Response("فشل الاتصال: " + error.message, {
      headers: { "Content-Type": "text/plain; charset=UTF-8" },
      status: 500
    });
  }
}
