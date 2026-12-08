const fs = require('node:fs/promises');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const activityName = '.HealthDisclosureActivity';
const rationale = 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE';
const handlesRationale = filter => filter.action?.some(action => action.$['android:name'] === rationale);

module.exports = function withHealthDisclosure(config) {
  config = withAndroidManifest(config, mod => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    const main = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    main['intent-filter'] = (main['intent-filter'] || []).filter(filter => !handlesRationale(filter));
    app.activity = app.activity.filter(activity => activity.$['android:name'] !== activityName);
    app.activity.push({
      $: { 'android:name': activityName, 'android:exported': 'true' },
      'intent-filter': [{ action: [{ $: { 'android:name': rationale } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }] }],
    });
    const alias = app['activity-alias']?.find(entry => entry.$['android:name'] === 'ViewPermissionUsageActivity');
    if (!alias) throw Error('Expected the Health Connect permission usage alias.');
    alias.$['android:targetActivity'] = activityName;
    return mod;
  });
  return withDangerousMod(config, ['android', async mod => {
    const identifier = mod.android.package;
    const destination = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java', ...identifier.split('.'));
    await fs.mkdir(destination, { recursive: true });
    const source = await fs.readFile(path.join(__dirname, 'HealthDisclosureActivity.kt'), 'utf8');
    await fs.writeFile(path.join(destination, 'HealthDisclosureActivity.kt'), source.replace('PACKAGE_NAME', identifier));
    return mod;
  }]);
};
