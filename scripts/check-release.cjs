const {expo} = require('../app.json');
const eas = require('../eas.json');
const id=expo.extra?.eas?.projectId;
if (!id || !/^[0-9a-f-]{36}$/i.test(id) || expo.updates?.url!==`https://u.expo.dev/${id}`) {
 console.error('Link the app to your Expo account first: npx eas-cli@latest update:configure'); process.exit(1);
}
if (eas.build.preview.channel!=='production'||eas.build.production.channel!=='production'||eas.build.staging.channel!=='staging'||!expo.runtimeVersion) {
 console.error('Check EAS channel and runtime configuration in app.json/eas.json.');process.exit(1);
}
console.log('Release configuration OK. Keep the same Expo project, signing key and runtime for compatible updates.');
