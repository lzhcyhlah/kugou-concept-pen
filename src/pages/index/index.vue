<template>
  <div class="app" :style="{ width: layout.w + 'px', height: layout.h + 'px' }">
    <!-- ===== 播放页（全屏，左右分栏） ===== -->
    <div v-if="playerOpen" class="player" :style="{ width: layout.w + 'px', height: layout.h + 'px' }">
      <div class="p-left" :style="{ width: layout.pLeft + 'px' }">
        <div class="p-top">
          <div class="p-close" @click="playerOpen = false"><text class="p-close-t">收起</text></div>
          <text class="p-time">{{ fmtTime(sec) }} / {{ fmtTime(duration) }}</text>
          <div class="tfill"></div>
          <div class="p-chip" @click="cycleRate"><text class="p-chip-t">{{ rate }}x</text></div>
          <div class="p-chip p-chip-m" @click="toggleDownload"><text class="p-chip-t">{{ dlLabel }}</text></div>
          <div class="p-chip p-chip-m" @click="toggleQueue"><text class="p-chip-t">{{ showQueue ? '歌词' : '列表' }}</text></div>
          <div class="p-chip p-chip-m" @click="openSheetPicker"><text class="p-chip-t">收藏</text></div>
        </div>
        <text class="p-title">{{ curName || '未在播放' }}</text>
        <text class="p-sub">{{ paused ? '已暂停' : '正在播放' }}</text>
        <div class="pbar"><div class="pbar-fill" :style="{ width: progressPct + '%' }"></div></div>
        <div class="p-ctl">
          <div class="pbtn" @click="seekBy(-15)"><text class="pbtn-t">-15s</text></div>
          <div class="pbtn" @click="prev"><image class="pbtn-ico" :src="icons.prev" /></div>
          <div class="pbtn pbtn-main" @click="pauseOrResume"><image class="pbtn-ico" :src="paused ? icons.play : icons.pause" /></div>
          <div class="pbtn" @click="next"><image class="pbtn-ico" :src="icons.next" /></div>
          <div class="pbtn" @click="seekBy(15)"><text class="pbtn-t">+15s</text></div>
        </div>
      </div>
      <div class="p-right">
        <div v-if="showQueue" class="queue">
          <div class="queue-head">
            <text class="queue-title">播放列表 · {{ songs.length }} 首</text>
          </div>
          <scroller class="queue-list" :show-scrollbar="false">
            <div v-for="(it, i) in songs" :key="i" :class="i === curIndex ? 'qrow qrow-on' : 'qrow'" @click="playRow(i)">
              <text class="qidx">{{ i + 1 }}</text>
              <text class="qname">{{ it.name }}</text>
            </div>
          </scroller>
        </div>
        <div v-else-if="showSheetPick" class="queue">
          <div class="queue-head">
            <text class="queue-title">加入歌单</text>
          </div>
          <scroller class="queue-list" :show-scrollbar="false">
            <div v-for="(sh, i) in mySheets" :key="i" class="qrow" @click="addToSheet(sh)">
              <text class="qidx">{{ i + 1 }}</text>
              <text class="qname">{{ sh.name }}</text>
            </div>
          </scroller>
        </div>
        <div v-else class="lyric-wrap" @touchstart="lyrDown" @touchmove="lyrMove" @touchend="lyrUp" @touchcancel="lyrUp">
          <div v-if="lyricManual" class="lyr-back" @click="resumeLyric"><text class="lyr-back-t">回到当前</text></div>
          <text v-if="!lyricWindow.length" class="p-lyric">{{ playerLyric }}</text>
          <div v-else class="lyric-body">
            <div v-for="l in lyricWindow" :key="l.i" :class="l.on ? 'lyrow lyrow-on' : 'lyrow'" @click="seekToLine(l.i)">
              <text :class="l.on ? 'lytext lytext-on' : 'lytext'">{{ l.text }}</text>
              <text v-if="l.trans" :class="l.on ? 'lytrans lytrans-on' : 'lytrans'">{{ l.trans }}</text>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 主壳：左栏 + 内容 ===== -->
    <div v-else class="shell" :style="{ width: layout.w + 'px', height: layout.h + 'px' }">
      <!-- 左栏 -->
      <scroller class="rail" :style="{ width: layout.railW + 'px' }" scroll-direction="vertical" :show-scrollbar="false">
        <div class="rail-inner">
          <div :class="page === 'home' ? 'rbtn rbtn-on' : 'rbtn'" @click="railTop">
            <image class="rbtn-ico" :src="page === 'home' ? icons.note : icons.back" />
          </div>
          <div class="rfill"></div>
          <div :class="page === 'queue' ? 'rbtn rbtn-on' : 'rbtn'" @click="switchPage('queue')">
            <image class="rbtn-ico" :src="icons.queue" />
          </div>
          <div :class="page === 'mine' ? 'rbtn rbtn-on' : 'rbtn'" @click="switchPage('mine')">
            <image class="rbtn-ico" :src="icons.user" />
          </div>
          <div :class="inSettings ? 'rbtn rbtn-on' : 'rbtn'" @click="switchPage('settings')">
            <image class="rbtn-ico" :src="icons.settings" />
          </div>
        </div>
      </scroller>

      <!-- 内容区 -->
      <div class="main">
        <div class="topbar">
          <text class="t-title">{{ pageTitle }}</text>
          <text class="t-sub">{{ pageSub }}</text>
          <div class="tfill"></div>
          <div v-if="showSearch" class="sbox" :style="{ width: layout.searchW + 'px' }" @click="openKeyboard">
            <text class="sbox-t">{{ kw || '搜索歌曲' }}</text>
          </div>
          <div v-if="showSearch" class="sgo" @click="doSearch"><text class="sgo-t">搜索</text></div>
          <text class="t-status">{{ status }}</text>
        </div>

        <!-- 首页：横向卡片流 -->
        <div v-if="page === 'home'" class="home">
          <scroller class="cardrow" scroll-direction="horizontal" :show-scrollbar="false">
            <div class="card card-now" :style="{ width: layout.cardNow + 'px' }" @click="openPlayer">
              <text class="cn-label">正在播放</text>
              <text class="cn-title">{{ curName || '未在播放' }}</text>
              <text class="cn-sub">{{ curIndex >= 0 ? '已播 ' + sec + ' 秒 · 点击进入播放页' : '去「每日推荐」挑一首' }}</text>
              <text class="cn-lyric">{{ currentLyric }}</text>
            </div>

            <div class="card" :style="{ width: layout.cardW + 'px' }" @click="openRec">
              <text class="c-glyph">日</text>
              <text class="c-title">每日推荐</text>
              <text class="c-sub">{{ recSongs.length }} 首歌曲</text>
            </div>

            <div class="card" :style="{ width: layout.cardW + 'px' }" @click="switchPage('sheets')">
              <text class="c-glyph">歌</text>
              <text class="c-title">推荐歌单</text>
              <text class="c-sub">{{ recSheets.length }} 个歌单</text>
            </div>

            <div class="card" :style="{ width: layout.cardW + 'px' }" @click="switchPage('ranks')">
              <text class="c-glyph">榜</text>
              <text class="c-title">音乐榜单</text>
              <text class="c-sub">{{ ranks.length ? ranks.length + ' 个榜单' : 'TOP500 · 飙升榜…' }}</text>
            </div>

            <div class="card" :style="{ width: layout.cardW + 'px' }" @click="switchPage('mine')">
              <text class="c-glyph">我</text>
              <text class="c-title">我的歌单</text>
              <text class="c-sub">{{ token ? (nick || '已登录') : '未登录' }}</text>
            </div>
          </scroller>
        </div>

        <!-- 歌曲列表页 -->
        <div v-else-if="page === 'songs'" class="songpage">
          <div class="songbar">
            <div class="songbar-btn" @click="playAll"><text class="songbar-t">▶ 播放全部</text></div>
            <text class="songbar-n">{{ songs.length }} 首</text>
          </div>
          <scroller :key="'sg' + listKey" class="list">
            <div v-for="(it, i) in songs" :key="i" :class="i === curIndex ? 'srow srow-on' : 'srow'" @click="playRow(i)">
              <text :class="i === curIndex ? 'sidx sidx-on' : 'sidx'">{{ i + 1 }}</text>
              <text :class="i === curIndex ? 'sname sname-on' : 'sname'">{{ it.name }} · {{ it.singer }}</text>
              <div class="tfill"></div>
              <div class="rowact" @click.stop="addRowToSheet(i)"><text class="rowact-t">＋</text></div>
              <div v-if="curSheet && curSheet.listid" class="rowact" @click.stop="removeFromSheet(i)"><text class="rowact-t rowdel-t">删</text></div>
            </div>
            <div v-if="!songs.length" class="sempty"><text class="sempty-t">暂无歌曲</text></div>
          </scroller>
        </div>

        <!-- 推荐歌单列表页 -->
        <scroller v-else-if="page === 'sheets'" class="list">
          <div v-for="(it, i) in recSheets" :key="i" class="srow" @click="openSheet(it)">
            <text class="sidx">{{ i + 1 }}</text>
            <text class="sname">{{ it.name }}</text>
          </div>
          <div v-if="!recSheets.length" class="sempty"><text class="sempty-t">加载中…</text></div>
        </scroller>

        <!-- 榜单列表页 -->
        <scroller v-else-if="page === 'ranks'" class="list">
          <div v-for="(it, i) in ranks" :key="i" class="srow" @click="openRank(it)">
            <text class="sidx">{{ i + 1 }}</text>
            <text class="sname">{{ it.name }}</text>
          </div>
          <div v-if="!ranks.length" class="sempty"><text class="sempty-t">加载中…</text></div>
        </scroller>

        <!-- 我的 -->
        <div v-else-if="page === 'mine'" class="mine">
          <div v-if="loginState === 'qr'" class="qrwrap">
            <qrcode :key="qrSeq" class="qrbig" :value="loginUrl" level="Q" color="black" />
            <div class="qrhint">
              <text class="qrhint-t">用手机酷狗 App 扫码</text>
              <text class="qrhint-s">扫码后在手机上点「确认登录」</text>
              <div class="qrhint-b" @click="cancelLogin"><text class="qrhint-bt">取消</text></div>
            </div>
          </div>
          <div v-else class="minewrap">
            <div class="acct">
              <div class="avatar"><text class="avatar-t">{{ initial }}</text></div>
              <div class="acct-info">
                <text class="acct-nick">{{ nick || '未登录' }}</text>
                <text :class="token ? 'acct-vip acct-vip-on' : 'acct-vip'">{{ token ? vipLabel : '扫码登录后可领取 VIP' }}</text>
              </div>
              <div class="tfill"></div>
              <div v-if="!token" class="abtn abtn-main" @click="doLogin"><text class="abtn-t">扫码登录</text></div>
              <div v-else class="abtn" @click="logout"><text class="abtn-t">退出</text></div>
              <div v-if="token" class="abtn abtn-main" @click="doClaim('day')"><text class="abtn-t">听歌领VIP</text></div>
              <div v-if="token" class="abtn abtn-main" @click="doClaim('ad')"><text class="abtn-t">看广告领VIP</text></div>
            </div>
            <div class="mine-h">
              <text class="mine-h-t">我的歌单</text>
              <text class="mine-h-n">{{ mySheets.length }}</text>
              <div class="tfill"></div>
              <div class="mine-new" @click="newPlaylist"><text class="mine-new-t">＋ 新建歌单</text></div>
            </div>
            <scroller class="list mine-list">
              <div v-for="(it, i) in mySheets" :key="i" class="msrow" @click="openSheet(it)">
                <text class="midx">{{ i + 1 }}</text>
                <text class="mname">{{ it.name }}</text>
                <text class="mcount">{{ it.count || 0 }} 首</text>
                <text class="mchev">›</text>
              </div>
              <div v-if="!mySheets.length" class="sempty"><text class="sempty-t">{{ token ? '暂无歌单' : '登录后显示你的歌单' }}</text></div>
            </scroller>
          </div>
        </div>

        <!-- 设置 -->
        <!-- 播放列表（队列） -->
        <div v-else-if="page === 'queue'" class="setpage">
          <div class="queuehead2">
            <text class="queue-title">播放列表 · {{ songs.length }} 首</text>
            <div class="tfill"></div>
            <div v-if="songs.length" class="songbar-btn" @click="playAll"><text class="songbar-t">▶ 播放全部</text></div>
          </div>
          <scroller class="list">
            <div v-for="(it, i) in songs" :key="i" :class="i === curIndex ? 'qrow qrow-on' : 'qrow'" @click="playRow(i)">
              <text class="qidx">{{ i + 1 }}</text>
              <text class="qname">{{ it.name }}</text>
              <div class="tfill"></div>
              <div class="qrm" @click.stop="removeFromQueue(i)"><text class="qrm-t">×</text></div>
            </div>
            <div v-if="!songs.length" class="sempty"><text class="sempty-t">播放列表为空，去首页挑首歌吧</text></div>
          </scroller>
        </div>

        <!-- 加入歌单（选择目标） -->
        <div v-else-if="page === 'sheetpick'" class="setpage">
          <div class="queuehead2">
            <text class="queue-title">加入歌单 · {{ pendingSong ? pendingSong.name : '' }}</text>
          </div>
          <scroller class="list">
            <div v-for="(sh, i) in mySheets" :key="i" class="msrow" @click="pickSheet(sh)">
              <text class="midx">{{ i + 1 }}</text>
              <text class="mname">{{ sh.name }}</text>
              <text class="mcount">{{ sh.count || 0 }} 首</text>
              <text class="mchev">›</text>
            </div>
            <div v-if="!mySheets.length" class="sempty"><text class="sempty-t">还没有歌单，去「我的」新建</text></div>
          </scroller>
        </div>

        <!-- 设置菜单 -->
        <div v-else-if="page === 'settings'" class="setmenu">
          <div class="setrow" @click="switchPage('setplay')">
            <image class="setrow-ico" :src="icons.settings" />
            <div class="scol2">
              <text class="setrow-t">播放设置</text>
              <text class="sdesc">退出即停 · 显示歌词 · 系统播放器</text>
            </div>
            <div class="tfill"></div>
            <text class="setrow-arrow">›</text>
          </div>
          <div class="setrow" @click="switchPage('setdl')">
            <image class="setrow-ico" :src="icons.download" />
            <div class="scol2">
              <text class="setrow-t">下载目录</text>
              <text class="sdesc">{{ dlDir }}</text>
            </div>
            <div class="tfill"></div>
            <text class="setrow-arrow">›</text>
          </div>
          <div class="setrow" @click="switchPage('about')">
            <image class="setrow-ico" :src="icons.note" />
            <div class="scol2">
              <text class="setrow-t">关于</text>
              <text class="sdesc">版本 v1.6.4 · 星夜</text>
            </div>
            <div class="tfill"></div>
            <text class="setrow-arrow">›</text>
          </div>
        </div>

        <!-- 播放设置 -->
        <div v-else-if="page === 'setplay'" class="subpage">
          <div class="optgroup">
            <div class="optrow" @click="toggleSetting('autoStop')">
              <div class="opttext">
                <text class="opttitle">退出即停</text>
                <text class="optsub">离开应用时自动停止播放</text>
              </div>
              <div class="tfill"></div>
              <div :class="autoStop ? 'sw sw-on' : 'sw'"><text class="sw-t">{{ autoStop ? '开' : '关' }}</text></div>
            </div>
            <div class="optrow" @click="toggleSetting('showLyric')">
              <div class="opttext">
                <text class="opttitle">显示歌词</text>
                <text class="optsub">播放页显示滚动歌词（需联网）</text>
              </div>
              <div class="tfill"></div>
              <div :class="showLyric ? 'sw sw-on' : 'sw'"><text class="sw-t">{{ showLyric ? '开' : '关' }}</text></div>
            </div>
            <div class="optrow" @click="toggleSetting('sysPlayer')">
              <div class="opttext">
                <text class="opttitle">系统播放器</text>
                <text class="optsub">使用系统媒体服务（实验性）</text>
              </div>
              <div class="tfill"></div>
              <div :class="sysPlayer ? 'sw sw-on' : 'sw'"><text class="sw-t">{{ sysPlayer ? '开' : '关' }}</text></div>
            </div>
          </div>
          <text class="opthint">点一行即可切换开关</text>
        </div>

        <!-- 下载目录 -->
        <div v-else-if="page === 'setdl'" class="subpage">
          <div class="optgroup">
            <div class="optrow" @click="cycleDownloadDir">
              <div class="opttext">
                <text class="opttitle">{{ dlDirLabel }}</text>
                <text class="optsub">{{ dlDir }}</text>
              </div>
              <div class="tfill"></div>
              <div class="optbtn"><text class="optbtn-t">切换</text></div>
            </div>
          </div>
          <text class="opthint">点「切换」轮换：Music/KuGou（默认）→ /userdisk/Download → 应用数据</text>
        </div>

        <!-- 关于（仿 NetEaseMusic 关于应用页：卡片流） -->
        <div v-else-if="page === 'about'" class="aboutpage">
          <scroller class="about-scroll" :show-scrollbar="false">
            <div class="about-card">
              <text class="about-h">开源致谢</text>
              <text class="about-lic">MoeKoeMusic（GPL-2.0）</text>
              <text class="about-txt">开源酷狗客户端。本项目的功能与界面参考了该项目。</text>
              <text class="about-lic">KuGouMusicApi（MIT）</text>
              <text class="about-txt">酷狗接口实现。本项目的签名与接口调研参考了该项目。</text>
              <text class="about-lic">BetterPenNcm（GPL-3.0）</text>
              <text class="about-txt">作者 hxabcd。我们的侧边导航、播放器布局与多机型适配参考了它。</text>
              <text class="about-lic">PenMusic（MIT）· NetEaseMusic（GPL-3.0）</text>
              <text class="about-txt">词典笔音乐客户端的播放与界面思路参考。</text>
              <text class="about-lic">本项目</text>
              <text class="about-txt">github.com/lzhcyhlah/kugou-concept-pen（GPL-3.0 开源）</text>
            </div>

            <div class="about-card">
              <text class="about-brand">酷狗概念版 · 词典笔移植版</text>
              <text class="about-dim">版本 v1.6.4</text>
              <text class="about-dim">应用 ID：8001797098718178</text>
              <text class="about-dim">作者：星夜</text>
              <text class="about-txt">非官方第三方客户端，与酷狗音乐官方无关，仅供学习与个人使用。</text>
            </div>

            <div class="about-card">
              <text class="about-h">更新日志</text>
              <text class="about-txt">v1.6.4 · 双语歌词（原文 + 译文）</text>
              <text class="about-txt">v1.2.1 · 侧栏播放列表入口；设置改菜单页 + 子页面</text>
              <text class="about-txt">v1.2.0 · 新建歌单、收藏到歌单、播放全部</text>
              <text class="about-txt">v1.1.0 · 图标侧栏、歌词窗口、下载</text>
              <text class="about-txt">v1.0.7 · 播放优化（定位 / 倍速 / 进度）</text>
              <text class="about-txt">v1.0.5 · 全直连，不依赖云函数</text>
            </div>

            <div class="about-card">
              <text class="about-h">路径信息</text>
              <text class="about-txt">数据目录：{{ appDataDir }}</text>
              <text class="about-txt">下载目录：{{ dlDir }}</text>
            </div>

            <div class="about-card">
              <text class="about-h">反馈与交流</text>
              <text class="about-txt">遇到问题或想要新功能，欢迎在 PStore 或 GitHub Issues 反馈。</text>
            </div>
          </scroller>
        </div>

      </div>
    </div>
  </div>
