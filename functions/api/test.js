export async function onRequestGet({ env }) {
  try {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    ).all();

    const tables = result.results.map(t => `<li>${t.name}</li>`).join("");

    return new Response(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>حالة قاعدة البيانات</title>
<style>
*{box-sizing:border-box}
body{
margin:0;min-height:100vh;display:flex;
align-items:center;justify-content:center;
background:#101522;color:#fff;
font-family:Arial,sans-serif;padding:20px
}
main{
width:100%;max-width:600px;text-align:center;
background:#1d293b;padding:35px 25px;
border-radius:20px;border:1px solid #34445c
}
h1{font-size:28px;color:#54d6a0}
p{font-size:19px;color:#d5deea}
ul{list-style:none;padding:0}
li{
background:#293950;margin:10px 0;
padding:13px;border-radius:9px;font-size:18px
}
</style>
</head>
<body>
<main>
<h1>✓ الاتصال ناجح</h1>
<p>قاعدة بيانات موقع جمال الروسي تعمل بنجاح</p>
<h2>الجداول (${result.results.length})</h2>
<ul>${tables}</ul>
</main>
</body>
</html>`, {
headers: {"Content-Type":"text/html; charset=UTF-8"}
});
  } catch (error) {
    return new Response("خطأ: " + error.message, {status:500});
  }
}
