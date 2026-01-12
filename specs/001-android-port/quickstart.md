# Quickstart Guide: Android Platform Development

**Last Updated**: 2026-01-12
**Audience**: Developers joining the Android migration project

---

## Overview

This guide will help you set up your development environment for the Warlord Chess Android project using the new monorepo structure.

---

## Prerequisites

### Required Software

| Tool | Version | Purpose |
|------|---------|---------|
| **Node.js** | 18+ | JavaScript runtime |
| **npm** | 9+ | Package manager |
| **Java JDK** | 17 | Android build |
| **Android Studio** | Latest | Android SDK & emulator |
| **Git** | Latest | Version control |

### Optional Tools

| Tool | Purpose |
|------|---------|
| **Yarn** | Alternative package manager (faster) |
| **Watchman** | File watcher for Metro (macOS/Linux) |
| **Genymotion** | Fast Android emulator |

---

## Environment Setup

### 1. Install Node.js and npm

```bash
# Check if already installed
node --version  # Should be v18+
npm --version   # Should be v9+

# If not installed, download from:
# https://nodejs.org/
```

### 2. Install Java JDK 17

```bash
# macOS
brew install openjdk@17

# Linux (Ubuntu/Debian)
sudo apt install openjdk-17-jdk

# Verify installation
java -version  # Should show 17.x.x
```

### 3. Install Android Studio

1. Download from: https://developer.android.com/studio
2. Install and launch Android Studio
3. Install Android SDK (API 33 recommended)
4. Install Android SDK Build-Tools
5. Install Android SDK Platform-Tools
6. Create an Android Virtual Device (AVD)

### 4. Set up Android Environment Variables

Add to your `~/.bashrc` or `~/.zshrc`:

```bash
# Android SDK
export ANDROID_HOME=$HOME/Library/Android/sdk  # macOS
# export ANDROID_HOME=$HOME/Android/Sdk       # Linux

export PATH=$PATH:$ANDROID_HOME/emulator
export PATH=$PATH:$ANDROID_HOME/platform-tools
export PATH=$PATH:$ANDROID_HOME/tools
export PATH=$PATH:$ANDROID_HOME/tools/bin
```

Then reload:
```bash
source ~/.bashrc  # or source ~/.zshrc
```

### 5. Verify Android Setup

```bash
# List installed Android SDKs
adb devices

# List available emulators
emulator -list-avds

# Start an emulator (optional)
emulator -avd <AVD_NAME> &
```

---

## Project Setup

### 1. Clone the Repository

```bash
git clone https://github.com/your-org/warlord-chess.git
cd warlord-chess
```

### 2. Install Dependencies

```bash
# Install root dependencies
npm install

# Install all workspace dependencies
npx turbo install --force
```

### 3. Initialize Monorepo

```bash
# Install Turborepo globally
npm install -g turbo

# Verify installation
turbo --version
```

---

## Development Workflow

### Project Structure

```
warlord-chess/
├── apps/
│   ├── web/          # Next.js web app
│   └── android/      # React Native app
├── packages/
│   ├── game-core/        # Shared game logic
│   ├── multiplayer/      # Shared networking
│   ├── state-management/ # Shared Zustand store
│   └── ui-constants/     # Shared UI data
└── server.js        # Socket.IO server
```

### Common Commands

#### Build All Projects

```bash
# Build everything
turbo run build

# Build specific app
turbo run build --filter=@warlord-chess/web
turbo run build --filter=@warlord-chess/android
```

#### Development Servers

```bash
# Start Web dev server (localhost:3000)
turbo run dev --filter=@warlord-chess/web

# Start Android Metro bundler (localhost:8081)
turbo run dev --filter=@warlord-chess/android

# Start Socket.IO server
node server.js
```

#### Testing

```bash
# Run all tests
turbo run test

# Run tests for specific package
turbo run test --filter=@warlord-chess/game-core

# Watch mode
turbo run test:watch --filter=@warlord-chess/android
```

#### Linting