</template>

<script>
import globalModule from 'global'
import { save as persistSave, load as persistLoad } from '@/utils/persist.js'
import {
  search,
  directQrKey,
  directQrCheck,
  directVipInfo,
  directClaim,
  directLyric,
  directLyricByName,
  getUrl,
  directRankList,
  directRankSongs,
  directRecommend,
  directSheets,
  directSheetSongs,
  directSongUrl,
  directMySheets,
  downloadTo,
  directCreatePlaylist,
  directAddSongToPlaylist,
  directDelPlaylistSongs,
} from '@/utils/kugou.js'
import { screenSize, vh, contentWidthPx } from '@/utils/viewport.js'
import { systemPlayback, parseSysMediaKey } from '@/utils/systemMedia.js'
import { parseLrcText } from '@/utils/kugou.js'
import { ICON } from '@/utils/icons.js'
import fs from 'fs'
import md5 from '@/utils/md5.js'

const TEST_AUTO = false

let globalCache = null
function getGlobalModule() {
  if (!globalCache) globalCache = new globalModule.Global()
  return globalCache
}

export default {
  name: 'index',
  data() {
    return {
      page: 'home',
      songsFrom: 'home',
      kw: '',
      status: '就绪',
      recSheets: [],
      recSongs: [],
      recPage: 1,
      ranks: [],
      mySheets: [],
      songs: [],
      songsTitle: '',
      curSheet: null,
      pendingSong: null,
      sheetPickFrom: 'songs',
      curIndex: -1,
      curName: '',
      curUrl: '',
      sec: 0,
      duration: 0,
      rate: 1,
      paused: false,
      showQueue: false,
      lastSong: null,
      detect: null,
      lyricShift: 0,
      lyricManual: false,
      lyrDragging: false,
      lyrY0: 0,
      lyrBaseShift: 0,
      showSheetPick: false,
      inputPurpose: 'search',
      downloadDir: '',
      downloaded: {},
      dlFiles: {},
      dlBusyKey: '',
      playerOpen: false,
      listKey: 0,
      autoStop: true,
      showLyric: false,
      sysPlayer: false,
      lyricLines: [],
      badList: [],
      loginState: 'none',
      qrSeq: 0,
      loginUrl: '',
      token: '',
      userId: '',
      nick: '',
      vipOn: false,
      vipLabel: '未登录',
    }
  },
  computed: {
    layout() {
      const sz = screenSize()
      const c = contentWidthPx()
      const pLeft = Math.min(480, Math.round(c * 0.52))
      return {
        w: sz.w,
        h: sz.h,
        railW: vh(25),
        cardNow: Math.round(c * 0.42),
        cardW: Math.round(c * 0.225),
        pLeft: pLeft,
        pRight: Math.max(1, c - pLeft),
        setCol: Math.floor((c - 40) / 2),
        searchW: Math.round(c * 0.15),
      }
    },
    appDataDir() {
      return $dataDir
    },
    showSearch() {
      return ['home', 'songs', 'sheets', 'ranks', 'mine', 'queue'].indexOf(this.page) >= 0
    },
    inSettings() {
      return ['settings', 'setplay', 'setdl', 'about'].indexOf(this.page) >= 0
    },
    pageTitle() {
      if (this.page === 'home') return '酷狗概念版'
      if (this.page === 'songs') return this.songsTitle || '歌曲'
      if (this.page === 'sheets') return '推荐歌单'
      if (this.page === 'ranks') return '音乐榜单'
      if (this.page === 'mine') return '我的'
      if (this.page === 'queue') return '播放列表'
      if (this.page === 'settings') return '设置'
      if (this.page === 'setplay') return '播放设置'
      if (this.page === 'setdl') return '下载目录'
      if (this.page === 'about') return '关于应用'
      if (this.page === 'sheetpick') return '加入歌单'
      return '设置'
    },
    pageSub() {
      if (this.page === 'home') return '酷狗音乐 · 词典笔版'
      if (this.page === 'songs') return this.songs.length + ' 首'
      if (this.page === 'sheets') return this.recSheets.length + ' 个'
      if (this.page === 'ranks') return this.ranks.length + ' 个'
      if (this.page === 'mine') return this.token ? this.nick || '' : ''
      if (this.page === 'queue') return this.songs.length + ' 首'
      if (this.page === 'about') return 'v1.6.4'
      return ''
    },
    initial() {
      const n = this.nick || 'M'
      return String(n).slice(0, 1)
    },
    playerLyric() {
      if (this.lyricLines.length) {
        const l = this.currentLyric
        return l || '♪'
      }
      return '暂无歌词'
    },
    currentLyric() {
      const lines = this.lyricLines
      if (!lines.length) return ''
      let text = ''
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].t <= this.sec) text = lines[i].text
        else break
      }
      return text
    },
    progressPct() {
      if (!this.duration || this.duration <= 0) return 0
      const v = (this.sec / this.duration) * 100
      return v < 0 ? 0 : v > 100 ? 100 : v
    },
    icons() {
      return ICON
    },
    lyricIndex() {
      const lines = this.lyricLines
      if (!lines.length) return -1
      let idx = -1
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].t <= this.sec) idx = i
        else break
      }
      return idx
    },
    lyricWindow() {
      const lines = this.lyricLines
      const n = lines.length
      if (!n) return []
      const idx = this.lyricIndex
      // 手动拖动时以 (idx + lyricShift) 为窗口中心
      let center = (idx < 0 ? 0 : idx) + (this.lyricShift || 0)
      if (center < 0) center = 0
      if (center > n - 1) center = n - 1
      let start = center - 2
      if (start < 0) start = 0
      let end = start + 5
      if (end > n) end = n
      if (end - start < 5 && n >= 5) start = n - 5
      const out = []
      for (let i = start; i < end; i++) {
        out.push({ i: i, text: lines[i].text, trans: lines[i].trans || '', on: i === idx })
      }
      return out
    },
    curSongKey() {
      const it = this.songs[this.curIndex]
      if (!it) return ''
      return it.hash ? String(it.hash) : 'a' + String(it.aaId || '')
    },
    dlLabel() {
      const k = this.curSongKey
      if (!k) return '下载'
      if (this.dlBusyKey === k) return '下载中'
      if (this.downloaded && this.downloaded[k]) return '已下载'
      return '下载'
    },
    dlDir() {
      return this.downloadDir || '/userdisk/Music/KuGou'
    },
    dlDirLabel() {
      if (!this.downloadDir) return 'Music/KuGou'
      if (this.downloadDir === $dataDir + '/dl') return '应用数据'
      return this.downloadDir.replace('/userdisk/', '')
    },
  },
  mounted() {
    this.inputTaskUuid = ''
    this.editFinished = (uuid, jsonData) => {
      if (uuid !== this.inputTaskUuid) return
      try {
        const r = JSON.parse(jsonData)
        if (r && r.editConfirmed) {
          const text = String(r.text || '').replace(/\n/g, '').slice(0, 30)
          if (this.inputPurpose === 'newlist') {
            this.inputPurpose = 'search'
            if (text.trim()) this.createPlaylistNamed(text.trim())
          } else {
            this.kw = text
            this.doSearch()
          }
        }
      } catch (e) {
        this.log('edit-parse-err', String(e))
      }
      if (this.inputTaskUuid) getGlobalModule().closeTextEdit(this.inputTaskUuid)
      this.inputTaskUuid = ''
    }
    try {
      getGlobalModule().textEditFinished.on(this.editFinished)
    } catch (e) {
      this.log('edit-listen-err', String(e))
    }

    this.player = null
    this.manualStop = false
    this.curId = ''
    this.pollTimer = null
    this.loadDownloaded()
    $falcon.__onSysAutoStop = () => {
      if (this.sysPlayer && systemPlayback.getAlbumKey()) {
        // 刚调用 showMediaPlayer 打开系统播放器 UI 会导致 onHide —— 不算「退出」，不能停
        if (systemPlayback.openedAt && Date.now() - systemPlayback.openedAt < 3000) {
          this.log('sysautostop-skip', 'after showMediaPlayer')
          return
        }
        this.resumeSec = this.sec
        try { systemPlayback.control('pause').catch(() => {}) } catch (e) {}
        this.paused = true
        this.status = '已停止（退出即停）'
        this.log('sysautostop', 'sec=' + this.sec)
      }
    }
    this.loadSettings().then(() => {
      this.ensureDlDir()
      if (TEST_AUTO) this.autoTest()
      else this.loadDiscover()
      this.initLastPlay()
    })
    setInterval(() => {
      if (this.curUrl && this.curIndex >= 0) this.savePlayState()
    }, 8000)
    setInterval(() => {
      if (this.sysPlayer && systemPlayback.getAlbumKey()) {
        systemPlayback.position().then((ms) => {
          this.sec = Math.floor((Number(ms) || 0) / 1000)
        })
        systemPlayback.currentInfo().then((m) => {
          if (!m) return
          const pk = parseSysMediaKey(m.media_id_key)
          if (pk && pk.position >= 0 && pk.position < this.songs.length && pk.position !== this.curIndex) {
            this.curIndex = pk.position
            const s = this.songs[pk.position]
            if (s) { this.curName = s.name; this.curUrl = m.media_url || this.curUrl }
          }
        })
      }
    }, 1000)
  },
  watch: {
    lyricIndex() {
      if (!this.lyricManual && !this.lyrDragging) this.lyricShift = 0
    },
  },
  methods: {
    log(k, v) {
      console.warn('UI|' + k + '|' + String(v).slice(0, 160))
    },
    fmtTime(sec) {
      const s = Number(sec) || 0
      const m = Math.floor(s / 60)
      const r = s % 60
      return m + ':' + (r < 10 ? '0' + r : r)
    },
    // ---------- 导航 ----------
    switchPage(p) {
      if (p === 'ranks' && !this.ranks.length) this.loadRanks()
      if (p === 'mine') {
        this.refreshVip()
        if (this.token) this.loadMySheets()
      }
      if (['settings', 'setplay', 'setdl', 'about'].indexOf(p) >= 0) this.status = ''
      this.page = p
    },
    railTop() {
      if (this.page === 'home') {
        this.loadDiscover()
        return
      }
      this.goBack()
    },
    goBack() {
      if (this.page === 'songs') this.page = this.songsFrom || 'home'
      else if (this.page === 'setplay' || this.page === 'setdl' || this.page === 'about') this.page = 'settings'
      else if (this.page === 'sheetpick') this.page = this.sheetPickFrom || 'songs'
      else this.page = 'home'
    },
    openPlayer() {
      if (this.curIndex < 0) {
        this.status = '还没有播放歌曲'
        return
      }
      if (this.sysPlayer) systemPlayback.showMediaPlayer()
      else this.playerOpen = true
    },
    openRec() {
      this.curSheet = null
      this.songsFrom = 'home'
      this.songs = this.recSongs
      this.songsTitle = '每日推荐'
      this.curIndex = -1
      this.listKey++
      this.page = 'songs'
    },
    // ---------- 设置存取 ----------
    async loadSettings() {
      let obj = null
      try {
        obj = await persistLoad($dataDir)
        this.log('load', obj ? 'from dir' : 'empty')
      } catch (e) {
        this.log('load-err', String(e))
      }
      if (obj) {
        if (typeof obj.autoStop === 'boolean') this.autoStop = obj.autoStop
        if (typeof obj.showLyric === 'boolean') this.showLyric = obj.showLyric
        if (typeof obj.downloadDir === 'string') this.downloadDir = obj.downloadDir
        if (typeof obj.sysPlayer === 'boolean') this.sysPlayer = obj.sysPlayer
      }
      try {
        const tk = await persistLoad($dataDir, 'tk')
        if (tk && tk.token) {
          this.token = tk.token
          this.userId = tk.userid || ''
          this.vipLabel = '已登录'
        }
      } catch (e) {}
      try {
        const prof = await persistLoad($dataDir, 'pf')
        if (prof && prof.nick) this.nick = prof.nick
      } catch (e) {}
      $falcon.__autoStop = this.autoStop
      $falcon.__token = this.token
      this.log('settings', JSON.stringify(obj).slice(0, 80))
    },
    async saveSettings() {
      try {
        const ok = await persistSave($dataDir, { autoStop: this.autoStop, showLyric: this.showLyric, downloadDir: this.downloadDir, sysPlayer: this.sysPlayer })
        if (this.token) await persistSave($dataDir, { token: this.token, userid: this.userId }, 'tk')
        $falcon.__token = this.token
        this.log('save', ok ? 'ok' : 'fail')
      } catch (e) {
        this.log('save-err', String(e))
      }
    },
    // ---------- 数据加载 ----------
    async loadDiscover() {
      this.status = '加载推荐…'
      try {
        const allSheets = await directSheets(6)
        const sheets = allSheets.slice(0, 6)
        for (let i = 0; i < sheets.length; i++) sheets[i].type = 'sheet'
        this.recSheets = sheets
        const songs = await directRecommend(this.recPage, 20)
        for (let i = 0; i < songs.length; i++) songs[i].type = 'song'
        this.recSongs = songs
        this.status = sheets.length + ' 歌单 · ' + songs.length + ' 首'
        this.log('discover', 'sheets=' + sheets.length + ' songs=' + songs.length)
      } catch (e) {
        this.status = '加载失败'
        this.log('discover-err', String(e))
      }
    },
    async loadRanks() {
      this.status = '加载榜单…'
      try {
        const list = await directRankList()
        for (let i = 0; i < list.length; i++) list[i].type = 'rank'
        this.ranks = list
        this.status = list.length + ' 个榜单'
        this.log('ranks', 'n=' + list.length)
      } catch (e) {
        this.status = '榜单加载失败'
        this.log('ranks-err', String(e))
      }
    },
    async loadMySheets() {
      this.status = '加载我的歌单…'
      try {
        const list = await directMySheets(this.token, this.userId)
        for (let i = 0; i < list.length; i++) list[i].type = 'sheet'
        this.mySheets = list
        this.status = list.length + ' 个歌单'
        this.log('mysheets', 'n=' + list.length)
      } catch (e) {
        this.status = '加载失败'
        this.log('mysheets-err', String(e))
      }
    },
    async openSheet(it) {
      this.status = '加载歌曲…'
      try {
        const songs = await directSheetSongs(it.id, 60)
        for (let i = 0; i < songs.length; i++) songs[i].type = 'song'
        this.curSheet = it && it.listid ? it : null
        this.songsFrom = this.page
        this.songs = songs
        this.songsTitle = it.name
        this.curIndex = -1
        this.listKey++
        this.page = 'songs'
        this.status = songs.length + ' 首'
        this.log('sheet-open', 'n=' + songs.length)
      } catch (e) {
        this.status = '加载失败'
        this.log('sheet-err', String(e))
      }
    },
    async openRank(it) {
      this.status = '加载歌曲…'
      try {
        const songs = await directRankSongs(it.id, 60)
        for (let i = 0; i < songs.length; i++) songs[i].type = 'song'
        this.curSheet = null
        this.songsFrom = 'ranks'
        this.songs = songs
        this.songsTitle = it.name
        this.curIndex = -1
        this.listKey++
        this.page = 'songs'
        this.status = songs.length + ' 首'
        this.log('rank-open', 'n=' + songs.length)
      } catch (e) {
        this.status = '加载失败'
        this.log('rank-err', String(e))
      }
    },
    // ---------- 播放 ----------
    async playRow(i, force) {
      const it = this.songs[i]
      if (!it) return
      // 点的正是当前这首（播放中/暂停中）：不从头重播 → 打开播放页；暂停时从 resumeSec 继续
      if (!force && i === this.curIndex && this.curUrl) {
        if (this.sysPlayer) systemPlayback.showMediaPlayer()
        else this.playerOpen = true
        if (this.paused) this.pauseOrResume()
        this.log('play-same', i + ' sec=' + this.sec)
        return
      }
      this.status = '取地址…'
      let url = null
      if (it.hash) {
        const r = await getUrl(it.hash, it.albumId, true)
        url = (r && r.url) || null
        this.log('url-direct', url ? 'ok' : 'fail')
      } else {
        const info = await directSongUrl(it.aaId, it.albumId, it.hash, this.userId, this.token)
        if (info && info.url) {
          url = info.url
          if (info.hash) it.hash = info.hash
        }
        this.log('url-fc', url ? 'ok' : 'fail')
      }
      if (!url) {
        this.status = '取链失败'
        return
      }
      const dlKey0 = it.hash ? String(it.hash) : 'a' + String(it.aaId || '')
      if (this.dlFiles && this.dlFiles[dlKey0]) {
        url = this.dlFiles[dlKey0]
      }
      if (this.sysPlayer) {
        try {
          this.status = '交给系统播放器…'
          const items = this.songs.map((s, k) => ({ id: String(s.hash || s.aaId || ''), source: 'kgmusic', title: s.name || '', artist: s.singer || '', durationMs: Number(s.duration || 0) * 1000, mediaUrl: k === i ? url : '', aaId: String(s.aaId || ''), albumId: String(s.albumId || ''), hash: String(s.hash || ''), lyricText: '' }))
          this.curIndex = i
          this.curName = it.name
          this.curUrl = url
          this.sec = 0
          this.paused = false
          await systemPlayback.play(items, i, url)
          this.log('sysplay', 'ok ' + it.name)
          this.status = '系统播放器播放中'
          systemPlayback.showMediaPlayer()
          this.log('sysshow', 'showMediaPlayer')
          this.savePlayState()
          return
        } catch (e) {
          this.log('sysplay-err', String(e))
          this.status = '系统播放器失败'
          return
        }
      }
      try {
        const p = this.ensurePlayer()
        this.manualStop = false
        this.curIndex = i
        this.curName = it.name
        this.curUrl = url
        this.sec = 0
        this.duration = 0
        this.paused = false
        this.lyricLines = []; this.lyricShift = 0; this.lyricManual = false
        this.stopAt = Date.now()
        this.curId = ''
        await this.startAt(0)
        this.log('play', i + ' ' + it.name)
        this.playerOpen = true
        this.status = '播放中'
        this.savePlayState()
        if (this.showLyric) this.loadLyric(it)
        if (this.sysPlayer) this.pushSystemMedia()
      } catch (e) {
        this.status = '播放失败'
        this.log('play-err', String(e))
      }
    },
    async loadLyric(it) {
      if (!it.hash && !it.aaId) {
        this.log('lyric-skip', 'no hash/aaId ' + it.name)
        return
      }
      try {
        let lines = []
        if (it.hash) {
          lines = await directLyric(it.hash)
          this.log('lyric-direct', 'n=' + lines.length)
        } else {
          lines = await directLyricByName(it.name || '')
          this.log('lyric-fc', 'n=' + lines.length)
        }
        this.lyricLines = lines
      } catch (e) {
        this.log('lyric-err', String(e))
      }
    },
    toggleSetting(k) {
      if (k === 'autoStop') {
        this.autoStop = !this.autoStop
        $falcon.__autoStop = this.autoStop
        this.saveSettings()
        this.status = '退出即停：' + (this.autoStop ? '开' : '关')
        return
      }
      if (k === 'showLyric') {
        this.showLyric = !this.showLyric
        this.saveSettings()
        this.status = '歌词：' + (this.showLyric ? '开' : '关')
        if (this.showLyric && this.curIndex >= 0) {
          const it = this.songs[this.curIndex]
          if (it) this.loadLyric(it)
        }
        return
      }
      if (k === 'sysPlayer') {
        this.log('sysplayer', 'supported=' + systemPlayback.isSupported())
        if (!this.sysPlayer && !systemPlayback.isSupported()) {
          this.status = '系统播放器不可用'
          return
        }
        this.sysPlayer = !this.sysPlayer
        if (this.sysPlayer) {
          // 关掉我们自己的 SoundPlayer（如果它在响），之后只走系统
          if (this.player) {
            try { this.player.quickStop() } catch (e) {}
            try { this.player.stop() } catch (e) {}
          }
          this.paused = true
        } else {
          systemPlayback.control('resetPlayer').catch(() => {})
        }
        this.status = '系统播放器：' + (this.sysPlayer ? '开' : '关')
        this.saveSettings()
        this.log('sysplayer', 'toggle=' + this.sysPlayer)
      }
    },
    initSystemPlayer() {
      try {
        const mod = require('$service_proxy')
        const Ctor = mod && (mod.default || mod)
        if (!Ctor) return false
        this.sysProxy = new Ctor()
        this.log('sysplayer', 'created')
        return true
      } catch (e) {
        this.log('sysplayer-err', String(e))
        return false
      }
    },
    pushSystemMedia() {
      try {
        if (!this.sysProxy) return
        if (this.sysProxy.connect) this.sysProxy.connect()
        this.log('sysplayer', 'push ' + this.curName)
      } catch (e) {
        this.log('sysplayer-push-err', String(e))
      }
    },
    async startAt(offsetSec) {
      const p = this.ensurePlayer()
      const ms = Math.max(0, Math.round((Number(offsetSec) || 0) * 1000))
      try {
        // playFile(url, positionMs, rate, interruptPowerOff, reportPosition)
        // 第 5 参必须 true，才会派发 position / duration 事件；url 直链可流式定位
        let r = p.playFile(this.curUrl, ms, this.rate || 1, true, true)
        if (r && typeof r.then === 'function') r = await r
        this.curId = String(r || '')
        this.log('start', 'pos=' + ms + ' rate=' + this.rate + ' id=' + this.curId.slice(0, 8))
        return this.curId
      } catch (e) {
        this.log('startAt-err', String(e))
        return ''
      }
    },
    pauseOrResume() {
      if (this.sysPlayer) {
        // sysPlayer 开：只走系统。绝不再落回 SoundPlayer
        if (systemPlayback.getAlbumKey()) {
          if (!this.paused) {
            systemPlayback.control('pause').catch(() => {})
            this.resumeSec = this.sec
            this.paused = true
            this.status = '已暂停'
          } else {
            systemPlayback.control('play').catch(() => {})
            this.paused = false
            this.status = '播放中'
          }
        } else if (this.curUrl && this.songs.length) {
          // 例如重启恢复后还没 playAlbum：重新交给系统
          this.paused = false
          this.playRow(this.curIndex >= 0 ? this.curIndex : 0, true)
        } else {
          this.status = '还没播'
        }
        return
      }
      if (!this.player || !this.curUrl) {
        this.status = '还没播'
        return
      }
      if (!this.paused) {
        this.resumeSec = this.sec
        this.manualStop = true
        this.stopAt = Date.now()
        try { this.player.quickStop() } catch (e) {}
        this.paused = true
        this.status = '已暂停'
        this.savePlayState()
        return
      }
      this.paused = false
      this.manualStop = false
      this.startAt(this.resumeSec || 0)
      this.status = '播放中'
      this.log('resume', 'from=' + (this.resumeSec || 0))
      this.savePlayState()
    },
    seekBy(deltaSec) {
      if (this.sysPlayer && systemPlayback.getAlbumKey()) {
        this.status = '系统播放器不支持定位'
        return
      }
      if (!this.player || !this.curUrl) return
      const max = this.duration ? Math.max(0, this.duration - 1) : 1e9
      const to = Math.max(0, Math.min(max, this.sec + deltaSec))
      if (this.paused) {
        this.sec = to
        this.resumeSec = to
        this.status = '已定位 ' + this.fmtTime(to)
        return
      }
      this.stopAt = Date.now()
      try { this.player.quickStop() } catch (e) {}
      this.sec = to
      this.startAt(to)
      this.status = '已定位 ' + this.fmtTime(to)
      this.log('seek', to + 's')
    },
    cycleRate() {
      if (this.sysPlayer && systemPlayback.getAlbumKey()) { this.status = '系统播放器不支持倍速'; return }
      const rates = [1, 1.25, 1.5, 2, 0.75]
      let i = rates.indexOf(this.rate)
      if (i < 0) i = 0
      this.rate = rates[(i + 1) % rates.length]
      this.status = '倍速 ' + this.rate + 'x'
      if (this.curUrl && this.player && !this.paused) {
        this.stopAt = Date.now()
        try { this.player.quickStop() } catch (e) {}
        this.startAt(this.sec)
      }
      this.log('rate', this.rate)
    },
    seekToLine(i) {
      const lines = this.lyricLines
      if (!lines || i < 0 || i >= lines.length) return
      if (!this.player || !this.curUrl) return
      const max = this.duration ? Math.max(0, this.duration - 1) : 1e9
      const t = Math.max(0, Math.min(max, Math.floor(lines[i].t)))
      // 点歌词定位后恢复自动跟随（退出手动浏览的偏移）
      this.lyricShift = 0
      this.lyricManual = false
      if (this.sysPlayer && systemPlayback.getAlbumKey()) {
        this.status = '系统播放器不支持定位'
        return
      }
      if (this.paused) {
        this.sec = t
        this.resumeSec = t
        this.status = '已定位 ' + this.fmtTime(t)
        this.log('lyric-seek-paused', i + ' ' + t + 's')
        return
      }
      this.stopAt = Date.now()
      try { this.player.quickStop() } catch (e) {}
      this.sec = t
      this.startAt(t)
      this.status = '已定位 ' + this.fmtTime(t)
      this.log('lyric-seek', t + 's')
    },
    cycleDownloadDir() {
      const opts = ['', '/userdisk/Download', $dataDir + '/dl']
      let i = opts.indexOf(this.downloadDir || '')
      if (i < 0) i = 0
      this.downloadDir = opts[(i + 1) % opts.length]
      this.saveSettings()
      this.ensureDlDir()
      this.loadDownloaded()
      this.status = '下载目录：' + this.dlDirLabel
      this.log('dldir', this.dlDir)
    },
    async ensureDlDir() {
      try {
        const dir = this.dlDir
        try { await fs.mkdir(dir) } catch (e) {}
        try {
          await fs.stat(dir)
        } catch (e) {
          try { await fs.mkdir('/userdisk/Music') } catch (e2) {}
          try { await fs.mkdir(dir) } catch (e2) {}
        }
      } catch (e) {
        this.log('mkdir-err', String(e))
      }
    },
    async addRowToSheet(i) {
      const it = this.songs[i]
      if (!it) return
      if (!this.token) {
        this.status = '请先登录'
        return
      }
      if (!it.hash) {
        // 推荐/搜索列表里没有 hash：先用 directSongUrl 解析（返回的 hash 回填到歌曲对象）
        this.status = '解析歌曲信息…'
        try {
          const info = await directSongUrl(it.aaId, it.albumId, it.hash, this.userId, this.token)
          if (info && info.hash) it.hash = info.hash
        } catch (e) {}
      }
      if (!it.hash) {
        this.status = '这首歌缺少 hash，不能收藏'
        return
      }
      this.pendingSong = it
      if (!this.mySheets.length) await this.loadMySheets()
      if (!this.mySheets.length) {
        this.status = '还没有歌单，去「我的」新建'
        return
      }
      this.sheetPickFrom = this.page === 'sheetpick' ? 'songs' : this.page
      this.page = 'sheetpick'
    },
    async pickSheet(sh) {
      const it = this.pendingSong || this.songs[this.curIndex]
      if (!it) return
      this.status = '正在加入「' + sh.name + '」…'
      try {
        const lid = sh.listid !== undefined && sh.listid !== '' ? sh.listid : sh.id
        const r = await directAddSongToPlaylist(lid, { name: it.name, hash: it.hash, albumId: it.albumId, aaId: it.aaId }, this.token, this.userId)
        const ok = !!(r && (r.status === 1 || r.errcode === 0 || r.error_code === 0))
        this.log('addsong', JSON.stringify(r).slice(0, 140))
        this.status = ok ? '已加入：' + sh.name : '加入失败'
        if (ok) {
          this.pendingSong = null
          this.page = this.sheetPickFrom || 'songs'
          this.loadMySheets()
        }
      } catch (e) {
        this.status = '加入失败'
        this.log('addsheet-err', String(e))
      }
    },
    async removeFromSheet(i) {
      const it = this.songs[i]
      if (!it || !this.curSheet || !this.curSheet.listid) return
      if (!it.fileid) {
        this.status = '这首歌没有 fileid，不能删除'
        this.log('del-nofileid', JSON.stringify(it).slice(0, 120))
        return
      }
      this.status = '删除中…'
      try {
        const r = await directDelPlaylistSongs(this.curSheet.listid, [it.fileid], this.token, this.userId)
        const ok = !!(r && (r.status === 1 || r.errcode === 0 || r.error_code === 0))
        this.log('delsong', JSON.stringify(r).slice(0, 140))
        if (ok) {
          const idx = this.songs.indexOf(it)
          if (idx >= 0) this.songs.splice(idx, 1)
          if (this.curIndex >= this.songs.length) this.curIndex = this.songs.length - 1
          this.listKey++
          this.status = '已删除：' + it.name
          this.loadMySheets()
        } else {
          this.status = '删除失败'
        }
      } catch (e) {
        this.status = '删除失败'
        this.log('delsong-err', String(e))
      }
    },
    removeFromQueue(i) {
      if (i < 0 || i >= this.songs.length) return
      if (i === this.curIndex) {
        this.status = '正在播放的歌曲不能移除'
        return
      }
      this.songs.splice(i, 1)
      if (i < this.curIndex) this.curIndex--
      this.listKey++
      this.status = '已从播放列表移除'
    },
    lyrPoint(e) {
      // 平台触摸坐标字段不统一：changedTouches → touches → targetTouches → data → detail → event
      const pick = (t) => {
        if (!t) return NaN
        const ks = ['pageY', 'clientY', 'screenY', 'y']
        for (let i = 0; i < ks.length; i++) {
          const raw = t[ks[i]]
          if (raw === undefined || raw === null) continue
          const num = Number(raw)
          if (isFinite(num)) return num
        }
        return NaN
      }
      const fromList = (list) => {
        if (!list) return NaN
        const len = Number(list.length) || 0
        if (len > 0) {
          for (let i = 0; i < len; i++) {
            const v = pick(list[i])
            if (isFinite(v)) return v
          }
          return NaN
        }
        return pick(list)
      }
      if (!e) return NaN
      let v = fromList(e.changedTouches)
      if (isFinite(v)) return v
      v = fromList(e.touches)
      if (isFinite(v)) return v
      v = fromList(e.targetTouches)
      if (isFinite(v)) return v
      if (e.data) {
        v = fromList(e.data.changedTouches)
        if (isFinite(v)) return v
        v = fromList(e.data.touches)
        if (isFinite(v)) return v
        v = pick(e.data)
        if (isFinite(v)) return v
      }
      if (e.detail) {
        v = pick(e.detail)
        if (isFinite(v)) return v
      }
      return pick(e)
    },
    lyrDown(e) {
      const y = this.lyrPoint(e)
      if (!isFinite(y)) return
      this.lyrDragging = true
      this.lyrY0 = y
      this.lyrBaseShift = this.lyricShift || 0
    },
    lyrMove(e) {
      if (!this.lyrDragging) return
      const y = this.lyrPoint(e)
      if (!isFinite(y)) return
      const rowH = (this.layout.h || 240) * 0.0792
      const idx = this.lyricIndex < 0 ? 0 : this.lyricIndex
      const max = this.lyricLines.length - 1 - idx
      let sh = this.lyrBaseShift - Math.round((y - this.lyrY0) / rowH)
      if (sh < -idx) sh = -idx
      if (sh > max) sh = max
      this.lyricShift = sh
      this.lyricManual = sh !== 0
    },
    lyrUp() {
      this.lyrDragging = false
    },
    resumeLyric() {
      this.lyricShift = 0
      this.lyricManual = false
    },
    toggleQueue() {
      this.showQueue = !this.showQueue
      this.showSheetPick = false
    },
    playAll() {
      if (!this.songs.length) return
      this.playRow(0)
    },
    newPlaylist() {
      if (!this.token) {
        this.status = '请先登录'
        return
      }
      try {
        const gm = getGlobalModule()
        this.inputPurpose = 'newlist'
        this.inputTaskUuid = gm.startTextEdit(
          JSON.stringify({
            text: '',
            placeholder: '歌单名称',
            autofocus: true,
            maxlength: 30,
            inputType: 'ZhCNPreferred',
            enterButtonText: '创建',
          })
        )
        this.log('ime-newlist', 'uuid=' + this.inputTaskUuid)
      } catch (e) {
        this.status = '输入法不可用'
        this.log('ime-err', String(e))
      }
    },
    async createPlaylistNamed(name) {
      this.status = '创建歌单…'
      try {
        const r = await directCreatePlaylist(name, this.token, this.userId)
        const ok = !!(r && (r.status === 1 || r.errcode === 0 || r.error_code === 0))
        this.log('newlist', JSON.stringify(r).slice(0, 140))
        if (ok) {
          this.status = '已创建：' + name
          this.loadMySheets()
        } else {
          this.status = '创建失败：' + (r ? (r.errmsg || r.error_msg || r.error_code || r.status) : '无响应')
        }
      } catch (e) {
        this.status = '创建失败'
        this.log('newlist-err', String(e))
      }
    },
    async openSheetPicker() {
      if (!this.token) {
        this.status = '请先登录'
        return
      }
      this.showQueue = false
      if (!this.mySheets.length) await this.loadMySheets()
      if (!this.mySheets.length) {
        this.status = '还没有歌单，去「我的」新建'
        return
      }
      this.showSheetPick = true
      this.log('sheetpick', 'n=' + this.mySheets.length)
    },
    async addToSheet(sh) {
      const it = this.songs[this.curIndex]
      if (!it) return
      if (!it.hash) {
        this.status = '这首歌缺少 hash，不能收藏'
        return
      }
      this.status = '正在加入「' + sh.name + '」…'
      try {
        const lid = sh.listid !== undefined && sh.listid !== '' ? sh.listid : sh.id
        const r = await directAddSongToPlaylist(lid, { name: it.name, hash: it.hash, albumId: it.albumId, aaId: it.aaId }, this.token, this.userId)
        const ok = !!(r && (r.status === 1 || r.errcode === 0 || r.error_code === 0))
        this.log('addsong', JSON.stringify(r).slice(0, 140))
        this.status = ok ? '已加入：' + sh.name : '加入失败'
        if (ok) this.showSheetPick = false
      } catch (e) {
        this.status = '加入失败'
        this.log('addsheet-err', String(e))
      }
    },
    toggleDownload() {
      const it = this.songs[this.curIndex]
      if (!it) {
        this.status = '还没有播放歌曲'
        return
      }
      this.doDownload(it)
    },
    async doDownload(it) {
      const key = it.hash ? String(it.hash) : 'a' + String(it.aaId || '')
      if (!key) return
      if (this.downloaded[key]) {
        this.status = '已下载'
        return
      }
      if (!this.curUrl) {
        this.status = '没有下载地址'
        return
      }
      this.dlBusyKey = key
      this.status = '下载中…'
      try {
        const dir = this.dlDir
        try { await fs.mkdir(dir) } catch (e) {}
        // 实测：savePath 以 .mp3 结尾时（如 dl/<key>.mp3）会被当作文件基名 → 建同名目录并把音频下载到里面
        const songDir = dir + '/' + key + '.mp3'
        await downloadTo(this.curUrl, songDir)
        let ok = false
        let sz = 0
        let found = ''
        let prevSz = -1
        for (let tries = 0; tries < 45; tries++) {
          await new Promise((res) => setTimeout(res, 1000))
          let curSz = 0
          let curName = ''
          try {
            const nn = await fs.readdir(songDir)
            const arr = (nn || []).map((x) => (typeof x === 'string' ? x : x && x.name)).filter(Boolean)
            for (let i = 0; i < arr.length; i++) {
              const nm = arr[i]
              try {
                const st = await fs.stat(songDir + '/' + nm)
                const s2 = st && (st.size || st.st_size || 0)
                if (s2 > curSz) { curSz = s2; curName = nm }
              } catch (e) {}
            }
          } catch (e) {}
          if (tries % 2 === 0 || curSz !== prevSz) this.log('dt' + tries, curSz + ' ' + curName.slice(0, 8))
          if (curSz > 10000 && curSz === prevSz) { found = curName; sz = curSz; ok = true; break }
          prevSz = curSz
        }
        this.log('download-stat', sz + ' ' + found + ' md5url=' + md5(this.curUrl))
        if (ok) {
          this.downloaded[key] = true
          this.dlFiles[key] = songDir + '/' + found
          this.status = '下载完成'
        } else {
          this.status = '下载失败'
        }
      } catch (e) {
        this.status = '下载失败'
        this.log('download-err', String(e))
      }
      this.dlBusyKey = ''
    },
    async loadDownloaded() {
      try {
        const dir = this.dlDir
        const names = await fs.readdir(dir)
        const list = (names || []).map((n) => (typeof n === 'string' ? n : n && n.name)).filter(Boolean)
        const m = {}
        const files = {}
        for (let i = 0; i < list.length; i++) {
          const nm = list[i]
          if (nm.length < 8) continue
          const key = nm.replace(/\.mp3$/, '')
          try {
            const sub = await fs.readdir(dir + '/' + nm)
            const sl = (sub || []).map((x) => (typeof x === 'string' ? x : x && x.name)).filter(Boolean)
            if (sl.length) { m[key] = true; files[key] = dir + '/' + nm + '/' + sl[0] }
          } catch (e) {}
        }
        this.downloaded = m
        this.dlFiles = files
      } catch (e) {}
    },
    autoNext() {
      if (this.curIndex < 0) return
      if (this.curIndex + 1 < this.songs.length) {
        this.playRow(this.curIndex + 1, true)
      } else {
        this.status = '已播完列表'
        this.paused = true
      }
    },
    savePlayState() {
      try {
        if (!this.curUrl && !this.curName) return
        const it = this.songs[this.curIndex] || this.lastSong || {}
        const st = { h: String(it.hash || ''), a: String(it.aaId || ''), b: String(it.albumId || ''), s: Math.floor(this.sec || 0), d: Math.floor(this.duration || 0), r: Number(this.rate) || 1, p: this.paused ? 1 : 0 }
        persistSave($dataDir, st, 'pl')
        persistSave($dataDir, { n: String(this.curName || it.name || '') }, 'pn')
      } catch (e) {}
    },
    async loadLastPlay() {
      try {
        const st = await persistLoad($dataDir, 'pl')
        if (!st || (!st.h && !st.a)) return
        const nm = await persistLoad($dataDir, 'pn')
        this.lastSong = { name: (nm && nm.n) || '上次播放', hash: st.h || '', aaId: st.a || '', albumId: st.b || '', singer: '' }
        this.curName = this.lastSong.name
        this.sec = st.s || 0
        this.resumeSec = this.sec
        this.duration = st.d || 0
        this.rate = st.r || 1
        this.paused = true
        this.log('plload', JSON.stringify(st).slice(0, 100))
      } catch (e) {
        this.log('plload-err', String(e))
      }
    },
    async initLastPlay() {
      if (this.sysPlayer) return
      await this.loadLastPlay()
      if (!this.lastSong) return
      try {
        this.ensurePlayer()
        this.detect = { id: '', ms: 0 }
        setTimeout(() => this.finishDetect(), 1800)
      } catch (e) {
        this.log('pldetect-err', String(e))
      }
    },
    async finishDetect() {
      const d = this.detect
      this.detect = null
      if (!this.lastSong) return
      this.songs = [this.lastSong]
      this.curIndex = 0
      const playing = !!(d && d.id)
      if (playing) {
        this.curId = String(d.id)
        this.sec = Math.floor((Number(d.ms) || 0) / 1000)
        this.paused = false
        this.status = '正在播放 · ' + this.curName
      } else {
        this.paused = true
        this.curId = ''
        this.status = '上次播放已停止'
      }
      this.log('pldetect', (playing ? 'playing' : 'idle') + ' sec=' + this.sec)
      try {
        const info = await directSongUrl(this.lastSong.aaId, this.lastSong.albumId, this.lastSong.hash, this.userId, this.token)
        if (info && info.url) {
          this.curUrl = info.url
          if (info.hash) this.lastSong.hash = info.hash
          if (this.showLyric) this.loadLyric(this.lastSong)
        }
      } catch (e) {}
      this.savePlayState()
    },
    ensurePlayer() {
      if (this.player) return this.player
      const { SoundPlayer } = require('soundPlayer')
      const p = new SoundPlayer()
      p.mediaPlayerPositionChanged.on((id, ms) => {
        if (this.detect) {
          if (id) this.detect.id = String(id)
          this.detect.ms = Number(ms) || 0
          return
        }
        if (id && this.curId && String(id) !== String(this.curId)) return
        const v = Number(ms)
        if (!isFinite(v) || v < 0) return
        const s = Math.floor(v / 1000)
        if (s === this.sec) return
        this.sec = s
      })
      p.mediaPlayerDurationChanged.on((id, ms) => {
        if (this.detect) return
        if (id && this.curId && String(id) !== String(this.curId)) return
        const v = Math.round(Number(ms) || 0)
        if (!(v > 0)) return
        this.duration = Math.floor(v / 1000)
      })
      p.mediaPlayerEndChanged.on((id) => {
        if (this.detect) return
        // quickStop/stop 的回声（约 2.5s 内）不算播完
        if (this.stopAt && Date.now() - this.stopAt < 2500) return
        if (id && this.curId && String(id) !== String(this.curId)) return
        if (this.manualStop) return
        this.status = '播放结束：' + this.curName
        this.autoNext()
      })
      this.player = p
      // app.js 的 onHide 通过 $falcon.__player 停止播放（之前没赋值 → hasPlayer=false，退出即停从未生效）
      $falcon.__player = p
      $falcon.__onAutoStopCb = () => {
        this.resumeSec = this.sec
        this.manualStop = true
        this.stopAt = Date.now()
        if (!this.paused) this.status = '已停止（退出即停）'
        this.paused = true
        this.log('autostop', 'sec=' + this.sec)
        this.savePlayState()
      }
      return p
    },
    // ---------- 搜索 ----------
    openKeyboard() {
      try {
        const gm = getGlobalModule()
        this.inputPurpose = 'search'
        this.inputTaskUuid = gm.startTextEdit(
          JSON.stringify({
            text: this.kw || '',
            placeholder: '搜索歌曲',
            autofocus: true,
            maxlength: 30,
            inputType: 'ZhCNPreferred',
            enterButtonText: '搜索',
          })
        )
        this.log('ime', 'uuid=' + this.inputTaskUuid)
      } catch (e) {
        this.status = '输入法不可用'
        this.log('ime-err', String(e))
      }
    },
    async doSearch() {
      const k = (this.kw || '').trim()
      if (!k) {
        this.status = '请输入关键词'
        return
      }
      this.status = '搜索中…'
      try {
        const list = await search(k, 1, 20)
        for (let i = 0; i < list.length; i++) list[i].type = 'song'
        this.curSheet = null
        this.songsFrom = 'home'
        this.songs = list
        this.songsTitle = '搜索：' + k
        this.curIndex = -1
        this.listKey++
        this.page = 'songs'
        this.status = list.length + ' 首'
      } catch (e) {
        this.status = '搜索失败'
        this.log('search-err', String(e))
      }
    },
    // ---------- 登录 / VIP ----------
    cancelLogin() {
      this.loginState = 'none'
      if (this.pollTimer) {
        clearTimeout(this.pollTimer)
        this.pollTimer = null
      }
      this.status = '已取消'
    },
    async doLogin() {
      if (this.token) return
      if (this.loginState === 'qr') return
      this.status = '获取二维码…'
      const r = await directQrKey()
      if (!r.key) {
        this.status = '二维码失败'
        return
      }
      this.loginUrl = r.url
      this.qrSeq += 1
      this.loginState = 'qr'
      this.status = '请扫码'
      this.log('qr', 'key=' + r.key)
      this.pollQr(r.key, 0)
    },
    async pollQr(key, n) {
      if (this.loginState !== 'qr') return
      if (n > 45) {
        this.loginState = 'none'
        this.status = '二维码过期'
        return
      }
      const s = await directQrCheck(key)
      if (s.status === 4 && s.token) {
        this.token = s.token
        this.userId = String(s.userid || '')
        this.nick = s.nick || ''
        this.vipLabel = '已登录'
        this.loginState = 'none'
        this.status = '登录成功'
        await this.saveSettings()
        try {
          await persistSave($dataDir, { nick: this.nick }, 'pf')
        } catch (e) {}
        this.refreshVip()
        this.loadMySheets()
        return
      }
      if (s.status === 0) {
        this.loginState = 'none'
        this.status = '二维码过期'
        return
      }
      if (s.status === 2) this.status = '请手机确认'
      this.pollTimer = setTimeout(() => this.pollQr(key, n + 1), 2000)
    },
    async logout() {
      this.token = ''
      this.userId = ''
      this.nick = ''
      this.vipOn = false
      this.vipLabel = '未登录'
      this.mySheets = []
      try {
        await persistSave($dataDir, { autoStop: this.autoStop, showLyric: this.showLyric })
        await persistSave($dataDir, {}, 'tk')
      } catch (e) {}
      this.status = '已退出登录'
    },
    async refreshVip() {
      if (!this.token) return
      try {
        const v = await directVipInfo(this.token, this.userId)
        this.vipOn = v.isVip
        this.vipLabel = v.isVip ? 'VIP 至 ' + (v.endTime || '').slice(5, 16) : '普通用户'
        this.log('vip', JSON.stringify(v))
      } catch (e) {
        this.log('vip-err', String(e))
      }
    },
    async doClaim(kind) {
      if (!this.token) {
        this.status = '请先登录'
        return
      }
      this.status = kind === 'day' ? '领取中（听歌）…' : '领取中（广告）…'
      try {
        const r = await directClaim(kind, this.token, this.userId)
        const code = r && (r.error_code !== undefined ? r.error_code : r.status)
        if (code === 0) {
          const d = (r && r.data) || {}
          const hours = d.recharge_hours || d.award_vip_hour || 0
          this.status = hours ? '领取成功 +' + hours + '小时VIP' : '已领取'
        } else if (code === 131001) {
          this.status = '今日已领取，明天再来'
        } else if (code === 297002) {
          this.status = (r && r.error_msg) || '今日已领取过奖励'
        } else {
          this.status = '服务端：' + code
        }
        this.log('claim-' + kind, 'code=' + code + ' ' + JSON.stringify(r).slice(0, 140))
        this.refreshVip()
      } catch (e) {
        this.status = '领取失败'
        this.log('claim-err', String(e))
      }
    },
    async autoTest() {
      await this.loadDiscover()
      if (this.recSongs.length) {
        this.openRec()
        await this.playRow(0)
      }
    },
    stop() {
      if (!this.player) {
        this.status = '还没播'
        return
      }
      this.manualStop = true
      this.stopAt = Date.now()
      try { this.player.quickStop() } catch (e) {}
      try { this.player.stop() } catch (e) {}
      this.status = '已停止'
      this.curIndex = -1
      this.sec = 0
      this.lyricLines = []; this.lyricShift = 0; this.lyricManual = false
    },
    next() {
      const list = this.songs
      if (!list.length) return
      const i = this.curIndex < 0 ? 0 : (this.curIndex + 1) % list.length
      this.playRow(i, true)
    },
    prev() {
      const list = this.songs
      if (!list.length) return
      const i = this.curIndex <= 0 ? list.length - 1 : this.curIndex - 1
      this.playRow(i, true)
    },
  },
}
</script>

