
function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function toHex(bytes) {
  return Array.from(bytes, b =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

async function hashToken(token) {
  const result = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );
  return toHex(new Uint8Array(result));
}

async function verifyPassword(password, stored) {
  const parts = stored.split("$");

  if (parts.length !== 4 || parts[0] !== "pbkdf2") {
    return false;
  }

  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations !== 100000) {
    return false;
  }

  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);

  if (salt.length !== 16 || expected.length !== 32) {
    return false;
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const result = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256"
    },
    key,
    256
  );

  const actual = new Uint8Array(result);

  let difference = 0;
  for (let i = 0; i < expected.length; i++) {
    difference |= actual[i] ^ expected[i];
  }

  return difference === 0;
}

export async function onRequestPost({ request, env }) {
  try {
    const data = await request.json();

    if (!data.email || !data.password) {
      return Response.json({
        success: false,
        error: "البريد وكلمة المرور مطلوبان"
      }, { status: 400 });
    }

    const user = await env.DB.prepare(
      "SELECT id, name, email, password_hash, role FROM users WHERE email = ? AND is_active = 1"
    ).bind(data.email.trim().toLowerCase()).first();

    if (!user || !(await verifyPassword(
      data.password,
      user.password_hash
    ))) {
      return Response.json({
        success: false,
        error: "بيانات الدخول غير صحيحة"
      }, { status: 401 });
    }

    const tokenBytes = crypto.getRandomValues(
      new Uint8Array(32)
    );
    const token = toHex(tokenBytes);
    const tokenHash = await hashToken(token);

    const sessionId = crypto.randomUUID();
    const expires = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    ).toISOString();

    await env.DB.prepare(
      "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
    ).bind(
      sessionId,
      user.id,
      tokenHash,
      expires
    ).run();

    return new Response(JSON.stringify({
      success: true,
      message: "تم تسجيل الدخول بنجاح",
      user: {
        name: user.name,
        email: user.email,
        role: user.role
      }
    }), {
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "Set-Cookie": `admin_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=604800`
      }
    });

  } catch (error) {
    console.error("LOGIN ERROR:", error);

    return Response.json({
      success: false,
      error: "حدث خطأ أثناء تسجيل الدخول"
    }, { status: 500 });
  }
}
