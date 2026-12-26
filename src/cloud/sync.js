const R = require('./records');
const LIMIT = 40;
const PAGE = 100;

const bindingKey = (accountId, cloudId, scope) => `${scope || accountId}/${cloudId}`;
const ledgers = store => store?.cloud?.bindings || {};
function selected(store, accountId, scope) {
  if (!store) return null;
  const matching = Object.values(ledgers(store)).filter(value => value.accountId===accountId && value.localId===store.activeId);
  return matching.find(value=>value.scope===scope)||matching.find(value=>!value.scope);
}
function put(store, ledger, user) {
  const key = bindingKey(ledger.accountId, ledger.cloudId, ledger.scope);
  return {...store,
    ...(user && {users:store.users.map(value => value.id === user.id ? user : value)}),
    cloud:{...store.cloud, bindings:{...ledgers(store), [key]:ledger}},
  };
}
function initial(accountId, cloudId, localId, extra) {
  return {accountId, cloudId, localId, cursor:0, known:{}, pending:{}, conflicts:{}, failed:{},
    photoBytes:{}, photoCleanup:[], photos:false, auto:true, lastSuccess:null, ...extra};
}
function detach(store, accountId, scope) {
  const deletionHold = {...store.cloud?.deletionHold};
  delete deletionHold[accountId];
  if(scope)delete deletionHold[scope];
  return {...store, cloud:{...store.cloud, deletionHold, bindings:Object.fromEntries(
    Object.entries(ledgers(store)).filter(([, ledger]) => ledger.accountId !== accountId || (scope && ledger.scope && ledger.scope!==scope)),
  )}};
}
const ownedUser = (store, ledger) => store.users.find(user => user.id === ledger.localId);
const localRows = (user, ledger) => R.project(user, ledger.photos ? ledger.photoBytes : null);
const tombstone = row => ({kind:row.kind, record_id:row.record_id, parent_id:row.parent_id, payload:{}, deleted:true});

function stage(ledger, user, uuid) {
  const {known, conflicts, photos} = ledger;
  const local = localRows(user, ledger);
  const pending = {...ledger.pending};
  const failed = {...ledger.failed};
  for (const key of new Set([...Object.keys(local), ...Object.keys(known)])) {
    const previous = known[key];
    if (pending[key] || conflicts[key] || (!photos && key.startsWith('photo:'))) continue;
    // A never-downloaded cloud photo is not a local deletion.
    if (previous?.kind === 'photo' && !Object.hasOwn(ledger.photoBytes, previous.record_id)) continue;
    const next = local[key];
    if (R.equal(next, previous)) {
      delete failed[key];
      continue;
    }
    const row = next || tombstone(previous);
    if (failed[key] && R.equal(failed[key], row)) continue;
    delete failed[key];
    pending[key] = {...row, base_revision:previous?.revision ?? 0, operation_id:uuid()};
  }
  return {...ledger, pending, failed};
}

function ancestors(row, rows) {
  const keys = [];
  for (let key = R.parentKey(row); key && !keys.includes(key); key = rows[key] && R.parentKey(rows[key])) keys.push(key);
  return keys;
}
const isDescendant = (row, key, rows) => ancestors(row, rows).includes(key);
const deletionOrder = (a, b) => {
  if (a.kind === b.kind && a.kind === 'prescription' && a.deleted && b.deleted) {
    return JSON.parse(b.record_id)[2] - JSON.parse(a.record_id)[2];
  }
  return R.sortRows(b, a);
};
const uploadOrder = (a, b) => a.deleted === b.deleted ?
  a.deleted ? deletionOrder(a,b) : R.sortRows(a,b) : a.deleted ? -1 : 1;

