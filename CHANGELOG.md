# 更新日志

## v1.6.4 — 2026-12-27

**我们的播放器（应用内播放页）支持双语歌词（原文 + 译文）**

- `parseLrcText` 合并译文行：
  - 同时间戳的重复行 → 第二条当 `trans`
  - 酷狗双语 LRC 的实际排列：原文在 T，译文在**下一句原文的时间**（并与其同一时间戳）→
    若某行的时间 == 下一行的时间（且有上一行原文）→ 该行是上一行原文的译文
  - 结果行 `{t, text, trans}`
- `lyricWindow` 带上 `trans`；模板在原文下加 `<text class="lytrans">`（当前行 `.lytrans-on` 高亮）
- `.lyrow` 改为 `flex-direction: column`（原文/译文竖排）；新增 `.lytrans` 3.75vh 灰色 / `.lytrans-on` #9FDFFF
- 实测：读 `/userdisk/憧れの残響 - Dazbee.lrc` → 36 行 31 条译文；截图显示
  「頬撫でる風の優しさに / 微风轻抚脸颊的温柔」等原文+译文

---

## v1.6.3 — 2026-12-27

**系统播放器开 → 弹出的是系统播放器 UI（不再弹我们应用内的播放页）**

- 官方 2.20.0 `mediaPlayerManager` 有 `showMediaPlayer / showPlayerGuide` 命令 → 新增
  `systemPlayback.showMediaPlayer()`（`sendCommand('showMediaPlayer', {})`）
- sys 模式下 `playRow` 成功后不再 `this.playerOpen = true`，改调 `showMediaPlayer()`（日志 `UI|sysshow|showMediaPlayer`）
- `openPlayer()`（首页「正在播放」卡片）与「点正在播的那首」（play-same 分支）在 sys 模式也改为 `showMediaPlayer()`
- 副作用处理：`showMediaPlayer` 会让系统播放器 App 成为前台（日志 topAppId → 8001650599023931）→ 我们收到
  `onHide` → v1.5.1 的 sysautostop 会把播放 pause 掉（s1 sec=0）
  → `showMediaPlayer()` 记 `openedAt`，`__onSysAutoStop` 在 3s 内跳过（日志 `UI|sysautostop-skip`）
- 普通（关闭 sysPlayer）模式完全不变：`playerOpen = true` 仍弹我们自己的播放页

### 真机实测（15:10）

```
SYS|playAlbum accepted true → UI|sysplay|ok 我要找到你 → UI|sysshow|showMediaPlayer
（无 sysautostop；topAppId → 8001650599023931 系统播放器）
UI|s1|sec=2 idx=0 name=我要找到你 album=my5ieex6-1 playerOpen=false
截图：系统播放器界面（标题「我只在乎你」/字幕区「当前内容无字幕」）
```

（注：打开系统播放器 UI 后日志里还出现过一次 `SyntaxError: unexpected token 'undefined'`（系统侧
mediaPlayerManager），尚不确定是否与我们的数据有关，下次再查。）

---

## v1.6.2 — 2026-12-27

**修复：开启系统播放器后仍会启动我们自己的 SoundPlayer** —— sysPlayer 开时所有路径都不再碰 SoundPlayer：

- `playRow` 的 sys 分支：`systemPlayback.play` 抛错后原来会 **catch → 继续走 SoundPlayer**（`系统播放器失败，回退`）
  → 现在 catch 里直接 `return`，状态「系统播放器失败」，不再回退
- `pauseOrResume`：原来 sys 分支条件 `sysPlayer && getAlbumKey()`，**重启后 albumKey 为空**（v1.4.0 恢复的
  curUrl/curIndex 还在）会落到 SoundPlayer 的 `startAt` → 现在 `if (this.sysPlayer)` 一律只走系统：
  有 albumKey → control pause/play；没有但有 curUrl → `playRow(curIndex, true)` 重新 handoff 给系统
- `initLastPlay()`：sysPlayer 开时直接 return（之前它会 `ensurePlayer()` + 订阅 SoundPlayer 事件 →
  等于把我们播放器的实例与事件链又接上）
- `toggleSetting('sysPlayer')` 开时：如果自己的 SoundPlayer 正在响，先 `quickStop()`+`stop()` 并 paused=true
- 其余：`seekBy / seekToLine / cycleRate` 在 sys 模式早已改为提示不支持的 return（v1.6.1）

> ⚠ 本版构建时**设备掉线**（adb devices 空），未做真机验证、未安装到笔（笔上是 v1.6.1）。
> 你说的「还是会启动我们的播放器」我推断命中上面某条（最可能是 playAlbum 失败后的 fallback 或重启恢复后
> pauseOrResume 落入 SoundPlayer）；如果装上后还有，请给我那段时间的日志里 `UI|sysplay` / `UI|sysplay-err` /
> `UI|play|` 行。

---

## v1.6.1 — 2026-12-27

**核对官方网易云音乐 v2.20.0（8001649731775833）bytecode 后修正 v1.6.0 的两处错误**：

- 官方 `mediaPlayerManager` / 整个 2.20.0 包里**搜不到 seek/position** → 该协议没有 seek 能力；
  v1.6.0 的 `control('seekPosition', {position:ms})` 是无效命令（seek 后出现 `JSON.parse(undefined)` SyntaxError）
  → **sysPlayer 模式下禁用 seekBy / 点歌词定位**，提示「系统播放器不支持定位」
- 官方 provider 字节码里 **没有 `next` 这个 action**（0 次出现；只有 previous/loadMedia/loadFirstMedia/loadLastMedia/loadMore/random…）；
  系统收到 `playNext` 后只做了 doPause→stop，没回调 provider → v1.6.0 的 `control('playNext')` 不生效
  → v1.6.1 改回：`next()/prev()` 仍走 `playRow(i, true)` → 再 `systemPlayback.play(全队列, i, url)`（重新 playAlbum，官方也用这个）
