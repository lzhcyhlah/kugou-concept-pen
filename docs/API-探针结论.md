# S7p 词典笔 API 探针结论（P0）

> 全部在真机 `7FB2900011104699`（Y08 平台，Linux 5.10，armv7 hard-float）上实测。
> 环境：Node 20 + aiot-cli 1.0.32，`aiot-cli -q -p` 出包，`miniapp_cli install/start` 装机。

## 一、结论一览

| 能力 | 状态 | 入口 |
|---|---|---|
| HTTP(S) 请求 | ✅ 通 | `$falcon.jsapi['http.request'](opts, cb)` |
| 文件下载 | ✅ 存在 | `$falcon.jsapi['http.downloadFile']` / `downloadFileNoCache` / `downloadAndUnzip` |
| 本地/远程存储 | ✅ 存在 | `$falcon.jsapi['storage.*']` |
| 音频播放 | ✅ 通（真实播完） | `require('soundPlayer').SoundPlayer` |
| 后台/卡片播放 | ⬜ 未验证 | 系统媒体服务 `falcon://<APPID>/mediaPlayerService` |

## 二、HTTP

```js
$falcon.jsapi['http.request'](
  {
    url: 'https://example.com/api',
    method: 'GET',
    headers: { 'X-Foo': 'bar' },   // 实测可透传
    timeout: 8000,
  },
  (res) => {
    // res = { result: "<响应体字符串>" }
  }
)
```

- 返回值为 `true`（布尔），**不是** Promise；
- 回调**只收到一个参数**，响应体在 `res.result`，是字符串（JSON 需自己 `JSON.parse`）；
- 实测打 `https://httpbin.org/get?from=dictpen` 时，服务端正确回显了 query 与自定义 header；
- 响应头没在回调里给出（至少没有可枚举字段）。

## 三、音频

```js
const { SoundPlayer } = require('soundPlayer')
const p = new SoundPlayer()

p.playOnlineAudio(url)        // 返回会话 id 字符串，例如 9e3ce26cc98d45f1ba705c54d2bd6fbe

p.mediaPlayerPositionChanged.on((id, posMs) => {})   // 真实按毫秒推送
p.mediaPlayerEndChanged.on((id) => {})               // 播完触发
p.mediaPlayerEndWithErrorChanged.on((id, ...) => {})
p.mediaPlayerDurationChanged.on((id, ms) => {})
```

- `play()` 的第一个参数是 **number（类型枚举）**，直接传 URL 会报 `TypeError: type should be number`；
- 播 URL 用 `playOnlineAudio`，播本地文件用 `playFile`，TTS 用 `playTts`；
- 原型上的全部方法：`stop, play, playFile, playTts, playOnlineAudio, quickStop, playStreamTts, playBase64, playMediaSection, playOnlineAudioByMoreTransApp, switchTtsAutoPronType, setPlayTTSParam`；
- 事件对象只有 `on` / `off` 两个方法（不是 EventEmitter）。

## 四、踩过的坑（都很费时间）

1. **`app.json` 必须注册 ≥2 个页面**。只写一个 `index` 时，aiot-cli 1.0.32 不会生成页面包，产物只有 `app.js.bin`，装上去白屏且无任何报错。
2. **出包必须 `-q -p`**。只写 `-p` 产出的是明文 `app.js`，容器不认。
3. **不要把非 `.so` 文件放进 `libs/`**。容器会尝试 dlopen 目录内文件，放 `README.txt` 这类文件会造成启动异常。原版 demoapp 没有 `libs/` 也能正常运行。
4. **`require('httpbridge')` 不是官方用法**。它返回的对象里 `HttpBridge` 方法调了没反应（`{}`）；真正的入口是 `$falcon.jsapi`。`httpbridge` / `soundPlayer` 这两个模块名来自现有应用的编译产物，直接 `import` 会得到空壳。
5. **截图工具不可靠**：`miniapp_cli capture` 会返回固定的旧图，用 `captureFB`（framebuffer）才准。屏幕是 240×2040，竖屏。
6. **`console.warn` 才是唯一能进日志的级别**，且需先 `miniapp_cli debugApp <appid>`；`console.log` 不进 `/userdata/applog`。

## 五、对酷狗移植的意义

- 网络无签名限制、header 可带 → KoeKoeMusic 的接口层可以原样搬（去掉 Node 依赖即可）；
- 音频用 `playOnlineAudio(直链)` 即可播，进度/结束事件够做进度条和歌词同步；
- 但「退到桌面继续播 + 下拉卡片控制」仍需接系统媒体服务，属于 P3 的额外工作量。

---

# P1 结果（2026-12-13）

## 一、搜索：打通 ✅

