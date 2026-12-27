# 小Git书 PWA 版（独立 fork）
 
原项目：[bigww41/xiaogit](https://github.com/bigww41/xiaogit)。保留原有 MIT 许可及署名。PWA 改造仅用于 GitHub Pages；本地服务及 WorkBuddy 的单文件输出不变。

## 构建与部署

```sh
npm ci
npm run build
node --test tests/pwa.test.mjs
```

Node.js 22+。构建会在 `docs/` 生成全部 PWA 资源，同时保持原项目的插件输出。将源文件及 `docs/` 一起提交到自己的 fork，打开 Settings → Pages → Build and deployment → Deploy from a branch，选择 main 和 /docs，保存。等待部署完成，打开 Pages URL（HTTPS）。

Android Chrome：点击页面右上角「安装」，或浏览器菜单的「安装应用」。
iOS Safari：分享 → 添加到主屏幕。设备、浏览器、系统版本决定具体安装行为。

## 缓存与更新

仅缓存经过构建的同源公开应用外壳（含内置精选数据及图标），不缓存任意动态响应、跨域 API、搜索参数、图片、AI 请求或认证信息。原项目本地存储及隐私选项不变。已有离线图像可能由浏览器自己的 HTTP 缓存提供，PWA 不保证第三方图片可用。离线时精选项目和本机已存记录可用；实时搜索、外部仓库和 AI 需要联网。首次访问需联网等待 service worker 完成安装。

新版本通过内容 hash 隔离缓存。新 worker 安装后等待旧页面关闭，或用户主动点击「更新」激活并重新载入。只清理当前 scope 的旧 PWA 缓存，不触及本地收藏等数据。

## 验证

自动化测试覆盖：相对路径、安装清单/图标、缓存版本、安装、更新、请求白名单、离线 shell 和 cache scope 清理。测试为 Node 模拟 worker 环境，不替代真实浏览器安装测试。

部署后在 Android Chrome / iOS Safari 验证：
- 首次打开并选择隐私选项，发现、关注、热榜、收藏、搜索、详情和设置均可访问。
- 手机底部横向导航滑动可访问全部 8 个功能；检查窄屏、弹窗及安全区。
- 浏览器显示安装入口，安装后独立启动。
- 在线加载结束后关网，重新启动应用，查看精选和本机收藏；确认离线状态提示。
- 新版部署后查看更新按钮，激活新版；原本机收藏不丢失。

## Android 安装排查

GitHub Pages 的项目路径为 `/xiaogit/`；Manifest 的 ID 明确设为 `/xiaogit/`（ID 按 origin 解析，不同于 start_url、scope）。新版应用使用 `manifest-v2.webmanifest`，避免旧 Service Worker 返回之前的清单。其他路径部署时需要调整 ID 并重新构建。若安装请求后没有图标，打开 [安装检测](https://huasaika.github.io/xiaogit/pwa-check.html)，检查线上清单、图标和 Service Worker。安装请求被接受不等于 WebAPK 已安装。
