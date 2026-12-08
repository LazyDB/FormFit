function stableIds(records,prefix) {
  if(!Array.isArray(records))return records;
  const seen=new Set();
  const reserved=new Set(records.map(record=>record?.id));
  let changed=false;
  const next=records.map((record,index)=>{
    if(!record)return record;
    if(typeof record.id==='string'&&record.id&&!seen.has(record.id)){
      seen.add(record.id);
      return record;
    }
    let id=`${prefix}-${index}`;
    while(reserved.has(id))id+='-legacy';
    reserved.add(id);changed=true;
    return {...record,id};
  });
  return changed?next:records;
}

function restoreProgress(store){
  let changed=false;
  const users=store.users.map(user=>{
    if(!user)return user;
    const measurements=stableIds(user.measurements,'measurement');
    const photos=stableIds(user.photos,'photo');
    if(measurements===user.measurements&&photos===user.photos)return user;
    changed=true;
    return {...user,measurements,photos};
  });
  return changed?{...store,users}:store;
}

module.exports={restoreProgress};
