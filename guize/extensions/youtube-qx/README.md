# YouTube 自动增强（圈叉）备份索引

这是原作者 ZenmoFeiShi / @ZenMoFiShi 的 YouTube 重写，不是篡改猴脚本。此处保存固定版本链接，不重新发布作者代码，也不会启用重写。

- [日常使用：作者的最新规则](https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/Youtube.snippet)
- [2026-12-16 固定版本](https://github.com/ZenmoFeiShi/Qx/tree/8fd2bab4bd9bf2e05d5bd3af654dc0a0cacf9770)
- [固定版本 ZIP](https://github.com/ZenmoFeiShi/Qx/archive/8fd2bab4bd9bf2e05d5bd3af654dc0a0cacf9770.zip)

固定版里需要保留四份文件：

1. [Youtube.snippet](https://github.com/ZenmoFeiShi/Qx/blob/8fd2bab4bd9bf2e05d5bd3af654dc0a0cacf9770/Youtube.snippet)
2. [yt-auto-header.js](https://github.com/ZenmoFeiShi/Qx/blob/8fd2bab4bd9bf2e05d5bd3af654dc0a0cacf9770/yt-auto-header.js)
3. [yt-auto-request.js](https://github.com/ZenmoFeiShi/Qx/blob/8fd2bab4bd9bf2e05d5bd3af654dc0a0cacf9770/yt-auto-request.js)
4. [yt-auto-response.js](https://github.com/ZenmoFeiShi/Qx/blob/8fd2bab4bd9bf2e05d5bd3af654dc0a0cacf9770/yt-auto-response.js)

想防止源仓库下架就把 ZIP 下载到本地；只收藏链接不等于离线备份。固定版 snippet 内仍引用作者的 main 分支，单独导入它不会锁定那三份脚本。

## 使用建议

- 如果现在正常去广告，继续用作者版；没有发布或验证过替代版。
- 原规则可过滤 Shorts 等入口，但不能调 iOS 原生 Liquid Glass 底栏高度。
- AI 字幕翻译会把字幕文本发往第三方服务；不需要就不要启用。
- 要停用原重写，只修改圈叉 [rewrite_remote] 中「油管去广告」这一条的 enabled=false，不必关闭其他重写。Clash Mi 和 Nikki 不运行圈叉的 JavaScript 重写。
