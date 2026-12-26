/**
 * 酷狗直连客户端（词典笔端，纯 JS，无外部依赖）
 * 搜索 / 取播放地址 / 播放
 */
import md5 from '@/utils/md5.js'

const SALT = 'OIlwieks28dk2k092lksi2UIkp'
const KEY_SALT = '57ae12eb6890223e355ccfcb74edf70d'
const GUID = 'b4c1d2e3-f4a5-4b6c-8d7e-9f0a1b2c3d4e'
const UA = 'Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi'
const DFID_KEY = 'kugou_dfid'

let _mid = ''

function hexToDec(h) {
  const digits = [0]
  for (let i = 0; i < h.length; i++) {
    let carry = parseInt(h[i], 16)
    for (let j = 0; j < digits.length; j++) {
      const v = digits[j] * 16 + carry
      digits[j] = v % 10
      carry = Math.floor(v / 10)
    }
    while (carry > 0) {
      digits.push(carry % 10)
      carry = Math.floor(carry / 10)
    }
  }
  return digits.reverse().join('').replace(/^0+(?=.)/, '')
}

export function mid() {
  if (!_mid) _mid = hexToDec(md5(GUID))
  return _mid
}

export function dfid() {
  try {
    return $falcon.jsapi['storage.getItem'](DFID_KEY) || FALLBACK_DFID
  } catch (e) {
    return FALLBACK_DFID
  }
}

export function setDfid(v) {
  try {
    $falcon.jsapi['storage.setItem'](DFID_KEY, v)
  } catch (e) {}
}

const FALLBACK_DFID = '2TpSeR3MuM5i3YBTsV0SCMwm'

function qs(p) {
  return Object.keys(p)
    .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(p[k]))
    .join('&')
}

function sign(p) {
  const sorted = Object.keys(p).sort().map((k) => k + '=' + p[k]).join('')
  return md5(SALT + sorted + SALT)
}

function request(url, method = 'GET', extraHeaders = {}, body) {
  const headers = Object.assign({ 'User-Agent': UA }, extraHeaders)
  const opts = { url, method, header: headers, timeout: 12000 }
  if (body !== undefined && body !== null) {
    if (typeof body === 'string') opts.body = body
    else opts.data = body
  }
  return new Promise((resolve) => {
    $falcon.jsapi['http.request'](
      opts,
      (res) => {
        const r = res && res.result
        if (typeof r === 'string') {
          try {
            return resolve(JSON.parse(r))
          } catch (e) {
            return resolve(null)
          }
        }
        if (r.errorMessage) {
          // HTTP 非 2xx 时仍尝试解析业务 JSON（如 502 + error_code）
          try {
            const p = JSON.parse(r.result)
            if (p && (p.error_code !== undefined || p.status !== undefined)) return resolve(p)
          } catch (e) {}
          return resolve(null)
        }
        resolve(r)
      }
    )
  })
}





/** 搜索歌曲 */
export async function search(keyword, page = 1, size = 20) {
  const p = {
    dfid: dfid(),
    mid: mid(),
    uuid: '-',
    appid: 1005,
    clientver: 20489,
    clienttime: Math.floor(Date.now() / 1000),
    keyword,
    page,
    pagesize: size,
    platform: 'AndroidFilter',
    iscorrection: 1,
    privilegefilter: 0,
    area_code: 1,
    dopicfull: 1,
  }
  p.signature = sign(p)
  const j = await request('https://complexsearch.kugou.com/v2/search/song?' + qs(p))
  const lists = (j && j.data && j.data.lists) || []
  return lists.map((it) => ({
    name: it.SongName,
    singer: it.SingerName,
    hash: it.FileHash,
    albumId: it.AlbumID,
    duration: it.Duration,
    privilege: it.Privilege,
  }))
}

const _urlCache = {}