<style lang="less" scoped>
@import "base.less";

/* 设计令牌（仿 BetterPenNcm）：深灰底 / 面板 / 键底 / 强调红 */
.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background-color: #0f0f11;
}
.shell {
  display: flex;
  flex-direction: row;
  height: 100vh;
}

/* ---------- 左栏 ---------- */
.rail {
  height: 100vh;
  flex: none;
}
.rail-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 25vh;
  height: 100vh;
  padding-top: 3.33vh;
  padding-bottom: 3.33vh;
}
.rbtn {
  width: 20vh;
  height: 20vh;
  border-radius: 5vh;
  background-color: #242424;
  align-items: center;
  justify-content: center;
  margin-top: 1.67vh;
  flex: none;
}
.rbtn-on {
  background-color: #2e3138;
  border-width: 0.42vh;
  border-style: solid;
  border-color: #888890;
}
.rbtn-t {
  font-size: 5.83vh;
  color: #b9b9c0;
}
.rbtn-ico {
  width: 10vh;
  height: 10vh;
}
.rfill {
  flex: 1;
}

/* ---------- 内容区 ---------- */
.main {
  display: flex;
  flex-direction: column;
  flex: 1;
  height: 100vh;
}
.topbar {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 15.83vh;
  padding-left: 2.5vh;
  padding-right: 4.17vh;
  flex: none;
}
.t-title {
  font-size: 8.33vh;
  color: #66CCFF;
}
.t-sub {
  font-size: 5.42vh;
  color: #888890;
  margin-left: 3.33vh;
}
.tfill {
  flex: 1;
}
.sbox {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 11.67vh;
  background-color: #1a1b1f;
  border-radius: 5.83vh;
  padding-left: 5vh;
}
.sbox-t {
  font-size: 5.42vh;
  color: #b9b9c0;
}
.sgo {
  width: 21.67vh;
  height: 11.67vh;
  margin-left: 2.5vh;
  background-color: #2f6bff;
  border-radius: 5.83vh;
  align-items: center;
  justify-content: center;
}
.sgo-t {
  font-size: 5.42vh;
  color: #ffffff;
}
.t-status {
  font-size: 5vh;
  color: #888890;
  margin-left: 4.17vh;
}

