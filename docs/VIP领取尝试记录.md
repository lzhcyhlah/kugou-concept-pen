# 领取 VIP 尝试记录（未成功）

## 结论

两条 MoeKoe 的领取路径都已按原样实现，请求在 PC 与词典笔上返回**完全一致**：

```
听歌领VIP  POST /youth/v1/recharge/receive_vip_listen_song
          -> {"status":0,"error_code":20002,"error_msg":""}

看广告领VIP POST /youth/v1/ad/play_report
          -> {"status":0,"error_code":20002,"error_msg":""}
```

`20002` 在 `docs/ERRORCODES.md` 里对应「参数不合法 / 功能暂不可用」，但：
- 鉴权已通过（否则会返回 20006/登录类错误）；
- 日期格式已按服务端要求改成 `YYYY-MM-DD`（换格式会报 `304001 日期格式错误`）；
- 概念版（lite）身份 `appid=3116 / clientver=11440 / 盐 LnT6xp…` 与标准版身份都试过，结果相同；
- `x-router` 指向 `youth.kugou.com` / `concept.kugou.com` 反而变成 400/502，说明正确的就是走默认网关。

因此判断：**该账号或该活动当前不具备领取资格**，不是签名/参数错误。

## 已试过的参数组合

| 变量 | 取值 |
|---|---|
| 身份 | 标准版 `appid=1005/clientver=20489/盐 OIlwie…`；概念版 `3116/11440/盐 LnT6xp…` |
| 路由 | 默认网关 / `x-router: youth.kugou.com` / `x-router: concept.kugou.com` / 直连 `youth.kugou.com` |
| `receive_day` | `1`、`20261213`、时间戳、`2026-12-13`（只有最后一种不是 304001） |
| 看广告 | `ad_id=12307537187`，`play_start/play_end` 相隔 30s |

## 未尝试的方向（成本高）

1. **lite 设备注册**：概念版可能要求一个与 `appid=3116` 绑定的 dfid（当前 dfid 来自标准版注册）。
   但 `register_dev` 需要 RSA 加密设备画像，笔上没有 RSA 实现。
2. **账号资格**：可能要求新用户 / 完成某任务 / 所在地区，属于业务规则，无法从客户端绕过。

## 界面上的处理

两个按钮保留，点击后**原样显示服务端返回**，不做“假装成功”。
如果哪天账号满足条件，功能会自动可用；不满足时用户看到的是酷狗的真实理由。