真机日志（`P1|first|发如雪 / 周杰伦 hash=1F7E… album=958909`，`total=480`）。

签名算法（纯 JS 实现，不依赖任何模块）：

```
salt = "OIlwieks28dk2k092lksi2UIkp"（标准版）
signature = md5(salt + 按 key 排序的 "k=v" 拼接 + "" + salt)
```

默认参数：`appid=1005, clientver=20489, uuid="-", dfid="-", mid=十进制(md5(guid)), clienttime=秒`

**关键坑：`gateway.kugou.com` 在笔上必定 502**（`curl_easy_getinfo failed, resCode:502`），
但直连业务域名可用：

| 用途 | 笔上可用地址 |
|---|---|
| 搜索 | `https://complexsearch.kugou.com/v2/search/song` |
| 取直链 | `https://trackercdn.kugou.com/v5/url`（需设备验证，见下） |

## 二、取播放直链：被设备验证挡住 ⛔

按 KuGouMusicApi 的参数与 `key=md5(hash + "57ae12eb6890223e355ccfcb74edf70d" + appid + mid + userid)` 请求：

| 组合 | 服务端返回 |
|---|---|
| 不带 signature | `{"errcode":"20006","errmsg":"err signature"}` |
| 带 signature | `{"fail_process":["pkg"],"errcode":20028,"error":"本次请求需要验证"}` |

即签名本身过了，但需要**已注册设备（dfid）**。上游靠 `register_dev`（RSA + 完整安卓设备画像）拿 dfid，
搬到 QuickJS 里成本高且不稳。

## 三、有线耳机 / 蓝牙

- **没有** `headSet` / `bluetooth` 这类 require 模块，调用会让应用直接崩溃
  （`ReferenceError: could not load module filename 'headSet'`，不可 try/catch）。
- 官方文档只在「全局事件」里提到蓝牙：`$falcon.on('blechanged', cb)`，
  回调参数 `{ type, timestamp, data }`。
- 音频输出路由是**系统层**的：`SoundPlayer` 只负责播放，插耳机/连蓝牙后由固件切换通路，
  应用侧没有选择输出设备的接口。这一点需要在真机上插耳机实测确认。

---

# P1（方案 C：自建 API 服务）进展

## 服务端：跑通 ✅

- 位置：`apps/kugou-port/server/KuGouMusicApi-43136d7`（MakcRe/KuGouMusicApi），`node app.js`，端口 3000
- 依赖已装（264 个包，`--ignore-scripts`）

关键流程（**必须先注册设备**）：

```
GET /register/dev                              -> {"data":{"dfid":"..."}}
GET /search?keywords=xx&page=1&pagesize=2      -> 酷狗搜索结果
GET /song/url?hash=..&album_id=..&cookie=dfid=<dfid>[&free_part=1]  -> url
```

实测结果：

| 曲目 | 参数 | 结果 |
|---|---|---|
| 免费曲（儿歌《两只老虎》） | — | `status:1` + 真实 `url`（fsandroid.kugou.com） |
| 周杰伦《晴天》 | 无 | `status:2`，`fail_process:["pkg","buy"]`，无 url |
| 周杰伦《晴天》 | `free_part=1` | `status:1` + 试听片段 url（`hash_offset.end_ms≈129600`） |

## 最终方案：笔直连酷狗（已跑通 ✅）

真机日志证据：

```
D|search|两只老虎
D|url|http://fsandroid.kugou.com/202612130435/59cb1f9f...
D|play-http|try http id=264ba7ad
D|r1|http pos=13 dur=94772 err=
```

> `pos=13` = 收到 13 次进度事件；`dur=94772` 与歌曲 94 秒时长吻合。

实现位于 `apps/probe/src/utils/kugou.js`：
- `search(keyword, page, size)`
- `getUrl(hash, albumId, free)` —— 带 `dfid` + `key` + `signature`
- `createPlayer()` —— 封装 `SoundPlayer`

**关键坑**：`require('soundPlayer')` 放在被 import 的模块里会失效，必须写在页面（.vue）作用域内。

## 笔 → 电脑：网络不通（已绕过）

`ping 192.168.2.8` 100% 丢包（笔 192.168.2.7 / 电脑 192.168.2.8 同网段）。

已排除/确认：
- 不是防火墙：二层就不通，典型是路由器的 **AP 隔离 / 访客网络**；
- `adb reverse` 不可用（设备端 adbd 不支持，报 `error: closed`）；
- 加防火墙规则需要管理员权限，当前无法执行；
- 电脑是**有线**接入（无 WLAN 接口），所以也没法开热点给笔连。

要打通，只能三选一：关掉路由器 AP 隔离、把笔连到主网络、或把服务放到公网隧道/其他可达机器上。
