/**
 * Ship only the CPU types real phones use.
 *
 * A default Android build packs native code for x86 and x86_64 as well (emulators only).
 * Dropping those two cuts roughly 44 MB from the APK without affecting any physical phone:
 * every 64-bit Android phone uses arm64-v8a, and older/cheap 32-bit phones use armeabi-v7a.
 */
const { withGradleProperties } = require('@expo/config-plugins');

const KEY = 'reactNativeArchitectures';
const PHONE_ABIS = 'arm64-v8a,armeabi-v7a';

module.exports = function withPhoneAbis(config) {
  return withGradleProperties(config, (gradleConfig) => {
    gradleConfig.modResults = gradleConfig.modResults.filter(
      (item) => !(item.type === 'property' && item.key === KEY),
    );
    gradleConfig.modResults.push({ type: 'property', key: KEY, value: PHONE_ABIS });
    return gradleConfig;
  });
};
