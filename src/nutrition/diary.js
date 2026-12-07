const E = require('../engine');
const F = require('./foods');
const categories = ['Breakfast','Lunch','Dinner','Snacks'];
const nutrition = user => user.nutrition || {};
const mealOf = entry => entry.meal || 'Unassigned';

function dateShift(date, amount) {
  const value = new Date(date + 'T12:00:00');
  value.setDate(value.getDate() + amount);
  return E.dateKey(value);
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00');
  return Number.isFinite(date.getTime()) && E.dateKey(date) === value;
}
function patchNutrition(user, fn) {
  const next = fn(nutrition(user));
  return { ...user, nutrition: next };
}
function patchDay(user, date, fn) {
  if (!validDate(date)) return user;
  return { ...user, days: { ...user.days, [date]: fn(E.getDay(user, date)) } };
}

function restoreDiaryData(store) {
  let changed = false;
  const users = store.users.map(user => {
    if (!user?.days) return user;
    let days = user.days;
    for (const [date, day] of Object.entries(user.days)) {
      if (!Array.isArray(day?.foods)) continue;
      const seen = new Set();
      const reserved = new Set(day.foods.map(food => food?.entryId));
      let patched = false;
      const foods = day.foods.map((food,index) => {
        if (!food) return food;
        if (typeof food.entryId === 'string' && food.entryId && !seen.has(food.entryId)) {
          seen.add(food.entryId);
          return food;
        }
        let entryId = `food-${date}-${index}`;
        while (reserved.has(entryId)) entryId += '-legacy';
        reserved.add(entryId);
        patched = true;
        return {...food,entryId};
      });
      if (patched) {
        if (days === user.days) days = {...user.days};
        days[date] = {...day,foods};
      }
    }
    if (days === user.days) return user;
    changed = true;
    return {...user,days};
  });
  return changed ? {...store,users} : store;
}

function snapshot(food, qty, meal, id, portionInfo) {
  return {
    id: food.id, entryId: id || E.uid(), name: food.name, qty, meal,
    ...Object.fromEntries(F.nutrientKeys.map(key => [key, F.asNumber(food[key])])),
    cost: F.asNumber(food.cost), amount: food.amount, unit: food.unit, source: food.source,
    labelAmount: food.labelAmount, labelUnit: food.labelUnit, code:food.code, picture:food.picture, missing: food.missing ? [...food.missing] : undefined,
    portionInfo,
  };
}

function addEntries(user, date, entries) {
  if (!entries.length) return user;
  return patchDay(user, date, day => ({ ...day, foods: [...day.foods, ...entries] }));
}
function editEntry(user, date, id, change) {
  return patchDay(user, date, day => ({ ...day, foods: day.foods.flatMap(food => food.entryId !== id ? [food] : change ? [{ ...food, ...change, entryId: id }] : []) }));
}
function copyEntries(user, source, dest, meal, toMeal) {
  if (!validDate(source) || !validDate(dest) || source === dest) return user;
  const copy = E.getDay(user, source).foods.filter(entry => !meal || mealOf(entry) === meal)
    .map(entry => ({ ...entry, meal: toMeal || mealOf(entry), entryId: E.uid(), planRef:undefined }));
  return addEntries(user, dest, copy);
}
function rememberFood(user, food) {
  return patchNutrition(user, n => ({ ...n, recent: [
    { ...food }, ...(n.recent || []).filter(item => item.id !== food.id),
  ].slice(0, 25) }));
}
function toggleFood(user, food) {
  return patchNutrition(user, n => {
    const saved = n.favouriteFoods || [];
    return { ...n, favouriteFoods: saved.some(item => item.id === food.id) ? saved.filter(item => item.id !== food.id) : [...saved, { ...food }] };
  });
}
function saveCombo(user, date, meal, label) {
  const entries = E.getDay(user, date).foods.filter(entry => mealOf(entry) === meal);
  if (!entries.length || !label.trim()) return user;
  return patchNutrition(user, n => ({ ...n, combos: [...(n.combos || []), { id: E.uid(), label: label.trim(), entries: entries.map(entry => ({ ...entry })) }] }));
}
function hydrate(user, date, amount) {
  return patchDay(user, date, day => ({ ...day, water: Math.max(0, Math.min(20000, (Number(day.water) || 0) + amount)) }));
}

module.exports = { categories, nutrition, mealOf, dateShift, validDate, restoreDiaryData, patchNutrition, patchDay, snapshot, addEntries, editEntry, copyEntries, rememberFood, toggleFood, saveCombo, hydrate };
