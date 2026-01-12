const { getDefaultConfig } = require('expo/metro-config');

/**
 * Metro configuration for Expo with monorepo support
 * https://facebook.github.io/metro/docs/configuration
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = getDefaultConfig(__dirname);

// Add watch folders for monorepo packages
const path = require('path');

config.watchFolders = [
  __dirname,
  // Only add packages that actually exist
  path.resolve(__dirname, '../../packages/game-core'),
  path.resolve(__dirname, '../../packages/ui-constants'),
];

module.exports = config;
