
export async function onRequestPost({ request, env }) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)admin_session=([a-f0-9]{64})(?:;|$)/);

  if (match) {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(match[1])
    );

    const tokenHash = Array.from(
      new Uint8Array(hash),
      b => b.toString(16).padStart(2, "0")
    ).join("");

    await env.DB.prepare(
      "DELETE FROM sessions WHERE token_hash=?"
    ).bind(tokenHash).run();
  }

  return new Response(JSON.stringify({ success: true }), {
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "Set-Cookie": "admin_session=; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=0"
    }
  });
}
