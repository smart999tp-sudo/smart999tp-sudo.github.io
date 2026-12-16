
async function hashPassword(password) {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const hash = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: 310000,
      hash: "SHA-256"
    },
    key,
    256
  );

  const toHex = bytes =>
    Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");

  return `pbkdf2$310000$${toHex(salt)}$${toHex(new Uint8Array(hash))}`;
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.ADMIN_SETUP_KEY || !env.DB) {
      return Response.json({
        success: false,
        error: "إعدادات الخادم أو قاعدة البيانات غير مكتملة"
      }, { status: 500 });
    }

    const suppliedKey = request.headers.get("x-setup-key") || "";

    if (!safeEqual(suppliedKey, env.ADMIN_SETUP_KEY)) {
      return Response.json({
        success: false,
        error: "مفتاح التأسيس غير صحيح"
      }, { status: 403 });
    }

    const data = await request.json();

    if (
      typeof data.name !== "string" ||
      typeof data.email !== "string" ||
      typeof data.password !== "string" ||
      !data.name.trim() ||
      !data.email.trim() ||
      data.password.length < 12
    ) {
      return Response.json({
        success: false,
        error: "تحقق من الاسم والبريد وكلمة المرور (12 حرفاً على الأقل)"
      }, { status: 400 });
    }

    const passwordHash = await hashPassword(data.password);
    const id = crypto.randomUUID();

    const result = await env.DB.prepare(`
      INSERT INTO users (id, name, email, password_hash, role)
      SELECT ?, ?, ?, ?, 'owner'
      WHERE NOT EXISTS (
        SELECT 1 FROM users WHERE role = 'owner'
      )
    `).bind(
      id,
      data.name.trim(),
      data.email.trim().toLowerCase(),
      passwordHash
    ).run();

    if (!result.meta.changes) {
      return Response.json({
        success: false,
        error: "حساب المالك موجود بالفعل"
      }, { status: 409 });
    }

    return Response.json({
      success: true,
      message: "تم إنشاء حساب المالك بنجاح"
    });

  } catch (error) {
    console.error("SETUP ERROR:", error);

    return Response.json({
      success: false,
      error: "حدث خطأ داخلي أثناء إنشاء الحساب. راجع سجلات الخادم."
    }, { status: 500 });
  }
}