- 保留：全队列 handoff（20 首）、provider loadMedia 时 directSongUrl 现场解析、进度轮询 getCurrentPos + getCurrentMedia 同步 curIndex

### 真机实测（14:59）

```
UI|s1|sec=2 idx=0 name=你想要的 album=my5i02fq-1
UI|s2|next() → SYS|playAlbum accepted true → UI|sysplay|ok 麻雀
PROV|loadMedia at=1 麻雀
UI|s3|sec=2 idx=1 name=麻雀 album=my5i05ox-2       ← next 成功、进度在走
```

（seek 已禁用，不再触发 SyntaxError）

---

## v1.6.0 — 2026-12-27

**开启系统播放器 → 整条播放走官方逻辑；关闭 → 自己的 SoundPlayer**（只改 sysPlayer 分支）

- `playRow` 的 sysPlayer 分支：把**全部 songs**（每首 id/title/artist/aaId/albumId/hash）作为队列交给
  `systemPlayback.play(items, i, url)`（之前只有当前 1 首）
- provider `entryAlbum` 记下 `queue.token/userid`；`loadMedia` 遇到没有 mediaUrl 的歌（next/prev 切歌）
  就 import 的 `directSongUrl(aaId, albumId, hash, userid, token)` 现场解析地址
- 页面控制：
  - `next()/prev()` → `systemPlayback.control('playNext'/'playPrev')`
  - `seekBy(delta)` / 点歌词 `seekToLine` → `control('seekPosition', {position: ms})`
  - `cycleRate` → 系统播放器不支持倍速（提示）
  - 1s 轮询 `getCurrentPos` 更新 sec 之外，再 `getCurrentMedia` → 解析 `media_id_key` 的 position →
    回写 `curIndex / curName / curUrl`（系统切歌后界面跟着走）
- `systemMedia.js` 加 `currentInfo()`（getCurrentMedia）
- 关掉系统播放器时仍走原来的 SoundPlayer 路径（未改）

### 真机实测（2026-12-27 14:56，设备中途断开后重连）

```
SYS|playAlbum accepted true
PROV|cmd entryAlbum → loadMedia at=0 陷阱 → notifyMediaPlayAction → downloadSubtitleFile
UI|sysplay|ok 陷阱
UI|s1|sec=2 idx=0 name=陷阱 album=my5hvsjf-1        ← 全队列 handoff OK
UI|s2|next()  → control('playNext')
（之后没有任何 PROV|cmd loadMedia，s3 仍 idx=0 name=陷阱）     ← playNext 没生效
UI|s4|seekBy30 sec=33 → control('seekPosition',{position:33000})
SyntaxError: unexpected token: 'undefined' （14:56:26/27）       ← seek 又触发了
UI|s5|sec=33 dur=0
```

结论：v1.6.0 **只验证到「整队列交给系统 + 系统在播」**；`next/prev` 的 system control 没有让系统调 provider 的
`loadMedia`，`seekPosition` 触发系统侧 JSON.parse(undefined) SyntaxError —— **尚未跑通**，下一步继续查
官方 2.20.0 的 control 调用参数/命令名（playNext vs playNextMedia 等）与 seek 参数 shape。

---

## v1.5.1 — 2026-12-27

对照**官方版网易云音乐 v2.20.0**（笔上 appid `8001649731775833`，otaVersion 4.20.0）修复系统播放器问题：

- 官方 2.20.0 结构：`providers/mediaPlayerListProvider.js.bin`，`media_list_type: cloudmusic_media_list`，
  provider 处理 `getProviderType / getPoviderName / entryAlbum / loadMore / loadMedia / loadFirstMedia / loadLastMedia /
  previous / random / downloadSubtitleFile / getFavoriteState / addToFavorite / removeFromFavorite / clearMediaList /
  notifyMediaPlayAction / getCurrentMediaCount / delMedia / delMedias / resetPlayer`
- **修 SyntaxError**：我们 provider 对 `downloadSubtitleFile` 回了 `{status:7}` → 系统侧
  `SyntaxError: unexpected token: 'undefined'`（`JSON.parse(undefined)`，14:35 起反复出现）
  → 现在回 `{status:0}`；并补了 `getPoviderName`('kugou-MediaPlayerListProvider')、`loadMore`、`random`、
  `addToFavorite/removeFromFavorite/resetPlayer/delMedia/delMedias`
- provider 的每个 action 都打 `PROV|cmd <action>` 日志（实测收到：entryAlbum/loadMedia/notifyMediaPlayAction/downloadSubtitleFile）
- **系统播放器模式的「退出即停」**：`app.js onHide` 在 autoStop 时调用 `$falcon.__onSysAutoStop()` →
  `systemPlayback.control('pause')` + paused=true + status「已停止（退出即停）」+ 日志 `UI|sysautostop`
- 实测：改后重跑「播放 → HOME」14:44 段 **SyntaxError 计数 0**（此前最后一次 14:41:25）

---

## v1.5.0 — 2026-12-27

**系统播放器（照 NetEaseMusic 的 systemMediaContract 移植）**

- 参照笔上已装的「网易云音乐 2.1.45」实现（源码 jwbb903/NetEaseMusic）：
  - `$service_proxy`（libfalcon.so 提供）→ `connect('falcon://8001650599023931/mediaPlayerService')`
  - 向系统媒体服务 `playAlbum({playInfo: JSON.stringify(info), playOptions: JSON.stringify(...)})`
  - `info = {provider_info:{type:'mediaplayer_list', name:'酷狗概念版', path:'falcon://8001797098718178/systemProvider'},
    play_album_unique_id, media_list_type:'kgmusic', album_info, media_info, backgroundQueue:{items,index,firstSession}}`
  - media 字段：media_source / media_id_key('sp1~albumKey~source~id~position') / media_title / media_artist /
    media_url / media_duration(ms) / media_history_pos 等
  - 系统回调：`getProviderType`→'mediaplayer_list'、`entryAlbum`（读 backgroundQueue）、`getCurrentAlbum`、
    `getCurrentMediaCount`、`loadMedia/loadFirstMedia/loadLastMedia/next/previous`、`notifyMediaPlayAction`、
    `clearMediaList/resetCurrentMediaList`、`getFavoriteState`