function mergeRemote(ledger, user, rows, uris = {}, adopt = false) {
  const local = adopt ? {} : localRows(user, ledger);
  const known = {...ledger.known};
  const conflicts = {...ledger.conflicts};
  const photoBytes = {...ledger.photoBytes};
  const nextRows = rows.filter(row => Number.isSafeInteger(row.revision) && row.revision > (known[R.keyOf(row)]?.revision ?? 0));
  const graph = {...known, ...local, ...Object.fromEntries(nextRows.map(row => [R.keyOf(row), row]))};
  const dirty = Object.keys({...known, ...local}).filter(key => {
    if (key.startsWith('photo:') && (!ledger.photos || (!local[key] && !Object.hasOwn(photoBytes, known[key]?.record_id)))) return false;
    return !R.equal(local[key], known[key]);
  });
  const blockedDeletions = new Set(nextRows.filter(row => row.deleted &&
    dirty.some(key => key === R.keyOf(row) || isDescendant(graph[key],R.keyOf(row),graph))).map(R.keyOf));
  const applied = [];
  for (const row of nextRows) {
    const key = R.keyOf(row);
    const previous = known[key];
    known[key] = row;
    if (row.kind === 'photo' && !ledger.photos) continue;
    if (R.equal(row, local[key]) || (row.kind === 'photo' && row.deleted && !Object.hasOwn(photoBytes, row.record_id))) {
      delete conflicts[key];
      continue;
    }
    const structural = (row.deleted && ancestors(row,graph).some(parent => blockedDeletions.has(parent))) || dirty.some(other => {
      if (other === key) return false;
      if (row.deleted && isDescendant(graph[other], key, graph)) return true;
      return ancestors(row, graph).includes(other) && (!local[other] || row.deleted);
    });
    if (!adopt && (conflicts[key] || structural || (dirty.includes(key) && !R.equal(row, previous)))) {
      conflicts[key] = {row, reason:'changed'};
      continue;
    }
    if (row.kind === 'photo' && !row.deleted && !uris[row.record_id] && !user.photos?.some(photo => photo.id === row.record_id)) {
      throw new Error('Cloud photo requires a local copy');
    }
    applied.push(row);
  }
  for (const row of applied.sort(uploadOrder)) {
    if (row.kind === 'photo' && !row.deleted) photoBytes[row.record_id] = row.payload.bytes;
    user = R.apply(user, row, uris[row.record_id]);
  }
  return {ledger:{...ledger, known, conflicts, photoBytes}, user:R.orderHistory(user)};
}

function acknowledge(ledger, user, replies, uris) {
  const pending = {...ledger.pending};
  const known = {...ledger.known};
  const conflicts = {...ledger.conflicts};
  const failed = {...ledger.failed};
  const photoCleanup = [...ledger.photoCleanup];
  const actual = [];
  const byOperation = new Map(Object.entries(pending).map(([key, change]) => [change.operation_id, key]));
  for (const reply of replies) {
    const key = byOperation.get(reply.operation_id);
    const sent = pending[key];
    if (!sent) continue;
    delete pending[key];
    if (reply.status === 'invalid') {
      failed[key] = sent;
      continue;
    }
    if (reply.status === 'accepted') {
      const {operation_id, base_revision, ...value} = sent;
      if (!known[key] || known[key].revision < reply.applied_revision) known[key] = {...value, revision:reply.applied_revision};
      if (sent.kind === 'photo' && sent.deleted && reply.row?.deleted && !photoCleanup.includes(sent.record_id)) photoCleanup.push(sent.record_id);
    } else if (reply.status === 'parent_missing' || reply.status === 'children_exist' || !reply.row) {
      conflicts[key] = {row:reply.row, reason:reply.status};
    }
    if (reply.row) actual.push(reply.row);
  }
  const next = {...ledger, pending, known, conflicts, failed, photoCleanup};
  // A rejected create can be identical to a different device's accepted create.
  return mergeRemote(next, user, actual, uris);
}

function resolve(ledger, user, key, choice, photoUri) {
  const conflict = ledger.conflicts[key];
  if (!conflict) return {ledger, user};
  const conflicts = {...ledger.conflicts};
  const graph = {...ledger.known, ...localRows(user, ledger)};
  const root = graph[key] || conflict.row;
  const related = Object.keys(graph).filter(child => child === key || isDescendant(graph[child], key, graph));
  const photoBytes = {...ledger.photoBytes};

  if (choice === 'cloud' && root) {
    const use = related.map(child => ledger.known[child] || tombstone(graph[child]));
    for (const row of ancestors(root, graph).reverse().map(parent => ledger.known[parent]).filter(Boolean)) {
      user = R.apply(user, row);
    }
    for (const row of use.sort(uploadOrder)) {
      if (row.kind === 'photo' && !row.deleted) photoBytes[row.record_id] = row.payload.bytes;
      user = R.apply(user, row, photoUri);
    }
  }
  if (choice === 'device' && root && conflict.reason === 'parent_missing') {
    // Keeping this record also keeps its local ancestors, which stage from their tombstones.
    for (const parent of ancestors(root, graph)) delete conflicts[parent];
  }
  for (const member of related) delete conflicts[member];
  delete conflicts[key];
  return {ledger:{...ledger, conflicts, photoBytes}, user:R.orderHistory(user)};
}

