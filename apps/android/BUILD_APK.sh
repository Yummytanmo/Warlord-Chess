#!/bin/bash

# 楚汉棋战 Android APK 构建脚本
# 在你的本地电脑上运行此脚本

set -e  # 遇到错误立即退出

echo "================================"
echo "楚汉棋战 - Android APK 构建"
echo "================================"
echo ""

# 检查当前目录
if [ ! -f "package.json" ]; then
    echo "❌ 错误：请在 apps/android 目录下运行此脚本"
    echo "   cd /path/to/Warlord-Chess/apps/android"
    echo "   ./BUILD_APK.sh"
    exit 1
fi

# 检查 pnpm
if ! command -v pnpm &> /dev/null; then
    echo "❌ 错误：未找到 pnpm"
    echo "   请先安装 pnpm: npm install -g pnpm"
    exit 1
fi

# 检查 EAS CLI
if ! command -v eas &> /dev/null; then
    echo "📦 安装 EAS CLI..."
    npm install -g eas-cli
fi

echo "✅ 环境检查通过"
echo ""

# 安装依赖
echo "📦 安装项目依赖..."
pnpm install

echo ""
echo "================================"
echo "开始构建 APK"
echo "================================"
echo ""

# 配置 Expo Token
export EXPO_TOKEN="VLjEctqRMg7qd_Mvl9qLTJJYCKvBihd_-a0pPV3s"

# 显示项目信息
echo "📱 项目信息："
echo "   名称: 楚汉棋战"
echo "   平台: Android"
echo "   构建类型: Preview (预览版)"
echo ""

# 提交构建
echo "🚀 提交构建到 EAS..."
echo "   预计时间: 20-30 分钟"
echo ""

eas build --platform android --profile preview

echo ""
echo "================================"
echo "构建完成！"
echo "================================"
echo ""
echo "📥 下载 APK："
echo "   1. 访问: https://expo.dev/accounts/yummytanmo/projects/warlord-chess"
echo "   2. 找到最新的构建记录"
echo "   3. 点击下载 APK 文件"
echo ""
echo "📱 安装到手机："
echo "   1. 将 APK 传输到手机"
echo "   2. 在手机上打开文件管理器"
echo "   3. 点击 APK 文件安装"
echo "   4. 允许未知来源安装（如需要）"
echo ""