/** 取播放地址；free=true 时对受限曲目返回试听片段。结果缓存 90 秒，避免触发风控 */
export async function getUrl(hash, albumId, free = false) {
  const cacheKey = hash + '_' + (free ? 1 : 0)
  const hit = _urlCache[cacheKey]
  if (hit && hit.exp > Date.now()) {
    return hit.value
  }
  const p = {
    album_id: Number(albumId || 0),
    area_code: 1,
    hash: String(hash).toLowerCase(),
    ssa_flag: 'is_fromtrack',
    version: 11430,
    page_id: 151369488,
    quality: 128,
    album_audio_id: 0,
    behavior: 'play',
    pid: 2,
    cmd: 26,
    pidversion: 3001,
    IsFreePart: free ? 1 : 0,
    ppage_id: '463467626,350369493,788954147',
    cdnBackup: 1,
    module: '',
    clientver: 11430,
    dfid: dfid(),
    mid: mid(),
    uuid: '-',
    appid: 1005,
    clienttime: Math.floor(Date.now() / 1000),
  }
  p.key = md5(p.hash + KEY_SALT + 1005 + mid() + 0)
  p.signature = sign(p)
  const j = await request('https://trackercdn.kugou.com/v5/url?' + qs(p))
  const out = {
    url: (j && j.url && j.url[0]) || null,
    status: j && j.status,
    trial: !!(j && j.hash_offset && j.hash_offset.end_ms),
    fail: (j && j.fail_process) || null,
    errcode: (j && j.errcode) || null,
    code: (j && j.error_code) || null,
    raw: j ? JSON.stringify(j).slice(0, 180) : 'no-response',
  }
  if (out.url) {
    _urlCache[cacheKey] = { value: out, exp: Date.now() + 90 * 1000 }
  }
  return out
}

/* ---------------- 登录（扫码） ---------------- */
const WEB_SALT = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt'

function webQs(extra) {
  const p = Object.assign(
    {
      dfid: dfid(),
      mid: mid(),
      uuid: '-',
      appid: 1001,
      clientver: 20489,
      clienttime: Math.floor(Date.now() / 1000),
    },
    extra
  )
  const sorted = Object.keys(p).sort().map((k) => k + '=' + p[k]).join('')
  p.signature = md5(WEB_SALT + sorted + WEB_SALT)
  return Object.keys(p)
    .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(p[k]))
    .join('&')
}

/** 创建登录二维码，返回 { key, url } */
export async function qrKey() {
  const q = webQs({
    type: 1,
    plat: 4,
    qrcode_txt: 'https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=1001&',
    srcappid: 2919,
  })
  const j = await request('https://login-user.kugou.com/v2/qrcode?' + q)
  const key = j && j.data && j.data.qrcode
  if (!key) return { key: null, url: null, raw: JSON.stringify(j).slice(0, 160) }
  return {
    key,
    url: 'https://h5.kugou.com/apps/loginQRCode/html/index.html?qrcode=' + key,
  }
}

/**
 * 查询扫码状态
 * status: 0 过期 / 1 待扫码 / 2 待确认 / 4 成功（返回 token、userid）
 */
export async function qrStatus(key) {
  const q = webQs({ plat: 4, srcappid: 2919, qrcode: key })
  const j = await request('https://login-user.kugou.com/v2/get_userinfo_qrcode?' + q)
  const d = (j && j.data) || {}
  return {
    status: d.status,
    token: d.token || null,
    userid: d.userid || null,
    nick: d.nickname || d.username || null,
  }
}

/* ---------------- 每日 VIP 领取 ---------------- */

