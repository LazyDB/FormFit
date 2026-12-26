const { configFor } = require('./src/cloud/authProtocol');

module.exports = ({ config }) => {
  const cloud = configFor(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );

  const app = {
    ...config,

    plugins: [
      ...(config.plugins || []),
      'expo-status-bar',
    ],

    extra: {
      ...config.extra,
      athluneCloud: cloud
        ? {
            url: cloud.url,
            publishableKey: cloud.key,
          }
        : undefined,
    },
  };

  return process.env.FORMFIT_DEV_VARIANT === '1'
    ? {
        ...app,
        name: 'Athlune Dev',
        scheme: [
          'exp+formfit',
          'com.formfit.fitness.dev',
        ],
        android: {
          ...app.android,
          package: 'com.formfit.fitness.dev',
        },
      }
    : app;
};