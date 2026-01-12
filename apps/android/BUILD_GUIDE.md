# Android APK 构建指南

## 当前状态

✅ **已完成配置：**
- Expo SDK 50.0 配置完成
- app.json 和 eas.json 已创建
- React Native Skia 已集成
- 所有依赖已安装

## 构建方式

### 方式 1：使用 Expo EAS Build（推荐）

**优点：**
- 云端构建，无需本地 Android SDK
- 自动处理签名和配置
- 支持开发版和生产版

**步骤：**

1. **安装 Expo CLI**
   ```bash
   npm install -g expo-cli
   npm install -g eas-cli
   ```

2. **登录 Expo 账号**
   ```bash
   # 如果没有账号，先在 https://expo.dev 注册
   eas login
   ```

3. **配置项目**
   ```bash
   cd apps/android
   eas build:configure
   ```

4. **构建 APK**
   ```bash
   # 构建预览版（APK，可安装）
   eas build --platform android --profile preview

   # 或构建生产版
   eas build --platform android --profile production
   ```

5. **下载 APK**
   - 构建完成后，Expo 会提供下载链接
   - 约 20-30 分钟完成构建
   - APK 可直接安装到 Android 手机

### 方式 2：本地构建（需要 Android Studio）

**前置条件：**
- 安装 Android Studio
- 安装 Android SDK
- 配置 ANDROID_HOME 环境变量

**步骤：**
```bash
cd apps/android

# 运行开发版本
npm run android

# 或构建发布版
cd android
./gradlew assembleRelease
# APK 位于 android/app/build/outputs/apk/release/
```

## 快速测试（无需构建）

**使用 Expo Go（推荐用于开发测试）：**

1. **在手机上安装 Expo Go**
   - Android: Google Play 搜索 "Expo Go"
   - iOS: App Store 搜索 "Expo Go"

2. **启动开发服务器**
   ```bash
   cd apps/android
   npm start
   ```

3. **扫码预览**
   - 用手机 Expo Go 扫描终端显示的二维码
   - 应用将在手机上运行

## 注意事项

⚠️ **React Native Skia 配置：**
- React Native Skia 需要原生模块
- EAS Build 会自动处理
- 本地构建需要额外配置

⚠️ **Monorepo 配置：**
- 当前使用 workspace 协议
- Expo 需要特殊配置才能识别
- 已在 app.json 中配置

## 当前项目结构

```
apps/android/
├── src/              # React Native 源代码
├── assets/           # 静态资源（图标等）
├── app.json          # Expo 配置
├── eas.json          # EAS Build 配置
├── package.json      # 依赖配置
├── index.js          # 入口文件
└── BUILD_GUIDE.md    # 本文档
```

## 下一步

选择一种方式开始构建：

**快速测试：** `npm start` + Expo Go 扫码

**构建 APK：** `eas build --platform android --profile preview`

需要帮助？参考 Expo 文档：https://docs.expo.dev
