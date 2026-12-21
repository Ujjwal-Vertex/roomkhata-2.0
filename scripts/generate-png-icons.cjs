const fs = require('fs');
const path = require('path');

/**
 * Keeps all PWA & Favicon PNG assets synced from the master studio icon (/public/app-icon.png)
 * and maskable edge-extended icon (/public/pwa-maskable-512x512.png), replacing legacy bitmap generators.
 */
const publicDir = path.join(__dirname, '../public');
const masterIcon = path.join(publicDir, 'app-icon.png');
const masterMaskable = path.join(publicDir, 'pwa-maskable-512x512.png');

if (!fs.existsSync(masterIcon)) {
  console.error('Master icon public/app-icon.png not found.');
  process.exit(1);
}

const syncPairs = [
  ['pwa-512x512.png', masterIcon],
  ['rk-icon-512-v3.png', masterIcon],
  ['rk-icon-maskable-512-v3.png', fs.existsSync(masterMaskable) ? masterMaskable : masterIcon],
  ['rk-icon-192-v3.png', path.join(publicDir, 'pwa-192x192.png')],
  ['rk-apple-touch-v3.png', path.join(publicDir, 'apple-touch-icon.png')],
];

for (const [targetName, sourcePath] of syncPairs) {
  if (fs.existsSync(sourcePath)) {
    fs.copyFileSync(sourcePath, path.join(publicDir, targetName));
  }
}

console.log('Successfully synced versioned PWA PNG icons in /public.');
