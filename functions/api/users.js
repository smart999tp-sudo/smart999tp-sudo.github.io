import { requireAuth } from "./auth.js";

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256
  );
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return `pbkdf2$100000$${hex(salt)}$${hex(new Uint8Array(bits))}`;
}

async function ownerOnly(request, env) {
  const user = await requireAuth(request, env);
  if (!user) return { error: Response.json({ success: false, message: "غير مصرح" }, { status: 401 }) };
  if (user.role !== "owner") return { error: Response.json({ success: false, message: "إدارة المستخدمين للمالك فقط" }, { status: 403 }) };
  return { user };
}

export async function onRequestGet({ request, env }) {
  const auth = await ownerOnly(request, env);
  if (auth.error) return auth.error;
  try {
    const result = await env.DB.prepare(
      "SELECT id,name,email,role,is_active FROM users ORDER BY name COLLATE NOCASE"
    ).all();
    return Response.json({ success: true, users: result.results || [] });
  } catch (error) {
    console.error("USERS_LIST_ERROR", error);
    return Response.json({ success: false, message: "تعذر تحميل المستخدمين" }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  const auth = await ownerOnly(request, env);
  if (auth.error) return auth.error;
  try {
    const d = await request.json();
    const name = typeof d.name === "string" ? d.name.trim() : "";
    const email = typeof d.email === "string" ? d.email.trim().toLowerCase() : "";
    const password = typeof d.password === "string" ? d.password : "";
    const role = d.role;
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || !["editor", "assistant"].includes(role)) {
      return Response.json({ success: false, message: "أدخل اسماً وبريداً صحيحاً وكلمة مرور من 12 حرفاً على الأقل، وحدد الصلاحية" }, { status: 400 });
    }
    const exists = await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
    if (exists) return Response.json({ success: false, message: "هذا البريد مسجل مسبقاً" }, { status: 409 });
    const id = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    await env.DB.prepare(
      "INSERT INTO users (id,name,email,password_hash,role,is_active) VALUES (?,?,?,?,?,1)"
    ).bind(id, name, email, passwordHash, role).run();
    return Response.json({ success: true, message: "تم إنشاء الحساب", id });
  } catch (error) {
    console.error("USER_CREATE_ERROR", error);
    return Response.json({ success: false, message: "تعذر إنشاء الحساب؛ تحقق من البريد أو قاعدة البيانات" }, { status: 500 });
  }
}

export async function onRequestPut({ request, env }) {
  const auth = await ownerOnly(request, env);
  if (auth.error) return auth.error;
  try {
    const d = await request.json();
    const id = typeof d.id === "string" ? d.id.trim() : "";
    if (!id || id === auth.user.id) {
      return Response.json({ success: false, message: "لا يمكن تعديل حسابك من هذه الصفحة" }, { status: 400 });
    }
    const target = await env.DB.prepare("SELECT id,role FROM users WHERE id=?").bind(id).first();
    if (!target) return Response.json({ success: false, message: "الحساب غير موجود" }, { status: 404 });
    if (target.role === "owner") return Response.json({ success: false, message: "لا يمكن تعديل حساب مالك الموقع من هنا" }, { status: 403 });

    const updates = [];
    const values = [];
    if (d.role !== undefined) {
      if (!["editor", "assistant"].includes(d.role)) return Response.json({ success: false, message: "الصلاحية غير صالحة" }, { status: 400 });
      updates.push("role=?"); values.push(d.role);
    }
    if (d.is_active !== undefined) {
      if (typeof d.is_active !== "boolean") return Response.json({ success: false, message: "حالة الحساب غير صالحة" }, { status: 400 });
      updates.push("is_active=?"); values.push(d.is_active ? 1 : 0);
    }
    if (d.password !== undefined && d.password !== "") {
      if (typeof d.password !== "string" || d.password.length < 12) return Response.json({ success: false, message: "كلمة المرور يجب ألا تقل عن 12 حرفاً" }, { status: 400 });
      updates.push("password_hash=?"); values.push(await hashPassword(d.password));
    }
    if (!updates.length) return Response.json({ success: false, message: "لا توجد تغييرات" }, { status: 400 });

    values.push(id);
    await env.DB.prepare(`UPDATE users SET ${updates.join(",")} WHERE id=?`).bind(...values).run();
    await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id).run();
    return Response.json({ success: true, message: "تم تحديث الحساب وإنهاء جلساته السابقة" });
  } catch (error) {
    console.error("USER_UPDATE_ERROR", error);
    return Response.json({ success: false, message: "تعذر تحديث الحساب" }, { status: 500 });
  }
}