function todayStr() {
  const d = new Date()
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

/**
 * 领取“听歌领一天 VIP”（官方活动）
 * 需要登录态；接口可能因账号/活动状态返回错误（如 20002）。
 */
export async function claimDailyVip(token, userId, day) {
  const LITE_SALT = 'LnT6xpN3khm36zse0QzvmgTZ3waWdRSA'
  const p = {
    source_id: 90139,
    receive_day: day || todayStr(),
    dfid: dfid(),
    mid: mid(),
    uuid: '-',
    appid: 3116,
    clientver: 11440,
    clienttime: Math.floor(Date.now() / 1000),
    userid: userId || '',
  }
  const sorted = Object.keys(p).sort().map((k) => k + '=' + p[k]).join('')
  p.signature = md5(LITE_SALT + sorted + LITE_SALT)
  const url = 'https://gateway.kugou.com/youth/v1/recharge/receive_vip_listen_song?' + qs(p)
  const res = await request(url, 'POST', {
    cookie: 'token=' + token + ';userid=' + (userId || '') + ';dfid=' + dfid() + ';mid=' + mid(),
    'content-type': 'application/x-www-form-urlencoded',
  })
  return res
}

/**
 * 领取“看广告领 VIP”：先上报 30 秒广告播放，再领
 */
export async function claimAdVip(token, userId) {
  const LITE_SALT = 'LnT6xpN3khm36zse0QzvmgTZ3waWdRSA'
  const now = Date.now()
  const p = {
    ad_id: 12307537187,
    play_start: now - 30000,
    play_end: now,
    dfid: dfid(),
    mid: mid(),
    uuid: '-',
    appid: 3116,
    clientver: 11440,
    clienttime: Math.floor(Date.now() / 1000),
    userid: userId || '',
  }
  const sorted = Object.keys(p).sort().map((k) => k + '=' + p[k]).join('')
  p.signature = md5(LITE_SALT + sorted + LITE_SALT)
  const url = 'https://gateway.kugou.com/youth/v1/ad/play_report?' + qs(p)
  const res = await request(url, 'POST', {
    cookie: 'token=' + token + ';userid=' + (userId || '') + ';dfid=' + dfid() + ';mid=' + mid(),
    'content-type': 'application/x-www-form-urlencoded',
  })
  return res
}

/* ---------------- 云函数（登录 / 领取） ---------------- */
export const FC_BASE = 'https://YOUR-FC-HOST'

const DEV_GUID = md5('lzh-pen')
const DEV_NAME = 'LZHPEN0001'
const DEV_MAC = '02:00:00:00:00:00'

function fcCookie(token, userid) {
  const parts = [
    'token=' + token,
    'userid=' + userid,
    'dfid=' + dfid(),
    'uuid=' + DEV_GUID,
    'KUGOU_API_GUID=' + DEV_GUID,
    'KUGOU_API_MAC=' + DEV_MAC,
    'KUGOU_API_DEV=' + DEV_NAME,
  ]
  return encodeURIComponent(parts.join(';'))
}

function jsonOf(text) {
  try {
    return JSON.parse(text)
  } catch (e) {
    return null
  }
}

/** 云函数：申请登录二维码 key */
export async function fcQrKey() {
  const j = await request(FC_BASE + '/login/qr/key')
  const key = j && j.data && j.data.qrcode
  return { key: key || null, url: key ? 'https://h5.kugou.com/apps/loginQRCode/html/index.html?qrcode=' + key : null }
}

/** 云函数：查询扫码状态（status 4 时返回 token） */
export async function fcQrCheck(key) {
  const j = await request(FC_BASE + '/login/qr/check?key=' + encodeURIComponent(key))
  const d = (j && j.data) || {}
  return { status: d.status, token: d.token || null, userid: d.userid || null, nick: d.nickname || null }
}

/** 云函数：会员信息 */
export async function fcVipInfo(token, userid) {
  const j = await request(FC_BASE + '/youth/union/vip?cookie=' + fcCookie(token, userid))
  const d = (j && j.data) || {}
  const list = d.busi_vip || []
  let active = null
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].is_vip === 1 && list[i].vip_end_time) {
      active = list[i]
      break
    }
  }
  return {
    isVip: !!active,
    vipType: active ? active.product_type : '',
    endTime: active ? active.vip_end_time : '',
  }
}

/** 云函数：领取（kind='day' 听歌 / 'ad' 看广告） */
export async function fcClaim(kind, token, userid) {
  const ck = fcCookie(token, userid)
  let reportUrl
  if (kind === 'day') {
    const d = new Date()
    const p = (n) => (n < 10 ? '0' + n : '' + n)
    const day = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
    reportUrl = FC_BASE + '/youth/day/vip?receive_day=' + day + '&cookie=' + ck
  } else {
    reportUrl = FC_BASE + '/youth/vip?cookie=' + ck
  }
  // 第一步：上报（记账）
  const rep = await request(reportUrl)
  // 第二步：升级发放（真正到账）
  const up = await request(FC_BASE + '/youth/day/vip/upgrade?cookie=' + ck)
  return up || rep
}