function status(ledger, user) {
  if (!ledger || !user) return {pending:0, failed:0, conflicts:0};
  const local = localRows(user, ledger);
  const todo = new Set(Object.keys(ledger.pending));
  for (const key of new Set([...Object.keys(local), ...Object.keys(ledger.known)])) {
    const remote = ledger.known[key];
    if (key.startsWith('photo:') && (!ledger.photos || (!local[key] && !Object.hasOwn(ledger.photoBytes, remote?.record_id)))) continue;
    if (!R.equal(local[key], remote) && !ledger.conflicts[key] && !ledger.failed[key]) todo.add(key);
  }
  if (ledger.photos) {
    for (const photo of user.photos || []) if (photo.uri && !photo.deleting && !Object.hasOwn(ledger.photoBytes, photo.id)) todo.add(`photo:${photo.id}`);
    for (const row of Object.values(ledger.known)) {
      if (row.kind === 'photo' && !row.deleted && !Object.hasOwn(ledger.photoBytes, row.record_id)) todo.add(R.keyOf(row));
    }
  }
  return {pending:todo.size + ledger.photoCleanup.length, failed:Object.keys(ledger.failed).length,
    conflicts:Object.keys(ledger.conflicts).length};
}

function createRunner({bridge, api, uuid, photoIO, current, now = Date.now}) {
  const read = () => {
    const store = bridge.read();
    const ledger = current.select ? current.select(store) : selected(store, current.accountId);
    if (!current.valid() || ledger?.cloudId !== current.cloudId) throw new Error('Cloud sync paused');
    const user = ownedUser(store, ledger);
    if (!user) throw new Error('Cloud sync paused');
    return {ledger, user};
  };
  const commit = fn => bridge.write(store => {
    const ledger = current.select ? current.select(store) : selected(store, current.accountId);
    if (!current.valid() || ledger?.cloudId !== current.cloudId) return store;
    const user = ownedUser(store, ledger);
    if (!user) return store;
    const next = fn(ledger, user);
    return put(store, next.ledger, next.user);
  });
  const downloadable = async rows => {
    const {ledger,user} = read();
    if (!ledger.photos || !photoIO) return {};
    const out = {};
    for (const row of rows) {
      if (row?.kind === 'photo' && !row.deleted && !user.photos?.some(photo => photo.id === row.record_id)) {
        read();
        out[row.record_id] = await photoIO.download(ledger, row.record_id);
      }
    }
    return out;
  };
  async function push(changes) {
    read();
    let replies;
    try {
      replies = await api.push(current.cloudId, changes);
    } catch (error) {
      if (!['22023','23514','22P02','23502','23503'].includes(error.code)) throw error;
      if (changes.length > 1) {
        const middle = Math.ceil(changes.length / 2);
        await push(changes.slice(0,middle));
        await push(changes.slice(middle));
        return;
      }
      replies = [{operation_id:changes[0].operation_id,status:'invalid'}];
    }
    if (!Array.isArray(replies) || replies.length !== changes.length) throw new Error('Cloud response incomplete');
    const uris = await downloadable(replies.map(reply => reply.row));
    await commit((ledger,user) => acknowledge(ledger,user,replies,uris));
  }
  async function upload() {
    while (true) {
      const {ledger} = read();
      const changes = Object.values(ledger.pending).filter(change => ledger.photos || change.kind !== 'photo')
        .sort(uploadOrder).slice(0,LIMIT);
      if (!changes.length) return;
      await push(changes);
    }
  }
  async function pull() {
    let cursor = read().ledger.cursor;
    const changed = [];
    while (true) {
      read();
      const rows = await api.pull(current.cloudId, cursor, PAGE);
      if (rows.length) {
        const next = rows.at(-1).revision;
        if (!Number.isSafeInteger(next) || next <= cursor) throw new Error('Invalid cloud revision');
        changed.push(...rows);
        cursor = next;
      }
      if (rows.length < PAGE) break;
    }
    if (!changed.length) return;
    const latest = Object.values(Object.fromEntries(changed.map(row => [R.keyOf(row),row])));
    const uris = await downloadable(latest);
    await commit((value,user) => {
      const merged = mergeRemote(value,user,latest,uris);
      return {...merged, ledger:{...merged.ledger, cursor}};
    });
  }
  async function photos() {
    const value = read();
    if (!value.ledger.photos || !photoIO) return;
    for (const row of Object.values(value.ledger.known)) {
      const {ledger,user} = read();
      if (!ledger.photos) return;
      if (row.kind !== 'photo') continue;
      const local = user.photos?.find(photo => photo.id === row.record_id);
      if (row.deleted) {
        if (local && !ledger.conflicts[R.keyOf(row)]) {
          await commit((latest,person) => ({ledger:latest,user:R.apply(person,row)}));
        }
        continue;
      }
      if (Object.hasOwn(ledger.photoBytes,row.record_id)) continue;
      const uri = local?.uri || await photoIO.download(ledger,row.record_id);
      await commit((latest,person) => !latest.photos ? {ledger:latest} : ({
        user:local ? person : R.apply(person,row,uri),
        ledger:{...latest, photoBytes:{...latest.photoBytes,[row.record_id]:row.payload.bytes}},
      }));
    }
    for (const photo of read().user.photos || []) {
      const {ledger} = read();
      if (!ledger.photos) return;
      if (!photo.uri || photo.deleting || Object.hasOwn(ledger.photoBytes,photo.id)) continue;
      const bytes = await photoIO.upload(ledger,photo);
      await commit((latest,person) => {
        if (!latest.photos || !person.photos?.some(item => item.id === photo.id && !item.deleting)) {
          return {ledger:{...latest, photoCleanup:[...new Set([...latest.photoCleanup,photo.id])]}};
        }
        return {ledger:{...latest, photoBytes:{...latest.photoBytes,[photo.id]:bytes}}};
      });
    }
  }
  async function cleanup() {
    if (!photoIO) return;
    for (const id of read().ledger.photoCleanup) {
      const {ledger} = read();
      if (!ledger.photos) return;
      if (!ledger.known[`photo:${id}`] || ledger.known[`photo:${id}`]?.deleted) await photoIO.remove(ledger,id);
      await commit(latest => ({ledger:{...latest, photoCleanup:latest.photoCleanup.filter(value => value !== id)}}));
    }
  }
  return async function run() {
    await bridge.flush();
    await upload(); // complete any previous transmission with its original operation IDs
    await pull();
    await photos();
    await commit((ledger,user) => ({ledger:stage(ledger,user,uuid)}));
    await upload();
    await pull();
    await cleanup();
    const {ledger} = read();
    if (ledger.migration && !ledger.migration.verified) {
      const remote = await api.summary(ledger.cloudId);
      await commit((value,user) => {
        const rows = Object.values(value.known).filter(row => !row.deleted);
        const projected = localRows(user,value);
        const counts = status(value,user);
        const matches = rows.length === remote.active && rows.every(row =>
          (row.kind === 'photo' && !value.photos) || R.equal(row,projected[R.keyOf(row)]));
        const current = value.cursor === remote.revision;
        return {ledger:{...value, migration:{...value.migration, cloudCount:remote.active,
          verified:matches && current && !counts.pending && !counts.conflicts && !counts.failed}}};
      });
    }
    await commit((value,user) => {
      const counts = status(value,user);
      const completed = !counts.pending && !counts.conflicts && !counts.failed && (!value.migration || value.migration.verified);
      return {ledger:{...value, lastSuccess:completed ? now() : value.lastSuccess}, user:R.orderHistory(user)};
    });
  };
}

module.exports = {bindingKey, ledgers, selected, ownedUser, initial, put, detach, stage, mergeRemote, acknowledge, resolve, status, createRunner};
