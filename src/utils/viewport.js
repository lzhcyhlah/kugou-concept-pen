/**
 * 视口几何 —— 多机型适配（参考 BetterPenNcm/src/core/platform/viewport.js）
 *
 * 已知识别档位（横向）：
 *   S7 系 1020×240 · X7/P5 960×266 · X7 Pro/X8 936×280 · X3 系 800×254
 *   A6P/S6P 560×170 · A7 640×172
 *
 * 规则：
 *  - 纵向尺寸用 vh（CSS vh 随屏幕高度缩放）
 *  - 横向宽度一律由 contentWidthPx() 推导（px），不写死 1020 / 480 这类字面量
 */

export const SCREEN_W = 1020
export const SCREEN_H = 240

/** 左栏宽（vh）：全应用统一 25vh */
export const RAIL_W = 25

let cached = null

function debugScreen() {
  try {
    const c = ($falcon.env || {}).custom || {}
    const d = c.debug_override_screen || c.debugOverrideScreen
    if (!d) return null
    const w = Number(d.w || d.width)
    const h = Number(d.h || d.height)
    if (w >= 200 && h >= 100) return { w: w, h: h }
  } catch (err) {}
  return null
}

/** 页面逻辑视口尺寸；读不到退回 1020×240 */
export function screenSize() {
  if (cached) return cached
  const dbg = debugScreen()
  if (dbg) {
    cached = dbg
    return cached
  }
  let w = SCREEN_W
  let h = SCREEN_H
  try {
    const e = $falcon.env || {}
    const sw = Number(e.screenWidth) || 0
    const sh = Number(e.screenHeight) || 0
    const dw = Number(e.deviceWidth || e.width) || 0
    const dh = Number(e.deviceHeight || e.height) || 0
    if (sw > 0 && sh > 0) {
      w = sw
      h = sh
    } else if (dw > 0 && dh > 0) {
      if (dh >= 600 && dw >= 600 && dh > dw) {
        w = dw
        h = dh
      } else {
        w = Math.max(dw, dh)
        h = Math.min(dw, dh)
      }
      // X3S/X5: 只报面板 800×480，页面视口是 800×254
      if (w <= 900 && h > 254) h = 254
    }
  } catch (err) {}
  if (!(w >= 200 && h >= 100)) {
    w = SCREEN_W
    h = SCREEN_H
  }
  cached = { w: w, h: h }
  return cached
}

export function _resetScreenCache() {
  cached = null
}

/** 1vh 的 px 值 */
export function vhPx() {
  return screenSize().h / 100
}

/** vh → px（横向宽度别用 vh：平台会截断 >100vh 的 vh 宽度） */
export function vh(n) {
  return Math.round((Number(n) || 0) * vhPx())
}

/** 内容区宽（px）= 视口宽 − 左栏 */
export function contentWidthPx(railVh) {
  const rail = vh(railVh === undefined ? RAIL_W : railVh)
  return Math.max(1, screenSize().w - rail)
}

/** 窄屏（内容区 < 640）：小屏机型 */
export function isSmall() {
  return contentWidthPx() < 640
}

export function tier() {
  const s = screenSize()
  if (s.h >= 600) return 'portrait'
  return isSmall() ? 'small' : 'wide'
}
