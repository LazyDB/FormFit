import {createClient} from 'npm:@supabase/supabase-js@2.120.0';

const authOptions = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const bucket = 'athlune-progress';
function reply(status, result) {
  return Response.json({result},{status,headers:{'cache-control':'no-store'}});
}

function configuredKey(name, legacyName) {
  const value = Deno.env.get(name);
  if (value) {
    const keys = JSON.parse(value);
    if (typeof keys.default === 'string') return keys.default;
  }
  return Deno.env.get(legacyName);
}

Deno.serve(async request => {
  if (request.method !== 'POST') return reply(405,'method_not_allowed');
  const authorization = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_\-.]+)$/i)?.[1];
  if (!authorization) return reply(401,'sign_in_required');
  const length = request.headers.get('content-length');
  if (length && Number(length) > 2048) return reply(400,'invalid_request');
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const userKey = configuredKey('SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY');
    const serverKey = configuredKey('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !userKey || !serverKey) return reply(503,'unavailable');
    const client = createClient(url,userKey,authOptions);
    const {data:{user},error:sessionError} = await client.auth.getUser(authorization);
    if (sessionError || !user?.email || !user.email_confirmed_at) return reply(401,'sign_in_required');
    const scoped = createClient(url,userKey,{accessToken:async () => authorization});
    const {data:active,error:activityError} = await scoped.rpc('athlune_session_active');
    if (activityError) return reply(503,'unavailable');
    if (!active) return reply(401,'sign_in_required');
    const raw = await request.text();
    if (raw.length > 2048) return reply(400,'invalid_request');
    let password;
    try { ({password} = JSON.parse(raw)); } catch { return reply(400,'invalid_request'); }
    if (typeof password !== 'string' || password.length < 1 || password.length > 128) return reply(400,'invalid_request');
    const {data:reauth,error:passwordError} = await client.auth.signInWithPassword({email:user.email,password});
    if (passwordError?.status === 429) return reply(429,'try_again_later');
    if (passwordError || reauth.user?.id !== user.id || !reauth.session) return reply(401,'reauthentication_required');

    const admin = createClient(url,serverKey,authOptions);
    const marked = await admin.rpc('athlune_begin_delete',{target:user.id});
    if (marked.error) return reply(503,'unavailable');
    while (true) {
      const {data:objects,error} = await admin.rpc('athlune_deletion_objects',{target:user.id});
      if (error || !objects) return reply(503,'deletion_pending');
      if (!objects.length) break;
      const deleted = await admin.storage.from(bucket).remove(objects.map(object => object.name));
      if (deleted.error || !deleted.data?.length) return reply(503,'deletion_pending');
    }
    const signedOut = await admin.auth.admin.signOut(reauth.session.access_token,'global');
    if (signedOut.error && ![401,403,404].includes(signedOut.error.status || 0)) return reply(503,'deletion_pending');
    const deleted = await admin.auth.admin.deleteUser(user.id);
    if (deleted.error && deleted.error.status !== 404) return reply(503,'deletion_pending');
    return reply(200,'deleted');
  } catch {
    return reply(503,'unavailable');
  }
});