- **新文件** `src/utils/systemMedia.js`（前台 SystemPlayback：support/connect/play/control/position/playing）
  与 `src/providers/systemProvider.js`（provider 入口）——**静态 `import ServiceProxy from '$service_proxy'`**
  （用 `require('$service_proxy')` 在独立 .js 模块里报 `ReferenceError: require is not defined`）
- `src/app.json` 新增：`"providers": {"systemProvider": "providers/systemProvider.js"}`
  → aiot-cli 产出 `providers/systemProvider.js.bin`（amr 6 个文件）
- index.vue：设置「系统播放器」开关 → `systemPlayback.isSupported()`；开启后 `playRow` 走
  `systemPlayback.play(items=[当前歌曲], 0, url)`（不再用 SoundPlayer）；`pauseOrResume` → control('pause'/'play')；
  1s 轮询 `getCurrentPos` 更新 sec；关闭时 control('resetPlayer')；`sysPlayer` 写入主设置持久化

### 真机实测（2026-12-27）

```
UI|syssup|supported=true
SYS|playAlbum accepted true
UI|sysplay|ok 明明就
PROV|onCreate → onConnected -> providerReady → entryAlbum items=1 index=0 → loadMedia at=0 明明就
UI|s1|sec=2 paused=false status=系统播放器播放中 album=my5h16pf-1
UI|s2|sec=5 paused=false status=系统播放器播放中
（PROV 还收到一个未处理的 downloadSubtitleFile，按默认 status 7 回复）
```

### 限制（首版「尝试」）

- 队列只给当前 1 首（items 只有一首，durationMs=0，没歌词字幕）→ next/prev 在系统侧会越界
- seekBy/cycleRate 等还没接到 system control（seekPosition 等）
- 若某机型没有 `$service_proxy` → isSupported=false，「系统播放器：不可用」

---

## v1.4.0 — 2026-12-27

**启动时检测「目前是否在播放」**

- 实测 SoundPlayer 只有播放方法（stop/play/playFile/playTts/playOnlineAudio/quickStop/…），**没有状态 getter**；
  `$falcon.jsapi` 16 个 key 也没有 audio/media/player 状态 API → 只能自己记 + 用系统广播事件探测
- **保存状态** `savePlayState()`：
  - `pl` 命名空间(小)：`{h:hash, a:aaId, b:albumId, s:sec, d:duration, r:rate, p:paused}`（≤117 chars）
  - `pn` 命名空间：`{n:curName}`（歌名单独存，避免超长度）
  - 调用点：playRow 成功、pauseOrResume、onAutoStopCb，以及 mounted 里每 8s 一次（仅 curUrl 且 curIndex>=0）
- **启动恢复/检测** `initLastPlay()`：
  - `loadLastPlay()` 读 pl/pn → curName/sec/duration/rate + paused=true（先假设停了）
  - `ensurePlayer()` 订阅事件 → 设 `detect={id:'',ms:0}`，等 1800ms
  - 期间 position 事件到来 → 记 id/ms（事件是系统广播，`detect` 期间 duration/end 事件忽略）
  - `finishDetect()`：有 id → **正在播放**：采纳 curId、sec=ms/1000、paused=false、status「正在播放 · 歌名」；
    没 id → paused=true、status「上次播放已停止」
  - 两种都 `songs=[lastSong]; curIndex=0`，并 `directSongUrl` 取回 curUrl（+showLyric 时 loadLyric）→ 点播放可从 resumeSec 继续
- 事件处理器在 `detect` 期间不覆盖恢复的 sec

### 真机实测（2026-12-27，kill -9 miniapp 后重新 start）

```
（在播）UI|plload|{"h":"37A8…","a":"32218352","b":"979856","s":14,"d":239,"r":1,"p":0}
　　　　UI|pldetect|playing sec=55
　　　　UI|r2|last=青花瓷 sec=57 paused=false status=正在播放 · 青花瓷 songs=1 curUrl=true
（暂停后）UI|plload|{"h":"7771…","s":5,"d":220,"r":1,"p":1}
　　　　UI|pldetect|idle sec=5
　　　　UI|r2|last=成全 sec=5 paused=true status=上次播放已停止 songs=1 curUrl=true
```

> 注意：kill -9 后第一次 `miniapp_cli start` 页面没被拉起（日志里只有系统 control 请求）；要再 `debugApp` + `start` 一次才加载页面。

---

## v1.3.4 — 2026-12-27

**点「正在播放」的那首歌不从头重播**

- `playRow(i, force)` 新增 `force` 参数；`i === curIndex && curUrl` 且非 force 时：
  - 设 `playerOpen = true`（打开播放页）
  - 若 `paused` → `pauseOrResume()` 从 `resumeSec` 续播
  - 否则什么都不重做（播放继续），日志 `play-same`
- `next()/prev()/autoNext()` 改为 `playRow(i, true)`（单曲列表 `next` 时还能重新开始）
- 播放全部 `playAll()` 仍是 `playRow(0)`（若正在播第一首则不会重播）

### 真机实测（2026-12-27）

```
UI|b1|sec=4 paused=false
UI|play-same|0 sec=4
UI|b2|after same tap sec=4 paused=false open=true   ← 点正在播的这首：不归零、打开播放页
UI|b3|sec=6                                           ← 继续播放
UI|b4|paused=true sec=6 resume=6
UI|play-same|0 sec=6
UI|b5|after tap while paused sec=6 paused=false       ← 暂停时点它：从 6s 续播
UI|b6|sec=8
```

---

## v1.3.3 — 2026-12-27

**修复「退出即停」不生效**：