/* ---------- 首页卡片流 ---------- */
.home {
  display: flex;
  flex-direction: row;
  flex: 1;
  padding-left: 2.5vh;
}
.cardrow {
  display: flex;
  flex-direction: row;
  width: 100%;
  height: 81.67vh;
}
.card {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  height: 77.5vh;
  margin-right: 4.17vh;
  padding: 5.83vh;
  background-color: #1a1b1f;
  border-radius: 5vh;
  flex: none;
}
.card-now {
  justify-content: center;
  background-color: #232428;
}
.c-glyph {
  font-size: 12.5vh;
  color: #66CCFF;
  margin-bottom: auto;
}
.c-title {
  font-size: 8.33vh;
  color: #ffffff;
  margin-top: 3.33vh;
}
.c-sub {
  font-size: 5.42vh;
  color: #888890;
  margin-top: 0.83vh;
}
.cn-label {
  font-size: 5.42vh;
  color: #888890;
}
.cn-title {
  font-size: 9.17vh;
  color: #ffffff;
  margin-top: 1.67vh;
}
.cn-sub {
  font-size: 5.83vh;
  color: #b9b9c0;
  margin-top: 1.67vh;
}
.cn-lyric {
  font-size: 6.67vh;
  color: #9FDFFF;
  margin-top: 3.33vh;
}

