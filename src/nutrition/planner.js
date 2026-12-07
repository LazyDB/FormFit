const F = require('./foods');
const R = require('./recipes');
const D = require('./diary');
const { dateKey } = require('../engine');

const currencies = ['AUD','NZD','USD','GBP','EUR','INR','NPR'];
const equipment = ['Stovetop','Microwave','Toaster'];
const allergies = ['gluten','milk','eggs','peanuts','tree nuts','fish','soy'];
const dietOptions = ['Omnivore','Vegetarian','Vegan','Pescatarian'];
const cuisines = ['Nepali-inspired','Indian-inspired','Asian-inspired','Western','Latin-inspired'];
const slots = { 2: ['Lunch','Dinner'], 3: ['Breakfast','Lunch','Dinner'], 4: ['Breakfast','Lunch','Dinner','Snacks'] };

function settings(user, target) {
  const saved = D.nutrition(user).planner || {};
  return { diet: dietOptions.includes(user.profile.diet) ? user.profile.diet : 'Omnivore',
    currency:'AUD', budget:Number(user.profile.budget) || 0, meals:3, servings:1,
    maxTime:35, level:'Beginner', equipment, allergens:[], exclusions:[], cuisines:[], batch:false,
    ...saved, kcal:saved.kcal ?? target?.kcal, protein:saved.protein ?? target?.protein };
}
function validate(options) {
  if (!currencies.includes(options.currency) || !F.numeric(options.budget, 0, 100000)) return 'Enter a valid weekly budget and currency.';
  if (!F.numeric(options.kcal, 1600, 5000) || !F.numeric(options.protein, 0, 300)) return 'Enter valid daily calories (1,600–5,000) and protein (0–300 g).';
  if (!slots[options.meals] || !F.numeric(options.servings, 1, 12) || !Number.isInteger(Number(options.servings)) ||
      !F.numeric(options.maxTime, 5, 180)) return 'Select 2–4 meals, 1–12 servings and 5–180 minutes.';
  return '';
}
function fits(recipe, options, slot) {
  return (slot === 'Snacks' ? recipe.meal === 'Snack' : slot === 'Breakfast' ? recipe.meal === 'Breakfast' : recipe.meal === 'Main') &&
    recipe.prep + recipe.cook <= Number(options.maxTime) &&
    (recipe.equipment === 'No cook' || options.equipment.includes(recipe.equipment)) &&
    (options.level !== 'Beginner' || recipe.prep <= 8) &&
    recipe.items.length > 0 && recipe.items.every(item => F.foodAllowed(F.index.get(item.id) || item.food, options));
}
function weekKey(date) {
  const weekday = new Date(date + 'T12:00:00').getDay();
  return D.dateShift(date, -(weekday + 6) % 7);
}

function usablePantry(pantry, date) {
  const today = dateKey();
  const earliest = date && date > today ? date : today;
  return pantry.filter(item => !item.expiry || item.expiry >= earliest);
}