- 真机日志每次都是 `APP|onHide autoStop=true hasPlayer=false` —— app.js 读 `$falcon.__player`，
  但 `ensurePlayer()` 创建 `SoundPlayer` 后**从未把它赋给 `$falcon.__player`**（grep 到 0 处赋值）
- 修复：`ensurePlayer()` 里 `$falcon.__player = p`
- 同时注册 `$falcon.__onAutoStopCb`：设 `resumeSec = sec`、`manualStop = true`、`stopAt = Date.now()`、
  `paused = true`、状态「已停止（退出即停）」、日志 `UI|autostop|sec=…`
- `app.js` onHide：先调 `$falcon.__onAutoStopCb()`，再 `p.quickStop(); p.stop()` → 停下的 end 回声被
  `stopAt` 2.5s 窗口吞掉，不会误触发自动下一首；回到应用后按播放从 `resumeSec` 续播

### 真机实测（2026-12-27，用 /dev/input/event2 发 KEY_HOME 触发真实 onHide）

```
（修复前）APP|onHide autoStop=true hasPlayer=false    ← 从未停过
（修复后·开）APP|onHide autoStop=true hasPlayer=true
　　　　　　UI|autostop|sec=5
　　　　　　APP|onHide stopped
　　　　　　SoundPlayer progress 停在 13:52:46（hide 13:52:51），之后无新 progress
（修复后·关）APP|onHide autoStop=false hasPlayer=true  ← 无 stopped，进度继续
```

---

## v1.3.2 — 2026-12-27

**点歌词定位歌曲位置**（已有 seekToLine 的完善）：

- `seekToLine(i)`：点击任一行歌词 → 取 `lines[i].t`（clamp 到 [0, duration-1]）→
  播放中 `quickStop()` + `startAt(t)`；暂停中只改 `sec` / `resumeSec`
- 新增：定位后 `lyricShift = 0; lyricManual = false` → 退出拖动产生的「手动浏览」偏移，窗口回到当前行
- 暂停态也记日志 `lyric-seek-paused`；播放态日志 `lyric-seek`
- 状态栏显示「已定位 mm:ss」

### 真机实测（2026-12-27）

```
UI|s2|manual shift=3 win=[1..5]                     手动浏览状态
UI|lyric-seek|37s                                    seekToLine(10) → t=37.21
UI|s3|after seek call shift=0 manual=false sec=37 status=已定位 0:37
UI|s4|sec=39 idx=10 shift=0 win=[8,9,10,11,12]       播放继续，高亮/窗口到第 10 行
UI|s5|paused=true sec=39
UI|lyric-seek-paused|2 9s
UI|s6|paused seek sec=9 resume=9 status=已定位 0:09 idx=1  暂停态也能定位
```

---

## v1.3.1 — 2026-12-27

**歌词可以滑动了**

- 歌词窗口（`lyricWindow`）中心 = `lyricIndex + lyricShift`，`lyricShift` 是拖动产生的行偏移
- `.lyric-wrap` 绑定 `@touchstart/@touchmove/@touchend/@touchcancel`：
  - 坐标读取 `lyrPoint(e)`：按 BPN 的经验逐级兜 `changedTouches → touches → targetTouches → e.data → e.detail → e`，
    字段 `pageY → clientY → screenY → y`（不同固件字段不同）
  - `lyrMove`：`shift = 基础偏移 - round(Δy / 行高)`，行高按 `layout.h * 0.0792`（约 lyrow 1.25vh上下 padding + 5.42vh 字）
    并 clamp 到 `[-idx, n-1-idx]`
- 拖动后 `lyricManual=true` → 停止自动跟随（新行到来不再重置窗口），顶部出现「**回到当前**」按钮 → 点击复位
- 点歌词行 seek 仍保留；`playRow` / 加载歌词时复位 shift/manual
- 新样式 `.lyr-back` / `.lyr-back-t`

### 真机实测（2026-12-27）

```
UI|l1|lines=83 idx=8 win=[6,7,8,9,10]        自动跟随窗口
UI|l2|idx=12 shift=5 manual=true win=[15..19] 向上拖（pageY 140→40）后窗口后移、暂停自动跟随
UI|l3|shift=0 manual=false win=[10..14]        resumeLyric() → 回当前行窗口
```

---

## v1.3.0 — 2026-12-27

列表的加入与删除：

- **歌曲列表行操作按钮**：每行右侧有「＋」和（仅我的歌单里）「删」
  - 「＋」→ 打开「加入歌单」选择页（我的歌单列表）→ 点目标歌单 → `add_song` 成功返回原页面
  - 「删」→ `POST cloudlist.service.kugou.com/v4/delete_songs`
    body: `{listid, userid, data:[{fileid: Number(fileid)}], type:0, token, list_ver:0}`
    成功后从当前 songs 移除、刷新我的歌单数量
  - `directSheetSongs` 的映射补上 `fileid` / `mixsongid` / `aaId`（audio_id）
  - 当前打开的是哪个「我的歌单」用 `curSheet` 记录（openRec/榜单/搜索会清空）
- **播放列表（队列）页**每行右侧「×」移除：songs.splice；正在播放的那首不让移除（提示）
- 新页面 `sheetpick`（加入歌单）→ pageTitle「加入歌单」；goBack 回到来源页
- 新样式 `.rowact/.rowact-t/.rowdel-t/.qrm/.qrm-t`

### 真机实测（2026-12-27）

- 删歌：`PL|del|{"data":{"pre_list_ver":1,…}}` → `UI|t3|after del n=0`（「词典笔测试歌单」里唯一一首被删成功，count 0）
- 列加歌：推荐歌曲项没有 `hash` 字段 → `addRowToSheet` 里用 `directSongUrl(aaId, albumId, hash)` 解析并回填 `it.hash`
  → `UI|t4|page=sheetpick pending={…"hash":"5…"}` → `PL|addsong|{"status":1,…}` → `UI|t5|status=4 个歌单 page=songs`
