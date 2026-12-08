const assert = require('node:assert/strict');
const test = require('node:test');
const { NAV_ITEMS, dashboardColumns, navCaption, secondaryRoute } = require('../src/design/layout');

test('the dashboard stacks actions at narrow widths and increased system font sizes', () => {
  for (const width of [320, 360, 390, 430]) {
    assert.equal(dashboardColumns(width, 1), width === 320 ? 1 : 2);
    assert.equal(dashboardColumns(width, 1.5), 1);
  }
  assert.deepEqual(NAV_ITEMS.map(([name]) => name), ['Today','Train','Fuel','Progress','Profile']);
  assert.equal(navCaption('Progress',320,1.5), 'Stats');
  assert.equal(navCaption('Progress',430,1), 'Progress');
  assert.equal(navCaption('Profile',320,1.8), 'Me');
});

test('secondary navigation carries independent Fuel and Progress route data', () => {
  assert.deepEqual(secondaryRoute('Fuel', 'Diary', { logFood: true }), { tab: 'Fuel', fuel: { section: 'Diary', logFood: true } });
  assert.deepEqual(secondaryRoute('Fuel', 'Groceries'), { tab: 'Fuel', fuel: { section: 'Groceries' } });
  assert.deepEqual(secondaryRoute('Fuel', 'Recipes', { recipeId: 'recipe' }), { tab: 'Fuel', fuel: { section: 'Recipes', recipeId: 'recipe' } });
  assert.deepEqual(secondaryRoute('Progress', 'Recovery'), { tab: 'Progress', progress: 'Recovery' });
  assert.deepEqual(secondaryRoute('Progress', 'Skills'), { tab: 'Progress', progress: 'Skills' });
  assert.deepEqual(secondaryRoute('Train'), { tab: 'Train' });
});
