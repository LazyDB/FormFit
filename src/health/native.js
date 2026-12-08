import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { isRunningInExpoGo, requireOptionalNativeModule } from 'expo';
const { createProvider } = require('./provider');

const expoGo = isRunningInExpoGo();
export const healthEnvironment = expoGo ? 'expo-go'
  : __DEV__ && requireOptionalNativeModule('ExpoDevLauncher') ? 'development-client'
  : __DEV__ ? 'native-debug' : 'standalone';

export const healthProvider = createProvider(
  Platform,
  () => require('react-native-health-connect'),
  () => !expoGo && !!(TurboModuleRegistry.get('HealthConnect') || NativeModules.HealthConnect),
);

export const healthRuntime = {
  packageName: requireOptionalNativeModule('ExpoApplication')?.applicationId ?? null,
  androidVersion: Platform.OS === 'android' ? Platform.constants.Release : null,
  libraryVersion: require('react-native-health-connect/package.json').version,
};