- 队列移除：`UI|t6|queue 20->19`

---

## v1.2.4 — 2026-12-27

「我的」页面 UI 优化（截图确认的问题）：

- **修复**：`.mine-h` 原来是 `<text>` 的样式（无 flex），改成 `<div>` 后标题和「＋ 新建歌单」变成竖排、按钮被拉成整行宽的大蓝条
  → 现在 `.mine-h` 是 flex row（高 11.67vh），标题「我的歌单」+ 蓝色数字 + 右侧小号「＋ 新建歌单」按钮
- 账户卡：头像 12.5vh、`.acct-info` 两行（昵称 6.67vh / VIP 到期 4.58vh），VIP 文字金色 `#F5C451`
- 歌单行改用 **紧凑的 `.msrow`**（14.58vh 高）：序号 + 名称 + 右侧「n 首」+ `›`
  → 屏幕能显示更多歌单
- 新增 `.midx/.mname/.mcount/.mchev` 等样式

---

## v1.2.3 — 2026-12-27

修复设置子页 UI（真机截图确认的问题）：

- 之前子页沿用 `.settings/.scol/.srow2`（双栏布局）：卡片只有**半屏宽**且被拉伸到满高，文字之间大段空白
- 改为新的**整宽选项卡片** `.optgroup`（背景 #1a1b1f、圆角 5vh）+ `.optrow`（固定 16.67vh 行高）：
  - 播放设置页：三行（退出即停 / 显示歌词 / 系统播放器），标题 6.25vh + 灰色说明 4.17vh + 右侧开关
  - 下载目录页：一行（目录名 + 路径 + 「切换」按钮）+ 底部提示
- **设置类页面隐藏顶栏搜索框**（computed `showSearch`），并清掉上一页残留的状态文字（如「6 歌单 · 20 首」）
- `.opthint` / `.optbtn` 等新样式

---

## v1.2.2 — 2026-12-27

**「关于」页仿 NetEaseMusic 的 aboutPage 重做**：顶部「关于应用」标题 + 可滚动卡片流

| 卡片 | 内容 |
|---|---|
| 开源致谢 | MoeKoeMusic(GPL-2.0) · KuGouMusicApi(MIT) · BetterPenNcm(GPL-3.0) · PenMusic(MIT) · NetEaseMusic(GPL-3.0) · 本项目 GitHub 链接 (GPL-3.0) |
| 应用信息 | 酷狗概念版 · 词典笔移植版 / 版本 v1.2.2 / 应用 ID 8001797098718178 / 作者 星夜 / 非官方声明 |
| 更新日志 | 各版本简要 |
| 路径信息 | 数据目录 `$dataDir` / 下载目录 `dlDir` |
| 反馈与交流 | PStore / GitHub Issues |

- 样式：卡片 `#1a1b1f` 圆角 5vh；区块标题强调蓝 `#66CCFF`；正文 `#b9b9c0`；品牌名 `#9FDFFF`
- 页面 title = 关于应用，pageSub = v1.2.2

---

## v1.2.1 — 2026-12-27

按 BetterPenNcm 的导航方式重构：

- **侧栏增加「播放列表」入口**（queue 图标）→ 打开独立「播放列表」页：可滚动队列、当前行高亮、点行切歌、
  「▶ 播放全部」按钮
- **设置改为菜单页**（不再一页堆完）：
  - 播放设置 → 新页面（退出即停 / 显示歌词 / 系统播放器）
  - 下载目录 → 新页面（显示当前目录 + 「切换」按钮）
  - 关于 → 新页面（版本、作者、鸣谢）
  - 条目是 图标 + 标题 + 灰色说明 + 右侧 › 的卡片行
- 子页面返回逻辑：关于/播放设置/下载目录 → 返回设置；设置 → 返回首页
- 侧栏 设置 按钮在子页面里也保持高亮（computed `inSettings`）
- pageTitle/pageSub 补上 queue/setplay/setdl/about

---

## v1.2.0 — 2026-12-27

### UI

- **侧栏去掉「发现」按钮**（首页已有「音乐榜单」卡片）；侧栏改为 `<scroller>` 可滑动（内容包在 `.rail-inner` 里）
- **设置页 UI 优化**：每个设置项改为「标题 + 灰色说明小字」，卡片标题用强调蓝；
  新增 `.scol2` / `.sdesc` 样式（退出即停/显示歌词/系统播放器/下载目录 都有说明）
- 歌曲列表页顶部新增 **「▶ 播放全部」** 按钮 + 曲目数

### 歌单功能（新）

- **新建歌单**：我的 → 「＋ 新建歌单」→ 系统输入法输入名称 → 直连 `POST gateway/cloudlist.service/v5/add_list`
  - body: `{userid, token, total_ver:0, name, type:0, source:1, is_pri:0, from_shupinmv:0}`（pair 技巧）
  - query: `last_time, last_area:'gztx', userid, token` + 默认参数
  - 成功后 `loadMySheets()` 刷新列表
- **收藏到歌单**：播放页顶部「收藏」chip → 右侧显示「加入歌单」面板（mySheets 列表）→ 点某个歌单
  → `POST gateway/cloudlist.service/v6/add_song`
  - body: `{userid, token, listid, list_ver:0, type:0, slow_upload:1, scene:'false;null', data:[{number:1,name,hash,size:0,sort:0,timelen:0,bitrate:0,album_id,mixsongid}]}`
  - ⚠️ **listid 必须是数字字段**（`it.listid`，如 6），传 `global_collection_id`（collection_3_…）会报 `error_code 30203`
  - mySheets 映射补上 `listid` / `gid` 字段

### 真机实测

```
PL|create|{"data":{"info":{"list_create_listid":6,"list_create_gid":"collection_3_2155183109_6_0",...}}}
UI|newlist|… → 歌单列表出现「词典笔测试歌单」id=collection_3_2155183109_6_0 listid=6
PL|addsong|{"status":1,"data":{"listid":6,...}}   ← 用数字 listid=6 成功
UI|p5|status=已加入：词典笔测试歌单
```

