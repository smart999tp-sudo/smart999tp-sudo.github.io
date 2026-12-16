
async function hashToken(token) {
  const result = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );

  return Array.from(new Uint8Array(result), b =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

export async function requireAuth(request, env) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)admin_session=([a-f0-9]{64})(?:;|$)/);

  if (!match) {
    return null;
  }

  const tokenHash = await hashToken(match[1]);

  const session = await env.DB.prepare(`
    SELECT users.id, users.name, users.email, users.role
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
      AND sessions.expires_at > CURRENT_TIMESTAMP
      AND users.is_active = 1
  `).bind(tokenHash).first();

  return session || null;
}
