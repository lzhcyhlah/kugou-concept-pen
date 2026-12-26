# 领取 VIP：完整可用链路（已实测成功）

## 最终结论

**能领，且已实测到账**：2026-12-13 13:08 领到 **24 小时 svip + tvip**。

```
busi_vip: {
  "is_vip": 1,
  "product_type": "svip",
  "vip_begin_time": "2026-12-13 13:08:54",
  "vip_end_time": "2026-12-14 ..."
}
```

注意：`/user/vip/detail` 和 `/v2/get_union_vip` 顶层的 `is_vip` 字段**永远是 0**（那是旧版会员字段），
真正要读的是 `data.busi_vip[]` 数组里 `product_type` 为 `svip` / `tvip` 且 `is_vip==1` 的项。

## 三个必要条件（缺一不可）

### 1. 服务端必须跑在**概念版模式**

```
platform=lite
```

对应 `appid=3116`、`clientver=11440`、盐 `LnT6xpN3khm36zse0QzvmgTZ3waWdRSA`。

**用标准版（1005/20489）调这些接口，永远返回**：
- `20002`（参数不合法 / 功能不可用）
- `20017` / `20018`（登录态失效）
- `51002`（需要登录态）
- `1203`（CSCC 上报失败）

这四个错误码在标准版模式下**全部是假象**，不是账号资格问题。

### 2. token 必须由服务端签发

笔端自己扫码拿的 token 调客户端接口会返回 `20018`。
必须让服务端（`platform=lite` 的那台）走 `/login/qr/key` + `/login/qr/check`，用它的设备身份签发。

### 3. 领取是**两步**

```
第一步：上报（记账）
  看广告：POST /youth/v1/ad/play_report      ad_id=12307537187, play_start/play_end 间隔 30s
  听歌：  POST /youth/v1/recharge/receive_vip_listen_song   source_id=90139, receive_day=YYYY-MM-DD

第二步：发放（真正到账）★ 关键
  POST /youth/v1/listen_song/upgrade_vip_reward
       params: kugouid=<userid>, ad_type=1
       返回:  {"data":{"recharge_hours":24},"status":1,"error_code":0}
```

**只做第一步的话**，接口会返回成功、`award_vip_hour:3`、`remain` 递减，
但 `busi_vip` 里始终没有会员——这是最容易误判成"失败"的地方。

## 完整调用顺序（实测）

```
1. GET  /login/qr/key                      → key + 二维码 base64 PNG
2. GET  /login/qr/check?key=...            → status 4 时返回 token
3. GET  /login/token?cookie=token=..       → 概念版会话（is_vip 不可信，仅用于校验）
4. POST /user/listen/report?event=start    → {"errcode":0}
5. POST /user/listen/report?event=end      → {"errcode":0}
6. POST /youth/v1/ad/play_report           → 记账
7. POST /youth/v1/listen_song/upgrade_vip_reward → recharge_hours:24 ★
8. GET  /youth/union/vip                   → busi_vip[].is_vip == 1 确认到账
```

## cookie 必须带全设备字段

```
token=<token>; userid=<uid>; dfid=<dfid>; uuid=<32位>; mid=<mid>;
KUGOU_API_GUID=<32位>; KUGOU_API_MAC=02:00:00:00:00:00; KUGOU_API_DEV=<10位大写>
```

`uuid` 必须 32 位字母数字（CSCC 上报会校验），登录和后续调用必须**用同一个**。

## 云端部署要点（阿里云 FC Web 函数）

- 运行环境：`Node.js 22 · 自定义运行时 · Debian 11`
- 启动命令：`node fc.js`，监听 `0.0.0.0:9000`
- 环境变量：`platform=lite`
- HTTP 触发器：**无需认证**（签名认证需要 AccessKey，绝不能放进客户端）
- 部署包必须用**正斜杠**路径打包：PowerShell 5.1 的 `Compress-Archive` 会写成反斜杠，
  Linux 解压后 `util/` 目录不存在，报 `Cannot find module './util/runtime'`。
  用 `make_zip.py`（Python zipfile）打包。

## 频率限制

`/youth/v1/ad/play_report` 返回的字段说明：

```
{"remain_vip_hour":18, "total":8, "done":2, "remain":6, "award_vip_hour":3}
```

- `total:8` 每天 8 次
- `done` 已完成次数
- `award_vip_hour:3` 单次上报对应 3 小时
- `remain_vip_hour` 剩余可领小时

实际的发放以 `upgrade_vip_reward` 返回的 `recharge_hours` 为准。

## 实测发放量（2026-12-13 当天，连续领取）

| 次数 | 领取前的到期时间 | 领取后 |
|---|---|---|
| 首次（含 upgrade） | 2026-08-30（已过期） | 2026-12-13 13:08 |
| 第 2 次 | 13:08 | 16:08 |
| 第 3 次 | 16:08 | **19:08** |

即**每次广告上报 + upgrade 稳定加 3 小时**，单次 `upgrade_vip_reward` 也曾返回过 `recharge_hours:24`
（可能是首次或跨天补发），以返回值为准、不要假定固定时长。

## 笔端实测日志（功能已上线）

```
UI|vip|{"isVip":true,"vipType":"svip","endTime":"2026-12-14 19:08:54"}
UI|claim-ad|code=0 {"data":{"remain_vip_hour":15,"total":8,"done":3,"remain":5,"award_vip_hour":3}}
```