/** 云函数：AI 推荐流（概念版「免费听」） */
export async function fcRecommend(page, size) {
  const j = await request(FC_BASE + '/ai/recommend/song?page=' + (page || 1) + '&pagesize=' + (size || 20))
  const d = (j && j.data) || {}
  const list = d.list || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    const ai = it.album_info || {}
    if (!it.album_audio_id) continue
    out.push({
      name: it.songname || it.filename || it.ori_audio_name || '',
      singer: it.author_name || '',
      aaId: it.album_audio_id,
      albumId: ai.album_id || '',
    })
  }
  return out
}

/** 云函数：取播放地址（hash 与 album_audio_id 二选一即可） */
export async function fcSongUrl(token, userid, aaId, albumId, hash) {
  let q =
    FC_BASE +
    '/song/url?album_audio_id=' + encodeURIComponent(aaId || 0) +
    '&album_id=' + encodeURIComponent(albumId || 0)
  if (hash) q += '&hash=' + encodeURIComponent(hash)
  q += '&cookie=' + fcCookie(token || '', userid || '')
  const j = await request(q)
  if (!j) return null
  const url = (j.url && j.url[0]) || (j.backupUrl && j.backupUrl[0]) || null
  return { url: url, hash: j.hash || '' }
}

/** 云函数：推荐歌单列表 */
export async function fcSheets(size) {
  const j = await request(FC_BASE + '/top/playlist?page=1&pagesize=' + (size || 20))
  const d = (j && j.data) || {}
  const list = d.special_list || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    const id = it.global_collection_id || it.specialid
    if (!id) continue
    out.push({
      id: id,
      name: it.specialname || it.special_name || '',
      count: it.songcount || it.total || 0,
    })
  }
  return out
}

/** 云函数：歌单内歌曲 */
export async function fcSheetSongs(id, size) {
  const j = await request(FC_BASE + '/playlist/track/all?id=' + encodeURIComponent(id) + '&pagesize=' + (size || 60))
  const d = (j && j.data) || {}
  const list = d.songs || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    if (!it.hash) continue
    out.push({
      name: it.name || it.filename || '',
      singer: it.singername || it.singer_name || '',
      hash: it.hash,
      albumId: it.album_id || '',
      aaId: '',
    })
  }
  return out
}

/** 云函数：榜单列表 */
export async function fcRankList() {
  const j = await request(FC_BASE + '/rank/list')
  const d = (j && j.data) || {}
  const list = d.info || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    if (!it.rankid) continue
    out.push({ id: it.rankid, name: it.rankname || '' })
  }
  return out
}

/** 云函数：榜单歌曲 */
export async function fcRankSongs(rankid, size) {
  const j = await request(FC_BASE + '/rank/audio?rankid=' + encodeURIComponent(rankid) + '&pagesize=' + (size || 60))
  const d = (j && j.data) || {}
  const list = d.songlist || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    if (!it.album_audio_id) continue
    out.push({
      name: it.songname || it.filename || '',
      singer: it.author_name || '',
      hash: '',
      albumId: it.album_id || '',
      aaId: it.album_audio_id,
    })
  }
  return out
}


/** 云函数：歌词（先搜后下，返回 [{t, text}]） */
export async function fcLyric(hash, aaId, name) {
  let q = FC_BASE + '/search/lyric?'
  if (hash) q += 'hash=' + encodeURIComponent(hash) + '&'
  else if (name) q += 'keywords=' + encodeURIComponent(name) + '&'
  const s = await request(q)
  const c = (s && s.candidates && s.candidates[0]) || null
  if (!c || !c.id) return []
  const l = await request(FC_BASE + '/lyric?id=' + c.id + '&accesskey=' + encodeURIComponent(c.accesskey || '') + '&fmt=lrc&decode=true')
  const txt = (l && (l.decodeContent || l.lyric)) || ''
  if (!txt) return []
  const lines = []
  const arr = String(txt).split('\n')
  for (let i = 0; i < arr.length; i++) {
    const raw = arr[i].replace(/^\ufeff/, '').trim()
    if (!raw) continue
    // [mm:ss.xx] 或 [mm:ss:xx]
    let m = raw.match(/^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\](.*)$/)
    if (m) {
      const t = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0)
      const text = (m[4] || '').trim()
      if (text) lines.push({ t: t, text: text })
      continue
    }
    // [毫秒,时长] 形式（KRC 纯数字）
    m = raw.match(/^\[(\d+),(\d+)\](.*)$/)
    if (m) {
      const text = (m[3] || '').trim()
      if (text) lines.push({ t: Number(m[1]) / 1000, text: text })
    }
  }
  return lines
}

