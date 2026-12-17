# 完整分流库底稿来源和维护方式

此文件记录底稿来源；本修订版的改动和核验边界见 [README](README.md)。

这个目录优先保留原配置的覆盖范围，不等同于 LeanRules。首版把既有 21 个远程分流规则集（2026-12-17 快照）搬到同一目录，保留原顺序、策略组和本地优先项。源数据按需转换为两个客户端的格式，未改路由。

- blackmatrix7 汇总的开源分流数据保留原作者、文件来源、更新标记及 [GPL-2.0 许可](LICENSE-blackmatrix7.txt)。只同步分流数据，不转载 JavaScript 重写。
- `*-QX.list` 保留圈叉特有的 USER-AGENT 规则；Mihomo 规则用同名不带 `-QX` 的文件，按原转换方案不包含 USER-AGENT。
- `private-domain.mrs`、`private-ip.mrs` 是桌面原本使用的 [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat) 局域网规则快照，保持原文件字节。
- 每月复查。优先保留覆盖和原有出口，不为了减少行数移除匹配，不自动改变节点、策略组或账号相关应用的默认通路。

## 原始规则地址

- [Direct.list](https://cdn.jsdelivr.net/gh/syn0289/laobai@main/guize/QuantumultX/Direct.list)
- [Clean.list](https://cdn.jsdelivr.net/gh/syn0289/laobai@main/guize/QuantumultX/Clean.list)
- [Cloudflare.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Cloudflare/Cloudflare.list)
- [UnClean.list](https://cdn.jsdelivr.net/gh/syn0289/laobai@main/guize/QuantumultX/UnClean.list)
- [Protonmail.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Protonmail/Protonmail.list)
- [Apple.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Apple/Apple.list)
- [OpenAI.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/OpenAI/OpenAI.list)
- [Facebook.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Facebook/Facebook.list)
- [Instagram.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Instagram/Instagram.list)
- [Threads.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Threads/Threads.list)
- [GitHub.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/GitHub/GitHub.list)
- [Gemini.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Gemini/Gemini.list)
- [YouTube.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/YouTube/YouTube.list)
- [YouTubeMusic.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/YouTubeMusic/YouTubeMusic.list)
- [Google.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Google/Google.list)
- [PayPal.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/PayPal/PayPal.list)
- [Reddit.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Reddit/Reddit.list)
- [Spotify.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Spotify/Spotify.list)
- [TikTok.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/TikTok/TikTok.list)
- [Telegram.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Telegram/Telegram.list)
- [Twitter.list](https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/QuantumultX/Twitter/Twitter.list)
