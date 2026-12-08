module.exports = ({ config }) => process.env.FORMFIT_DEV_VARIANT === '1'
  ? { ...config, name: 'FormFit Dev', android: { ...config.android, package: 'com.formfit.fitness.dev' } }
  : config;