/** 云函数：我的歌单 */
export async function fcMySheets(token, userid) {
  const j = await request(FC_BASE + '/user/playlist?cookie=' + fcCookie(token, userid))
  const d = (j && j.data) || {}
  const list = d.info || d.list || d.playlists || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    const id = it.global_collection_id || it.listid || it.specialid
    const name = it.name || it.listname || it.specialname
    if (!id || !name) continue
    out.push({ id: id, name: name, count: it.songcount || it.count || 0 })
  }
  return out
}


/* ---------------- 直连歌词（不经过云函数） ---------------- */

function b64ToText(b64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const bytes = []
  let buffer = 0
  let bits = 0
  for (let i = 0; i < b64.length; i++) {
    const c = b64.charAt(i)
    if (c === '=') break
    const v = chars.indexOf(c)
    if (v < 0) continue
    buffer = (buffer << 6) | v
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
    }
  }
  let out = ''
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i]
    if (b < 0x80) {
      out += String.fromCharCode(b)
      i += 1
    } else if (b < 0xe0 && i + 1 < bytes.length) {
      out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f))
      i += 2
    } else if (i + 2 < bytes.length) {
      out += String.fromCharCode(((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f))
      i += 3
    } else break
  }
  return out
}

function parseLrcText(txt) {
  const lines = []
  const arr = String(txt).split('\n')
  for (let i = 0; i < arr.length; i++) {
    const raw = arr[i].replace(/^\ufeff/, '').replace(/\r$/, '').trim()
    if (!raw) continue
    let m = raw.match(/^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\](.*)$/)
    if (m) {
      const t = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0)
      const text = (m[4] || '').trim()
      if (text) lines.push({ t: t, text: text })
      continue
    }
    m = raw.match(/^\[(\d+),(\d+)\](.*)$/)
    if (m) {
      const text = (m[3] || '').trim()
      if (text) lines.push({ t: Number(m[1]) / 1000, text: text })
    }
  }
  return lines
}

/** 直连歌词：krcs.kugou.com 搜 → lyrics.kugou.com 下（base64 LRC） */
export async function directLyric(hash) {
  if (!hash) return []
  const s = await request('https://krcs.kugou.com/search?ver=1&man=yes&client=android&hash=' + encodeURIComponent(hash))
  const c = (s && s.candidates && s.candidates[0]) || null
  if (!c || !c.id) return []
  const d = await request('https://lyrics.kugou.com/download?ver=1&client=pc&id=' + c.id + '&accesskey=' + encodeURIComponent(c.accesskey || '') + '&fmt=lrc&charset=utf8')
  const b64 = (d && d.content) || ''
  if (!b64) return []
  return parseLrcText(b64ToText(b64))
}


/* ================ 直连内容接口（不经过云函数） ================ */
const LITE_SALT2 = 'LnT6xpN3khm36zse0QzvmgTZ3waWdRSA'
const LITE_KEY_SALT = '185672dd44712f60bb1736df5a377e82'

function liteParams(extra) {
  const p = {
    dfid: dfid(),
    mid: mid(),
    uuid: '-',
    appid: 3116,
    clientver: 11440,
    clienttime: Math.floor(Date.now() / 1000),
  }
  if (extra) {
    const ks = Object.keys(extra)
    for (let i = 0; i < ks.length; i++) p[ks[i]] = extra[ks[i]]
  }
  return p
}

function liteSign(p, data) {
  const keys = Object.keys(p).sort()
  let s = ''
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]
    const v = p[k]
    s += k + '=' + (v !== null && typeof v === 'object' ? JSON.stringify(v) : v)
  }
  return md5(LITE_SALT2 + s + (data || '') + LITE_SALT2)
}

