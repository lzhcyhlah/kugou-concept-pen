# 酷狗概念版 · 词典笔移植版

把开源酷狗客户端 [MoeKoeMusic](https://github.com/MoeKoeMusic/MoeKoeMusic) 的核心体验，移植到有道词典笔（PenOS / Falcon miniapp，QuickJS + Vue 2）。

界面参考 [BetterPenNcm](https://github.com/hxabcd/BetterPenNcm)，专为词典笔横向小屏重做。

> ⚠️ 非官方第三方客户端，与酷狗音乐官方无关，仅供学习与个人使用。

---

## 功能

| 模块 | 内容 |
|---|---|
| 首页 | 横向卡片流：正在播放 / 每日推荐 / 推荐歌单 / 音乐榜单 / 我的歌单 |
| 发现 | 55 个官方榜单（TOP500 等），点入看榜内歌曲 |
| 我的 | 账号信息、VIP 状态、扫码登录、我的歌单 |
| 设置 | 退出即停 · 显示歌词 · 系统播放器（实验）· 关于 |
| 播放 | 全屏左右分栏播放页：歌词 26px 滚动显示、上一首/暂停/下一首 |
| 登录 | 扫码登录（直连酷狗），登录态本地持久化 |
| VIP | 「听歌领 VIP / 看广告领 VIP」每日领取（概念版活动） |
| 搜索 | 调用系统输入法（`global.startTextEdit`） |

### 界面

- **左侧导航栏** 25vh：首页（非首页时为返回）/ 发现 / 我的 / 设置
- 深灰底 `#0f0f11`、面板 `#1a1b1f`、键底 `#242424`
- 强调色蓝 `#66CCFF`（浅 `#9FDFFF`，实心按钮 `#2f6bff`）
- 纵向尺寸全用 `vh`，横向宽度由内容区宽推导（多机型适配，见下）

---

## 安装

包格式 `.amr`（appid `8001797098718178`，应用名「酷狗概念版」）。

```bash
adb push kugou-concept-pen-v1.2.3.amr /tmp/app.amr
adb shell "miniapp_cli uninstall 8001797098718178"     # 首次安装可省略
adb shell "miniapp_cli install /tmp/app.amr"
adb shell "miniapp_cli start 8001797098718178"
```

安装前请先在词典笔上开启 ADB 调试（**设置 → 关于 → 法律监管，连续点击中央文字**）。

---

## 构建

需要 Node 20、`aiot-cli`（Falcon miniapp 打包器）。

```bash
aiot-cli -q -p                      # 产物 8001797098718178.<x_y_z>.amr → .falcon_/
python scripts/patch_amr.py 8001797098718178.1_2_3.amr out.amr
```

`scripts/patch_amr.py` 会给 `manifest.json` 注入 `props.addDesktop`（按机型声明桌面可见），
aiot-cli 自身不生成这个字段，少了它桌面上看不到应用。

> ⚠️ `aiot-cli` 在 Windows PowerShell 5.1 下用 `Compress-Archive` 打包会把路径写成反斜杠，
> Linux 侧解压失败（`Cannot find module './util/runtime'`）。若要给云函数打 Node 包，
> 用 `scripts/make_zip.py`（Python zipfile，强制正斜杠）。

---

## 架构

```
词典笔 miniapp (Vue 2 / QuickJS)
 ├── 搜索 / 歌词 / 榜单 / 歌单 / 推荐 / 取播放地址 ── 全部直连酷狗（见 docs/直连实现.md）
 │      complexsearch.kugou.com · krcs.kugou.com · lyrics.kugou.com
 │      trackercdn.kugou.com · gateway.kugou.com · specialrec.service.kugou.com
 │      cloudlist.service.kugou.com
 ├── 登录（扫码 key/check）/ VIP 状态与领取 ── 也直连酷狗（v1.0.6）
 └── 本地持久化 ── 目录名编码（fs 无写接口的变通方案，见 docs/持久化方案.md）

不需要任何自建服务器 / 云函数：v1.0.6 起源码与 amr 都不含云函数地址。
```

- **必须 `platform=lite`**（appid 3116）：用标准版调概念版接口会得到一系列假错误码
  `20002 / 20017 / 20018 / 51002 / 1203`（详见 `docs/VIP领取实现.md`）
- **VIP 领取是两步**：`ad/play_report`（或 `receive_vip_listen_song`）只记账，
  真正发钱的是 `listen_song/upgrade_vip_reward`

### 目录

```
src/pages/index/index.vue   唯一页面（首页/歌曲/歌单/榜单/我的/设置/播放页 全在里面）
src/utils/kugou.js          酷狗接口：全部直连（内容 + 登录 + VIP）
src/utils/viewport.js       多机型适配：screenSize / vh / contentWidthPx / tier
src/utils/persist.js        目录名编码持久化（save/load + 命名空间）
src/utils/md5.js            纯 JS MD5
src/app.js                  App 生命周期（onHide 退出即停）
docs/                       调研与踩坑记录（含 直连实现.md）
scripts/                    打包辅助脚本
```

---

## 全直连（v1.0.6）

**全部接口都已改为笔端直接请求酷狗**，不再经过任何云函数（首页推荐、歌单、榜单、榜单歌曲、
我的歌单、取播放地址、歌词、搜索、扫码登录、VIP 状态与领取）。

难点在于 `$falcon.jsapi['http.request']` 的几个坑（详见 [`docs/直连实现.md`](docs/直连实现.md)）：

- 请求头字段名是 **`header`（单数）**，传 `headers` 会被完全忽略
- `data` 传对象默认序列化成 urlencoded；如果 `header` 里设了
  `content-type: application/json`，则变成**带空格**的 JSON
- urlencoded 序列化时，把「JSON 去掉末位 `}` 再加上 `,"_":"`」当作 key，
  即可让序列化结果成为合法 JSON body

---

## 播放能力（v1.0.7）

参考 BetterPenNcm / NetEaseMusic 的 `soundPlayerEngine` 与 PenMusic 的 player，改用：

```js
sp.playFile(url, positionMs, rate, interruptPowerOff, reportPosition)  // → task uuid
```

- **第 5 参 reportPosition 必须为 true**，否则没有 position / duration 事件
- 在线直链也支持 `positionMs` 起始位置与 `rate` 倍速（重连发 Range）
- 媒体事件是全系统广播的（SoundPlayer 单例），必须按 uuid 过滤；stop 后 2.5s 内的
  EndChanged 当回声忽略
- 没有真正的 pause：暂停 = quickStop + 记住位置；「继续」= playFile(url, positionMs)
- seek = quickStop + playFile(url, positionMs)；倍速 = 重新 playFile 带 rate

页面新增：**-15s / +15s 定位**、**倍速按钮**（1→1.25→1.5→2→0.75）、
**当前 / 总时长 + 进度条**、**播完自动下一首**。详见 [`docs/播放优化.md`](docs/播放优化.md)。

---

## 播放列表 · 图标侧栏 · 歌词窗口 · 下载（v1.1.0）

- **侧边栏**：文字改为 Lucide PNG 图标（取自 BetterPenNcm `src/assets`），`<image :src="data-uri">`
- **播放列表**：播放页右上「列表」切换右侧面板，`<scroller>` 可滚动，当前行高亮，点行切换播放
- **歌词**：显示当前行 ±2 行窗口（当前行放大高亮），点任意歌词行 seek 到对应时间
- **下载**：`$falcon.jsapi['http.downloadFile']({ url, savePath })`
  - `savePath` 传 `$dataDir/dl/<key>.mp3` → 建成同名目录，文件在里面，名字是 `md5(url)`
  - 异步下载：轮询 `fs.readdir` + `fs.stat`，等大小稳定（约 3.8MB）再判定完成
  - `downloaded[key]=true` → 按钮显示「已下载」；启动时 `loadDownloaded()` 读 dl 目录恢复
  - 已下载歌曲播放时直接用本地文件（`playFile` 支持本地路径）

---

## 设置 → 下载目录（v1.1.2）

**默认下载到 `/userdisk/Music/KuGou`**，应用启动时 `ensureDlDir()` 自动创建目录。
「设置」页的播放设置里有一行「下载目录」，点击循环切换：
`Music/KuGou（默认）→ /userdisk/Download → 应用数据（$dataDir/dl）`。
选择存进主设置的 `downloadDir` 字段并持久化；`doDownload` / `loadDownloaded` 都使用 `dlDir`。

> 注意：`/userdisk/Music` 原权限 700 时下载 API 只建目录不落文件（无报错）；已通过 adb `chmod 777 /userdisk/Music`
> 修复并验证下载成功（4,160,979 字节）。恢复出厂设置后可能需要重新 chmod。

---

## v1.2.0 改动

- 侧栏去掉「发现」（首页已有榜单卡片），侧栏改 scroller 可滑动
- 设置页每个选项加了说明小字，分组更清晰
- 歌曲列表加「▶ 播放全部」
- **新建歌单**：我的 →「＋ 新建歌单」→ 输入名称 → `POST gateway/cloudlist.service/v5/add_list`
- **收藏到歌单**：播放页「收藏」→ 选歌单 → `POST gateway/cloudlist.service/v6/add_song`（listid 用数字 `it.listid`，不是 global_collection_id）

---

## 多机型适配

参考 BetterPenNcm 的规则（`docs/多机型适配.md`）：

- **纵向用 vh**、**横向用 px 且由 `contentWidthPx()` 推导**
- `viewport.js`：`screenSize()` 优先 `$falcon.env.screenWidth/screenHeight`，
  其次 `deviceWidth/Height`（横屏取大者为宽；800 宽一族高度封顶 254），兜底 1020×240；
  支持 `$falcon.env.custom.debug_override_screen` 调试覆盖
- 适配机型：S7 1020×240、X7/P5 960×266、X7 Pro/X8 936×280、X3 系 800×254、
  A6 Pro 560×170、A7 640×172
- 左栏 25vh、卡片宽 `0.225C / 0.42C`、播放页左右 `min(480, 0.52C)` 与余宽、设置两列 `(C−40)/2`

---

## 已知限制（设备能力）

| 限制 | 原因 |
|---|---|
| 不能拖动进度 / 跳转 | `SoundPlayer` 无 seek 接口，`playOnlineAudio` 第二参数与位置无关（实测） |
| 「暂停」非真暂停 | 无 pause/resume；「暂停」= quickStop，「继续」从头播 |
| 系统播放器开关基本不可用 | 需要实现 media Provider，本机通信通道未打通 |
| 歌词需联网 | 离线时显示「暂无歌词」 |
| 部分歌曲无法播放 | 版权受限（`error_code 31863`） |

---

## 鸣谢

- [MoeKoeMusic](https://github.com/MoeKoeMusic/MoeKoeMusic) — 开源酷狗客户端（GPL-2.0），本项目的功能与界面参考
- [KuGouMusicApi](https://github.com/MakcRe/KuGouMusicApi) — 服务端接口实现（Lines / MakcRe）
- [BetterPenNcm](https://github.com/hxabcd/BetterPenNcm) — 词典笔小屏 UI 架构与多机型适配方案（GPL-3.0），`viewport.js` 改编自其 `viewport.js`
- [PenMusic](https://github.com/yuzechen45/PenMusic) — 词典笔音乐客户端（MIT），屏幕/适配思路参考
- [NetEaseMusic](https://github.com/jwbb903/NetEaseMusic) — 词典笔网易云客户端（GPL-3.0），机型适配思路参考
- 酷狗音乐 — 音乐数据与接口

作者：**星夜**

---

## 许可证

[GNU General Public License v3.0](LICENSE)。

本项目为学习用途的非官方第三方客户端，与酷狗音乐官方无关。音乐版权归各自权利人所有，请勿用于商业用途。
