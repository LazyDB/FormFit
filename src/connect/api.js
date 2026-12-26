const interests = ['Strength','Running','Mobility','Cycling','Walking','Calisthenics','General fitness'];
const avatars = {ember:'flame-outline',bolt:'flash-outline',orbit:'planet-outline',summit:'trending-up-outline'};
const achievementLabels = {'first-workout':'First logged workout','ten-workouts':'Ten logged workouts'};
const reportReasons = {harassment:'Harassment',impersonation:'Impersonation',inappropriate:'Inappropriate content',spam:'Spam',other:'Other'};
const username = value => value.trim().toLowerCase();
const validUsername = value => /^[a-z][a-z0-9_]{2,23}$/.test(username(value));
const validInvite = value => /^[a-f0-9]{32}$/i.test(value.trim());
const messages = {
  connect_unavailable:'Connect is turned off on this cloud project. Ask the project administrator to enable Connect, then try again.',
  migrations_missing:'This cloud project is missing the required Connect database functions. Ask the project administrator to check the social migrations, then try again.',
  schema_unsupported:'This cloud project’s Connect schema is incompatible with this version of Athlune. Ask the project administrator to verify the database setup, then try again.',
  connection_failed:'Athlune could not reach the cloud. Check your internet connection and try again.',
  connection_required:'You’re offline. Reconnect to use Connect and share workouts.',
  auth_expired:'Your cloud session needs verification. Open Cloud & Sync to check your account or sign in again.',
  permission_denied:'The cloud service denied this Connect action. Check your account in Cloud & Sync. If access is still denied, ask the project administrator to check permissions.',
  rate_limited:'Too many Connect requests. Wait a minute and try again.',
  invalid_username:'Choose a different username using 3–24 letters, numbers or underscores. Start with a letter.',
  username_taken:'That username is taken. Try another.',
  invalid_profile:'Check your name, biography and selected interests.',
  invalid_privacy:'Check your selected achievements and try again.',
  profile_required:'Create an Athlune social profile to share workouts and connect with friends.',
  profile_unavailable:'This social profile is unavailable.',
  request_unavailable:'This request is unavailable. Refresh to see its current status.',
  requests_disabled:'Allow friend requests in Social privacy before making an invite.',
  invite_limit:'You have reached the daily invitation limit.',
  invite_unavailable:'This invitation is unavailable. Ask for a new code.',
  invalid_report:'Choose a reason and keep the note within 500 characters.',
  cloud_profile_required:'Open a synced fitness profile to publish workout summaries.',
  training_unavailable:'This shared item is unavailable on your account or cloud project.',
  training_changed:'This invitation or session changed. Refresh to see its current state.',
  invalid_input:'Check the fields and try again.',
  invalid_programme:'This programme has unsupported exercises or prescriptions.',
  invalid_schedule:'Choose a supported future date and duration.',
  friend_required:'Select up to eight accepted friends who can receive the invitation.',
  sync_workout:'Sync this completed workout to your fitness profile before sharing.',
  activity_opt_in:'Enable activity sharing in Social privacy first.',
  outside_session:'This workout started outside the training session window.',
};
const schemaCodes = new Set(['PGRST106','PGRST204','PGRST205','42883','42703','42P01','3F000']);
const authCodes = new Set(['PGRST301','PGRST302','PGRST303','bad_jwt','invalid_jwt','session_not_found',
  'refresh_token_not_found','refresh_token_already_used','user_not_found']);
const offlineCodes = new Set(['ECONNREFUSED','ENOTFOUND','ETIMEDOUT','PGRST000','PGRST001','PGRST002','PGRST003']);
function errorKind(error, scope) {
  const {code,status,name,message = ''} = error || {};
  if (code==='PGRST202') return 'migrations_missing';
  if (schemaCodes.has(code) || name==='SyntaxError') return 'schema_unsupported';
  if (authCodes.has(code) || name==='AuthSessionMissingError' || message==='Cloud account session is no longer active') return 'auth_expired';
  if (code==='42501' || status===403) return 'permission_denied';
  if (status===401) return 'auth_expired';
  if (offlineCodes.has(code) || [0,502,503,504].includes(status) ||
      ['AbortError','AuthRetryableFetchError'].includes(name) ||
      /^(?:TypeError: )?(?:Network request failed|Failed to fetch|Load failed|fetch failed)/i.test(message)) return 'connection_failed';
  return code==='training_unavailable'&&scope==='training-readiness'?'training_disabled':code;
}
function message(error,scope) {
  const kind = errorKind(error,scope);
  if (kind==='training_disabled') return 'Workout sharing is turned off on this cloud project. Ask the project administrator to enable Shared Training, then try again.';
  return Object.hasOwn(messages,kind) ? messages[kind] : 'Connect could not complete this request. Try again.';
}
function diagnostic(error,scope) {
  // Render only known classifications and protocol codes from this allowlist.
  const kind = errorKind(error,scope);
  const code = error?.code;
  if (kind==='training_disabled' || Object.hasOwn(messages,kind)) {
    const knownCode = code==='PGRST202'||schemaCodes.has(code)||authCodes.has(code)||offlineCodes.has(code)||code==='42501';
    return knownCode ? kind+' · '+code : kind;
  }
  return 'unknown_error';
}
const accountRecovery = error => ['auth_expired','permission_denied'].includes(errorKind(error));
const incompatible = () => Object.assign(new Error('Unsupported Connect response'),{code:'schema_unsupported'});
async function call(api, action, params) {
  const data = await api(action,params);
  if (data?.error) throw Object.assign(new Error(message({code:data.error})),{code:data.error});
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw incompatible();
  if (action==='me' && !(data.profile===null || typeof data.profile?.id==='string')) throw incompatible();
  if (action==='summary' && !(Number.isSafeInteger(data.unread) && Array.isArray(data.upcoming))) throw incompatible();
  if (['share','schedule','publish'].includes(action) && data.ok!==true) throw incompatible();
  return data;
}
module.exports = {interests,avatars,achievementLabels,reportReasons,username,validUsername,validInvite,message,
  diagnostic,accountRecovery,errorKind,call};
