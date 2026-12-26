const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=require('../app.json').expo,eas=require('../eas.json'),pkg=require('../package.json');
test('APK and production update target same channel; staging isolated',()=>{assert.equal(eas.build.preview.android.buildType,'apk');assert.equal(eas.build.preview.channel,'production');assert.equal(eas.build.production.channel,'production');assert.equal(eas.build.staging.channel,'staging');assert.match(pkg.scripts.update,/--channel production.*--platform android.*--environment production/);assert.match(pkg.scripts['update:staging'],/--channel staging/);});
test('runtime safety and launch checks enabled',()=>{assert.equal(app.runtimeVersion.policy,'fingerprint');assert.equal(app.updates.enabled,true);assert.equal(app.updates.checkAutomatically,'ON_LOAD');assert.equal(app.updates.fallbackToCacheTimeout,3000);assert.equal(app.android.package,'com.formfit.fitness');assert.ok(pkg.dependencies['expo-updates']);});
test('Athlune native branding resolves to the expected assets', () => {
  assert.equal(app.name, 'Athlune');
  assert.equal(app.slug, 'formfit');
  const adaptive = app.android.adaptiveIcon;
  const splash = app.plugins.find(item => Array.isArray(item) && item[0] === 'expo-splash-screen')[1];
  const notifications = app.plugins.find(item => Array.isArray(item) && item[0] === 'expo-notifications')[1];
  assert.equal(adaptive.backgroundColor, '#101113');
  assert.equal(splash.backgroundColor, '#101113');
  for (const [file, size] of [
    [app.icon, 1024], [adaptive.foregroundImage, 1024], [adaptive.backgroundImage, 1024],
    [adaptive.monochromeImage, 1024], [splash.image, 1024], [notifications.icon, 96], [app.web.favicon, 64],
  ]) {
    const bytes = fs.readFileSync(path.join(root, file));
    assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', file);
    assert.equal(bytes.readUInt32BE(16), size, file);
    assert.equal(bytes.readUInt32BE(20), size, file);
  }
});
test('existing local storage key retained',()=>{assert.match(fs.readFileSync(path.join(root,'App.js'),'utf8'),/const KEY='formfit\.v1'/);});

test('Train and the persistent rest dock use distinct profile-scoped sibling keys', () => {
  const source = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  const trainKey = source.match(/<Train key=\{`([^$]+)\$\{user\.id\}`\}/)?.[1];
  const dockKey = source.match(/<RestDock key=\{`([^$]+)\$\{user\.id\}`\}/)?.[1];
  assert.ok(trainKey && dockKey, 'both components must have a namespaced profile key');
  assert.notEqual(trainKey, dockKey);
});
