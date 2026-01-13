const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

/**
 * Metro configuration for Expo with monorepo support
 * https://facebook.github.io/metro/docs/configuration
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = getDefaultConfig(__dirname);

// Add pnpm node_modules to resolver
const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

config.resolver = {
  ...config.resolver,
  blockList: /^(?!(?:[a-zA-Z]:|\/|@|\.expo|expo|@expo)).*:$/,
  extraNodeModules: [
    'expo-modules-core',
  ],
};

// Add watch folders for monorepo packages
config.watchFolders = [
  projectRoot,
  // Add shared packages
  path.resolve(workspaceRoot, 'packages/game-core'),
  path.resolve(workspaceRoot, 'packages/ui-constants'),
  // Add pnpm store to resolve expo-modules-core
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
