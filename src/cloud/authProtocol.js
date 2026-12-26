const AUTH_ROOT = 'com.formfit.fitness://auth/';
const AUTH_DEV_ROOT = 'com.formfit.fitness.dev://auth/';
const PENDING = 'athlune.pending-link.v1';

function configFor(url, key) {
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key || '') || key.includes('REPLACE_ME')) return null;
  if (!url || url.includes('YOUR_DEVELOPMENT_PROJECT') || !/^https:\/\/[a-z0-9][a-z0-9.-]*(?::\d+)?\/?$/i.test(url)) return null;
  return {url:url.replace(/\/$/, ''), key};
}

function callbackFor(raw, pending, now = Date.now(), root = AUTH_ROOT) {
  if (!raw?.startsWith(root)) return null;
  const match = /^(confirm|recover)\?([^#]{1,2600})$/.exec(raw.slice(root.length));
  if (!match) return null;
  const [, purpose, query] = match;
  const params = new URLSearchParams(query);
  if (pending?.purpose !== purpose || pending.expires <= now) return {invalid:true};
  if ([...params.keys()].some(key => !['code','error','error_code','error_description'].includes(key))) return {invalid:true};
  const [code] = params.getAll('code');
  if (params.has('error') || !/^[A-Za-z0-9_-]{16,512}$/.test(code || '') || params.getAll('code').length !== 1) return {invalid:true};
  return {purpose, code};
}

function secureStorage(native, random) {
  const size = 1200;
  const maxParts = 64;
  let pending = Promise.resolve();
  const keyFor = key => 'athlune.v1.' + [...key].map(letter => letter.codePointAt(0).toString(16) + '.').join('');
  const parse = value => {
    try {
      const head = JSON.parse(value || 'null');
      return head && /^[a-z0-9-]{12,40}$/i.test(head.version) && Number.isInteger(head.parts) &&
        head.parts > 0 && head.parts <= maxParts ? head : null;
    } catch {
      return null;
    }
  };
  const chunk = (key, head, index) => `${key}${head.version}.${index}`;
  const clean = async (key, head) => {
    if (!head) return;
    for (let index = 0; index < head.parts; index++) await native.remove(chunk(key, head, index));
  };
  function serial(fn) {
    const result = pending.then(fn);
    pending = result.catch(() => {});
    return result;
  }
  return {
    getItem: key => serial(async () => {
      const id = keyFor(key);
      const head = parse(await native.get(id));
      if (!head) return null;
      const chunks = [];
      for (let index = 0; index < head.parts; index++) {
        const value = await native.get(chunk(id, head, index));
        if (value === null) return null;
        chunks.push(value);
      }
      return JSON.parse(chunks.join(''));
    }),
    setItem: (key, value) => serial(async () => {
      const id = keyFor(key);
      const old = parse(await native.get(id));
      const encoded = JSON.stringify(value).replace(/[^\x00-\x7f]/g, letter => '\\u' + letter.charCodeAt(0).toString(16).padStart(4,'0'));
      const head = {version:random(), parts:Math.ceil(encoded.length / size)};
      if (head.parts > maxParts) throw new Error('Secure storage limit');
      try {
        for (let index = 0; index < head.parts; index++) {
          await native.set(chunk(id,head,index), encoded.slice(index * size, (index+1) * size));
        }
        await native.set(id, JSON.stringify(head));
      } catch (error) {
        await clean(id,head).catch(() => {});
        throw error;
      }
      await clean(id,old).catch(() => {});
    }),
    removeItem: key => serial(async () => {
      const id = keyFor(key);
      const head = parse(await native.get(id));
      await native.remove(id);
      await clean(id,head).catch(() => {});
    }),
  };
}

module.exports = {AUTH_ROOT, AUTH_DEV_ROOT, PENDING, configFor, callbackFor, secureStorage};