> 测试期间在账号里创建了歌单「词典笔测试歌单」(listid 6) 并加了 1 首歌，可在酷狗 App 里删除。

---

## v1.1.2 — 2026-12-27

- **默认下载目录改为 `/userdisk/Music/KuGou`**（应用启动时 `ensureDlDir()` 自动创建）
- 设置 → 播放设置 → 「下载目录」循环选项：
  `Music/KuGou（默认）→ /userdisk/Download → 应用数据($dataDir/dl)`
- `dlDir = downloadDir || '/userdisk/Music/KuGou'`
- **修复下载失败根因**：`/userdisk/Music` 权限原为 **700**（root），下载 API 会建目录但写不进文件；
  `chmod 777 /userdisk/Music` 后实测下载成功
- 实测（笔端）：
  - 启动前 `/userdisk/Music/KuGou` 不存在 → 启动后自动出现
  - `UI|d1|dir=/userdisk/Music/KuGou setting=""`
  - `download-stat|4160979 9241a7164fa31242833f8751420f710e md5url=9241a716…`
  - 文件：`/userdisk/Music/KuGou/A549238FA1B05EABE841DFE110899647.mp3/9241a7164fa31242833f8751420f710e`（4,160,979 字节）

> ⚠️ `/userdisk/Music` 的 777 权限是用 adb 改的，在设备上持久生效；若恢复出厂设置可能需要再 `chmod 777 /userdisk/Music`。

---

## v1.1.1 — 2026-12-27

- **设置 → 播放设置 → 「下载目录」**：点击在 `默认(应用数据) / /userdisk/Download` 间切换
- 选中的目录存入主设置（`downloadDir` 字段，持久化）
- `doDownload` / `loadDownloaded` 改用 `dlDir`（= 设置的目录，默认仍为 `$dataDir/dl`）
- 切换目录后自动重新扫描该目录里已下载的 `<key>.mp3/` 子目录

### 实测（2026-12-27）

- 循环切换正常：`before=/…/data/dl → after=/userdisk/Music → /userdisk/Music/KuGou → /userdisk/Download → 默认`
- `/userdisk/Download`：下载成功 `download-stat|3965376 7a2db5… md5url=…`，文件确实落在
  `/userdisk/Download/4E29…mp3/7a2db5654576359d3b5ffef37dea8a96`（3,965,376 字节）
- `/userdisk/Music` 及其子目录 `KuGou`：**下载失败**（API 建了目录但没有文件，轮询 45s 后 `download-stat|0`，
  无错误日志）——因此未放进选项
- 切换目录后 `save|ok`；`dlDirLabel` 显示目录名

---

## v1.1.0 — 2026-12-27

UI 重构（参考 BetterPenNcm / NetEaseMusic / PenMusic）：播放列表、图标侧边栏、歌词窗口、下载。

### 侧边栏图标（取自 BetterPenNcm 的 Lucide PNG 图标）

- 四个导航键由文字改为 `<image>` 图标（白 PNG，data-URI）：
  首页→note、返回→back、发现→disc3、我的→user、设置→settings
- 选中态仍用按钮底色（`#2e3138` + 描边）表示，平台不能给 image 染色
- 播放控制键也改成图标：prev / pause（paused 时 play）/ next

### 播放列表（播放页）

- 播放页右上新增「列表」按钮，可切到右侧的 **播放列表**（`songs` 队列）
- 列表是 `<scroller>`，可触摸滚动；当前播放行高亮；点任意行立即切换播放

### 歌词显示优化

- 原来只显示当前一行 → 现在显示 **当前行 ± 2 行的窗口**（最多 5 行）：
  当前行 10vh (~24px) 高亮色 `#9FDFFF`，其余 5.42vh (~13px) 灰色
- **点歌词行跳转到对应时间**（quickStop + playFile(positionMs)）
- `lyricIndex` 由 `sec` 计算；`lyricWindow` 返回带 `on` 标记的行数组

### 下载

- 播放页顶部「下载」按钮 → `$falcon.jsapi['http.downloadFile']` 下载当前曲目到
  `$dataDir/dl/<hash|a+aaId>.mp3`（目录用 fs.mkdir 建）
- 下载后 `fs.stat` 校验大小 >10KB → 标记 `downloaded[key]=true`；按钮显示「已下载」
- 启动时 `fs.readdir($dataDir/dl)` 恢复已下载列表
- 已下载的歌曲播放时直接使用本地文件路径（playFile 支持本地文件）

### 真机验证（2026-12-27）

- 通过用户提供经 InkBridge 解锁的 ADB 验证（`adb shell auth` 认证已用 InkBridge 一键维护通道解决）
- 日志实测：`UI|n1|lyrics=74 win=5 idx=0 on=1 dur=289`（歌词窗口/高亮）、`UI|n2|queue=20 curIdx=0`（播放列表）
- **`http.downloadFile` 参数实测**：
  - 参数名是 `savePath`（传 filePath 会报 `downloadFile fail: savePath is empty!`）
  - `savePath` 传 `$dataDir/dl/<key>.mp3` 时被当目录解析：建同名目录，下载文件写在其内
  - 下载文件名为 `md5(url)`，大小约 3.8MB
  - 下载是异步的：需轮询 `fs.readdir`/`fs.stat` 直到**大小稳定**（<10KB 或还没写完会误判）
  - 成功日志：`download-stat|3830799 f82a88d6… md5url=f82a88d6…`，文件持久存在
  - 本地播放路径：`dlFiles[key] = dl/<key>.mp3/<md5(url)>`；`downloaded[key]=true` → 按钮显示「已下载」
  - 启动时 `loadDownloaded()` 读 dl 目录（每首歌一个 `<key>.mp3/` 目录）恢复 downloaded/dlFiles

> 说明：屏幕当时停系统「法律监管」页/背光被休眠，截图与视觉验证没做成；上述均为 adb 日志 + 文件系统实测。

