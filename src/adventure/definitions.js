const rewards={
  movementGoal:{xp:20,daily:1,label:'Personal movement goal'},
  workout:{xp:100,daily:1,label:'Planned workout'},
  recovery:{xp:50,daily:1,label:'Recovery activity'},
  record:{xp:75,daily:1,label:'Comparable personal record'},
  skill:{xp:40,daily:1,label:'Skill practice'},
  cardio:{xp:60,daily:1,label:'Cardio activity'},
  checkin:{xp:30,daily:1,label:'Recovery check-in'},
  nutrition:{xp:30,daily:1,label:'Logged balanced meal'},
  hydration:{xp:25,daily:1,label:'Hydration goal'},
  review:{xp:40,daily:1,label:'Weekly review'},
  education:{xp:15,daily:1,label:'Guide opened'},
  prep:{xp:20,daily:1,label:'Meal prep, self-reported'},
  milestone:{xp:60,label:'Fitness milestone'},
};
const questRewards={daily:35,weekly:200,monthly:350,personal:50};

const tracks=[
  ['training','Training','workoutDays','planned training days','barbell-outline',[1,3,6,12,25,50,100]],
  ['strength','Strength','recordDays','days with a comparable strength record','flash-outline',[1,2,4,8,15,25]],
  ['skill','Skills','skillDays','skill-practice days','git-branch-outline',[1,3,5,10,20,40]],
  ['tree','Skills','skillsCompleted','skills verified','diamond-outline',[1,3,5,8,12,18,24]],
  ['cardio','Cardio','cardioDays','cardio days','footsteps-outline',[1,3,6,12,25,50]],
  ['mobility','Mobility','mobilityDays','days with logged mobility','flower-outline',[1,3,6,12,25,50]],
  ['recovery','Recovery','recoveryDays','recovery check-in days','heart-outline',[1,3,5,10,20,40,80]],
  ['nutrition','Nutrition','nutritionDays','meal logging days','restaurant-outline',[1,3,7,14,30,60,100]],
  ['consistency','Consistency','habitWeeks','weeks with two habit days','calendar-outline',[1,2,4,8,12,24,52]],
  ['education','Education','guides','distinct exercise guides opened','book-outline',[1,3,5,10,20,40,80]],
];
const catalog=tracks.flatMap(([id,category,metric,unit,icon,steps],trackIndex)=>steps.map((target,i)=>({
  id:`${id}-${target}`,name:`${target} ${unit}`,description:`Record ${target} ${unit} after joining Adventure.`,
  category,metric,unit,icon,target,badgeShape:3+(trackIndex+i)%8,tier:i<2?'Bronze':i<4?'Silver':i<6?'Gold':'Special',xp:i<2?60:i<4?90:i<6?130:200,
})));
const attributes=[
  {id:'strength',label:'Strength',metric:'recordDays',unit:'record day',factor:3},
  {id:'endurance',label:'Endurance',metric:'cardioDays',unit:'cardio day',factor:2},
  {id:'mobility',label:'Mobility',metric:'mobilityDays',unit:'mobility day',factor:2},
  {id:'skill',label:'Skill',metric:'skillsCompleted',unit:'verified skill',factor:4},
  {id:'consistency',label:'Consistency',metric:'habitWeeks',unit:'qualifying week',factor:4},
  {id:'recovery',label:'Recovery habits',metric:'recoveryDays',unit:'check-in day',factor:2},
];
const journeys=[
  {id:'foundation',name:'Foundation',description:'Build a routine of training, preparation and recovery.',stages:[
    ['Make a start','habitDays',2,'Use the existing plan or record a recovery check-in.'],
    ['Find your rhythm','habitWeeks',2,'Keep using the routines and habits that fit your week.'],
    ['Review what worked','reviewWeeks',1,'Open Progress reports and record a weekly review.'],
  ]},
  {id:'push',name:'Zero to First Push-up',description:'Practise a comfortable variation at your own pace.',tree:'push',stages:[
    ['Choose a starting point','skillDays',1,'Start with the wall or a stable incline.'],
    ['Build confidence','pushSkills',2,'Follow the push-up branch that suits your ability.'],
    ['One controlled rep','firstPush',1,'Log a full push-up only when it feels appropriate.'],
  ]},
  {id:'consistency',name:'Building Consistency',description:'Build weeks you can repeat.',stages:[
    ['Repeat a habit','habitWeeks',1,'Use existing workouts or recovery and preparation habits.'],
    ['Steady weeks','habitWeeks',3,'Your planned rest days are part of the routine.'],
    ['Reflect','reviewWeeks',2,'Review your logged activity and adjust your preferences.'],
  ]},
  {id:'strength',name:'Strength Foundations',description:'Build technique before adding resistance.',tree:'strength',stages:[
    ['Study a movement','guides',2,'Review setup and breathing in the exercise guides.'],
    ['Practise the pattern','strengthSkills',1,'Use a familiar exercise and comfortable load.'],
    ['Train consistently','workoutDays',4,'Follow your existing training plan.'],
  ]},
  {id:'mobility',name:'Mobility Journey',description:'Practise comfortable movement and recovery.',tree:'mobility',stages:[
    ['Gentle movement','mobilityDays',1,'Choose a short familiar mobility flow.'],
    ['Repeat comfortably','mobilityDays',4,'Keep a comfortable range and stop for pain.'],
    ['Check in','recoveryDays',3,'Use recovery notes to reflect on how you feel.'],
  ]},
  {id:'cardio',name:'Cardio Foundations',description:'Build an easy, repeatable cardio habit.',tree:'cardio',stages:[
    ['Find an easy pace','cardioDays',1,'Pick walking or a familiar machine.'],
    ['Repeat the route','cardioDays',4,'Choose a pace you can comfortably sustain.'],
    ['Reflect on energy','reviewWeeks',1,'Review your activity and recovery together.'],
  ]},
  {id:'muscle',name:'Lean Muscle Journey',description:'Focus on regular training, meals and recovery.',tree:'strength',stages:[
    ['Plan your meals','prepDays',1,'Use Fuel to plan a meal that fits your budget.'],
    ['Train the basics','workoutDays',4,'Follow the workouts you already planned.'],
    ['Keep recovery in view','recoveryDays',4,'Review your recovery before progressing.'],
  ]},
];
module.exports={rewards,questRewards,catalog,attributes,journeys};
