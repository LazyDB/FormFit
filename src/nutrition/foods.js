const { foods: legacy } = require('../data');

const nutrientKeys = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'sugar', 'sodium', 'calcium', 'iron', 'potassium'];
const macroKeys = nutrientKeys.slice(0, 4);
const labels = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat', fibre: 'Fibre', sugar: 'Sugar', sodium: 'Sodium', calcium: 'Calcium', iron: 'Iron', potassium: 'Potassium' };
const nutrientUnit = key => key === 'kcal' ? 'kcal' : ['sodium', 'calcium', 'iron', 'potassium'].includes(key) ? 'mg' : 'g';

// Weights described by the original catalog. Unweighed household portions remain portions.
const meta = [
  [60,'g','Pantry','vegan',['gluten'],500,'dry oats porridge'],
  [250,'ml','Dairy','vegetarian',['milk'],1000,'dairy cow milk'],
  [1,'item','Produce','vegan',[],1,'fruit'],
  [15,'g','Pantry','vegan',['peanuts'],375,'spread'],
  [2,'item','Eggs','vegetarian',['eggs'],12,'egg'],
  [150,'g','Meat','omnivore',[],500,'raw chicken poultry'],
  [200,'g','Pantry','vegan',[],250,'cooked bhat rice cooked-pack'],
  [150,'g','Produce','vegan',[],500,'mixed frozen vegetables'],
  [150,'g','Dairy','vegetarian',['milk'],500,'yogurt yoghurt curd'],
  [2,'item','Bakery','vegan',['gluten'],16,'whole wheat sliced bread'],
  [1,'item','Produce','vegan',[],1,'fruit'],
  [150,'g','Pantry','vegan',[],250,'cooked lentils dal dhal daal ready to eat'],
  [150,'g','Chilled','vegan',['soy'],300,'firm tofu bean curd'],
  [10,'g','Pantry','vegan',[],null,'olive oil'],
  [95,'g','Seafood','pescatarian',['fish'],95,'canned tuna drained'],
  [200,'g','Pantry','vegan',['gluten'],250,'cooked pasta ready to eat'],
  [150,'g','Dairy','vegetarian',['milk'],250,'cottage cheese'],
  [100,'g','Produce','vegan',[],500,'frozen berries fruit'],
  [150,'g','Pantry','vegan',[],250,'cooked chickpeas chana drained'],
  [250,'g','Produce','vegan',[],null,'boiled cooked potato aloo'],
  [250,'ml','Pantry','vegan',['soy'],1000,'soy soya milk'],
  [30,'g','Pantry','vegan',['tree nuts'],200,'almond'],
  [100,'g','Meat','omnivore',[],500,'raw chicken poultry'],
];
const catalog = legacy.map((food, index) => {
  const [amount, unit, category, diet, allergens, pack, keywords] = meta[index];
  return { ...food, amount, unit, category, diet, allergens, pack, keywords, groceryId: index === 22 ? 'f5' : food.id,
    source: 'FormFit serving estimate' };
});

// USDA FoodData Central SR Legacy, per 100 g edible portion. Cooked rows are not dry-weight equivalents.
const usda = [
  ['quinoa-cooked', 'Quinoa, cooked', 168917, 120, 4.4, 21.3, 1.92, 2.8, 17, 1.49, 172],
  ['quinoa-dry', 'Quinoa, dry', 168874, 368, 14.12, 64.16, 6.07, 7, null, null, null],
  ['black-beans', 'Black beans, boiled', 173735, 132, 8.86, 23.71, 0.54, 8.7, null, null, null],
  ['carrot-raw', 'Carrots, raw', 170393, 41, 0.93, 9.58, 0.24, null, null, null, null],
];
for (const [id,name,fdc,kcal,protein,carbs,fat,fibre,calcium,iron,potassium] of usda) {
  catalog.push({ id, name, fdc, kcal, protein, carbs, fat, fibre, calcium, iron, potassium,
    amount: 100, unit: 'g', groceryId: id, category: id === 'carrot-raw' ? 'Produce' : 'Pantry',
    diet: 'vegan', allergens: [], source: 'USDA FoodData Central (SR Legacy)' });
}
const availability = { Omnivore: ['vegan','vegetarian','pescatarian','omnivore'], Vegetarian: ['vegan','vegetarian'], Vegan: ['vegan'], Pescatarian: ['vegan','vegetarian','pescatarian'] };
const index = new Map(catalog.map(food => [food.id, food]));
const canonical = id => {
  const food = index.get(id);
  return food && index.get(food.groceryId);
};
const asNumber = value => (typeof value === 'number' || (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim()))) && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
const numeric = (value, min, max) => asNumber(value) != null && Number(value) >= min && Number(value) <= max;

function units(food) {
  const choices = [{ id: 'serving', label: food.amount ? `Serving (${food.amount} ${food.unit})` : 'Serving', factor: 1 }];
  if (!food.amount) return choices;
  choices.push({ id: food.unit, label: { g: 'Grams', ml: 'Millilitres', item: 'Pieces' }[food.unit], factor: 1 / food.amount });
  if (food.unit === 'g') choices.push({ id: 'kg', label: 'Kilograms', factor: 1000 / food.amount });
  if (food.unit === 'ml') choices.push({ id: 'l', label: 'Litres', factor: 1000 / food.amount }, { id: 'cup', label: 'Australian cup (250 ml)', factor: 250 / food.amount });
  if (food.labelAmount > 0 && food.labelUnit === food.unit) choices.push({
    id: 'label', label: `Label serving (${food.labelAmount} ${food.unit})`, factor: food.labelAmount / food.amount,
  });
  return choices;
}

function portion(food, amount, unit) {
  const option = units(food).find(item => item.id === unit);
  if (!option || !numeric(amount, 0.001, 100000)) return null;
  const qty = Number(amount) * option.factor;
  return qty > 0 && qty <= 1000 ? qty : null;
}

function totals(entries) {
  const values = {};
  const missing = {};
  for (const key of nutrientKeys) { values[key] = 0; missing[key] = 0; }
  let cost = 0;
  for (const entry of entries) {
    const qty = asNumber(entry.qty) || 0;
    for (const key of nutrientKeys) {
      const value = asNumber(entry[key]);
      if (entry.missing?.includes(key)) missing[key]++;
      else if (value == null) missing[key]++;
      if (value != null) values[key] += value * qty;
    }
    cost += (asNumber(entry.cost) || 0) * qty;
  }
  return { ...values, cost, missing };
}

function foodAllowed(food, settings) {
  if (!food) return false;
  const diets = availability[settings.diet] || availability.Omnivore;
  const restrictions = settings.allergens || [];
  const candidates = [food.name, food.keywords || ''].join(' ').toLowerCase();
  return !!food && diets.includes(food.diet) && !restrictions.some(allergen => food.allergens?.includes(allergen)) &&
    (settings.exclusions || []).every(term => !candidates.includes(term.toLowerCase()));
}

function findFoods(foods, query) {
  const tokens = query.trim().toLowerCase().split(/\s+/);
  return foods.filter(food => tokens.every(token => `${food.name} ${food.keywords || ''}`.toLowerCase().includes(token)));
}

module.exports = { catalog, index, canonical, nutrientKeys, macroKeys, labels, nutrientUnit, asNumber, numeric, units, portion, totals, foodAllowed, findFoods };
