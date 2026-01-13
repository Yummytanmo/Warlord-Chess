# 🚀 构建楚汉棋战 Android APK

## 为什么需要在本地构建？

服务器无法连接到 Google Cloud Storage（EAS Build 的上传目标），因此需要在你的本地电脑上运行构建。

---

## 📋 前置要求

### 1. 安装 Node.js (18+)
- 访问 https://nodejs.org
- 下载并安装 LTS 版本

### 2. 安装 pnpm
```bash
npm install -g pnpm
```

### 3. 克隆代码（如果还没有）
```bash
git clone https://github.com/your-repo/Warlord-Chess.git
cd Warlord-Chess
git checkout 001-ui-ux-improvements
```

---

## 🏗️ 构建步骤

### 方法 1：使用构建脚本（推荐）

```bash
# 1. 进入 Android 项目目录
cd apps/android

# 2. 运行构建脚本
./BUILD_APK.sh
```

脚本会自动完成所有步骤，包括：
- ✓ 环境检查
- ✓ 安装依赖
- ✓ 提交构建
- ✓ 显示下载链接

### 方法 2：手动执行

```bash
# 1. 进入 Android 项目目录
cd apps/android

# 2. 安装依赖
pnpm install

# 3. 安装 EAS CLI（如果还没安装）
npm install -g eas-cli

# 4. 配置 Expo Token
export EXPO_TOKEN="VLjEctqRMg7qd_Mvl9qLTJJYCKvBihd_-a0pPV3s"

# 5. 提交构建
eas build --platform android --profile preview
```

---

## ⏱️ 构建时间

- **首次构建**: 20-30 分钟
- **后续构建**: 5-10 分钟（有缓存）

---

## 📥 下载 APK

构建完成后，你可以通过以下方式下载：

### 方式 1：通过 Expo 网站
1. 访问 https://expo.dev/accounts/yummytanmo/projects/warlord-chess
2. 找到最新的构建记录
3. 点击下载 APK 文件

### 方式 2：通过命令行
```bash
# 查看构建列表
eas build:list

# 下载特定构建
eas build:view [BUILD_ID]
```

### 方式 3：邮件通知
构建完成后会发送邮件到你的注册邮箱，包含下载链接。

---

## 📱 安装到手机

### Android 手机安装步骤：
1. 将 APK 文件传输到手机（微信、数据线、云盘等）
2. 在手机上打开文件管理器
3. 找到 APK 文件并点击
4. 允许从未知来源安装（如提示）
5. 点击"安装"
6. 安装完成后点击"打开"

---

## 🎮 游戏功能

APK 包含完整功能：
- ✓ 9x10 棋盘（带楚河汉界）
- ✓ 32 个棋子（中文显示）
- ✓ 点击选择棋子
- ✓ 点击移动棋子
- ✓ 触觉反馈
- ✓ 游戏控制按钮（重新开始、悔棋）
- ✓ 游戏结束对话框

---

## 🔧 故障排查

### 问题 1：`eas: command not found`
```bash
npm install -g eas-cli
```

### 问题 2：`pnpm: command not found`
```bash
npm install -g pnpm
```

### 问题 3：构建失败
- 检查网络连接
- 确保 Expo Token 有效
- 查看 Expo 项目页面获取详细日志

### 问题 4：APK 安装失败
- 确保允许"未知来源"安装
- 检查手机存储空间
- 尝试重新下载 APK

---

## 📞 需要帮助？

- **Expo 项目**: https://expo.dev/accounts/yummytanmo/projects/warlord-chess
- **构建文档**: 查看 `APK_BUILD_GUIDE.md`
- **Expo 文档**: https://docs.expo.dev/build/introduction

---

## ✅ 状态

- ✅ 代码完成: 100%
- ✅ EAS 项目: 已配置
- ✅ Android Keystore: 已配置
- ✅ 准备构建: 就绪

**现在就可以开始构建了！**