function liteHeaders(ct, clienttime) {
  const h = {
    dfid: dfid(),
    mid: mid(),
    clienttime: String(clienttime || Math.floor(Date.now() / 1000)),
    'kg-rc': '1',
    'kg-thash': '5d816a0',
    'kg-rec': '1',
    'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F',
  }
  if (ct) h['content-type'] = ct
  return h
}

/**
 * 把对象变成「JSAPI urlencoded 序列化后仍是合法 JSON」的 data：
 *   { JSON去掉末尾} + ',"_":"' : '"}' }
 * 序列化后 = {"apiver":2,...,"_":"="}  （合法 JSON，多一个无关键）
 */
function pairOf(obj) {
  const json = JSON.stringify(obj)
  const key = json.slice(0, -1) + ',"_":"'
  const val = '"}'
  const d = {}
  d[key] = val
  return { data: d, body: key + '=' + val }
}

/** 直连：AI 推荐流 */
export async function directRecommend(page, size) {
  const pr = pairOf({ apiver: 2, source: 2, pagesize: size || 20, page: page || 1 })
  const p = liteParams()
  p.signature = liteSign(p, pr.body)
  const j = await request('https://gateway.kugou.com/concepts/v1/ai/recommend_song?' + qs(p), 'POST', liteHeaders(null, p.clienttime), pr.data)
  const d = (j && j.data) || {}
  const list = d.list || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    const ai = it.album_info || {}
    if (!it.album_audio_id) continue
    out.push({ name: it.songname || it.filename || it.ori_audio_name || '', singer: it.author_name || '', aaId: it.album_audio_id, albumId: ai.album_id || '' })
  }
  return out
}

/** 直连：推荐歌单列表 */
export async function directSheets(size) {
  const t = Math.floor(Date.now() / 1000)
  const data = {
    appid: 3116,
    mid: mid(),
    clientver: 11440,
    platform: 'android',
    clienttime: String(t),
    userid: 0,
    module_id: 1,
    page: '1',
    pagesize: String(size || 20),
    key: md5('3116' + LITE_SALT2 + '11440' + String(t)),
    special_recommend: { withtag: 1, withsong: 1, sort: 1, ugc: 1, is_selected: 0, withrecommend: 1, area_code: 1, categoryid: 0 },
    req_multi: 1,
    retrun_min: 5,
    return_special_falg: 1,
  }
  const pr = pairOf(data)
  const p = liteParams()
  p.signature = liteSign(p, pr.body)
  const h = liteHeaders(null, t)
  let j = null
  for (let attempt = 0; attempt < 3; attempt++) {
    j = await request('http://specialrec.service.kugou.com/v2/special_recommend?' + qs(p), 'POST', h, pr.data)
    if (j && j.data && j.data.special_list) break
    await new Promise((r) => setTimeout(r, 400))
  }
  const list = (j && j.data && j.data.special_list) || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    const id = it.global_collection_id || it.specialid
    if (!id) continue
    out.push({ id: id, name: it.specialname || it.special_name || '', count: it.songcount || it.total || 0 })
  }
  return out
}

/** 直连：榜单列表 */
export async function directRankList() {
  const p = liteParams({ plat: 2, withsong: 1, parentid: 0 })
  p.signature = liteSign(p, '')
  const j = await request('https://gateway.kugou.com/ocean/v6/rank/list?' + qs(p), 'GET', liteHeaders(null, p.clienttime))
  const list = (j && j.data && j.data.info) || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    if (!it.rankid) continue
    out.push({ id: it.rankid, name: it.rankname || '' })
  }
  return out
}

