# 酷狗第三方客户端 → S7p 词典笔：可行性与计划

> 结论：**能移植，但属于「重写前端 + 复用接口逻辑」，不是把 Electron 应用打包进去。**

## 一、目标设备实测（2026-12-13）

| 项 | 值 |
|---|---|
| 内核 | Linux 5.10.4，arm-none-linux-gnueabihf（**32 位 ARM**） |
| 运行框架 | PenOS / Falcon miniapp（Vue 2.6.12，Skia 原生渲染，无 WebView、无 Node） |
| 存储 | `/userdata` 共 250 MB，**剩余约 94 MB**（已装应用占 100 MB，日志 17 MB） |
| 内存 | `/tmp` 为 124 MB tmpfs |
| 系统 JSAPI | `/etc/miniapp/jsapis/libjsapi_export_core.so`（915 KB）+ `/usr/lib/libjsapi_proxy.so` |

## 二、从 .so 里挖出的系统能力（文档里没写）

符号与字符串证据：

| 模块 | 证据 | 推断能力 |
|---|---|---|
| `httpbridge` / `HttpBridge` / `JSHttpBridgeProxy` | 基于 cpr（C++ Requests）实现；字符串含 `method` `headers` `body` `data` `params` `timeout` `cookies` | 完整 HTTP(S) 请求，可带 header / cookie / 超时 |
| `soundPlayer` / `JSSoundPlayerProxy` | 链接 `libyddal_common_soundplayer.so`、`libyoudao_player_lim.so`；字符串含 `play` `stop` `setVolume` `volume` | 本地/URL 音频播放与音量 |
| `wifi` `bluetooth` `lte` `tel` `volume` `brightness` `systemInfo` `gsensor` `headCamera` `headSet` `user_center` `global` | 模块初始化符号 | 系统信息、网络状态、音量等 |
| 其它 | `JSGlobalProxy` 暴露 `showToast` / `translate` / `fileExists` / `startTextEdit` / `startScan` 等 | 输入法、扫描、翻译、文件 |

构建来源路径泄露了平台代号：`/build/hardware/workspace/Y08_Package/.../yd-dictpen-haasui/...`。

## 三、移植必须接受的约束

1. **UI 要重写**：MoeKoeMusic 是 Vue 3 + Electron；笔上是 Vue 2.6 选项式写法 + 标签/CSS 子集（`<div>/<text>/<image>/<scroller>` 等），没有 DOM、没有 `window`、没有 `document`。
2. **没有 Electron 主进程**：搜索、歌单、登录签名等逻辑全部要跑在 miniapp 内，走 `httpbridge`。
3. **音频**：优先 `soundPlayer` 直接播 URL；若要做「退回桌面还能放 / 下拉卡片控制」，则必须改走系统媒体服务（`falcon://<APPID>/mediaPlayerService` + Provider），复杂度高一个档。
4. **登录**：扫码/手机号登录在小屏 + 系统输入法下体验受限，建议先做「无登录：搜索 + 播放 + 收藏本地化」，登录后置。
5. **GPL-2.0**：MoeKoeMusic 是 GPL-2.0，移植属于衍生作品，上架 PStore 时源码需按 GPL 提供。

## 四、分阶段计划

- **P0 探针（已完成 ✅）**：真机验证通过——`$falcon.jsapi['http.request']` 可发任意 HTTP(S) 请求（header 透传），
  `SoundPlayer.playOnlineAudio` 可播 URL 且位置/结束事件正常。详见 `API-探针结论.md`。
  → 项目可行性确认。
- **P1 数据层（1~2 天）**：把 MoeKoeMusic 的接口层（搜索/歌曲信息/歌词/歌单）移植成纯 JS 模块，去掉 Node 依赖。
- **P2 UI（3~5 天）**：Vue2 + 组件子集重写：搜索页、歌单页、播放页（封面 + 歌词滚动）、设置页；CSS 只用文档支持的子集。
- **P3 打磨（按需）**：系统媒体卡片接管、桌面歌词、音量键、离线缓存（`fs` + `sqlite`）。
- **P4 上架**：PStore License SDK、图标、版本号、签名。

## 五、当前环境

- 便携工具链在 `tools\`（Node 20 + aiot-cli 1.0.32 + adb），用法见 `tools\README.md`。
- 已验证 `aiot-cli create` → `npm install` → `aiot-cli -p` 全链路，产出 `.amr`。
- 笔已通过 adb 连接（`7FB2900011104699`）。
