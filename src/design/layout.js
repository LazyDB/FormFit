const NAV_ITEMS = [
  ['Today', 'home-outline'], ['Train', 'barbell-outline'], ['Fuel', 'restaurant-outline'],
  ['Progress', 'stats-chart-outline'], ['Profile', 'person-outline'],
];

function dashboardColumns(width, fontScale) {
  return width < 350 || fontScale >= 1.35 ? 1 : 2;
}

function navCaption(tab, width, fontScale) {
  if (width * 1.15 < 320 * fontScale) {
    if (tab === 'Progress') return 'Stats';
    if (tab === 'Profile' && fontScale >= 1.7) return 'Me';
  }
  return tab;
}

function secondaryRoute(tab, section, extras) {
  if (tab === 'Fuel') return { tab, fuel: { section: section || 'Diary', ...extras } };
  if (tab === 'Progress') return { tab, progress: section || 'Overview' };
  return { tab };
}

module.exports = { NAV_ITEMS, dashboardColumns, navCaption, secondaryRoute };
