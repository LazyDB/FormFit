const F = require('./foods');

const storage = {
  hot: 'Divide leftovers into shallow containers and refrigerate promptly. Reheat once until steaming hot. Follow local food-safety guidance, especially for cooked rice.',
  cold: 'Keep chilled ingredients refrigerated. Pack cold or assemble just before eating.',
  fresh: 'Assemble just before eating and refrigerate any unused chilled ingredients promptly.',
};

// Original instructions. Quantities are catalog servings for one person. Catalog labels specify raw or cooked.
const entries = [
  ['banana-oats','Banana peanut porridge','Breakfast','Western','Stovetop',3,6,[[0,1],[1,1],[2,1],[3,1]],'Simmer the oats and milk, stirring until soft.|Slice the banana over the bowl and swirl in peanut butter.'],
  ['berry-oats','Warm berry soy oats','Breakfast','Western','Microwave',3,5,[[0,1],[20,1],[17,1]],'Microwave oats and soy milk in a large bowl, stirring halfway through.|Heat the berries through and spoon them over the oats.'],
  ['apple-oats','Apple almond porridge','Breakfast','Western','Stovetop',5,7,[[0,1],[1,1],[10,1],[21,.5]],'Dice the apple and simmer it with oats and milk.|Chop the almonds and scatter them over the softened porridge.'],
  ['overnight-banana','Banana soy overnight oats','Breakfast','Western','No cook',6,0,[[0,1],[20,1],[2,1],[3,.5]],'Stir the oats, soy milk and peanut butter in a covered bowl.|Refrigerate overnight and slice the banana on top before eating.'],
  ['overnight-berry','Berry yoghurt overnight oats','Breakfast','Western','No cook',6,0,[[0,1],[8,1],[1,.5],[17,.5]],'Loosen the yoghurt with milk and stir in oats.|Cover and chill overnight. Add berries prepared according to their package directions.'],
  ['apple-yoghurt','Apple yoghurt crunch','Breakfast','Western','No cook',6,0,[[8,1],[10,1],[21,.5],[0,.5]],'Core and dice the apple.|Layer apple and yoghurt, then add oats and chopped almonds just before serving.'],
  ['banana-toast','Banana peanut toast','Breakfast','Western','Toaster',4,3,[[9,1],[3,1],[2,1]],'Toast the bread until golden.|Spread with peanut butter and top with banana slices.'],
  ['cottage-apple-toast','Cottage cheese and apple toast','Breakfast','Western','Toaster',5,3,[[9,1],[16,1],[10,1]],'Toast the bread and spread cottage cheese over it.|Top with thin apple slices or eat the apple on the side.'],
  ['egg-veg-toast','Vegetable scramble toast','Breakfast','Western','Stovetop',4,8,[[4,1],[7,.5],[9,1],[13,.3]],'Heat the oil and cook the vegetables until hot.|Stir in beaten eggs until set, then serve on the bread.'],
  ['tofu-scramble','Tofu and vegetable scramble','Breakfast','Asian-inspired','Stovetop',5,8,[[12,1],[7,.6],[9,1],[13,.5]],'Crumble the tofu with a fork.|Cook the vegetables until hot, fold in tofu and serve with bread.'],
  ['aloo-egg','Aloo and egg skillet','Breakfast','Nepali-inspired','Stovetop',6,10,[[19,.8],[4,1],[13,.5]],'Dice the boiled potato and brown the pieces in oil.|Crack in the eggs, cover the pan and cook until the eggs are set.'],
  ['chana-toast','Smashed chickpea toast','Breakfast','Indian-inspired','Toaster',7,3,[[18,1],[9,1],[13,.4]],'Mash the drained chickpeas with oil and a little water.|Toast the bread and spread the chickpeas evenly over both slices.'],
  ['chicken-dal','Chicken dal bhat bowl','Main','Nepali-inspired','Stovetop',8,16,[[22,1],[11,.75],[6,1],[7,1],[13,.5]],'Dice the chicken separately and cook it through in oil.|Simmer the lentils with a little water, heat the vegetables and rice, then serve together.'],
  ['tofu-dal','Tofu dal bhat bowl','Main','Nepali-inspired','Stovetop',7,13,[[12,1],[11,.75],[6,1],[7,.75],[13,.5]],'Pat the tofu dry and brown cubes in oil.|Heat the lentils with enough water to make a loose dal and serve with hot rice, vegetables and tofu.'],
  ['aloo-chana','Aloo chana bowl','Main','Indian-inspired','Stovetop',6,10,[[19,1],[18,1],[7,.75],[13,.5]],'Cut the cooked potato into chunks and brown in oil.|Add chickpeas and vegetables with a splash of water; cook until everything is hot.'],
  ['lentil-potato-soup','Potato and lentil soup','Main','Western','Stovetop',7,12,[[19,.8],[11,1.2],[7,1],[13,.5]],'Mash half the potato and add it to a pot with lentils and water.|Stir in vegetables and the remaining diced potato, then simmer until hot and thickened.'],
  ['lentil-pasta','Lentil and vegetable pasta','Main','Western','Stovetop',6,10,[[15,1],[11,1],[7,1],[13,.5]],'Simmer lentils and vegetables with a little water until hot.|Stir in cooked pasta and coat it with oil and the lentil mixture.'],
  ['tuna-pasta','Tuna and vegetable pasta','Main','Western','Stovetop',5,9,[[14,1],[15,1],[7,.8],[13,.5]],'Heat vegetables in a pan and loosen with a spoonful of water.|Add cooked pasta and fold in drained tuna near the end.'],
  ['tuna-potatoes','Warm tuna potato plate','Main','Western','Stovetop',5,8,[[14,1],[19,1],[7,1],[13,.5]],'Slice the boiled potatoes and heat them with the vegetables.|Flake drained tuna over the plate and finish with oil.'],
  ['tuna-rice','Tuna and rice lunch bowl','Main','Asian-inspired','Microwave',5,5,[[14,1],[6,1],[7,1],[13,.4]],'Heat the rice and vegetables thoroughly according to package instructions.|Stir in the drained tuna and finish with oil.'],
  ['chicken-rice','Chicken vegetable rice bowl','Main','Asian-inspired','Stovetop',7,15,[[5,1],[6,1],[7,1],[13,.5]],'Slice the raw chicken on a separate board and cook it through.|Heat the vegetables and cooked rice, then divide between bowls and top with chicken.'],
  ['chicken-pasta','Chicken and carrot pasta','Main','Western','Stovetop',8,15,[[22,1.25],[15,1],['carrot-raw',1],[13,.5]],'Grate the carrot and set it aside.|Cook diced chicken through in oil, add carrot until tender and toss with hot pasta.'],
  ['chicken-potato','Chicken and potato skillet','Main','Western','Stovetop',7,17,[[5,1],[19,1],[7,.8],[13,.5]],'Brown diced raw chicken in oil and cook through.|Add small pieces of boiled potato and vegetables, then heat thoroughly.'],
  ['chicken-quinoa','Chicken quinoa bowl','Main','Western','Stovetop',8,15,[[22,1.5],['quinoa-cooked',1.8],[7,1],[13,.5]],'Cook sliced chicken through in oil.|Warm the quinoa and vegetables and serve them under the chicken.'],
  ['tofu-rice','Golden tofu rice bowl','Main','Asian-inspired','Stovetop',7,12,[[12,1.25],[6,1],[7,1],[13,.5]],'Pat tofu dry, cube it and brown it on two sides.|Serve over heated rice with cooked vegetables.'],
  ['tofu-quinoa','Tofu and quinoa skillet','Main','Western','Stovetop',7,12,[[12,1],['quinoa-cooked',1.8],[7,1],[13,.5]],'Break tofu into bite-sized chunks and brown in oil.|Add vegetables, heat thoroughly, then fold in cooked quinoa.'],
  ['tofu-potato','Potato tofu hash','Main','Nepali-inspired','Stovetop',7,12,[[12,1],[19,1],[7,.7],[13,.5]],'Dice the boiled potatoes and brown them in a thin layer of oil.|Add crumbled tofu and vegetables and heat until the vegetables are cooked.'],
  ['black-bean-rice','Black bean rice bowl','Main','Latin-inspired','Stovetop',5,9,[['black-beans',1.7],[6,1],[7,.8],[13,.5]],'Warm cooked black beans with water until they begin to soften.|Fold in hot vegetables and spoon over cooked rice.'],
  ['black-bean-potato','Black bean potato smash','Main','Latin-inspired','Stovetop',6,10,[['black-beans',1.5],[19,1],[7,.8],[13,.5]],'Roughly crush the cooked potatoes in the pan.|Add black beans and vegetables, then heat through and serve.'],
  ['chickpea-quinoa','Chickpea quinoa bowl','Main','Indian-inspired','Stovetop',6,9,[[18,1],['quinoa-cooked',1.8],[7,1],[13,.5]],'Heat chickpeas and vegetables with a little water until steaming.|Toss with cooked quinoa and finish with oil.'],
  ['chickpea-eggs','Chickpea and egg rice bowl','Main','Indian-inspired','Stovetop',6,11,[[18,.8],[4,1],[6,.85],[7,.7],[13,.4]],'Cook vegetables and chickpeas in oil.|Stir in beaten eggs until set and serve over heated rice.'],
  ['egg-rice','Vegetable egg fried rice','Main','Asian-inspired','Stovetop',5,10,[[4,1],[6,1],[7,1],[13,.5]],'Cook vegetables through in oil and add cooked rice.|Push rice aside, cook the beaten eggs until set and fold everything together.'],
  ['egg-pasta','Egg and vegetable pasta skillet','Main','Western','Stovetop',5,11,[[4,1],[15,1],[7,1],[13,.5]],'Heat the vegetables and cooked pasta in a pan.|Pour in beaten eggs and stir over medium-low heat until set.'],
  ['cottage-potato','Cottage cheese loaded potato','Main','Western','Microwave',5,6,[[16,1.2],[19,1.2],[7,.8]],'Heat the cooked potato and vegetables until steaming.|Split the potato and add cottage cheese after heating.'],
  ['peanut-tofu-pasta','Peanut tofu pasta','Main','Asian-inspired','Stovetop',7,12,[[12,1],[15,1],[7,.8],[3,1],[13,.3]],'Brown the tofu and cook the vegetables through.|Loosen peanut butter with warm water, then toss it with the hot pasta, tofu and vegetables.'],
  ['carrot-chana','Carrot and chickpea mash','Main','Indian-inspired','Stovetop',6,10,[[18,1.2],['carrot-raw',1],[9,1],[13,.5]],'Grate the carrot and soften it in oil.|Warm and partly mash the chickpeas with the carrot, then serve with bread.'],
  ['yoghurt-berries','Greek yoghurt and berries','Snack','Western','No cook',4,0,[[8,1],[17,.8],[21,.4]],'Prepare the berries as directed on the packet.|Spoon them over chilled yoghurt and top with chopped almonds.'],
  ['soy-almond','Soy milk and almond snack','Snack','Western','No cook',2,0,[[20,1],[21,1],[10,1]],'Pour chilled soy milk into a glass.|Portion out almonds and slice the apple just before serving.'],
  ['cottage-banana','Banana cottage cheese bowl','Snack','Western','No cook',4,0,[[16,1],[2,1],[21,.35]],'Slice the banana into a bowl.|Add cottage cheese and finish with chopped almonds.'],
  ['apple-peanut-dippers','Apple peanut dippers','Snack','Western','No cook',4,0,[[10,1],[3,1],[20,.6]],'Core the apple and cut it into wedges.|Serve with peanut butter for dipping and soy milk on the side.'],
  ['carrot-chickpea-dip','Carrot and chickpea dip plate','Snack','Indian-inspired','No cook',8,0,[['carrot-raw',1],[18,.65],[13,.4],[9,.5]],'Mash the chickpeas with oil and a little water.|Cut carrots into sticks and serve with dip and bread.'],
];

