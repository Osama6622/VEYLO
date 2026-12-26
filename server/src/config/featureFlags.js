import { env } from './env.js';

const runtimeFlags = { ...env.features };

export function getFeatureFlags() {
  return { ...runtimeFlags };
}

export function isFeatureEnabled(name) {
  return Boolean(runtimeFlags[name]);
}

export function setFeatureFlag(name, enabled) {
  if (Object.prototype.hasOwnProperty.call(runtimeFlags, name)) {
    runtimeFlags[name] = Boolean(enabled);
  }
  return getFeatureFlags();
}
