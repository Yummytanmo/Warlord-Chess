const { getDefaultConfig } = require('@react-native/metro-config');
const { resolver } = require('metro-resolver');

/**
 * Metro configuration for React Native with monorepo support
 * https://facebook.github.io/metro/docs/configuration
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = getDefaultConfig(__dirname);

// Add support for workspace packages (monorepo)
config.resolver = {
  ...resolver,
  sourceExts: ['jsx', 'js', 'ts', 'tsx', 'json'],
  assetExts: resolver.assetExts.filter((ext) => ext !== 'mjs'),
};

// Watch folders for changes
config.watchFolders = [
  __dirname,
  // Add shared packages to watch list
  require('path').resolve(__dirname, '../../packages/game-core'),
  require('path').resolve(__dirname, '../../packages/multiplayer'),
  require('path').resolve(__dirname, '../../packages/state-management'),
  require('path').resolve(__dirname, '../../packages/ui-constants'),
  require('path').resolve(__dirname, '../../packages/storage'),
  require('path').resolve(__dirname, '../../packages/ai'),
];

module.exports = config;
