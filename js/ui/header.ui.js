import { state } from '../state/store.js';
import { escapeHtml, getMember, getTodayISO } from '../utils/helpers.js';
import { getFilteredShows } from '../services/show.service.js';

const DEFAULT_STUDIO_LOGO = './assets/logo.png';
const FALLBACK_LOGO_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f172a'/%3E%3Ctext x='32' y='40' text-anchor='middle' font-family='Arial,sans-serif' font-weight='900' font-size='22' fill='%23fbbf24'%3EA%C3%97S%3C/text%3E%3C/svg%3E";

const H_SVG = {
  shield: `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>`,
  note: `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  bell: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  list: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="18" x="5" y="3" rx="2"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/></svg>`
};

function getHeaderLogoSrc() {
  const custom =
    state.customLogoDataUrl ||
    state.customLogoUrl ||
    state.studioLogoUrl ||
    (() => {
      try {
        return localStorage.getItem('as_custom_logo_2026') || '';
      } catch {
        return '';
      }
    })();

  if (
    custom &&
    (custom.startsWith('data:image/') ||
      custom.startsWith('http://') ||
      custom.startsWith('https://') ||
      custom.startsWith('./') ||
      custom.startsWith('/'))
  ) {
    return custom;
  }
  return DEFAULT_STUDIO_LOGO;
}

if (typeof window !== 'undefined' && !window.__asMonthScrollSyncBound) {
  window.__asMonthScrollSyncBound = true;
  window.asScrollActiveMonthIntoView = function () {
    requestAnimationFrame(() => {
      document.querySelectorAll('.as-month-scroller-sync').forEach(scroller => {
        const activeBtn = scroller.querySelector('[data-month-active="1"]');
        if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
          activeBtn.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
        }
      });
    });
  };
}

export function renderUnifiedDateBarHtml(mode = 'shows', options = {}) {
  if (mode === 'free_finder') return '';

  const activeMonth = mode === 'ctp' ? state.ctpMonth : mode === 'owner' ? state.ownerMonth : state.selectedMonth;
  const isAllActive = mode === 'shows' ? state.filterAllMonthsInList : mode === 'owner' ? state.ownerAllMonths : false;
  const showAllBtn = (mode === 'shows' || mode === 'owner');
  const allLabel = mode === 'owner' ? 'Cả năm' : 'Tất cả';
  const allClick = mode === 'owner' ? 'ownerActions.toggleAllMonths()' : 'appActions.toggleAllMonths()';
  const monthClickFn = mode === 'ctp' ? 'ctpActions.setMonth' : mode === 'owner' ? 'ownerActions.setMonth' : 'appActions.setMonth';
  const isExpanded = !!state.zenFullscreen;
  const showZenBtn = options.hideZen ? false : (mode === 'shows');

  if (typeof window !== 'undefined' && window.asScrollActiveMonthIntoView) {
    window.asScrollActiveMonthIntoView();
  }

  return `
    <div style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif; -webkit-overflow-scrolling: touch;" class="bg-white border border-[#eaedf1] rounded-[5px] px-1.5 py-1 flex items-center gap-1.5 min-w-0 tabular-nums text-[11px]">
      <div class="inline-flex items-center gap-0.5 p-0.5 rounded-[5px] bg-[#f1f5f9] border border-[#dce2ea] shrink-0">
        ${(state.visibleYears || [2026, 2027]).map(y => {
          const active = Number(state.selectedYear) === Number(y);
          return `<button type="button" onclick="appActions.setYear(${y})" style="border-radius: 4px !important;" class="h-5 px-1.5 text-[10px] font-bold leading-none transition cursor-pointer ${active ? 'bg-[#22252f] text-white' : 'bg-transparent text-slate-500 hover:text-[#22252f] hover:bg-white'}">${y}</button>`;
        }).join('')}
      </div>

      <span class="h-3.5 w-[1px] bg-[#dce2ea] shrink-0"></span>

      <div style="-webkit-overflow-scrolling: touch; touch-action: pan-x;" class="as-month-scroller-sync flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar">
        ${showAllBtn ? `<button type="button" onclick="${allClick}" ${isAllActive ? 'data-month-active="1"' : ''} style="border-radius: 5px !important;" class="h-6 px-2 text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${isAllActive ? 'bg-[#38cab3] text-white font-bold' : 'text-[#22252f] hover:bg-[#f1f4f9]'}">${allLabel}</button>` : ''}
        ${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => {
          const active = !isAllActive && Number(activeMonth) === m;
          return `<button type="button" onclick="${monthClickFn}(${m})" ${active ? 'data-month-active="1"' : ''} style="border-radius: 5px !important;" class="h-6 px-2 text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${active ? 'bg-[#38cab3] text-white font-bold' : 'text-[#22252f] hover:bg-[#f1f4f9]'}">T${m}</button>`;
        }).join('')}
      </div>

      ${showZenBtn ? `
        <span class="h-4 w-[1px] bg-[#dce2ea] shrink-0"></span>
        <button type="button" onclick="appActions.toggleZenFullscreen()" title="${isExpanded ? 'Thu gọn về bình thường' : 'Mở rộng bảng'}" style="border-radius: 5px !important;" class="shrink-0 h-6 px-2 text-[10px] font-semibold flex items-center justify-center transition cursor-pointer ${isExpanded ? 'bg-[#38cab3] text-white font-bold' : 'bg-[#f1f4f9] hover:bg-slate-200 text-[#22252f] border border-[#dce2ea]'}">
          <span>${isExpanded ? 'Thu gọn' : 'Mở rộng'}</span>
        </button>
      ` : ''}
    </div>
  `;
}

