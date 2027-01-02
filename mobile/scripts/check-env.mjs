/**
 * Fails the EAS build if required public runtime configuration is missing.
 * Runs as `eas-build-post-install`, i.e. after node_modules are installed and
 * before Metro bundles the app, so a misconfigured build never reaches a device.
 */
const required = {
  EXPO_PUBLIC_API_BASE_URL: (v) => v.startsWith('https://') && !v.includes('placeholder'),
  EXPO_PUBLIC_SUPABASE_URL: (v) => v.startsWith('https://') && v.includes('supabase'),
  EXPO_PUBLIC_SUPABASE_ANON_KEY: (v) => v.length > 100,
};

const problems = [];
for (const [key, isValid] of Object.entries(required)) {
  const value = process.env[key];
  if (!value) {
    problems.push(`${key} is missing`);
  } else if (!isValid(value.trim())) {
    problems.push(`${key} is invalid or still a placeholder`);
  }
}

if (problems.length > 0) {
  console.error('\nRefusing to build: public runtime configuration is incomplete.');
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('\nSet these in the EAS environment (eas env:create) or the build shell.\n');
  process.exit(1);
}

console.log('Public runtime configuration check passed.');
