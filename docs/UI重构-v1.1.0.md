# v1.1.0 UI 重构与下载

参考 BetterPenNcm（图标/NavRail 思路）、NetEaseMusic/PenMusic。真机（S7 Pro）日志验证。

## 侧边栏图标

- 图标取自 BetterPenNcm `src/assets/icon-*.png`（Lucide 1.52.0，ISC，72px RGBA 白色）
- 我们只取了 12 个：back note disc3 user settings queue download play pause prev next search
- `src/utils/icons.js` 用 `import x from '../assets/icon-x.png?base64'`（aiot-vue-cli 图片插件内联 data URI）
- 平台不能给 `<image>` 染色 → 选中态仍用按钮底色
- 模板：`<image class="rbtn-ico" :src="page === 'home' ? icons.note : icons.back" />`

## 播放列表

- 数据层就是当前的 `songs` 列表（recSongs / 搜索 / 歌单 / 榜单歌曲共用）
- 播放页右上「列表」chip → `showQueue = !showQueue`，右栏在歌词/队列间切换
- 模板：`<scroller class="queue-list">` + `v-for="(it,i) in songs"` `.qrow`；当前行 `.qrow-on`
- 点行 `@click="playRow(i)"`

## 歌词窗口

- `lyricIndex`：按 `sec` 线性找当前行
- `lyricWindow`：取 `idx-2 .. idx+2`（最多 5 行，不够时对齐到末尾），每项 `{i,text,on}`
- `.lytext-on` 10vh (≈24px) 高亮 `#9FDFFF`；其余 5.42vh (≈13px) `#888890`
- 点行 `seekToLine(i)`：`quickStop()` + `startAt(lines[i].t)`（复用 playFile 定位）

## 下载（实测 API 细节）

```js
$falcon.jsapi['http.downloadFile']({ url, savePath: $dataDir + '/dl/' + key + '.mp3' })
```

| 事实 | 说明 |
|---|---|
| 参数名 | `savePath`（`filePath` 会报 `downloadFile fail: savePath is empty!`） |
| savePath 的语义 | 以 `.mp3` 结尾的路径会被当成**目录**：`dl/<key>.mp3/` 里放真正的文件 |
| 文件名 | `md5(url)`，如 `f82a88d6…`，大小约 3.8MB |
| 返回值 | 立即 `true`（已受理），下载是异步的 |
| 完成判定 | 轮询 `fs.readdir(songDir)` + `fs.stat`，**大小稳定**才 ok（1.66MB 时的中间态不能当完成） |
| 保存位置 | `$dataDir/dl/<key>.mp3/<md5(url)>` |
| 启动恢复 | `loadDownloaded()` readdir `dl/`，name 去掉 `.mp3` 为 key，再 readdir 子目录找文件 → `dlFiles[key]` |

- `downloaded[key]=true`，`dlFiles[key]=完整路径`
- `dlLabel`：下载中 / 已下载 / 下载
- `playRow`：`if (dlFiles[dlKey0]) url = dlFiles[dlKey0]` → 本地播放
- 实测日志：`download-stat|3830799 f82a88d672ef8edfc020474486912c29 md5url=f82a88d672ef8edfc020474486912c29`

## 真机验证记录

```
UI|n1|lyrics=74 win=5 idx=0 on=1 dur=289     ← 歌词窗口+高亮+时长
UI|n2|queue=20 curIdx=0 showQueue=true        ← 播放列表
DL|ret|true                                    ← downloadFile 已受理
UI|dt3|3830799 f82a88d6                        ← 下载中
UI|dt4|3830799 f82a88d6                        ← 大小稳定（完成）
UI|download-stat|3830799 f82a88d672ef8edfc020474486912c29 md5url=…
adb shell ls dl/<key>.mp3 → f82a88d6…  3830799 bytes  ✅
```

（截图没有拿到：当时屏幕是系统「法律监管」页 / 背光被熄屏，injectKey 只能作用于 miniapp；
用 `bl_power=0` 唤醒后 FB 仍是旧帧。视觉部分需要用户回到桌面后再确认。）
