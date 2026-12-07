# 浏览器扩展

浏览器扩展和篡改猴脚本统一放这里。上级的代理规则和图片资源不改动。

| 名称 | 用途 | 安装 |
| --- | --- | --- |
| Google 搜索：不再提示打开 App | 屏蔽 Google 搜索网页的 App 推广弹层，不点击任何按钮，也不改搜索结果 | [篡改猴安装](https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/google-safari-no-app-prompt.user.js) |
| 双击空白处 · Google 网页双语翻译 | 双击空白处切换译文与原文 | [篡改猴安装](https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/google-double-tap-chinese-only.user.js) |
| X 页面调整 | X PWA 页面调整，由篡改猴运行 | [篡改猴安装](https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/x-small-window.user.js) |
| X PWA 首帧样式 | 含 manifest.json 的独立浏览器扩展，不是篡改猴脚本 | [扩展目录](x-pwa-first-paint/) |

## 已安装的旧脚本

翻译和 X 页面调整的旧链接（直接放在 `guize/` 下的两份）已移除。已装的脚本不会被卸载；如果篡改猴还在用旧链接检查更新，请从上表打开同名脚本并覆盖安装，不用先卸载。

如果用「加载已解压的扩展程序」安装 X PWA 首帧样式，请选本目录的 `x-pwa-first-paint` 文件夹。

## Safari 谷歌弹窗

篡改猴须有权在 Google 网站运行。脚本在绘制前屏蔽识别到的 Google App 推广弹层，
不控制 Safari 自己显示的系统横幅或对话框，也不修改其他网站。
