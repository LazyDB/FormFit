const { types } = require('./model');
const { messages } = require('./provider');

const outcomes = ['data', 'pending', 'already-set', 'granted', 'partial-or-denied', ...Object.keys(messages)];
const metricList = list => types.filter(type => list?.includes(type)).join(', ') || 'None';

const environments = {
  'expo-go': 'Expo Go',
  'development-client': 'Custom development client',
  'native-debug': 'Native debug build',
  standalone: 'Standalone build',
};

function report(diagnostics, health, environment, runtime = {}) {
  const { inspection, probes, requestResult } = diagnostics;
  const lines = [
    'FormFit Health Connect diagnostics',
    `Bridge version ${runtime.libraryVersion || 'unknown'}`,
    `Package ${runtime.packageName || 'unknown'}`,
    `Environment ${environments[environment] || 'unknown'}`,
    `Android API ${Number.isInteger(inspection?.androidApi) ? inspection.androidApi : 'unknown'}`,
    `Native module ${inspection?.native == null ? 'unchecked' : inspection.native ? 'available' : 'missing'}`,
    `Health Connect SDK status ${[1, 2, 3].includes(inspection?.sdk) ? inspection.sdk : 'unchecked'}`,
    `Initialized ${inspection?.initialized == null ? 'unchecked' : inspection.initialized ? 'yes' : 'no'}`,
    `Requested measurement choices ${metricList(diagnostics.requested || health?.enabled)}`,
    `Granted read types ${diagnostics.granted == null ? 'unchecked' : metricList(diagnostics.granted)}`,
    `Last Android request ${metricList(diagnostics.requested)}`,
    `Steps read grant ${diagnostics.actual ? diagnostics.actual.granted.includes('Steps') ? 'granted' : 'missing' : 'unchecked'}`,
    `Permission result ${outcomes.includes(requestResult?.state) ? requestResult.state : 'none this session'}`,
    `Successful read with data ${health?.lastDataSync ? 'yes' : 'none verified'}`,
  ];
  if (Object.hasOwn(messages, diagnostics.error)) lines.push(`Latest error ${diagnostics.error}`);
  for (const type of types) {
    const code = health?.syncErrors?.[type];
    if (Object.hasOwn(messages, code)) lines.push(`Sync error ${type}: ${code}`);
  }
  for (const type of ['Steps', 'steps-sources', 'SleepSession']) {
    const value = probes?.[type];
    if (!value || !outcomes.includes(value.result)) continue;
    lines.push(`${type} probe: ${value.result}; records ${Number.isInteger(value.records) ? value.records : 'unknown'}; Samsung Health observed ${value.samsung === true ? 'yes' : 'unconfirmed'}`);
    if (type === 'Steps') lines.push(`Steps aggregate call ${value.aggregate === true ? 'succeeded' : 'failed or unchecked'}`);
    if (value.filteredEmpty) lines.push('Preferred Steps source returned no totals; Android priority returned data.');
  }
  return lines.join('\n');
}

module.exports = { report, metricList, environments };