---

## v1.0.7 — 2026-12-27

播放优化（参考 BetterPenNcm / NetEaseMusic 的 `soundPlayerEngine` 与 PenMusic 的 player 逻辑）。

### 核心：改用 `SoundPlayer.playFile(url, positionMs, rate, interruptPowerOff, reportPosition)`

- 第 5 参 `reportPosition` 必须 true 才会派发 position / duration 事件（之前用 playOnlineAudio 收不到 duration）
- 在线直链同样支持起始位置与倍速（播放器重连发 Range 续播）
- 媒体事件 callback 是 (uuid, ms)，必须按 playFile 返回的 uuid 过滤（SoundPlayer 是全系统单例，事件全广播）
- stop/quickStop 后的 EndChanged 在 2.5s 内视为回声忽略（不算"播完"）

### 新能力

- **真正的位置续播**：暂停记住位置，「继续」从该位置重新 playFile（之前会从头开始）
- **「-15s / +15s」定位**：quickStop + playFile(positionMs) 重新打开
- **倍速按钮**：1x → 1.25x → 1.5x → 2x → 0.75x 循环（重新 playFile 生效）
- **播放页显示 当前 / 总时长 + 进度条**（progressPct）
- **播放结束自动下一首**（列表播完停）

### 修复

- `directSongUrl` 缺 `signature` → 返回 err signature 20006（FC 的请求实测是带 signature 的）
- 已登录时 `key` 里用了 userid 但 params 没带 token/userid → 服务端按 0 算 key 不匹配；现在 token/userid 进 params
- `IsFreePart` 改回 0 与 FC 一致

### 实测（笔端日志）

```
UI|start|pos=0 rate=1 id=ea3b3e00
UI|t5|sec=5 dur=247 state=播放中
UI|t6|before-seek sec=6 → start pos=21000 → t9 sec=23 dur=247
UI|start|pos=24000 rate=1.25 → t14 sec=28 dur=247 rate=1.25
UI|t15 pause sec=29 → paused? true
UI|start|pos=29000 rate=1.25 → resume sec=33 dur=247 status=播放中
```
进度/时长事件、seek、倍速、暂停续播全部在笔上验证通过。

---

## v1.0.6 — 2026-12-27

**登录 / VIP 领取也改成直连** → 完全不依赖云函数，源码里已删除全部 `fc*` 函数与 `FC_BASE`。

### 直连实现

| 功能 | 接口 | 签名 |
|---|---|---|
| 扫码登录取 key | `login-user.kugou.com/v2/qrcode` | **web 签名**（salt NVPh5oo…）appid 1001 |
| 扫码状态查 token | `login-user.kugou.com/v2/get_userinfo_qrcode` | web 签名，appid 1005 + `dev` |
| VIP 状态 | `kugouvip.kugou.com/v1/get_union_vip` | lite android 签名 + token/userid |
| 听歌领 VIP | `/youth/v1/recharge/receive_vip_listen_song` → `/youth/v1/listen_song/upgrade_vip_reward` | lite android |
| 看广告领 VIP | `/youth/v1/ad/play_report`（JSON body，pair 技巧）→ upgrade | lite android |

- query 参数里带 `token`、`userid`（字符串）；`kugouid` 传 Number
- 无 hash 时的歌词兜底也改成直连：`lyrics.kugou.com/v1/search` → `/download`（`directLyricByName`）
- `297002`（已领取过升级奖励）显示服务端原话

### 实测（笔端日志）

```
UI|vip|{"isVip":true,"vipType":"svip","endTime":"2026-12-28 04:33:41"}
UI|claim-test|{"error_msg":"已经领取过升级vip奖励","error_code":297002}   ← 直连到达发奖接口
```

PC 上实测直连领取：`receive_vip_listen_song` error_code 0 → `upgrade_vip_reward` 返回 `recharge_hours:24`；
`busi_vip` 出现 svip/tvip 活跃（至 2026-12-28 04:33）。
`ad/play_report` 直连返回 `remain_vip_hour:21, done:1`。

### 删除

- 全部 `fc*` 云函数封装（12 个）、`fcCookie`、`FC_BASE`
- 扫码登录 / VIP 不再需要任何服务器

---

## v1.0.5 — 2026-12-26

**全直连**：所有内容接口都改为笔端直连，不再经过云函数（FC 只保留登录 / VIP 领取）。

### 关键发现

- `$falcon.jsapi['http.request']` 的请求头参数名是 **`header`（单数）**，传 `headers` 会被完全忽略
- `data` 传对象时默认序列化为 `application/x-www-form-urlencoded`；若 `header` 里设了 `content-type: application/json`，
  则变成带空格的 JSON（`{"a": 1}`），两种都要按其实际字节计算签名
- 用「key 含 JSON 前缀」的 urlencoded 序列化技巧，可以发出**合法 JSON body**：
  传 `data = { '{"apiver":2,...,"_":"' : '"}' }` → 序列化后 `{"apiver":2,...,"_":"="}`
- `x-router`、`kg-tid` 等头依赖的接口改走**目标域名直连**（`specialrec.service.kugou.com`、
  `cloudlist.service.kugou.com`，http 明文避开三级子域证书问题）

### 直连接口（全部实测）

| 功能 | 接口 | 方法 |
|---|---|---|
| 每日推荐 | gateway `/concepts/v1/ai/recommend_song` | POST JSON |
| 推荐歌单 | `specialrec.service.kugou.com/v2/special_recommend` | POST JSON |
| 榜单歌曲 | gateway `/openapi/kmr/v2/rank/audio`（带 `kg-tid: 369`） | POST JSON |
| 我的歌单 | `cloudlist.service.kugou.com/v7/get_all_list` | POST JSON |
| 榜单列表 / 歌单歌曲 / 取链 / 歌词 / 搜索 | 之前已直连 | GET |

