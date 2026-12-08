const ranks=[
  {name:'Rookie',level:1,color:'#B6C9D8',shape:3},
  {name:'Initiate',level:4,color:'#6EE9E4',shape:4},
  {name:'Challenger',level:9,color:'#79BFFF',shape:5},
  {name:'Athlete',level:16,color:'#D1FF63',shape:6},
  {name:'Elite',level:25,color:'#B1A0F5',shape:7},
  {name:'Champion',level:40,color:'#FFD27D',shape:8},
  {name:'Legend',level:65,color:'#F6A9C4',shape:9},
  {name:'Ascendant',level:100,color:'#F5F7FC',shape:10},
];
const curve={base:100,growth:15};
function threshold(level,config=curve){
  const n=Math.max(0,Math.floor(level)-1);
  const base=Number.isFinite(config.base)&&config.base>0?config.base:curve.base;
  const growth=Number.isFinite(config.growth)&&config.growth>=0?config.growth:curve.growth;
  return base*n+growth*n*(n-1)/2;
}
function progression(raw,config=curve){
  const xp=Number.isFinite(raw)?Math.max(0,Math.min(raw,Number.MAX_SAFE_INTEGER)):0;
  let lo=1,hi=2;
  while(threshold(hi,config)<=xp)hi*=2;
  while(lo+1<hi){const mid=Math.floor((lo+hi)/2);if(threshold(mid,config)<=xp)lo=mid;else hi=mid;}
  const at=threshold(lo,config),next=threshold(lo+1,config);
  const rank=ranks.filter(rank=>rank.level<=lo).at(-1);
  return {xp,level:lo,rank,nextRank:ranks.find(item=>item.level>lo)||null,at,next,progress:(xp-at)/(next-at)};
}
const cosmetics=[
  {id:'midnight',label:'Midnight',kind:'theme',color:'#6EE9E4',level:1},
  {id:'volt',label:'Volt',kind:'theme',color:'#D1FF63',level:4},
  {id:'aurora',label:'Aurora',kind:'theme',color:'#B1A0F5',level:9},
  {id:'solar',label:'Solar',kind:'theme',color:'#FFD27D',level:16},
  {id:'orbit',label:'Orbit',kind:'avatar',shape:6,level:1},
  {id:'summit',label:'Summit',kind:'avatar',shape:3,level:4},
  {id:'prism',label:'Prism',kind:'avatar',shape:4,level:9},
  {id:'halo',label:'Halo',kind:'border',level:1},
  {id:'double',label:'Double emblem',kind:'border',level:9},
  {id:'trail',label:'Trail Starter',kind:'title',level:1},
  {id:'builder',label:'Steady Builder',kind:'title',level:9},
  {id:'wayfinder',label:'Wayfinder',kind:'title',level:25},
  {id:'restkeeper',label:'Rest Keeper',kind:'title',achievement:'recovery-5'},
  {id:'technician',label:'Technique Keeper',kind:'title',achievement:'education-10'},
];
function unlockedCosmetics(level,earned){
  return cosmetics.filter(item=>item.level!=null?item.level<=level:earned.has(item.achievement));
}
module.exports={ranks,curve,threshold,progression,cosmetics,unlockedCosmetics};
