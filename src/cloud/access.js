const OFFLINE_WINDOW = 7 * 86400000;
const RESEND_WAIT = 60000;
const authTransient = error => error?.name === 'AuthRetryableFetchError' ||
  ['AbortError','TimeoutError'].includes(error?.name) ||
  (error?.name === 'TypeError' && error.message === 'Network request failed') ||
  [408,429,500,502,503,504].includes(error?.status) ||
  (error?.code === '' && /^(?:TypeError: )?(?:Network request failed|Failed to fetch|AbortError)/i.test(error?.message||''));

function verifiedUser(session) {
  return session?.user?.id && session.user.email_confirmed_at ? session.user : null;
}

function offlineGrant(session, grant, now, hasLegacyProfile = false, allowUnverified = false) {
  const user = verifiedUser(session);
  if (!user || grant?.blocked || grant?.development && !allowUnverified ||
      !session.access_token || !session.refresh_token) return null;
  let until;
  if (grant) {
    if (grant.id !== user.id || grant.checkedAt > now || !Number.isFinite(grant.checkedAt)) return null;
    until = grant.checkedAt + OFFLINE_WINDOW;
  } else if (hasLegacyProfile && Number.isFinite(session.expires_at)) {
    until = session.expires_at * 1000;
  }
  return until > now ? {user, until} : null;
}

function launchState({loaded, loadError, startup, unavailable, recovering, identity, profile, healthStep}) {
  if (loadError) return 'storage-error';
  if (!loaded || startup) return 'loading';
  if (unavailable) return 'configuration';
  if (recovering) return 'recovery';
  if (!identity) return 'authentication';
  if (!profile) return 'profile';
  return healthStep ? 'health' : 'application';
}

function httpsDocument(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/,'');
    if (url.protocol !== 'https:' || url.username || url.password || url.hash ||
        !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(host) ||
        /(?:^|\.)(?:example\.(?:com|org|net)|example|invalid|test|localhost|local|lan|internal|home\.arpa)$/.test(host)) return;
    const address = url.toString();
    return address.length <= 2048 ? address : undefined;
  } catch {
    return undefined;
  }
}

const documentVersion = value => typeof value === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(value) ? value : undefined;

const matchingProject = (backend, bundleBackend) => !!backend && backend === bundleBackend?.replace(/\/$/,'');
function isDevelopmentProject({backend,bundleBackend,development,packageName}) {
  return development === true && packageName === 'com.formfit.fitness.dev' && matchingProject(backend,bundleBackend);
}

function emailAuthMode(settings, allowUnverified) {
  if (settings?.mailer_autoconfirm === false) return 'confirmation';
  if (settings?.mailer_autoconfirm === true && allowUnverified) return 'development';
  return null;
}

function legalConfig(config, documents = require('./legalDocuments.json')) {
  const {backend,bundleBackend,privacy,terms,deletion,privacyVersion,termsVersion} = config;
  if (!matchingProject(backend,bundleBackend)) return {configuration:'Restart Metro with the app’s Supabase project settings.'};
  const publicDeletion = httpsDocument(deletion);
  const bundlePrivacy = httpsDocument(documents.privacy.url);
  const bundleTerms = httpsDocument(documents.terms.url);
  const bundleDeletion = httpsDocument(documents.deletion);
  if (isDevelopmentProject(config)) {
    const draft = documents.status !== 'approved';
    return {
      documents, draft, deletion:publicDeletion ?? bundleDeletion,
      // The existing receipt trigger recognises these identifiers for bundled drafts.
      // The document reader uses the bundle and never requests the loopback addresses.
      privacy:draft ? 'http://127.0.0.1:8020/privacy.html' : bundlePrivacy,
      terms:draft ? 'http://127.0.0.1:8020/terms.html' : bundleTerms,
      privacyVersion:documents.privacy.version, termsVersion:documents.terms.version,
    };
  }
  if (documents.status !== 'approved') return {deletion:publicDeletion};
  const publicPrivacy = httpsDocument(privacy);
  const publicTerms = httpsDocument(terms);
  const privacyRev = documentVersion(privacyVersion);
  const termsRev = documentVersion(termsVersion);
  const matches = publicPrivacy === bundlePrivacy && publicTerms === bundleTerms && publicDeletion === bundleDeletion &&
    privacyRev === documents.privacy.version && termsRev === documents.terms.version;
  return {
    privacy:publicPrivacy, terms:publicTerms, deletion:publicDeletion, privacyVersion:privacyRev, termsVersion:termsRev,
    documents:matches && publicDeletion ? documents : undefined,
  };
}

const registrationReady = legal => Boolean(legal?.documents && legal.privacy && legal.terms && legal.privacy !== legal.terms &&
  legal.privacyVersion && legal.termsVersion);

function registrationReceipt(legal, acknowledged, now) {
  if (acknowledged !== true || !registrationReady(legal)) throw new Error('Registration documents are required');
  return {
    terms_acknowledged_at:new Date(now).toISOString(),
    terms_document:legal.terms,
    privacy_document:legal.privacy,
    terms_version:legal.termsVersion,
    privacy_version:legal.privacyVersion,
  };
}

const passwordRules = {
  lower: ['a lowercase letter', /[a-z]/],
  upper: ['an uppercase letter', /[A-Z]/],
  digit: ['a digit', /[0-9]/],
  symbol: ['a symbol', /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/],
};
function passwordPolicy(minimum, characters) {
  const length = Number(minimum);
  return {minimum:Number.isInteger(length) && length >= 8 && length <= 72 ? length : 8,
    characters:[...new Set(String(characters || '').split(','))].filter(key => Object.hasOwn(passwordRules,key))};
}
function passwordChecks(value, policy) {
  // bcrypt accepts a maximum of 72 UTF-8 bytes.
  let bytes = 0;
  for (const character of value) {
    const code = character.codePointAt(0);
    bytes += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
  }
  return [
    {label:`At least ${policy.minimum} characters`,met:[...value].length >= policy.minimum},
    {label:'At most 72 bytes',met:bytes <= 72},
    ...policy.characters.map(key => ({label:`Include ${passwordRules[key][0]}`,met:passwordRules[key][1].test(value)})),
  ];
}

module.exports = {OFFLINE_WINDOW, RESEND_WAIT, authTransient, verifiedUser, offlineGrant, launchState,
  httpsDocument, legalConfig, registrationReady, registrationReceipt, passwordPolicy, passwordChecks,
  isDevelopmentProject, emailAuthMode};
