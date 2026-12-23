import { createSupabaseContext } from 'npm:@supabase/server@^1';

function responseHeaders(origin?: string) {
  const headers: Record<string, string> = {
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8',
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function respond(status: number, body: Record<string, unknown>, origin?: string) {
  return new Response(JSON.stringify(body), { status, headers: responseHeaders(origin) });
}

Deno.serve(async (request: Request) => {
  let siteOrigin = '';
  try { siteOrigin = new URL(Deno.env.get('APP_SITE_URL') ?? '').origin; } catch { /* checked below */ }
  const origin = request.headers.get('Origin') ?? '';
  const originAllowed = !origin || origin === siteOrigin;
  const allowedOrigin = origin && originAllowed ? origin : undefined;
  const reply = (status: number, body: Record<string, unknown>) => respond(status, body, allowedOrigin);

  if (request.method === 'OPTIONS') {
    if (!originAllowed) return new Response('Origin not allowed.', { status: 403, headers: responseHeaders() });
    return new Response('ok', { status: 204, headers: responseHeaders(allowedOrigin) });
  }
  if (origin && !originAllowed) return reply(403, { error: 'Origin is not allowed.' });
  if (request.method !== 'POST') return reply(405, { error: 'Method not allowed.' });

  if (!Deno.env.get('SUPABASE_URL') || !siteOrigin) return reply(500, { error: 'Server is not configured.' });
  const { data: context, error: contextError } = await createSupabaseContext(request, { auth: 'user' });
  if (contextError || !context) return reply(contextError?.status ?? 401, { error: contextError?.message ?? 'Sign in is required.' });
  const userId = context.userClaims?.sub;
  if (typeof userId !== 'string') return reply(401, { error: 'Your session is invalid or expired.' });

  const { data: actor, error: actorError } = await context.supabase
    .from('profiles')
    .select('id, role, is_active, must_change_password')
    .eq('id', userId)
    .maybeSingle();
  if (actorError || !actor || actor.role !== 'admin' || !actor.is_active || actor.must_change_password) {
    return reply(403, { error: 'Admin access is required.' });
  }
  const adminClient = context.supabaseAdmin;

  let payload: { action?: string; fullName?: string; email?: string; schoolId?: string; teacherId?: string };
  try {
    payload = await request.json();
  } catch {
    return reply(400, { error: 'Request body must be valid JSON.' });
  }
  if (!payload || typeof payload !== 'object') return reply(400, { error: 'Request body must be an object.' });

  if (payload.action === 'reset-teacher-password') {
    const teacherId = String(payload.teacherId ?? '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(teacherId)) return reply(400, { error: 'Akun guru tidak valid.' });
    const { data: teacher, error: teacherError } = await adminClient.from('profiles')
      .select('id, email, role, is_active')
      .eq('id', teacherId).maybeSingle();
    if (teacherError || !teacher || teacher.role !== 'teacher' || !teacher.is_active) {
      return reply(404, { error: 'Akun guru aktif tidak ditemukan.' });
    }
    const { data: resetData, error: resetError } = await adminClient.auth.admin.generateLink({
      type: 'recovery',
      email: teacher.email,
      options: { redirectTo: Deno.env.get('APP_SITE_URL') ?? undefined },
    });
    if (resetError || !resetData.properties?.action_link) {
      return reply(400, { error: resetError?.message ?? 'Tautan pemulihan tidak dapat dibuat.' });
    }
    const { error: profileUpdateError } = await adminClient.from('profiles')
      .update({ must_change_password: true }).eq('id', teacher.id);
    if (profileUpdateError) return reply(500, { error: 'Akun ditemukan, tetapi status kata sandi tidak dapat diperbarui.' });
    return reply(200, { inviteLink: resetData.properties.action_link });
  }

  if (payload.action !== 'create-teacher') return reply(400, { error: 'Unsupported action.' });

  const fullName = String(payload.fullName ?? '').trim();
  const email = String(payload.email ?? '').trim().toLowerCase();
  const schoolId = String(payload.schoolId ?? '').trim();
  if (fullName.length < 2 || fullName.length > 120) return reply(400, { error: 'Nama guru harus 2–120 karakter.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply(400, { error: 'Email guru tidak valid.' });
  if (!/^[0-9a-f-]{36}$/i.test(schoolId)) return reply(400, { error: 'Pilih sekolah yang valid.' });

  const { data: school, error: schoolError } = await adminClient
    .from('schools')
    .select('id, name, level')
    .eq('id', schoolId)
    .maybeSingle();
  if (schoolError || !school) return reply(400, { error: 'Sekolah tidak ditemukan.' });

  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.generateLink({
    type: 'invite',
    email,
    options: { redirectTo: Deno.env.get('APP_SITE_URL') ?? undefined },
  });
  if (inviteError || !inviteData.user || !inviteData.properties?.action_link) {
    return reply(400, { error: inviteError?.message ?? 'Undangan akun tidak dapat dibuat.' });
  }

  const { error: profileError } = await adminClient.from('profiles').insert({
    id: inviteData.user.id,
    full_name: fullName,
    email,
    role: 'teacher',
    school_id: school.id,
    is_active: true,
    must_change_password: true,
  });
  if (profileError) {
    await adminClient.auth.admin.deleteUser(inviteData.user.id);
    return reply(400, { error: profileError.message });
  }

  return reply(200, {
    teacher: { id: inviteData.user.id, fullName, email, school: school.name, level: school.level },
    inviteLink: inviteData.properties.action_link,
  });
});