```bash
# Lint all
turbo run lint

# Lint specific app
turbo run lint --filter=@warlord-chess/android
```

---

## Android Development

### Run on Android Emulator

```bash
# Start Metro bundler
cd apps/android
npm start

# In another terminal, run on Android
npm run android
```

### Run on Physical Device

1. Enable Developer Options on your Android device
2. Enable USB Debugging
3. Connect device via USB
4. Verify connection:
   ```bash
   adb devices
   ```
5. Run app:
   ```bash
   cd apps/android
   npm run android
   ```

### Android-Specific Commands

```bash
cd apps/android

# Start Metro bundler
npm start

# Run on Android
npm run android

# Run with reverse port (for debugging local server)
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8081 tcp:8081

# Build APK
npm run android:build-apk

# Build release APK
npm run android:build-release

# Clean build cache
npm run android:clean

# Logcat (view device logs)
adb logcat *:S ReactNative:V ReactNativeJS:V
```

---

## Debugging

### Web Debugging

```bash
# Start dev server with debugging
cd apps/web
npm run dev

# Open Chrome DevTools
# Navigate to: http://localhost:3000
# Press F12 or Cmd+Option+I
```

### Android Debugging

#### Using Chrome DevTools

1. Start Metro bundler:
   ```bash
   cd apps/android
   npm start
   ```

2. Run app:
   ```bash
   npm run android
   ```

3. Open Chrome and navigate to:
   ```
   chrome://inspect
   ```

4. Click "Inspect" on your app

#### Using React Native Debugger

```bash
# Install React Native Debugger
npm install -g react-native-debugger

# Start it
react-native-debugger

# In your app, shake device (Cmd+M in simulator)
# Select "Debug with Chrome"
```

#### Viewing Logs

```bash
# Android logs
adb logcat

# Filter for React Native
adb logcat *:S ReactNative:V ReactNativeJS:V

# Clear logs
adb logcat -c
```

---

## Troubleshooting

### Metro Bundler Issues

**Problem**: Metro bundler can't find files
```bash
# Clear Metro cache
cd apps/android
npm start -- --reset-cache
```

**Problem**: Port 8081 already in use
```bash
# Kill process on port 8081
npx kill-port 8081

# Or use different port
npm start -- --port 8082
```

### Android Build Issues

**Problem**: Gradle build fails
```bash
# Clean Gradle build
cd apps/android
cd android
./gradlew clean

# Clear npm cache
rm -rf node_modules
npm install
```

**Problem**: SDK not found
```bash
# Set ANDROID_HOME environment variable
export ANDROID_HOME=$HOME/Android/Sdk

# Verify
echo $ANDROID_HOME
```

### Emulator Issues

**Problem**: Emulator too slow
- Enable hardware virtualization (VT-x/AMD-V)
- Use x86 emulator images (not ARM)
- Allocate more RAM (3-4GB)
- Enable GPU emulation

**Problem**: Emulator won't start
```bash
# Cold boot emulator
emulator -avd <AVD_NAME> -no-snapshot-load

# Wipe data
emulator -avd <AVD_NAME> -wipe-data
```

---

## Working with Shared Packages

### Modifying Shared Code

```bash
# Example: Update game-core package
cd packages/game-core

# Make changes
vim src/gameManager.ts

# Rebuild package
npm run build

# Tests
npm run test

# Apps using this package will rebuild automatically
```

### Package Dependencies

```bash
# Add dependency to shared package
cd packages/game-core
npm install lodash-es

# Add dependency to Android app
cd apps/android
npm install @react-navigation/native

# Add shared package as dependency
cd apps/android
npm install @warlord-chess/game-core
```

---

## Testing

### Unit Tests

```bash
# Run all tests
turbo run test

# Watch mode
turbo run test:watch

# Coverage
turbo run test:coverage

# Specific test file
cd packages/game-core
npm test -- moveValidator.test.ts
```

### Integration Tests

```bash
# Run integration tests
turbo run test:integration
```

### E2E Tests (Android)

```bash
cd apps/android

# Build app for testing
npm run android:build-debug

# Run Detox tests
npm run test:e2e
```

