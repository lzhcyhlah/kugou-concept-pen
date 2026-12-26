/**
 * 目录名持久化（绕过 fs 无写接口、storage 写入失败的限制）
 * 原理：把 JSON 按「每字节 2 位十六进制」编码进目录名，用 mkdir 落盘、readdir 读取、rm 删除。
 *
 * 命名空间：`<ns>kv_<hex>`，用于把大体量/非 ASCII 的数据分开放（目录名上限 255 字节）。
 */
import fs from 'fs'

const PREFIX = 'kv_'
const MAX_LEN = 240

function enc(str) {
  // 先按 UTF-8 转字节，再每字节 2 位十六进制（兼容中文）
  const bytes = []
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i)
    if (c < 0x80) bytes.push(c)
    else if (c < 0x800) {
      bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f))
    } else {
      bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f))
    }
  }
  let out = ''
  for (let i = 0; i < bytes.length; i++) out += ('0' + bytes[i].toString(16)).slice(-2)
  return out
}

function dec(hex) {
  const bytes = []
  for (let i = 0; i + 2 <= hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16))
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

async function listAll(dir) {
  const list = await fs.readdir(dir)
  return (list || []).map((n) => (typeof n === 'string' ? n : n && n.name)).filter(Boolean)
}

/** 保存对象到指定命名空间（会先清掉同命名空间的旧目录） */
export async function save(dir, obj, ns = '') {
  const text = JSON.stringify(obj)
  const hex = enc(text)
  const prefix = (ns ? ns + '_' : '') + PREFIX
  if (prefix.length + hex.length > MAX_LEN) {
    throw new Error('payload too large: ' + (prefix.length + hex.length))
  }
  const all = await listAll(dir)
  const old = all.filter((n) => n.indexOf(prefix) === 0)
  for (let i = 0; i < old.length; i++) {
    try {
      await fs.rm(`${dir}/${old[i]}`)
    } catch (e) {}
  }
  const r = await fs.mkdir(`${dir}/${prefix}${hex}`)
  return r === true || r === 0
}

/** 读取指定命名空间的对象；没有则返回 null */
export async function load(dir, ns = '') {
  const prefix = (ns ? ns + '_' : '') + PREFIX
  const all = await listAll(dir)
  const hit = all.filter((n) => n.indexOf(prefix) === 0)[0]
  if (!hit) return null
  try {
    return JSON.parse(dec(hit.slice(prefix.length)))
  } catch (e) {
    return null
  }
}
