// 系统媒体 Provider 入口（由 aiot-cli 按 app.json "providers" 编译成 providers/systemProvider.js.bin）
// 协议来自 NetEaseMusic 的 systemProvider.ts（GPL-3.0）
import { directSongUrl } from '../utils/kugou.js'

const APPID = '8001797098718178'
const MEDIA_SOURCE = 'kgmusic'
const SERVICE = 'falcon://8001650599023931/mediaPlayerService'

function object(value) { return typeof value === 'string' ? JSON.parse(value) : (value || {}) }
function plog(...a) { try { console.warn('PROV|' + a.join(' ').slice(0, 200)) } catch (e) {} }
function esc(t) { return encodeURIComponent(String(t)).replace(/~/g, '%7E') }
function mediaKey(track, albumKey, position) {
  return ['sp1', esc(albumKey), esc(track.source || MEDIA_SOURCE), esc(track.id), position].join('~')
}
function parseMediaKey(raw) {
  const parts = String(raw || '').split('~')
  if (parts.length !== 5 || parts[0] !== 'sp1' || !/^\d+$/.test(parts[4])) return null
  try {
    return { albumKey: decodeURIComponent(parts[1]), source: decodeURIComponent(parts[2]), id: decodeURIComponent(parts[3]), position: Number(parts[4]) }
  } catch (e) { return null }
}
function mediaFor(track, albumKey, position, session) {
  return {
    media_source: MEDIA_SOURCE,
    media_id_key: mediaKey(track, albumKey, position),
    media_title: track.title || '',
    media_artist: track.artist || '',
    media_url: (session && session.mediaUrl) || '',
    media_file: '',
    media_lrc_file: '',
    media_duration: Number(track.durationMs) || 0,
    media_history_pos: (session && Number(session.startMs)) || 0,
  }
}

const Base = (typeof $falcon !== 'undefined' && $falcon && $falcon.ServiceProvider) || (typeof ServiceProvider !== 'undefined' ? ServiceProvider : undefined) || class {}

class KugouSystemProvider extends Base {
  onCreate(options) {
    if (super.onCreate) super.onCreate(options || {})
    this.items = []
    this.album = ''
    this.index = 0
    plog('onCreate')
    try { this.connect(SERVICE) } catch (e) { plog('connect err ' + e) }
  }
  onConnected(options) {
    if (super.onConnected) super.onConnected(options || {})
    try { this.sendCommand('providerReady', options || {}) } catch (e) {}
    plog('onConnected -> providerReady')
  }
  onNewOptions(options) {
    if (super.onNewOptions) super.onNewOptions(options || {})
    try { this.sendCommand('providerReady', options || {}) } catch (e) {}
    plog('onNewOptions -> providerReady')
  }
  onDestroy() {
    this.items = []
    this.index = 0
    if (super.onDestroy) super.onDestroy()
    plog('onDestroy')
  }
  onCommand(action, params, callback) {
    const reply = (value) => { if (callback) callback([0, value]) }
    let data
    try { data = object(params) } catch (e) { reply({ status: 8 }); return }
    const items = this.items || []
    plog('cmd ' + action)
    switch (action) {
      case 'getProviderType':
        reply('mediaplayer_list')
        break
      case 'getPoviderName':
        reply('kugou-MediaPlayerListProvider')
        break
      case 'loadMore':
        reply({ status: 2 })
        break
      case 'random':
        reply({ status: 8 })
        break
      case 'downloadSubtitleFile':
        reply({ status: 0 })
        break
      case 'addToFavorite':
      case 'removeFromFavorite':
      case 'resetPlayer':
      case 'delMedia':
      case 'delMedias':
        reply({})
        break
      case 'entryAlbum': {
        const queue = data.backgroundQueue
        this.items = []
        this.album = ''
        this.index = 0
        if (!queue || !Array.isArray(queue.items) || !queue.items.length || !Number.isInteger(queue.index) || queue.index < 0 || queue.index >= queue.items.length) {
          reply({ status: 8 })
          break
        }
        this.album = data.play_album_unique_id
        this.items = queue.items
        this.index = queue.index
        this.first = { index: queue.index, session: queue.firstSession }
        this.token = queue.token || ''
        this.userid = queue.userid || ''
        plog('entryAlbum items=' + this.items.length + ' index=' + this.index)
        reply({})
        break
      }
      case 'getCurrentAlbum':
        reply({ albumInfo: JSON.stringify({ album_source: MEDIA_SOURCE, album_key: this.album, album_title: '酷狗概念版', appId: APPID, appName: '' }) })
        break
      case 'getCurrentMediaCount':
        reply({ mediaCount: items.length, currentIndex: this.index, totalCount: items.length })
        break
      case 'loadMedia':
      case 'loadFirstMedia':
      case 'loadLastMedia':
      case 'next':
      case 'previous':
        this.load(action, data).then(reply, (e) => { plog('load failed ' + action + ' ' + e); reply({ status: 8, mediaInfo: '' }) })
        break
      case 'notifyMediaPlayAction':
        reply({})
        break
      case 'clearMediaList':
      case 'resetCurrentMediaList':
        this.items = []
        this.index = 0
        reply({})
        break
      case 'getFavoriteState':
        reply({ favoriteState: false })
        break
      default:
        plog('no handled action=' + action)
        reply({ status: 7, mediaInfo: '' })
    }
  }
  async load(action, data) {
    const items = this.items || []
    let at = this.index
    if (action === 'next') at += 1
    else if (action === 'previous') at -= 1
    else if (action === 'loadFirstMedia') at = 0
    else if (action === 'loadLastMedia') at = items.length - 1
    else {
      const wanted = parseMediaKey(data.media_id_key)
      if (!wanted || wanted.albumKey !== this.album) return { status: 3 }
      at = wanted.position
      const slot = items[at]
      if (!slot || slot.source !== wanted.source || String(slot.id) !== wanted.id) return { status: 3 }
    }
    if (at < 0 || at >= items.length) return { status: at < 0 ? 1 : 2 }
    const track = items[at]
    let session = null
    const first = this.first
    if (first && first.index === at) {
      this.first = null
      session = first.session
    }
    if (!session) session = { mediaUrl: track.mediaUrl || '', startMs: 0 }
    if (!session.mediaUrl && track && track.aaId) {
      // 官方版在 loadMedia 时按需取地址；我们也用 directSongUrl 现场解析
      try {
        const info = await directSongUrl(track.aaId, track.albumId, track.hash || '', this.userid, this.token)
        if (info && info.url) {
          session = { mediaUrl: info.url, startMs: 0 }
          if (info.hash) track.hash = info.hash
        }
      } catch (e) { plog('resolve err ' + e) }
    }
    if (!session.mediaUrl) return { status: 8 }
    this.index = at
    const media = mediaFor(track, this.album, at, session)
    plog('loadMedia at=' + at + ' ' + String(track.title || ''))
    return { status: 0, mediaInfo: JSON.stringify(media) }
  }
}

globalThis.__KugouSystemProvider = KugouSystemProvider
export default KugouSystemProvider
