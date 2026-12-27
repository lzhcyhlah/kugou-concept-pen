/**
 * 界面图标（白色 PNG，alpha 通道）。
 * 取自 BetterPenNcm 的 src/assets（Lucide 1.52.0，ISC License，经 gen_icons.py 生成 72px RGBA）。
 * 平台不能给 <image> 染色，选中态用按钮底色表达。
 * ?base64 由 aiot-vue-cli 的图片插件内联成 data URI。
 */
import back from '../assets/icon-back.png?base64'
import note from '../assets/icon-note.png?base64'
import disc3 from '../assets/icon-disc3.png?base64'
import user from '../assets/icon-user.png?base64'
import settings from '../assets/icon-settings.png?base64'
import queue from '../assets/icon-queue.png?base64'
import download from '../assets/icon-download.png?base64'
import play from '../assets/icon-play.png?base64'
import pause from '../assets/icon-pause.png?base64'
import prev from '../assets/icon-prev.png?base64'
import next from '../assets/icon-next.png?base64'
import search from '../assets/icon-search.png?base64'

export const ICON = { back: back, note: note, disc3: disc3, user: user, settings: settings, queue: queue, download: download, play: play, pause: pause, prev: prev, next: next, search: search }
export default ICON