function getLiveNoticeKey(badge, sentence) {
  return `${badge}::${sentence.replace(/<[^>]+>/g, '').trim()}`;
}

function isLiveNoticeDismissed(key) {
  if (!key) return false;
  try {
    return localStorage.getItem('as_live_marquee_dismissed_2026') === key;
  } catch {
    return false;
  }
}

function renderLiveMarqueeHtml() {
  const uid = state.currentUserId;
  const todayIso = getTodayISO();
  const tmr = new Date();
  tmr.setDate(tmr.getDate() + 1);
  const tmrIso = `${tmr.getFullYear()}-${String(tmr.getMonth() + 1).padStart(2, '0')}-${String(tmr.getDate()).padStart(2, '0')}`;

  const myActive = (state.shows || []).filter(s => s && !s.isCancelled && !s.isHold && (s.memberIds || []).includes(uid));
  const todayShows = myActive.filter(s => s.startDate <= todayIso && s.endDate >= todayIso);
  const tmrShows = myActive.filter(s => s.startDate <= tmrIso && s.endDate >= tmrIso);

  let badge = 'TRỐNG LỊCH';
  let wrapCls = 'bg-[#f0fdfa] border-[#99f6e4]';
  let pillCls = 'bg-[#0f766e]';
  let pillStyle = 'color: #ffffff !important;';
  let barCls = 'bg-[#38cab3]';
  let sentence = '';

  if (todayShows.length > 0) {
    badge = 'HÔM NAY';
    wrapCls = 'bg-[#fff5f6] border-[#fecdd3]';
    pillCls = 'bg-[#e11d48]';
    pillStyle = 'color: #ffffff !important;';
    barCls = 'bg-[#e11d48]';
    sentence = `Bạn có <b style="color:#181a20 !important;">${todayShows.length} show</b> tại <b style="color:#181a20 !important;">${escapeHtml(todayShows[0].location)}</b> — Kiểm tra pin, thẻ nhớ &amp; thiết bị sẵn sàng.`;
  } else if (tmrShows.length > 0) {
    badge = 'NGÀY MAI';
    wrapCls = 'bg-[#fffbeb] border-[#fde68a]';
    pillCls = 'bg-[#f59e0b]';
    pillStyle = 'color: #181a20 !important;';
    barCls = 'bg-[#f59e0b]';
    sentence = `Ngày mai bạn có <b style="color:#181a20 !important;">${tmrShows.length} show</b> tại <b style="color:#181a20 !important;">${escapeHtml(tmrShows[0].location)}</b> — Chuẩn bị thiết bị sẵn sàng.`;
  } else {
    sentence = `Hôm nay &amp; Ngày mai không có show — Tranh thủ trả deadline hoặc nghỉ ngơi, rủ anh em cà phê lụm job thêm.`;
  }

  const noticeKey = getLiveNoticeKey(badge, sentence);
  if (isLiveNoticeDismissed(noticeKey)) return '';

  return `
    <style>
      @keyframes asTickerScroll {
        0% { transform: translate3d(0, 0, 0); }
        100% { transform: translate3d(-50%, 0, 0); }
      }
      @keyframes asTickerAutoHideBar {
        0% { width: 100%; }
        100% { width: 0%; }
      }
      .as-ticker-track {
        display: inline-flex;
        white-space: nowrap;
        will-change: transform;
        animation: asTickerScroll 16s linear infinite;
      }
      .as-ticker-wrap:hover .as-ticker-track {
        animation-play-state: paused;
      }
      .as-ticker-progress-15s {
        animation: asTickerAutoHideBar 15s linear forwards;
      }
      .as-live-marquee-box {
        max-height: 56px;
        opacity: 1;
        transform: translate3d(0, 0, 0);
        transition:
          max-height 0.36s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.28s ease-out,
          transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          padding-top 0.36s cubic-bezier(0.22, 1, 0.36, 1),
          padding-bottom 0.36s cubic-bezier(0.22, 1, 0.36, 1),
          margin-top 0.36s cubic-bezier(0.22, 1, 0.36, 1),
          border-width 0.28s ease-out;
      }
      .as-live-marquee-box.as-live-marquee-leaving {
        max-height: 0 !important;
        opacity: 0 !important;
        transform: translate3d(0, -4px, 0) !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        margin-top: 0 !important;
        border-width: 0 !important;
        pointer-events: none !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .as-ticker-track,
        .as-ticker-progress-15s {
          animation: none !important;
        }
        .as-live-marquee-box {
          transition: none !important;
        }
      }
    </style>
    <div
      data-live-marquee="true"
      data-marquee-key="${escapeHtml(noticeKey)}"
      class="as-live-marquee-box relative overflow-hidden rounded-[6px] ${wrapCls} border flex items-center gap-2 px-1.5 py-1"
    >
      <span
        style="${pillStyle}"
        class="px-1.5 py-0.5 rounded-[4px] ${pillCls} text-[9px] font-black uppercase tracking-wider shrink-0 inline-flex items-center gap-1"
      >
        <span class="w-1.5 h-1.5 rounded-full bg-current opacity-90"></span>
        <span>${badge}</span>
      </span>
      <div style="color: #334155 !important;" class="as-ticker-wrap flex-1 min-w-0 overflow-hidden text-[11px] font-medium">
        <div class="as-ticker-track">
          <span class="pr-10">${sentence}</span>
          <span class="pr-10" aria-hidden="true">${sentence}</span>
        </div>
      </div>
      <button
        type="button"
        onclick="appActions.dismissLiveMarquee()"
        title="Ẩn dòng thông báo"
        aria-label="Ẩn dòng thông báo"
        style="color: #64748b !important;"
        class="w-5 h-5 rounded-[4px] bg-white/80 hover:bg-white border border-slate-200/80 text-[10px] font-bold inline-flex items-center justify-center shrink-0 cursor-pointer transition"
      >✕</button>
      <span class="as-ticker-progress-15s pointer-events-none absolute left-0 bottom-0 h-[1.5px] ${barCls} opacity-85"></span>
    </div>
  `;
}