/** 直连：榜单歌曲 */
export async function directRankSongs(rankid, size) {
  const pr = pairOf({ show_portrait_mv: 1, show_type_total: 1, filter_original_remarks: 1, area_code: 1, pagesize: size || 60, rank_cid: 0, type: 1, page: 1, rank_id: rankid })
  const p = liteParams()
  p.signature = liteSign(p, pr.body)
  const h = liteHeaders(null, p.clienttime)
  h['kg-tid'] = '369'
  const j = await request('https://gateway.kugou.com/openapi/kmr/v2/rank/audio?' + qs(p), 'POST', h, pr.data)
  const list = (j && j.data && j.data.songlist) || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    if (!it.album_audio_id) continue
    out.push({ name: it.songname || it.filename || '', singer: it.author_name || '', hash: '', albumId: it.album_id || '', aaId: it.album_audio_id })
  }
  return out
}

/** 直连：歌单歌曲 */
export async function directSheetSongs(id, size) {
  const p = liteParams({ area_code: 1, begin_idx: 0, plat: 1, type: 1, mode: 1, personal_switch: 1, extend_fields: 'abtags,hot_cmt,popularization', pagesize: size || 60, global_collection_id: id })
  p.signature = liteSign(p, '')
  const j = await request('https://gateway.kugou.com/pubsongs/v2/get_other_list_file_nofilt?' + qs(p), 'GET', liteHeaders(null, p.clienttime))
  const list = (j && j.data && j.data.songs) || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    if (!it.hash) continue
    out.push({ name: it.name || it.filename || '', singer: it.singername || it.singer_name || '', hash: it.hash, albumId: it.album_id || '', aaId: '' })
  }
  return out
}

/** 直连：取播放地址（lite 参数 + trackercdn key） */
export async function directSongUrl(aaId, albumId, hash, userid) {
  const h = String(hash || '').toLowerCase()
  const p = liteParams({
    album_id: Number(albumId || 0),
    area_code: 1,
    hash: h,
    ssa_flag: 'is_fromtrack',
    version: 11430,
    page_id: 967177915,
    quality: 128,
    album_audio_id: Number(aaId || 0),
    behavior: 'play',
    pid: 411,
    cmd: 26,
    pidversion: 3001,
    IsFreePart: 1,
    ppage_id: '356753938,823673182,967485191',
    cdnBackup: 1,
    module: '',
    clientver: 11430,
  })
  const uid = userid || 0
  p.key = md5(h + LITE_KEY_SALT + 3116 + mid() + uid)
  const hd = liteHeaders(null, p.clienttime)
  hd['x-router'] = 'trackercdn.kugou.com'
  const j = await request('https://gateway.kugou.com/v5/url?' + qs(p), 'GET', hd)
  if (!j) return null
  return { url: (j.url && j.url[0]) || (j.backupUrl && j.backupUrl[0]) || null, hash: j.hash || '' }
}

/** 直连：我的歌单 */
export async function directMySheets(token, userid) {
  const pr = pairOf({ userid: userid, token: token, total_ver: 979, type: 2, page: 1, pagesize: 30 })
  const p = liteParams({ plat: 1, userid: userid, token: token })
  p.signature = liteSign(p, pr.body)
  const h = liteHeaders(null, p.clienttime)
  const j = await request('http://cloudlist.service.kugou.com/v7/get_all_list?' + qs(p), 'POST', h, pr.data)
  const d = (j && j.data) || {}
  const list = d.info || d.list || d.playlists || []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {}
    const id = it.global_collection_id || it.listid || it.specialid
    const name = it.name || it.listname || it.specialname
    if (!id || !name) continue
    out.push({ id: id, name: name, count: it.songcount || it.count || 0 })
  }
  return out
}

/** 播放器：封装 SoundPlayer，暴露进度与结束事件 */
export function createPlayer() {
  const { SoundPlayer } = require('soundPlayer')
  const sp = new SoundPlayer()
  const listeners = { position: [], end: [], error: [] }
  sp.mediaPlayerPositionChanged.on((id, ms) => listeners.position.forEach((f) => f(ms)))
  sp.mediaPlayerEndChanged.on((id) => listeners.end.forEach((f) => f()))
  sp.mediaPlayerEndWithErrorChanged.on((id, code) => listeners.error.forEach((f) => f(code)))
  return {
    play(url) {
      return sp.playOnlineAudio(url)
    },
    stop() {
      try { sp.stop() } catch (e) {}
    },
    on(evt, fn) {
      if (listeners[evt]) listeners[evt].push(fn)
    },
  }
}
