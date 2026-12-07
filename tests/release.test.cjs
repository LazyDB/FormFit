const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=require('../app.json').expo,eas=require('../eas.json'),pkg=require('../package.json');
test('APK and production update target same channel; staging isolated',()=>{assert.equal(eas.build.preview.android.buildType,'apk');assert.equal(eas.build.preview.channel,'production');assert.equal(eas.build.production.channel,'production');assert.equal(eas.build.staging.channel,'staging');assert.match(pkg.scripts.update,/--channel production.*--platform android.*--environment production/);assert.match(pkg.scripts['update:staging'],/--channel staging/);});
test('runtime safety and launch checks enabled',()=>{assert.equal(app.runtimeVersion.policy,'fingerprint');assert.equal(app.updates.enabled,true);assert.equal(app.updates.checkAutomatically,'ON_LOAD');assert.equal(app.updates.fallbackToCacheTimeout,3000);assert.equal(app.android.package,'com.formfit.fitness');assert.ok(pkg.dependencies['expo-updates']);});
test('branding assets present and adaptive artwork is square',()=>{for(const p of [app.icon,app.android.adaptiveIcon.foregroundImage,app.android.adaptiveIcon.monochromeImage,'./assets/brand-mark.png','./assets/splash.png']){const b=fs.readFileSync(path.join(root,p));assert.equal(b.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(b.readUInt32BE(16),b.readUInt32BE(20));} });
test('existing local storage key retained',()=>{assert.match(fs.readFileSync(path.join(root,'App.js'),'utf8'),/const KEY='formfit\.v1'/);});

test('Train and the persistent rest dock use distinct profile-scoped sibling keys', () => {
  const source = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  const trainKey = source.match(/<Train key=\{`([^$]+)\$\{user\.id\}`\}/)?.[1];
  const dockKey = source.match(/<RestDock key=\{`([^$]+)\$\{user\.id\}`\}/)?.[1];
  assert.ok(trainKey && dockKey, 'both components must have a namespaced profile key');
  assert.notEqual(trainKey, dockKey);
});
