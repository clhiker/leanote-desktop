# Leanote Desktop App

[![Gitter](https://badges.gitter.im/Join%20Chat.svg)](https://gitter.im/leanote/desktop-app?utm_source=badge&utm_medium=badge&utm_campaign=pr-badge)

Use Electron(atom-shell) to create leanote desktop app.

![preview.png](preview.png "")

## Download
Please see http://app.leanote.com

## How to develop it

### 1. 环境要求

- **Node.js**: v26.x（已验证可用，Node 25+ 均可）
- **Electron**: v45.4.1（作为 devDependencies 安装；首次启动时才下载二进制）
- **操作系统**: Linux（已验证，macOS 13+ / Windows 理论兼容）

### 2. Install & Run

```shell
# 1. install dependencies
$> cd PATH-TO-LEANOTE-DESKTOP-APP
$> npm i

# 2. run with electron（首次运行会按需下载 Electron 二进制）
$> npm start

# 或直接使用 electron 二进制（首次 npm start 之后才存在）
$> ./node_modules/electron/dist/electron . --no-sandbox --disable-gpu --in-process-gpu
```

### 3. Build & Release

统一入口是 `scripts/release.mjs`，`./build.sh` 仍保留为兼容包装。

```shell
# 检查当前宿主能构建哪些平台（不写文件）
$> node scripts/release.mjs check
$> node scripts/release.mjs --dry-run all

# 桌面
$> node scripts/release.mjs linux
$> node scripts/release.mjs win
$> node scripts/release.mjs mac

# 移动端（Capacitor 壳，打开 Leanote server 网页版）
$> npm run mobile:init
$> node scripts/release.mjs android
$> node scripts/release.mjs ios

# 当前宿主支持的全部目标
$> node scripts/release.mjs all
$> node scripts/release.mjs --strict all
```

产物统一归档到：

```
dist/<version>/
  linux/Leanote-<version>-linux-amd64.deb
  win/Leanote-<version>-win-x64-setup.exe
  mac/Leanote-<version>-mac-{x64,arm64}.dmg
  android/Leanote-<version>-android-{signed,unsigned}.{apk,aab}
  ios/Leanote-<version>-ios-*.ipa 或 *-simulator-unsigned.zip
  SHA256SUMS
  release.json
```

宿主限制：

| 宿主 | Linux | Windows | macOS | Android | iOS |
|---|---|---|---|---|---|
| Linux | 可构建 | 需要 wine | 跳过 | 需要 JDK 17+ 和 Android SDK | 跳过 |
| macOS | 跳过 | 需要 wine | 可构建 | 需要 JDK 和 Android SDK | 需要 Xcode |
| Windows | 跳过 | 可构建 | 跳过 | 尽力而为 | 跳过 |

Android/iOS 不是桌面 UI 的移植：Capacitor 壳只提供服务器地址落地页，随后在 WebView 中打开用户填写的 Leanote server 网页版。首次构建先执行 `npm run mobile:init`；`android/`、`ios/` 是本地生成目录，不提交。

签名通过环境变量可选注入，不自动上传：

- 桌面：`CSC_LINK`、`CSC_KEY_PASSWORD`、`APPLE_*`
- Android：`ANDROID_KEYSTORE_PATH`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`
- iOS：`IOS_TEAM_ID`、`IOS_SIGNING_IDENTITY`、`IOS_PROVISIONING_PROFILE`、`IOS_EXPORT_METHOD`
- 移动端默认服务器：`MOBILE_DEFAULT_SERVER`；禁止 HTTP：`MOBILE_ALLOW_HTTP=0`

`dist/` 目录结构从旧版 `dist/*.deb` 改为 `dist/<version>/<platform>/`；旧的 `./build.sh linux|win` 仍可用。

离线/缓存构建：
- 已有 Electron 解压目录时设置 `ELECTRON_DIST_PATH=/path/to/electron`
- 已有系统 fpm 时设置 `USE_SYSTEM_FPM=1` 并把 fpm 放进 `PATH`
- 下载 Electron 或 fpm 卡住时可设置 `https_proxy`/`all_proxy`，或显式设置 `ELECTRON_MIRROR` / `ELECTRON_BUILDER_BINARIES_MIRROR`

### 4. GitHub Release

本地构建完成后可直接上传到 GitHub Release（默认创建 **draft**）：

```shell
# token 可以来自 GITHUB_TOKEN 环境变量，或 --token-file 指向的文件
node scripts/release.mjs checksums --publish github --tag v1.0.0 \
  --token-file ~/.config/leanote-desktop/github.env \
  --proxy socks5h://127.0.0.1:1080

# 校验后自动发布，而不是保留 draft
node scripts/release.mjs checksums --publish github --tag v1.0.0 --no-draft

# 已发布的 release 替换 assets（谨慎使用）
node scripts/release.mjs checksums --publish github --tag v1.0.0 --force
```

- 默认 tag 为 `v<version>`，可用 `--tag` 覆盖
- 版本号含 `-`（如 `1.0.0-beta.1`）时自动标记 prerelease
- 上传内容：`dist/<version>/` 下所有安装包 + `SHA256SUMS` + `release.json`
- Release 已发布后默认拒绝覆盖；只有显式 `--force` 才会替换附件
- tag 推送时可能被自动创建一个空 Release，脚本会直接复用；上传后会核对附件名称、大小和状态

固定发布流程：

```shell
# 1. 升版本（不要手动改 package-lock）
npm version X.Y.Z --no-git-tag-version

# 2. 提交版本
git commit -am "发布：vX.Y.Z"

# 3. 打 tag 并推送，CI 自动构建并发布
git tag -a vX.Y.Z -m vX.Y.Z
git push origin master
git push origin vX.Y.Z

# 4. 失败时在 Actions 手动 Run workflow，version 填 X.Y.Z；
#    重发旧版本时请把 ref 选到对应的 tag，保证 package.json 与版本一致
```

CI 会校验 tag/输入版本与 `package.json` 一致，并串行执行发布，避免同一版本并发上传。

自动发布使用 `.github/workflows/release.yml`：

- 推送 `v*` tag，或在 Actions 手动输入版本触发
- **当前只构建 Windows**；Linux/macOS/Android/iOS 的本地构建能力保留，后续再接入 CI
- 构建成功后**直接发布正式 Release**（`--no-draft`）；版本带 `-` 时自动标记 prerelease
- Windows 未配置证书时产出未签名 exe

需要的仓库 Secrets（当前只需要 Windows）：

| Secret | 用途 |
|---|---|
| `CSC_LINK` / `CSC_KEY_PASSWORD` | Windows/macOS 桌面签名 |
| `APPLE_API_KEY` / `APPLE_API_KEY_ID` / `APPLE_API_ISSUER` | macOS 公证 |
| `ANDROID_KEYSTORE_BASE64` / `ANDROID_KEYSTORE_PASSWORD` / `ANDROID_KEY_ALIAS` / `ANDROID_KEY_PASSWORD` | Android 签名 |
| `IOS_TEAM_ID` / `IOS_SIGNING_IDENTITY` / `IOS_PROVISIONING_PROFILE` | iOS IPA（需同时在 runner 安装证书/profile） |

说明：

- `GITHUB_TOKEN` 由 Actions 自动提供，只需 `contents: write`
- 不要把 `dist/`、`android/`、`ios/`、keystore 提交到仓库
- tag 一旦发布不要移动；修复问题发新的 patch 版本
- 移动端正式包建议走 Google Play / App Store，GitHub Release 放侧载 APK 和 simulator 包

### 5. npm scripts

```shell
npm start              # 运行 app
npm run release        # 同 node scripts/release.mjs
npm run release:all    # 当前宿主支持的全部目标
npm run release:linux  # Linux .deb
npm run release:win    # Windows NSIS
npm run release:mac    # macOS DMG
npm run release:android
npm run release:ios
npm run mobile:init    # 生成 Capacitor Android/iOS 工程
npm run mobile:sync    # 同步 mobile/www 到原生工程
npm run release:checksums
npm run release:clean
```

### 3. 注意事项

#### Electron 启动问题

- **`require('electron')` 返回字符串而非 API 对象**：当系统环境变量中存在旧版 Electron 的 `NODE_PATH` 或其他干扰时，`require('electron')` 可能返回二进制路径字符串，导致 `app.on is not a function` 错误。解决方案是使用 `env -i` 清除环境变量后启动：

  ```shell
  env -i HOME=$HOME DISPLAY=$DISPLAY WAYLAND_DISPLAY=$WAYLAND_DISPLAY \
    XDG_RUNTIME_DIR=$XDG_RUNTIME_DIR DBUS_SESSION_BUS_ADDRESS=$DBUS_SESSION_BUS_ADDRESS \
    ./node_modules/electron/dist/electron . --no-sandbox --disable-gpu --in-process-gpu
  ```

- **GPU 进程崩溃**：在容器或虚拟机环境中运行时，Electron 的 GPU 进程可能崩溃（`GPU process isn't usable`）。需要添加 `--no-sandbox --disable-gpu --in-process-gpu` 参数。

#### 样式

- 业务样式已全部迁移到原生 CSS（CSS Nesting + 自定义属性），**不再需要编译**。直接编辑 `public/themes/`、`public/css/` 下的 `.css` 文件并刷新窗口即可。
- Markdown 编辑器使用 Vditor 4 的即时渲染（IR）模式，离线资源在 `public/vditor/dist/`，`vditor` 仅作为取资源的 devDependency；`Ctrl+F` 使用自定义查找条。
- 配色主题仍通过 `public/themes/themes/<name>/theme.css` 切换；组合主题（`volumn`、`pebbles_night`、`water_night`）通过原生 `@import` 复用 `night/theme.css`。

#### 已修复的兼容性问题

- 移除已废弃的 `crashReporter.start()` 调用（Electron 20+ 不支持）
- `remoteMain.initialize()` 移至 `app.on('ready')` 内调用，避免初始化顺序错误
- 修复 `service.js` / `service_login.js` 中 `gui` 模块的引用路径（`./src/gui` → `../gui`）
- Electron 从 `dependencies` 移至 `devDependencies`（当前 45.4.1）
- 修复 note.html 中 `window.Service = window.loadService()` 调用（loadService 不存在）
- 修复登录表单 Enter 键无法提交（添加 keydown 事件监听）
- 修复暗色主题下 TinyMCE/Ace 编辑器白色背景
- 修复 markdown 预览中 emoji 图标过大（twemoji img 无尺寸约束）
- 升级 Electron 20 → 45：自定义协议改用 `protocol.handle`、渲染进程剪贴板改为主进程 IPC、`printToPDF` 统一走 Promise、移除已废弃的 `enableRemoteModule` / `makeSingleInstance` 等选项
- 修复全新安装：`needle` 依赖从已停用的 `git://` 改为 GitHub HTTPS tarball；移除未使用的 `adm-zip` / `mkdirp`，锁定 `validator` 版本
- 业务样式从 LESS 迁移到原生 CSS（CSS Nesting + 自定义属性），移除 less/gulp 编译链，CSS 文件作为源码纳入版本控制

## Docs

Please see https://github.com/leanote/desktop-app/wiki


## LICENSE

[LICENSE](https://github.com/leanote/desktop-app/blob/master/LICENSE)

```
LEANOTE - NOT JUST A NOTEPAD!

Copyright by the contributors.

This program is free software; you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation; either version 2 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

Leanote destop app is licensed under the GPL v2.
```

## Todo List

1. [x] 更新代码引用库到最新版本，修复依赖报错
2. [ ] 文件夹导入导出功能
   - [x] 导出保存目录结构，包括顶层目录和子目录
   - [ ] 导入保存原结构
3. [ ] 高级搜索功能
   - [ ] 标题搜索
   - [ ] 全文搜索
4. [ ] 界面美化
   - [x] 增加 CJK 字体栈支持（Noto Sans CJK SC 等）
   - [ ] 自定义边栏壁纸
   - [ ] 使用时下更流行的配色和字体
   - [ ] 侧边栏文件夹美化
   ...
5. [x] MarkDown 升级
   - [x] 升级实时渲染的 markdown 工具（modern-markdown）
   - [x] 添加 markdown-it 及相关插件依赖
   - [x] 集成 highlight.js 代码语法高亮
   - [x] 重写 modern-markdown.js（token-based TOC、twemoji 修复、clean API）
   - [x] 暗色主题 hljs 语法高亮支持（VS Code dark palette）
   - [ ] 增加图床
   - [ ] markdown 自动补全功能
6. [x] 修复 Electron v20 + Node v25 环境下的运行兼容性
   - [x] 移除 LESS/gulp 编译链，样式迁移到原生 CSS
   - [x] 修复 crashReporter / remoteMain 初始化问题
   - [x] 修复 gui 模块引用路径
   - [x] 替换远程 CDN 脚本为本地 nw-gui-shim.js
7. [x] 暗色主题修复
   - [x] 修复 body/html/page 白色背景
   - [x] 修复 TinyMCE 编辑器白色背景（skin.min.css 硬编码 #FFF）
   - [x] 修复 Ace editor 白色背景（#wmd-input.ace-tm）
   - [x] 修复 emoji 图标在预览中过大（twemoji img 无尺寸约束）
8. [x] 登录与交互修复
   - [x] 登录后记住用户（跳过登录页直接进入笔记）
   - [x] 登录表单 Enter 键提交
   - [x] 移除 note.html 中无效的 loadService() 调用
9. [x] 打包与构建系统
   - [x] 集成 electron-builder（Linux .deb + Windows NSIS）
   - [x] 统一 `scripts/release.mjs`：Linux/Windows/macOS/Android/iOS、`--dry-run`、产物归档和校验和
   - [x] Capacitor 移动壳：打开用户填写的 Leanote server 网页版
   - [x] Android/iOS 版本注入、可选签名和宿主能力检测
   - [x] 构建流程不再依赖 CSS 编译（原生 CSS 直接打包）
   - [ ] 移动端启动图标/启动图（当前使用 Capacitor 默认图标）
- [ ] ... 其他的等我想到了再写