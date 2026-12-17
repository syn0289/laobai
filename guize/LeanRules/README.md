# 轻量分流规则

供 Quantumult X 与 Mihomo 共用，只维护 Apple、Google、Meta 三组常用服务；其他应用沿用原配置。这里没有私人订阅地址。

- Apple：核对 [Apple 企业网络清单](https://support.apple.com/zh-cn/101555) 和 [ACL4SSR Apple](https://github.com/ACL4SSR/ACL4SSR/blob/master/Clash/Ruleset/Apple.list)，保留商店、iCloud 中国区、推送和账号服务的主要域名。
- Google：核对 [Google 官方网络清单](https://support.google.com/chrome/a/answer/6334001) 和原有 [blackmatrix7](https://github.com/blackmatrix7/ios_rule_script)。YouTube、Gemini 的专项规则另行保留。
- Meta：保留 Facebook、Messenger、Instagram、WhatsApp、Threads 和 Quest 的主要域名，不把品牌近似拼写和防御性注册域名随意纳入。

每月复查。只有官方资料或实际服务证据支持，且通过格式和分流测试，才增删；不会因一次连接失败就删除域名。非主流子服务仍可能落到其他规则或默认组。
