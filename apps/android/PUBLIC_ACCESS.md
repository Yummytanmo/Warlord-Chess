# 📱 公网访问指南

## 服务器信息

```
✅ 公网IP: 47.121.129.139
✅ 端口: 8081
✅ 状态: 运行中
```

## 手机访问步骤

### 快速连接（推荐）

1. **安装 Expo Go**
   - Google Play / App Store 搜索 "Expo Go"

2. **打开 Expo Go**

3. **输入连接地址**
   - 点击 "Enter URL manually"
   - 输入：`exp://47.121.129.139:8081`

4. **连接** ✓

### 备用方法：隧道模式

如果直接连接失败，使用隧道：

```bash
# 在服务器执行
cd /root/code/Warlord-Chess/apps/android
npx expo start --tunnel
```

然后在 Expo Go 中扫描显示的二维码。

## ⚠️ 重要提示

**React Native Skia 限制：**
- 由于使用了 Skia 渲染引擎，棋盘可能无法在标准 Expo Go 中显示
- 这是正常的，因为 Skia 需要原生模块支持
- 如果棋盘显示空白，需要构建自定义 APK

## 预期效果

**应该能看到：**
- ✓ 应用标题：楚汉棋战
- ✓ 主屏幕界面
- ✓ 按钮（本地对战等）

**可能看不到：**
- ✗ 棋盘（Skia 渲染）
- ✗ 棋子图形

## 完整体验

如需完整功能（包括棋盘显示），请构建 APK：
```bash
eas build --platform android --profile preview
```

---

**当前状态：**
- 服务器: 在线 ✓
- Expo Dev Server: 运行中 ✓
- 公网访问: 开放 ✓