---

## Useful VS Code Extensions

| Extension | Purpose |
|-----------|---------|
| **ES7+ React/Redux/React-Native snippets** | Code snippets |
| **React Native Tools** | Debugging |
| **TypeScript Importer** | Auto-imports |
| **Prettier** | Code formatting |
| **ESLint** | Linting |
| **Turbo Console** | Better logging |
| **Material Icon Theme** | File icons |

---

## Git Workflow

### Branch Naming

```bash
# Feature branches
feature/android-hero-selection
feature/android-multiplayer

# Bug fixes
bugfix/android-crash-on-startup

# Hotfixes
hotfix-android-1.0.1
```

### Commit Messages

```bash
# Good commit messages
feat(android): add hero selection screen
fix(android): resolve crash when joining room
refactor(shared): extract move validation to game-core
test(android): add integration tests for Socket.IO

# Bad commit messages
fixed stuff
update
wip
```

### Pre-commit Hooks

```bash
# Lint before commit
git add .
npm run lint
git commit -m "feat: add feature"

# Or use husky (automatically runs lint-staged)
git commit -m "feat: add feature"  # Hooks run automatically
```

---

## Performance Tips

### Metro Bundler

```bash
# Use watchman for faster file watching (macOS)
brew install watchman

# Enable Turborepo cache
turbo run build --force=false  # Use cache
```

### Android Build

```bash
# Enable Gradle cache
cd apps/android/android
gradle.properties

# Add:
org.gradle.caching=true
org.gradle.parallel=true
org.gradle.jvmargs=-Xmx4g
```

---

## Getting Help

### Resources

- **React Native Docs**: https://reactnative.dev/
- **React Navigation**: https://reactnavigation.org/
- **Turborepo Docs**: https://turbo.build/repo/docs
- **Socket.IO Client**: https://socket.io/docs/v4/client-api/

### Internal Documentation

- [Implementation Plan](./plan.md)
- [Data Model](./data-model.md)
- [Socket Events Contract](./contracts/socket-events.md)
- [Local Storage Contract](./contracts/local-storage.md)
- [AI Module Contract](./contracts/ai-api.md)

### Team Communication

- Ask in `#android-dev` Slack channel
- Create GitHub issue for bugs
- Join daily standup for updates

---

## Common Tasks

### Add New Screen to Android App

```bash
# 1. Create screen component
cd apps/android/src/screens
touch HeroSelectionScreen.tsx

# 2. Add to navigation
cd ../navigation
edit AppNavigator.tsx

# 3. Add styles
cd ../styles
touch HeroSelection.styles.ts

# 4. Test
cd ../../
npm run android
```

### Update Shared Package

```bash
# 1. Make changes
cd packages/game-core
vim src/gameManager.ts

# 2. Update version if needed
npm version patch

# 3. Build and test
npm run build
npm run test

# 4. Update dependent apps
cd ../../apps/android
npm install @warlord-chess/game-core@latest
```

### Run Integration Tests

```bash
# Start server
node server.js &

# Run integration tests
turbo run test:integration

# Stop server
kill %1
```

---

## Checklist for New Developers

- [ ] Node.js 18+ installed
- [ ] Java JDK 17 installed
- [ ] Android Studio installed
- [ ] Android SDK configured
- [ ] Environment variables set
- [ ] Repository cloned
- [ ] Dependencies installed
- [ ] Turborepo installed globally
- [ ] Can run `npm run dev` for Web
- [ ] Can run `npm run android` for Android
- [ ] Can run `npm test` for tests
- [ ] VS Code extensions installed
- [ ] Git workflow understood
- [ ] Slacked team channel joined

---

## Next Steps

1. ✅ Complete environment setup
2. 📋 Read [Implementation Plan](./plan.md)
3. 📋 Review [Data Model](./data-model.md)
4. 📋 Study [API Contracts](./contracts/)
5. ⏳ Start with first task from `tasks.md`

---

**Last Updated**: 2026-01-12
**Maintainer**: Development Team