const substitutions = {
  f1: ['f20'], f4: ['f12'], f5: ['f12','f18'], f22: ['f12','f18'], f6: ['quinoa-cooked','f19'],
  f8: ['f16'], f12: ['f18','black-beans'], f14: ['f18','f12'], f15: ['f6'], f18: ['black-beans','f11'],
  f19: ['quinoa-cooked','f6'], 'quinoa-cooked': ['f6'], 'black-beans': ['f18','f11'],
};
const recipes = entries.map(([id,name,meal,cuisine,equipment,prep,cook,items,steps]) => ({
  id,name,meal,cuisine,equipment,prep,cook,servings:1, items:items.map(([id,qty])=>({id:typeof id==='number'?`f${id}`:id,qty})), steps:steps.split('|'),
  storage: storage[cook ? 'hot' : equipment === 'No cook' ? 'cold' : 'fresh'], batch: equipment === 'Stovetop' && meal === 'Main',
}));
const recipeIndex = new Map(recipes.map(recipe => [recipe.id, recipe]));
function recipeItems(recipe, servings = 1) {
  if (!F.numeric(servings, .01, 100) || !F.numeric(recipe.servings, 1, 100)) return [];
  return recipe.items.flatMap(item => {
    const food = F.index.get(item.id) || item.food;
    return food ? [{...food,qty:item.qty * Number(servings) / recipe.servings}] : [];
  });
}
function recipeInfo(recipe) {
  const items = recipeItems(recipe);
  return { totals: F.totals(items), allergens: [...new Set(items.flatMap(item => item.allergens || []))],
    diet: ['omnivore','pescatarian','vegetarian','vegan'].find(diet => items.some(item => item.diet === diet)) || 'Unverified' };
}

module.exports = { recipes, recipeIndex, recipeItems, recipeInfo, substitutions };
