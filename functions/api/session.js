import { requireAuth } from "./auth.js";

export async function onRequestGet({ request, env }) {
  const user = await requireAuth(request, env);

  if (!user) {
    return Response.json(
      { success: false },
      { status: 401 }
    );
  }

  return Response.json({
    success: true,
    user
  });
}
