# 界面开发约束（S7p 实测）

## 屏幕

- 逻辑分辨率：**1020 × 240（横向）**
- `miniapp_cli captureFB` 存的是**旋转 90°** 的 framebuffer，且宽度是 2 倍（左右两帧拼接）：
  240×2040。看截图前先转：`python tools/rot.py <in.png> <out.png>`（顺时针 90°）。
- 一行大约能放 6 个 19px 的列表项；高度 240 很紧，别指望多行文本。

## CSS 子集踩坑（都真实发生过）

| 现象 | 原因 |
|---|---|
| 界面全黑，只剩心跳日志 | 没写 `color`，默认黑字画在黑底上 |
| 内容挤在左边一条 | 容器没写 `width`，收缩到内容宽度 |
| 整个应用崩溃、进程重启、无 JS 报错 | `height: 240px` + 多层嵌套 flex/grid 的组合 |
| 文字被裁 | 横向布局里用了竖屏的宽度（如 320px 输入框） |

结论：**少用嵌套 flex，宽度/高度/颜色一律显式写死**，一次只加一个特性，崩了立刻回退。

## 交互

- `<div @click>` 在 `<scroller>` 内正常；
- `<input v-model>` 能显示初值，但输入行为未验证（系统输入法另说）；
- 无法用 adb 模拟点击：设备上没有 `input`/`sendevent` 命令，只有 `/dev/input/event*` 裸设备。

## 播放能力边界

`SoundPlayer.prototype` 只有：`stop`、`play`、`playFile`、`playTts`、`playOnlineAudio`、
`quickStop`、`playStreamTts`、`playBase64`、`playMediaSection`、
`playOnlineAudioByMoreTransApp`、`switchTtsAutoPronType`、`setPlayTTSParam`。

**没有 pause / resume / seek**。所以：
- “暂停”只能用 `stop`，再播要从头开始；
- 进度条只能展示（靠 `mediaPlayerPositionChanged`），不能拖动；
- “上一首/下一首”靠维护队列 + `mediaPlayerEndChanged` 自动续播实现。

## 生命周期（实测）

| 钩子 | 退后台时是否触发 |
|---|---|
| 页面 `methods.onHide` | ❌ **不触发**（日志里一次都没有） |
| `App.onHide`（app.js） | ✅ 触发 |

所以“退出应用时停止播放”必须挂在 `App.onHide`。页面与 app.js 之间的共享状态用 `$falcon.xxx` 传递：

```js
// 页面里
$falcon.__player = p          // 播放器实例
$falcon.__autoStop = true     // 设置项

// app.js
onHide() {
  const p = $falcon.__player
  if ($falcon.__autoStop !== false && p) { p.quickStop(); p.stop() }
}
```

实测结果：退出应用后音乐**确实停止**。