function grocery(plan, pantry = [], overrides = {}, additions = []) {
  const rows = new Map();
  const usable = usablePantry(pantry, plan.start);
  for (const day of plan.days) {
    for (const meal of day.meals) {
      for (const item of meal.items) {
        const food = F.canonical(item.id);
        if (!food || item.unit !== food.unit || !F.numeric(item.amount, 0.001, 100000)) continue;
        const row = rows.get(food.id) || { id:food.id, name:food.name, category:food.category, unit:food.unit, needed:0,
          pack:food.pack, price:plan.currency === 'AUD' && food.cost != null && food.pack ? food.cost * food.pack / food.amount : null,
          unitPrice:plan.currency === 'AUD' && food.cost != null ? food.cost / food.amount : null };
        row.needed += item.qty * item.amount * Number(plan.servings);
        rows.set(food.id,row);
      }
    }
  }
  for (const extra of additions) {
    const prior = rows.get(extra.id);
    if (prior && prior.unit === extra.unit) prior.needed += Number(extra.needed);
    else rows.set(extra.id,{...extra,price:extra.currency && extra.currency!==plan.currency ? null : extra.price});
  }
  return [...rows.values()].map(row => {
    const override = overrides[row.id] || {};
    const stock = usable.filter(item => item.foodId === row.id && item.unit === row.unit)
      .reduce((sum,item) => sum + (F.asNumber(item.quantity) || 0),0);
    const needed = F.asNumber(override.needed) ?? row.needed;
    const toBuy = Math.max(0, needed - stock);
    const pack = F.asNumber(override.pack) || row.pack;
    const price = F.asNumber(override.price) ?? (override.pack && row.unitPrice != null ? pack * row.unitPrice : row.price);
    const packages = pack ? Math.ceil(toBuy / pack - 1e-9) : null;
    return { ...row, needed, stock:Math.min(stock, needed), toBuy, pack, price, packages,
      consumedCost: pack && price != null ? needed * price / pack : row.unitPrice == null ? null : needed * row.unitPrice,
      purchaseCost: toBuy === 0 ? 0 : packages != null && price != null ? packages * price : null };
  }).sort((a,b)=>a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}
function budget(rows) {
  return rows.reduce((sum,row)=>({
    purchase:sum.purchase+(row.purchaseCost ?? 0),
    consumption:sum.consumption+(row.consumedCost ?? 0),
    unpriced:sum.unpriced+Number(row.purchaseCost == null),
    unpricedConsumption:sum.unpricedConsumption+Number(row.consumedCost == null),
  }), {purchase:0,consumption:0,unpriced:0,unpricedConsumption:0});
}

function ingredientCost(item,currency,prices={}) {
  const override=prices[item.groceryId || item.id];
  if (F.numeric(override?.pack,.001,100000) && F.numeric(override?.price,0,100000) && F.numeric(item.amount,.001,100000)) {
    return item.amount*item.qty*Number(override.price)/Number(override.pack);
  }
  return currency==='AUD' && F.asNumber(item.cost)!=null ? item.cost*item.qty : null;
}
function mealCost(items,currency,prices) {
  return items.reduce((summary,item)=>{
    const cost=ingredientCost(item,currency,prices);
    return {value:summary.value+(cost??0),missing:summary.missing+Number(cost==null)};
  },{value:0,missing:0});
}

function choose({ slot, options, recipes, pantry, day, previous, used, spent, prices }) {
  const weight = slot === 'Snacks' ? .12 : options.meals === 4 ? .88 / 3 : 1 / options.meals;
  const calorieGoal = Number(options.kcal) * weight;
  const proteinGoal = Number(options.protein) * weight;
  const budgetGoal = Number(options.budget) * weight / 7 / Number(options.servings);
  const stock = new Map();
  for (const item of pantry) stock.set(item.foodId,(stock.get(item.foodId) || 0)+Number(item.quantity));
  const candidates = recipes.filter(recipe => fits(recipe, options, slot)).map(recipe => {
    const initial = R.recipeItems(recipe);
    const base = F.totals(initial);
    if (base.missing.kcal || base.missing.protein || !base.kcal) return null;
    const portion = Math.round(Math.min(2, Math.max(.65, calorieGoal / base.kcal)) * 20) / 20;
    const items = R.recipeItems(recipe,portion);
    const nutrition = F.totals(items);
    const cost=mealCost(items,options.currency,prices);
    const overlap = items.reduce((sum,item)=>sum + Number((stock.get(item.groceryId) || 0) > 0),0) / items.length;
    const repeats = used.get(recipe.id) || 0;
    const ranking = Math.abs(nutrition.kcal-calorieGoal)/100 + Math.max(0,proteinGoal-nutrition.protein)/6 +
      (Math.max(0,cost.value-budgetGoal) * (spent > Number(options.budget) ? 4 : 2) + cost.missing) +
      (options.cuisines.length && !options.cuisines.includes(recipe.cuisine) ? 2 : 0) -
      overlap * 1.4 + (options.batch && recipe.batch ? (repeats > 0 && repeats < 3 ? -.8 : repeats * .25) : repeats * .75) +
      (previous === recipe.id ? 30 : 0) + recipe.prep/100 + (day % 3)*recipe.cook/1000;
    return { recipeId:recipe.id, name:recipe.name, slot, portion, items, locked:false, recipe:{steps:recipe.steps,storage:recipe.storage}, ranking };
  }).filter(Boolean).sort((a,b)=>a.ranking-b.ranking || a.name.localeCompare(b.name));
  return candidates.find(candidate=>candidate.recipeId!==previous) || candidates[0];
}

function generate(start, options, pantry = [], previous, customRecipes = [], prices = {}) {
  const error = validate(options);
  if (error) return {error};
  const recipes = [...R.recipes,...customRecipes];
  pantry = usablePantry(pantry,start);
  const selectedSlots = slots[options.meals];
  const used = new Map();
  let spent = 0;
  const days = [];
  for (let day = 0; day < 7; day++) {
    const date = D.dateShift(start,day);
    const meals = [];
    const old = previous?.days.find(value=>value.date===date);
    if (old?.meals.some(meal=>meal.locked && !selectedSlots.includes(meal.slot))) return {error:'Unlock meals in slots that would be removed first.'};
    for (const slot of selectedSlots) {
      const prior = old?.meals.find(meal=>meal.slot===slot);
      if (prior?.locked && !prior.items.every(item=>F.foodAllowed(item,options))) return {error:'A locked meal conflicts with your new food exclusions. Unlock it first.'};
      const meal = prior?.locked ? prior : choose({slot,options,recipes,pantry,day,previous:prior?.recipeId,used,spent,prices});
      if (!meal) return {error:`No suitable ${slot.toLowerCase()} recipes match these settings. Adjust time or equipment, or add a suitable recipe.`};
      used.set(meal.recipeId,(used.get(meal.recipeId)||0)+1);
      spent += mealCost(meal.items,options.currency,prices).value * Number(options.servings);
      for(const ingredient of meal.items) {
        let remaining=ingredient.amount*ingredient.qty*Number(options.servings);
        pantry=pantry.map(item=>{
          if(item.foodId!==ingredient.groceryId||item.unit!==ingredient.unit||!remaining)return item;
          const used=Math.min(Number(item.quantity),remaining);
          remaining-=used;
          return {...item,quantity:Number(item.quantity)-used};
        });
      }
      meals.push(meal);
    }
    days.push({date,meals});
  }
  return {plan:{start,days,currency:options.currency,servings:Number(options.servings),budget:Number(options.budget),
    kcal:Number(options.kcal),protein:Number(options.protein),options}};
}
function patchMeal(plan,date,slot,fn) {
  return {...plan,days:plan.days.map(day=>day.date===date?{...day,meals:day.meals.map(meal=>meal.slot===slot?fn(meal):meal)}:day)};
}
function regenerate(plan,date,slot,pantry,customRecipes,prices={}) {
  const prior = plan.days.find(day=>day.date===date)?.meals.find(meal=>meal.slot===slot);
  if (!prior || prior.locked) return {error:'Unlock this meal before replacing it.'};
  const meal = choose({slot,options:plan.options,recipes:[...R.recipes,...customRecipes],pantry:usablePantry(pantry,date),day:0,previous:prior.recipeId,used:new Map(),spent:0,prices});
  if (!meal || meal.recipeId===prior.recipeId) return {error:'No other suitable recipe matches this slot and your settings.'};
  return {plan:patchMeal(plan,date,slot,()=>meal)};
}
function substitute(plan,date,slot,index,id) {
  const food = F.index.get(id);
  if (!F.foodAllowed(food,plan.options)) return plan;
  return patchMeal(plan,date,slot,meal=>{
    const old = meal.items[index];
    if (meal.locked || !old || !R.substitutions[old.id]?.includes(id)) return meal;
    const qty = old.unit === food.unit ? old.qty * old.amount / food.amount : old.qty;
    return {...meal,substituted:true,items:meal.items.map((item,i)=>i===index?{...food,qty}:item)};
  });
}

module.exports = { currencies,equipment,allergies,dietOptions,cuisines,settings,validate,fits,weekKey,usablePantry,grocery,budget,mealCost,generate,patchMeal,regenerate,substitute };
