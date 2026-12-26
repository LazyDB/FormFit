const {ledgers} = require('./sync');

const ownership = store => store?.cloud?.localOwners || {};
const accountKey = identity => identity.scope;
const details = (store, identity) => store?.cloud?.localAccounts?.[accountKey(identity)] || {};

function profileOwner(store, id) {
  const owner = ownership(store)[id];
  if (owner) return owner;
  const existing = Object.values(ledgers(store)).find(ledger => ledger.localId === id);
  return existing && {id:existing.accountId,scope:existing.scope};
}
function isOwned(store, id, identity) {
  if (!identity || !id) return false;
  const owner = profileOwner(store,id);
  return !!owner && (owner.scope ? owner.scope === identity.scope : owner.id === identity.id);
}
function accountProfiles(store, identity) {
  return (store?.users || []).filter(person => isOwned(store,person.id,identity));
}
function legacyProfiles(store) {
  return (store?.users || []).filter(person => !profileOwner(store,person.id));
}
function selectProfile(store, identity) {
  const profiles = accountProfiles(store,identity);
  const id = identity && details(store,identity).activeId;
  return profiles.find(person => person.id === id) ||
    profiles.find(person => person.id === store.activeId) || profiles[0];
}
function editAccount(store, identity, changes) {
  const key = accountKey(identity);
  return {...store,cloud:{...store.cloud,localAccounts:{
    ...store.cloud?.localAccounts,[key]:{...details(store,identity),...changes},
  }}};
}
function assignProfile(store, identity, id, options = {}) {
  if (!store?.users.some(person => person.id === id)) return store;
  if (profileOwner(store,id) && !isOwned(store,id,identity)) return store;
  const scoped = {...store,activeId:id,cloud:{...store.cloud,
    localOwners:{...ownership(store),[id]:{id:identity.id,scope:identity.scope}},
  }};
  return editAccount(scoped,identity,{activeId:id,...options});
}
function addProfile(store, identity, user, options) {
  if (store.users.some(person => person.id === user.id)) return store;
  return assignProfile({...store,users:[...store.users,user]},identity,user.id,options);
}
function clearProfile(store, identity, id) {
  const next = selectProfile(store,identity);
  return editAccount(store,identity,{activeId:next?.id || null,
    ...(details(store,identity).healthStep === id && {healthStep:null})});
}

module.exports = {details, isOwned, accountProfiles, legacyProfiles, selectProfile, editAccount, assignProfile, addProfile, clearProfile};
