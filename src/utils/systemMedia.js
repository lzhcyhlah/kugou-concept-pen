import ServiceProxy from '$service_proxy'
// 系统媒体卡片集成（前台半部）——按 NetEaseMusic 的 systemPlayback 协议（GPL-3.0）移植
// 服务：falcon://8001650599023931/mediaPlayerService
export const SYS_APPID = '8001797098718178'
export const SYS_SERVICE = 'falcon://8001650599023931/mediaPlayerService'
export const SYS_SOURCE = 'kgmusic'
export const SYS_PROVIDER = 'falcon://' + SYS_APPID + '/systemProvider'

function slog(...a) {
  try { console.warn('SYS|' + a.join(' ')) } catch (e) {}
}
function esc(text) {
  return encodeURIComponent(String(text)).replace(/~/g, '%7E')
}
export function sysMediaKey(track, albumKey, position) {
  return ['sp1', esc(albumKey), esc(track.source || SYS_SOURCE), esc(track.id), position].join('~')
}
export function parseSysMediaKey(raw) {
  const parts = String(raw || '').split('~')
  if (parts.length !== 5 || parts[0] !== 'sp1' || !/^\d+$/.test(parts[4])) return null
  try {
    return { albumKey: decodeURIComponent(parts[1]), source: decodeURIComponent(parts[2]), id: decodeURIComponent(parts[3]), position: Number(parts[4]) }
  } catch (e) {
    return null
  }
}
export function sysMediaFor(track, albumKey, position, session) {
  return {
    media_source: SYS_SOURCE,
    media_id_key: sysMediaKey(track, albumKey, position),
    media_title: track.title || '',
    media_artist: track.artist || '',
    media_url: (session && session.mediaUrl) || '',
    media_file: '',
    media_lrc_file: '',
    media_duration: Number(track.durationMs) || 0,
    media_history_pos: (session && Number(session.startMs)) || 0,
  }
}
export function sysReadMedia(value) {
  let item = value
  for (let i = 0; i < 4 && item; i++) {
    if (typeof item === 'string') {
      try { item = JSON.parse(item) } catch (e) { return null }
    } else if (item.media_source !== undefined) {
      return item
    } else {
      item = item.mediaInfo || item.media_info || item.currentMedia
    }
  }
  return null
}
export function sysCall(proxy, method, params) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(method + ' timeout')), 3500)
    try {
      proxy.sendCommand(method, params || {}, (...args) => {
        clearTimeout(timer)
        const pair = args.length === 1 && Array.isArray(args[0]) ? args[0] : args
        if (pair.length > 1 && Number(pair[0]) !== 0) { reject(Error(method + ' failed')); return }
        resolve(pair.length === 1 ? pair[0] : pair[1])
      })
    } catch (e) {
      clearTimeout(timer)
      reject(e)
    }
  })
}
function getServiceProxy() {
  return ServiceProxy
}

export class SystemPlayback {
  constructor() {
    this.proxy = null
    this.albumKey = ''
    this.supported = null
    this.connecting = null
    this.sequence = 0
  }
  isSupported() {
    if (this.supported === null) {
      try { this.supported = typeof getServiceProxy() === 'function' } catch (e) { this.supported = false }
    }
    return this.supported
  }
  getAlbumKey() { return this.albumKey }
  proxyFor() {
    if (!this.proxy) {
      const C = getServiceProxy()
      this.proxy = new C()
    }
    return this.proxy
  }
  connect() {
    const proxy = this.proxyFor()
    try { if (typeof proxy.isConnected === 'function' && proxy.isConnected()) return Promise.resolve() } catch (e) {}
    if (this.connecting) return this.connecting
    this.connecting = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('connect timeout')), 2500)
      proxy.onConnected = () => { clearTimeout(timer); resolve() }
      proxy.onDisconnected = () => { clearTimeout(timer); reject(Error('disconnected')) }
      try { proxy.connect(SYS_SERVICE) } catch (e) { clearTimeout(timer); reject(e) }
    }).then((v) => { this.connecting = null; return v }, (e) => { this.connecting = null; throw e })
    return this.connecting
  }
  async play(items, index, firstUrl) {
    if (!items[index]) throw Error('no valid queue entry')
    await this.connect()
    const key = Date.now().toString(36) + '-' + (++this.sequence).toString(36)
    const firstSession = { mediaUrl: firstUrl, startMs: 0 }
    const info = {
      provider_info: { type: 'mediaplayer_list', name: '酷狗概念版', path: SYS_PROVIDER },
      play_album_unique_id: key,
      media_list_type: SYS_SOURCE,
      album_info: { album_source: SYS_SOURCE, album_key: key, album_title: '酷狗概念版', appId: SYS_APPID },
      media_info: sysMediaFor(items[index], key, index, firstSession),
      backgroundQueue: { items, index, firstSession },
    }
    const accepted = await sysCall(this.proxy, 'playAlbum', {
      playInfo: JSON.stringify(info),
      playOptions: JSON.stringify({ mediaPlayerRecentPlayEnable: 0, supportRebootResumeMedia: false }),
    })
    slog('playAlbum accepted ' + accepted)
    if (accepted === false) throw Error('rejected by system player')
    this.albumKey = key
    return key
  }
  async isOwner(key) {
    const k = key || this.albumKey
    if (!k) return false
    try {
      const current = sysReadMedia(await sysCall(this.proxyFor(), 'getCurrentMedia'))
      if (!current || current.media_source !== SYS_SOURCE) return false
      const parsed = parseSysMediaKey(current.media_id_key)
      return !!parsed && parsed.albumKey === k
    } catch (e) {
      return false
    }
  }
  async control(action, params) {
    const allowed = ['pause', 'play', 'playNext', 'playPrev', 'seekPosition', 'resetPlayer']
    if (allowed.indexOf(action) < 0) throw Error('unknown command ' + action)
    const key = this.albumKey
    if (!(await this.isOwner(key)) || key !== this.albumKey) return false
    this.proxyFor().sendCommand(action, params || {})
    if (action === 'resetPlayer') this.albumKey = ''
    return true
  }
  showMediaPlayer() {
    // 官方 2.20.0 mediaPlayerManager 有 showMediaPlayer / showPlayerGuide：打开系统自己的播放器界面
    this.openedAt = Date.now()
    try { this.proxyFor().sendCommand('showMediaPlayer', {}) } catch (e) {}
  }
  async currentInfo() {
    try { return sysReadMedia(await sysCall(this.proxyFor(), 'getCurrentMedia')) } catch (e) { return null }
  }
  async position() {
    try { return Number(await sysCall(this.proxyFor(), 'getCurrentPos')) || 0 } catch (e) { return 0 }
  }
  async playing() {
    try { return !!(await sysCall(this.proxyFor(), 'getIsPlaying')) } catch (e) { return false }
  }
  disconnect() {
    try { if (this.proxy) this.proxy.disconnect() } catch (e) {}
  }
}
export const systemPlayback = new SystemPlayback()