/* ---------- 列表 ---------- */
.list {
  flex: 1;
  padding-left: 0.83vh;
  padding-right: 3.33vh;
}
.srow {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 20.83vh;
  padding-left: 3.33vh;
  border-radius: 4.17vh;
}
.srow-on {
  background-color: #1a1b1f;
}
.sidx {
  width: 14.17vh;
  font-size: 5.42vh;
  color: #888890;
}
.sidx-on {
  color: #9FDFFF;
}
.sname {
  font-size: 7.92vh;
  color: #ffffff;
}
.sval {
  font-size: 5vh;
  color: #66CCFF;
}
.sname-on {
  color: #9FDFFF;
}
.sempty {
  height: 50vh;
  align-items: center;
  justify-content: center;
}
.sempty-t {
  font-size: 5.83vh;
  color: #888890;
}

/* ---------- 我的 ---------- */
.mine {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding-left: 0.83vh;
}
.minewrap {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.acct {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 19.17vh;
  padding-left: 3.75vh;
  padding-right: 3.33vh;
  background-color: #1a1b1f;
  border-radius: 5vh;
  flex: none;
}
.acct-info {
  display: flex;
  flex-direction: column;
  margin-left: 3.33vh;
}
.avatar {
  width: 12.5vh;
  height: 12.5vh;
  border-radius: 6.25vh;
  background-color: #2f6bff;
  align-items: center;
  justify-content: center;
}
.avatar-t {
  font-size: 6.25vh;
  color: #ffffff;
}
.acct-nick {
  font-size: 6.67vh;
  color: #ffffff;
}
.acct-vip {
  font-size: 4.58vh;
  color: #888890;
  margin-top: 0.42vh;
}
.acct-vip-on {
  color: #F5C451;
}
.abtn {
  height: 12.5vh;
  padding-left: 5vh;
  padding-right: 5vh;
  margin-left: 2.5vh;
  background-color: #242424;
  border-radius: 6.25vh;
  align-items: center;
  justify-content: center;
}
.abtn-main {
  background-color: #2f6bff;
}
.abtn-t {
  font-size: 5.42vh;
  color: #ffffff;
}
.mine-h {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 11.67vh;
  flex: none;
  margin-top: 1.25vh;
  padding-left: 2.5vh;
  padding-right: 0.83vh;
}
.mine-h-n {
  font-size: 4.58vh;
  color: #66CCFF;
  margin-left: 1.25vh;
}
.msrow {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 14.58vh;
  padding-left: 3.33vh;
  padding-right: 2.5vh;
  border-radius: 4.17vh;
}
.midx {
  width: 8.33vh;
  font-size: 4.58vh;
  color: #888890;
}
.mname {
  font-size: 6.25vh;
  color: #ffffff;
  flex: 1;
}
.mcount {
  font-size: 4.58vh;
  color: #888890;
}
.mchev {
  font-size: 6.25vh;
  color: #666670;
  margin-left: 1.67vh;
}
.mine-list {
  flex: 1;
}

/* ---------- 扫码 ---------- */
.qrwrap {
  display: flex;
  flex-direction: row;
  align-items: center;
  flex: 1;
  padding-left: 16.67vh;
}
.qrbig {
  width: 70.83vh;
  height: 70.83vh;
  background-color: #ffffff;
}
.qrhint {
  display: flex;
  flex-direction: column;
  margin-left: 10vh;
}
.qrhint-t {
  font-size: 8.33vh;
  color: #ffffff;
}
.qrhint-s {
  font-size: 5.42vh;
  color: #888890;
  margin-top: 1.67vh;
}
.qrhint-b {
  width: 33.33vh;
  height: 13.33vh;
  margin-top: 5vh;
  background-color: #242424;
  border-radius: 6.67vh;
  align-items: center;
  justify-content: center;
}
.qrhint-bt {
  font-size: 5.83vh;
  color: #b9b9c0;
}

/* ---------- 设置 ---------- */
.setpage {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding-left: 0.83vh;
  padding-right: 3.33vh;
}
.queuehead2 {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 9vh;
  flex: none;
}
.setmenu {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding-left: 0.83vh;
  padding-right: 3.33vh;
  padding-top: 0.83vh;
}
.setrow {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 18.75vh;
  margin-bottom: 2.08vh;
  padding-left: 5vh;
  padding-right: 5vh;
  background-color: #1a1b1f;
  border-radius: 5vh;
}
.setrow-ico {
  width: 7.5vh;
  height: 7.5vh;
  margin-right: 3.33vh;
}
.setrow-t {
  font-size: 6.25vh;
  color: #ffffff;
}
.setrow-arrow {
  font-size: 8.33vh;
  color: #888890;
}
.aboutpage {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding-left: 0.83vh;
  padding-right: 3.33vh;
  padding-bottom: 2.5vh;
}
.about-scroll {
  flex: 1;
  width: 100%;
}
.about-card {
  display: flex;
  flex-direction: column;
  margin-bottom: 2.5vh;
  padding: 3.33vh 4.17vh;
  background-color: #1a1b1f;
  border-radius: 5vh;
}
.about-h {
  font-size: 5.42vh;
  color: #66CCFF;
  margin-bottom: 1.25vh;
}
.about-lic {
  font-size: 5.42vh;
  color: #ffffff;
  margin-top: 1.25vh;
}
.about-txt {
  font-size: 4.58vh;
  color: #b9b9c0;
  margin-top: 0.83vh;
}
.about-brand {
  font-size: 8.33vh;
  color: #9FDFFF;
}
.about-dim {
  font-size: 4.58vh;
  color: #888890;
  margin-top: 0.83vh;
}
.rowact {
  height: 7.08vh;
  padding-left: 1.67vh;
  padding-right: 1.67vh;
  border-radius: 3.54vh;
  background-color: #242428;
  align-items: center;
  justify-content: center;
  margin-left: 1.25vh;
}
.rowact-t {
  font-size: 4.58vh;
  color: #66CCFF;
}
.rowdel-t {
  color: #ff6b6b;
}
.qrm {
  width: 8.33vh;
  height: 8.33vh;
  border-radius: 4.17vh;
  align-items: center;
  justify-content: center;
  background-color: #242428;
  margin-left: 1.25vh;
}
.qrm-t {
  font-size: 5vh;
  color: #888890;
}
.subpage {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding-left: 0.83vh;
  padding-right: 3.33vh;
  padding-bottom: 2.5vh;
}
.optgroup {
  display: flex;
  flex-direction: column;
  background-color: #1a1b1f;
  border-radius: 5vh;
  padding-left: 5vh;
  padding-right: 5vh;
}
.optrow {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 16.67vh;
  flex: none;
}
.opttext {
  display: flex;
  flex-direction: column;
}
.opttitle {
  font-size: 6.25vh;
  color: #ffffff;
}
.optsub {
  font-size: 4.17vh;
  color: #7c7d86;
  margin-top: 0.42vh;
}
.opthint {
  font-size: 4.17vh;
  color: #7c7d86;
  margin-top: 1.67vh;
  padding-left: 1.67vh;
}
.optbtn {
  height: 9.17vh;
  padding-left: 3.33vh;
  padding-right: 3.33vh;
  background-color: #242424;
  border-radius: 4.58vh;
  align-items: center;
  justify-content: center;
}
.optbtn-t {
  font-size: 5vh;
  color: #66CCFF;
}
.settings {
  display: flex;
  flex-direction: row;
  flex: 1;
  padding-left: 0.83vh;
  padding-right: 3.33vh;
  padding-bottom: 2.5vh;
}
.scol {
  display: flex;
  flex-direction: column;
  margin-right: 5vh;
  padding: 3.33vh 5.83vh;
  background-color: #1a1b1f;
  border-radius: 5vh;
}
.sh {
  font-size: 5.42vh;
  color: #888890;
  margin-bottom: 0.83vh;
}
.srow2 {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 15.83vh;
}
.sw {
  width: 20vh;
  height: 10.83vh;
  margin-left: 5vh;
  border-radius: 5.42vh;
  background-color: #2a2a34;
  align-items: center;
  justify-content: center;
}
.sw-on {
  background-color: #2f6bff;
}
.sw-t {
  font-size: 5vh;
  color: #ffffff;
}
.sline {
  font-size: 6.25vh;
  color: #ffffff;
  margin-top: 1.67vh;
}
.sline2 {
  font-size: 5vh;
  color: #888890;
  margin-top: 1.25vh;
}
.scol2 {
  display: flex;
  flex-direction: column;
}
.sdesc {
  font-size: 4.17vh;
  color: #6f7078;
  margin-top: 0.42vh;
}
.sh {
  color: #66CCFF;
}
.mine-h-t {
  font-size: 6.25vh;
  color: #ffffff;
}
.mine-new {
  height: 8.33vh;
  padding-left: 2.92vh;
  padding-right: 2.92vh;
  background-color: #2f6bff;
  border-radius: 4.17vh;
  align-items: center;
  justify-content: center;
}
.mine-new-t {
  font-size: 4.58vh;
  color: #ffffff;
}
.songpage {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.songbar {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 9.17vh;
  padding-left: 1.67vh;
  flex: none;
}
.songbar-btn {
  height: 7.5vh;
  padding-left: 2.5vh;
  padding-right: 2.5vh;
  background-color: #2f6bff;
  border-radius: 3.75vh;
  align-items: center;
  justify-content: center;
}
.songbar-t {
  font-size: 4.58vh;
  color: #ffffff;
}
.songbar-n {
  font-size: 4.58vh;
  color: #888890;
  margin-left: 2.5vh;
}

/* ---------- 播放页 ---------- */
.player {
  display: flex;
  flex-direction: row;
  height: 100vh;
  background-color: #0f0f11;
}
.p-left {
  display: flex;
  flex-direction: column;
  padding-left: 5.83vh;
  padding-right: 4.17vh;
  padding-top: 4.17vh;
}
.p-top {
  display: flex;
  flex-direction: row;
  align-items: center;
}
.p-close {
  width: 25.83vh;
  height: 12.5vh;
  background-color: #242424;
  border-radius: 6.25vh;
  align-items: center;
  justify-content: center;
}
.p-close-t {
  font-size: 5.42vh;
  color: #b9b9c0;
}
.p-time {
  font-size: 5.83vh;
  color: #888890;
  margin-left: 5vh;
}
.p-title {
  font-size: 10.83vh;
  color: #ffffff;
  margin-top: 5vh;
}
.p-sub {
  font-size: 5.83vh;
  color: #888890;
  margin-top: 1.67vh;
}
.p-ctl {
  display: flex;
  flex-direction: row;
  margin-top: 5.83vh;
}
.pbtn {
  width: 30vh;
  height: 16.67vh;
  margin-right: 2.5vh;
  background-color: #242424;
  border-radius: 3.33vh;
  align-items: center;
  justify-content: center;
}
.pbtn-main {
  background-color: #2f6bff;
  width: 38.33vh;
}
.p-chip {
  height: 12.5vh;
  padding-left: 3.33vh;
  padding-right: 3.33vh;
  background-color: #242424;
  border-radius: 6.25vh;
  align-items: center;
  justify-content: center;
}
.p-chip-t {
  font-size: 5.42vh;
  color: #66CCFF;
}
.pbar {
  display: flex;
  flex-direction: row;
  width: 100%;
  height: 1.67vh;
  margin-top: 3.33vh;
  background-color: #2e3138;
  border-radius: 0.83vh;
}
.pbar-fill {
  height: 1.67vh;
  background-color: #66CCFF;
  border-radius: 0.83vh;
}
.pbtn-t {
  font-size: 6.67vh;
  color: #ffffff;
}
.pbtn-ico {
  width: 8.33vh;
  height: 8.33vh;
}
.p-chip-m {
  margin-left: 1.67vh;
}
.queue {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}
.queue-head {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 9vh;
  flex: none;
}
.queue-title {
  font-size: 6.25vh;
  color: #9FDFFF;
}
.queue-list {
  flex: 1;
  width: 100%;
}
.qrow {
  display: flex;
  flex-direction: row;
  align-items: center;
  height: 12.5vh;
  padding-left: 1.67vh;
  border-radius: 1.67vh;
}
.qrow-on {
  background-color: #2e3138;
}
.qidx {
  width: 5.83vh;
  font-size: 4.58vh;
  color: #888890;
}
.qname {
  flex: 1;
  font-size: 6.67vh;
  color: #ffffff;
}
.lyric-wrap {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
}
.lyric-body {
  display: flex;
  flex-direction: column;
  width: 100%;
  align-items: center;
  justify-content: center;
}
.lyrow {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  justify-content: center;
  padding-top: 1.25vh;
  padding-bottom: 1.25vh;
}
.lytrans {
  font-size: 3.75vh;
  color: #7c7d86;
  text-align: center;
  margin-top: 0.42vh;
}
.lytrans-on {
  color: #9FDFFF;
}
.lytext {
  font-size: 5.42vh;
  color: #888890;
  text-align: center;
}
.lytext-on {
  font-size: 10vh;
  color: #9FDFFF;
  text-align: center;
}
.lyr-back {
  height: 6.67vh;
  padding-left: 2.08vh;
  padding-right: 2.08vh;
  border-radius: 3.33vh;
  background-color: #242428;
  align-items: center;
  justify-content: center;
  margin-bottom: 1.25vh;
}
.lyr-back-t {
  font-size: 4.17vh;
  color: #9FDFFF;
}
.p-right {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  height: 100vh;
  background-color: #272727;
  border-top-left-radius: 6.67vh;
  padding-left: 8.33vh;
  padding-right: 8.33vh;
}
.p-lyric {
  font-size: 10.83vh;
  color: #9FDFFF;
  text-align: center;
}
</style>