export function renderHeaderHtml(totalAlerts = 0) {
  const curMem = getMember(state.currentUserId);
  const prof = state.memberProfiles?.[state.currentUserId] || {};
  let savedAvatars = {};
  try {
    savedAvatars = JSON.parse(localStorage.getItem('as_member_avatars_2026') || '{}') || {};
  } catch {
    savedAvatars = {};
  }
  const avatarSrc = prof.avatarUrl || prof.avatar || savedAvatars[state.currentUserId] || '';
  const logoSrc = getHeaderLogoSrc();
  const isExpanded = !!state.zenFullscreen;
  const isShowsTab = state.activeTab === 'shows';
  const filteredShowsCount = isShowsTab ? getFilteredShows().length : 0;

  const uid = state.currentUserId;
  const activeHolds = (state.shows || []).filter(s =>
    s && s.isHold && !s.isCancelled &&
    (s.ownerId === uid || (s.memberIds || []).includes(uid))
  );
  const alertCount = totalAlerts > 0 ? totalAlerts : activeHolds.length;

  return `
    <header style="position: sticky; top: 0; padding-top: max(12px, env(safe-area-inset-top)); font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;" class="bg-slate-900 text-white px-2 sm:px-2.5 pb-1.5 shrink-0 border-b border-slate-800 z-30 space-y-1.5 tabular-nums">
      <div class="as-header-top-row flex items-center justify-between gap-1.5">
        <div class="flex items-center gap-1.5 min-w-0 shrink-0">
          <div onclick="appActions.tapLogoSecret()" style="border-radius: 5px !important;" class="w-7 h-7 sm:w-8 sm:h-8 bg-black overflow-hidden flex items-center justify-center shrink-0 border border-slate-700 cursor-pointer active:scale-95">
            <img data-brand-logo="true" src="${escapeHtml(logoSrc)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Action x Say" class="w-full h-full object-cover" />
          </div>
          <div id="as-two-line-brand-title">
            <span class="as-title-top">LỊCH SHOW</span>
            <span class="as-title-bottom-row">
              <span class="as-title-year">${state.selectedYear}</span>
              <span id="as-compact-sync-pill" class="${state.cloudSynced ? 'is-cloud' : 'is-local'}">
                <span class="as-sync-dot"></span>
                <span>${state.cloudSynced ? 'Cloud' : 'Local'}</span>
              </span>
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          ${state.isAdminMode ? `
            <button type="button" onclick="appActions.enterBackendPortal()" style="border-radius: 5px !important;" class="h-6 px-2 bg-[#38cab3] hover:bg-[#2eb8a2] text-white text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition">
              ${H_SVG.shield}<span>ADMIN</span>
            </button>
          ` : ''}

          <button
            type="button"
            onclick="appActions.openQuickExpenseModal()"
            title="Note phát sinh"
            style="border-radius: 5px !important;"
            class="as-header-note-btn h-6 px-2 bg-[#f7b731] hover:bg-[#e5a620] active:scale-95 text-[#22252f] text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
          >
            ${H_SVG.note}
            <span>Note<span class="hidden sm:inline">&nbsp;phát sinh</span></span>
          </button>

          <button type="button" id="as-header-bell-btn" onclick="holdBellActions.openBellDrawer()" style="border-radius: 5px !important;" class="relative h-6 w-6 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 inline-flex items-center justify-center shrink-0 transition cursor-pointer ${alertCount > 0 ? 'has-alert' : ''}" title="Thông báo">
            ${H_SVG.bell}
            ${alertCount > 0 ? `<span id="as-header-bell-badge" style="color: #ffffff !important; background-color: #e11d48 !important;" class="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center leading-none">${alertCount}</span>` : ''}
          </button>

          <button type="button" onclick="appActions.openCrewPassModal()" title="Thẻ VIP & Hồ sơ" style="border-radius: 5px !important;" class="h-6 flex items-center bg-slate-800 hover:bg-slate-700 border border-slate-700 p-0.5 shrink-0 cursor-pointer">
            ${avatarSrc
              ? `<img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(curMem.name)}" style="border-radius: 4px !important;" class="w-5 h-5 object-cover shrink-0" />`
              : `<span style="background-color:${curMem.bg};color:${curMem.text};border-radius:4px !important;" class="w-5 h-5 text-[9.5px] font-bold uppercase flex items-center justify-center shrink-0">${escapeHtml((curMem.shortLabel || curMem.name || 'AS').slice(0, 2))}</span>`
            }
          </button>
        </div>
      </div>

      ${!isExpanded ? renderLiveMarqueeHtml() : ''}

      ${!isExpanded && state.cloudSynced && state.readonlyMaintenanceMode === true && state.isAdminMode ? `
        <div class="bg-[#fffbeb] border border-[#f7b731]/60 text-[#b45309] rounded-[5px] px-2.5 py-1 text-[10.5px] font-semibold flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            ${H_SVG.shield}<span class="truncate">Đang bật chế độ Bảo trì — thành viên đang thấy màn hình tạm khóa</span>
          </div>
          <button type="button" onclick="adminProActions.toggleMaintenanceMode()" class="px-2 py-0.5 rounded-[4px] bg-[#181a20] hover:bg-slate-800 text-white text-[10px] font-bold shrink-0 cursor-pointer transition">Tắt bảo trì</button>
        </div>
      ` : ''}

      ${!isExpanded && state.studioBroadcast?.enabled && state.studioBroadcast?.text ? `
        <div data-studio-broadcast="true" class="bg-[#fff5f5] border border-[#f34343]/30 text-[#dc2626] rounded-[5px] px-3 py-1 text-[11px] font-bold flex items-center gap-2">
          <span style="color: #ffffff !important; background-color: #f34343 !important;" class="text-white text-[9.5px] font-bold px-2 py-0.5 rounded-[4px] shrink-0">THÔNG BÁO</span>
          <span class="flex-1 text-rose-700 font-semibold truncate">${escapeHtml(state.studioBroadcast.text)}</span>
          <button
            type="button"
            onclick="if(window.appActions?.dismissBroadcast){window.appActions.dismissBroadcast();}else{document.querySelectorAll('[data-studio-broadcast]').forEach(el=>el.style.display='none');}"
            title="Đóng thông báo"
            aria-label="Đóng thông báo"
            class="w-5 h-5 rounded-[4px] bg-rose-200/80 hover:bg-rose-300 text-rose-800 text-[10px] font-bold flex items-center justify-center shrink-0 cursor-pointer transition"
          >✕</button>
        </div>
      ` : ''}

      ${isShowsTab ? `
        <div class="as-header-datebar-tray">
          ${renderUnifiedDateBarHtml('shows')}
          ${!isExpanded ? `
            <div class="as-datebar-show-actions hidden items-center gap-1.5 shrink-0">
              <button type="button" onclick="appActions.openZaloTomorrowModal()" style="border-radius: 5px !important;" class="h-6 px-2.5 text-[10px] font-semibold bg-[#38cab3] text-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap">${H_SVG.list}<span>Điểm danh Mai</span></button>
              <button type="button" onclick="appActions.toggleAllMonths()" style="border-radius: 5px !important;" class="h-6 px-2.5 text-[10px] font-semibold border shrink-0 whitespace-nowrap ${state.filterAllMonthsInList ? 'bg-[#22252f] text-white border-[#22252f]' : 'bg-white text-slate-700 border-[#eaedf1]'}">
                ${state.filterAllMonthsInList ? `Tất cả (${(state.shows || []).length})` : `T${state.selectedMonth} (${filteredShowsCount})`}
              </button>
            </div>
          ` : ''}
        </div>
      ` : ''}
    </header>
  `;
}

if (typeof window !== 'undefined' && !window.bottomNavActions) {
  window.bottomNavActions = {
    toggleMore() {
      const sheet = document.getElementById('as-bottom-more-sheet');
      const backdrop = document.getElementById('as-bottom-more-backdrop');
      if (!sheet || !backdrop) return;
      const isHidden = sheet.classList.contains('hidden');
      sheet.classList.toggle('hidden', !isHidden);
      backdrop.classList.toggle('hidden', !isHidden);
    },
    closeMore() {
      const sheet = document.getElementById('as-bottom-more-sheet');
      const backdrop = document.getElementById('as-bottom-more-backdrop');
      if (sheet) sheet.classList.add('hidden');
      if (backdrop) backdrop.classList.add('hidden');
    }
  };
}

/**
 * Thanh điều hướng đáy 7 mục đối xứng 3–1–3:
 * Trang chủ | Lịch | Bảng CT | NỔ SHOW | CTP | Công nợ | Thêm (mở sub-menu)
 */
export function renderBottomNavHtml() {
  const isMatrixOrCrew = state.activeTab === 'matrix' || state.activeTab === 'free_finder';

  const leftItems = [
    { id: 'home', active: state.activeTab === 'home', icon: 'fa-house', label: 'Trang chủ' },
    { id: 'shows', active: state.activeTab === 'shows', icon: 'fa-table-list', label: 'Lịch' },
    { id: 'matrix', active: isMatrixOrCrew, icon: 'fa-calendar-days', label: 'Bảng CT' }
  ];

  const rightItems = [
    { id: 'ctp', active: state.activeTab === 'ctp', icon: 'fa-file-invoice-dollar', label: 'CTP' },
    { id: 'owner_stats', active: state.activeTab === 'owner_stats', icon: 'fa-wallet', label: 'Công nợ' }
  ];

  // Danh sách sub-menu trong nút "Thêm" — sau này chỉ cần thêm object mới vào mảng này
  const moreItems = [
    {
      icon: 'fa-calendar-xmark',
      iconCls: 'bg-rose-50 text-rose-600 border-rose-200/80',
      label: 'Báo lịch bận',
      desc: 'Đánh dấu ngày bận cá nhân',
      onClick: 'bottomNavActions.closeMore(); busyActions.openModal();'
    },
    {
      icon: 'fa-share-nodes',
      iconCls: 'bg-teal-50 text-[#0f766e] border-[#99f6e4]',
      label: 'Bàn giao show',
      desc: 'Copy brief & SĐT gửi Zalo',
      onClick: 'bottomNavActions.closeMore(); handoverActions.openModal();'
    },
    {
      icon: 'fa-pen-to-square',
      iconCls: 'bg-amber-50 text-amber-600 border-amber-200/80',
      label: 'Note nhanh chi phí',
      desc: 'Ghi phát sinh show đang chạy',
      onClick: 'bottomNavActions.closeMore(); appActions.openQuickExpenseModal();'
    }
  ];

  const renderTabBtn = (item) => `
    <button
      type="button"
      onclick="bottomNavActions.closeMore(); appActions.setTab('${item.id}')"
      class="relative flex flex-col items-center justify-center py-1 px-0.5 rounded-[5px] whitespace-nowrap transition-colors cursor-pointer min-w-0 ${
        item.active
          ? 'text-[#0f766e] bg-[#f0fdfa]/80 font-bold'
          : 'text-slate-500 hover:text-[#181a20] hover:bg-slate-50 font-medium'
      }"
    >
      ${item.active ? `<span class="absolute top-0 left-1/2 -translate-x-1/2 w-5 h-[2px] rounded-full bg-[#38cab3]"></span>` : ''}
      <i class="fa-solid ${item.icon} text-[13px] sm:text-[14px] transition-colors ${item.active ? 'text-[#0f766e]' : 'text-slate-400'}"></i>
      <span class="text-[8.5px] sm:text-[10px] tracking-tight leading-none mt-1 truncate max-w-full">${item.label}</span>
    </button>
  `;

  return `
    <div
      id="as-bottom-more-backdrop"
      onclick="bottomNavActions.closeMore()"
      class="hidden fixed inset-0 z-30 bg-slate-950/25 backdrop-blur-[1px]"
    ></div>

    <div
      id="as-bottom-more-sheet"
      style="bottom: calc(64px + env(safe-area-inset-bottom)); font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;"
      class="hidden fixed right-2.5 sm:right-auto sm:left-1/2 sm:translate-x-[115px] z-40 w-[238px] bg-white rounded-[8px] border border-[#dce2ea] shadow-[0_18px_40px_-12px_rgba(15,23,42,0.28)] overflow-hidden"
    >
      <div class="px-3 py-2 bg-[#f4f6f9] border-b border-[#e5e9f0] flex items-center justify-between">
        <span class="text-[10.5px] font-bold uppercase tracking-wide text-slate-600">Tiện ích thêm</span>
        <button type="button" onclick="bottomNavActions.closeMore()" class="w-5 h-5 rounded-[4px] hover:bg-slate-200/70 text-slate-500 text-[10px] font-bold inline-flex items-center justify-center cursor-pointer">✕</button>
      </div>
      <div class="p-1.5 space-y-1">
        ${moreItems.map(mi => `
          <button
            type="button"
            onclick="${mi.onClick}"
            class="w-full p-2 rounded-[6px] hover:bg-[#f8f9fa] active:scale-[0.99] flex items-center gap-2.5 text-left cursor-pointer transition"
          >
            <span class="w-8 h-8 rounded-[6px] border ${mi.iconCls} inline-flex items-center justify-center shrink-0">
              <i class="fa-solid ${mi.icon} text-[13px]"></i>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-[11.5px] font-bold text-[#181a20] leading-tight truncate">${mi.label}</span>
              <span class="block text-[9.5px] text-slate-500 leading-tight mt-0.5 truncate">${mi.desc}</span>
            </span>
          </button>
        `).join('')}
      </div>
    </div>

    <nav
      style="padding-bottom: clamp(6px, env(safe-area-inset-bottom), 14px); font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;"
      class="bg-white border-t border-[#e5e9f0] px-1 sm:px-3 pt-1.5 shrink-0 z-30 relative"
    >
      <div class="max-w-2xl mx-auto w-full grid grid-cols-7 gap-0.5 sm:gap-1 items-center">
        ${leftItems.map(renderTabBtn).join('')}

        <button
          type="button"
          onclick="bottomNavActions.closeMore(); appActions.openAddModal();"
          aria-label="Nổ Show"
          title="Nổ Show"
          class="flex flex-col items-center justify-center py-1 px-0.5 cursor-pointer active:scale-95 transition min-w-0"
        >
          <span class="w-8 h-8 sm:w-9 sm:h-9 rounded-[8px] bg-[#0f766e] hover:bg-[#115e59] text-white shadow-[0_6px_14px_-4px_rgba(15,118,110,0.6)] inline-flex items-center justify-center border border-white/15">
            <i class="fa-solid fa-bolt text-[13px] text-[#f7b731]"></i>
          </span>
          <span class="text-[8px] sm:text-[9px] font-extrabold text-[#0f766e] leading-none mt-1 tracking-tight whitespace-nowrap">NỔ SHOW</span>
        </button>

        ${rightItems.map(renderTabBtn).join('')}

        <button
          type="button"
          onclick="bottomNavActions.toggleMore()"
          aria-label="Thêm tiện ích"
          title="Thêm"
          class="relative flex flex-col items-center justify-center py-1 px-0.5 rounded-[5px] whitespace-nowrap transition-colors cursor-pointer min-w-0 text-slate-500 hover:text-[#181a20] hover:bg-slate-50 font-medium"
        >
          <i class="fa-solid fa-bars text-[13px] sm:text-[14px] text-slate-400"></i>
          <span class="text-[8.5px] sm:text-[10px] tracking-tight leading-none mt-1 truncate max-w-full">Thêm</span>
        </button>
      </div>
    </nav>
  `;
}
