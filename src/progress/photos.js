const { validDate }=require('../nutrition/diary');
const poses=['Front','Side','Back','Unspecified'];
function photoMetadata(draft,today) {
  if(!validDate(draft.date)||draft.date>today)return {error:'Enter a photo date up to today.'};
  const pose=String(draft.pose||'Unspecified').trim().slice(0,40);
  if(!pose)return {error:'Enter a pose name.'};
  return {value:{date:draft.date,pose,notes:String(draft.notes||'').trim().slice(0,1500)}};
}
function savePhoto(user,id,patch) {
  return {...user,photos:(user.photos||[]).map(photo=>photo.id===id?{...photo,...patch}:photo)};
}
function removePhoto(user,id,uri) {
  return {...user,photos:(user.photos||[]).filter(photo=>photo.id!==id||photo.uri!==uri)};
}
function visiblePhotos(photos) {
  return (photos||[]).filter(photo=>photo?.id&&photo.uri)
    .slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||0)-(a.createdAt||0));
}
module.exports={poses,photoMetadata,savePhoto,removePhoto,visiblePhotos};