**实测日志**：`DIRECT|sheets special_list ✓`、`DIRECT|ranksongs total:500 ✓`、`DIRECT|rec errcode:0 ✓`、`UI|discover|sheets=6 songs=20 ✓`

### 仍走云函数

仅登录（扫码 key/check）与 VIP 状态/领取——token 必须由云端签发，且调用频率极低。

---

## v1.0.4 — 2026-12-26

部分接口改为笔端直连（不再消耗云函数调用）。

### 改动

- **直连（GET）**：榜单列表 `/ocean/v6/rank/list`、歌单歌曲 `/pubsongs/v2/get_other_list_file_nofilt`、
  取播放地址 `/v5/url`（lite 参数 + trackercdn key）、歌词（此前已直连）
- **仍走云函数（POST + JSON body）**：AI 推荐流、推荐歌单列表、榜单歌曲、我的歌单——
  `$falcon.jsapi['http.request']` 不支持自定义 JSON body（`data` 传对象会被序列化成 urlencoded，
  接口报 20010 参数错误；GET / query-only 也被拒）
- 签名：按 KuGouMusicApi 的 android 签名规则（lite 盐 LnT6…）+ 标准请求头（dfid/mid/kg-*）

---

## v1.0.3 — 2026-12-26

- 主题改为**蓝色**：强调色 `#66CCFF`、浅色 `#9FDFFF`、实心按钮 `#2f6bff`
- **多机型适配**（参考 BetterPenNcm 的 viewport 规则）：
  - 新增 `src/utils/viewport.js`：读取 `$falcon.env` 的 screenWidth/screenHeight（缺失回退 deviceWidth/Height，按已知规则修正 800 宽一族高度封顶 254），带调试覆盖 `debug_override_screen`，读不到退回 1020×240
  - 纵向尺寸全部改 `vh`（px ÷ 2.4 → vh），横向宽度由 `contentWidthPx()` 推导
  - 根容器宽高、左栏宽（25vh）、卡片宽、播放页左右分栏、设置页两列宽都按屏幕计算
  - 覆盖 S7 1020×240 / X7 960×266 / X7 Pro 936×280 / X3 系 800×254 / A6P 560×170 / A7 640×172

---

## v1.0.2 — 2026-12-26

界面重构：模仿 BetterPenNcm（词典笔网易云客户端）的布局与视觉。

### 界面

- **左侧导航栏**（60px）：4 个 48×48 圆角方键（首页/返回 · 发现 · 我的 · 设置），选中态浅框
- **顶栏**：强调色标题 + 副标题 + 搜索 + 状态
- **首页改为横向卡片流**：正在播放卡（大）+ 每日推荐 / 推荐歌单 / 音乐榜单 / 我的歌单 卡片
- **播放页左右分栏**：左控制区（标题/时间/上一首·暂停·下一首），右侧歌词面板（26px，强调色浅色）
- **设计令牌对齐** BetterPenNcm：底 `#0f0f11`、面板 `#1a1b1f`、键底 `#242424`、强调红 `#D93A49`、副色 `#F58A93`
- 列表行高 50px、主文字 19px、标题 20px（原 16-18px 全部放大）

### 修复

- 无

---

## v1.0.1 — 2026-12-26

降本版本：把大部分云函数调用改成直连酷狗。

### 优化

- **歌词直连**：改为直连 `krcs.kugou.com` 搜索 + `lyrics.kugou.com` 下载 LRC，不再经过云函数（每首歌省 2 次调用）
- **取链直连**：有 hash 的曲目直接走 `trackercdn.kugou.com` 取播放地址（每首歌省 1 次调用）
  - 推荐流/榜单歌曲首次仍走云函数拿 hash（同时缓存回该曲目），之后同一首直连
- 效果：云函数只保留扫码登录、VIP 领取、推荐/榜单数据等低频调用

### 修复

- 无

---

## v1.0.0 — 2026-12-13

首个版本。

### 新增

**首页**
- 「每日推荐」：概念版 AI 推荐流，每次 20 首，支持「换一批」
- 「推荐歌单」：6 个热门歌单入口，点入查看完整曲目
- 分区展示，歌曲与歌单混排但分区清晰

**发现**
- 音乐榜单：55 个榜单（TOP500、飙升榜等），点入查看榜单歌曲

**我的**
- 我的歌单：登录后展示账号创建/收藏的歌单，整页列表展示

**播放**
- 全屏播放页：点歌后覆盖整个界面，含歌名、播放时间、大字号歌词、播放控制
- **歌词滚动显示**：按播放进度逐行切换，26px 字号居中
- 播放控制：上一首 / 暂停 / 下一首
- 「收起」返回列表，播放不中断

**账号**
- 扫码登录：二维码由云端签发，手机酷狗 App 扫码确认
- 账号信息：昵称、UID、VIP 到期时间
- 登录态持久化：重启应用无需重新登录

**VIP 领取**
- 听歌领 VIP
- 看广告领 VIP
- 领取结果原样展示服务端返回，不做任何伪装

**设置**
- 退出即停：离开应用时自动停止播放
- 显示歌词：播放时展示当前歌词行
- 系统播放器：实验性开关
- 关于：版本信息、作者、鸣谢

**搜索**
- 调用系统输入法（设备无浏览器 input 组件，走 `global.startTextEdit`）

### 技术说明

- 界面参考 MoeKoeMusic 的深色卡片风格，按词典笔 1020×240 横屏重新排版
- 登录、VIP 领取、榜单、歌单走自建云函数（概念版模式 `platform=lite`）
- 搜索、播放、歌词直连酷狗业务域名
- 本地持久化采用「目录名编码」方案（设备 `fs` 无写接口、`storage` 写入失败）

### 已知限制

- **无法拖动进度或跳转**：设备播放器无 seek 接口
- **暂停非真暂停**：「继续」会从头播放
- **系统播放器开关大概率不可用**：需实现 media Provider
- **歌词需联网**：离线时显示「暂无歌词」
