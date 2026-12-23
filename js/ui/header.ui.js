import { state } from '../state/store.js';
import { escapeHtml, getMember, getTodayISO } from '../utils/helpers.js';
import { getFilteredShows } from '../services/show.service.js';

const DEFAULT_STUDIO_LOGO = './assets/logo.png';
const FALLBACK_LOGO_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23141416'/%3E%3Ctext x='32' y='40' text-anchor='middle' font-family='Arial,sans-serif' font-weight='900' font-size='22' fill='%23fb923c'%3EA%C3%97S%3C/text%3E%3C/svg%3E";

const H_SVG = {
  shield: `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>`,
  bell: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  list: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="18" x="5" y="3" rx="2"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/></svg>`
};

function isDarkModeActive() {
  if (typeof document !== 'undefined' && document.documentElement?.getAttribute('data-theme') === 'dark') {
    return true;
  }
  try {
    return localStorage.getItem('as_theme_mode_2026') === 'dark';
  } catch {
    return false;
  }
}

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

/**
 * Quản lý chế độ Điện thoại Xoay Ngang (body.as-phone-landscape) & Auto-hide Header/Bottom Nav
 * Chỉ kích hoạt trên thiết bị cảm ứng (pointer: coarse) có kích thước điện thoại xoay ngang.
 * Tuyệt đối KHÔNG bao giờ bật trên Desktop hoặc Mobile dọc.
 */
if (typeof window !== 'undefined' && !window.__asLandscapeAutoHideV4) {
  window.__asLandscapeAutoHideV4 = true;

  const lastScrollMap = new WeakMap();
  let winLastY = 0;
  let rafId = 0;

  const isPhoneLandscape = () => {
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    const isCoarse = window.matchMedia
      ? window.matchMedia('(pointer: coarse)').matches
      : ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);
    return Boolean(isCoarse && w > h && w >= 568 && w <= 980 && h <= 500);
  };

  const setHidden = (hidden) => {
    if (!document.body) return;
    document.body.classList.toggle('as-nav-hidden-landscape', Boolean(hidden));
  };

  const syncPhoneLandscapeClass = () => {
    if (!document.body) return;
    const active = isPhoneLandscape();
    document.body.classList.toggle('as-phone-landscape', active);
    if (!active) {
      setHidden(false);
      winLastY = 0;
    }
  };

  const evaluateScroll = (targetEl) => {
    if (!isPhoneLandscape()) {
      syncPhoneLandscapeClass();
      return;
    }

    const isWindowTarget = !targetEl || targetEl === document || targetEl === window;
    if (!isWindowTarget) {
      // Bỏ qua các dải cuộn ngang (thanh tháng, dải lọc nhân sự...)
      if ((targetEl.scrollHeight || 0) <= (targetEl.clientHeight || 0) + 16) return;
      // Bỏ qua cuộn bên trong modal/popup
      if (targetEl.closest && targetEl.closest('.as-backdrop-anim, #as-bottom-more-sheet')) return;
    }

    const curY = isWindowTarget
      ? (window.scrollY || document.documentElement.scrollTop || 0)
      : (targetEl.scrollTop || 0);

    const prevY = isWindowTarget
      ? winLastY
      : (lastScrollMap.has(targetEl) ? lastScrollMap.get(targetEl) : curY);

    const delta = curY - prevY;

    if (curY <= 10) {
      setHidden(false);
    } else if (delta > 5) {
      setHidden(true);
    } else if (delta < -5) {
      setHidden(false);
    }

    if (isWindowTarget) {
      winLastY = curY;
    } else {
      lastScrollMap.set(targetEl, curY);
    }
  };

  window.asResetLandscapeChrome = () => {
    syncPhoneLandscapeClass();
    setHidden(false);
    if (document.body) document.body.classList.remove('as-ctp-nav-hidden');
  };

  window.asHandleLandscapeScroll = (el) => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      evaluateScroll(el);
      rafId = 0;
    });
  };

  // Gắn class ngay khi load trang
  if (document.body) {
    syncPhoneLandscapeClass();
  } else {
    document.addEventListener('DOMContentLoaded', syncPhoneLandscapeClass, { once: true });
  }

  // Bắt mọi sự kiện cuộn dọc trên toàn app (capture: true để bắt cả div overflow-y-auto)
  document.addEventListener('scroll', (e) => {
    window.asHandleLandscapeScroll(e.target);
  }, { capture: true, passive: true });

  // Cập nhật ngay khi xoay màn hình hoặc thay đổi kích thước cửa sổ
  window.addEventListener('resize', syncPhoneLandscapeClass, { passive: true });
  window.addEventListener('orientationchange', () => {
    setTimeout(syncPhoneLandscapeClass, 120);
  }, { passive: true });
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
    <div style="font-family: var(--app-font); -webkit-overflow-scrolling: touch; background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-primary);" class="as-datebar-fix border rounded-[8px] px-1.5 py-1 flex items-center gap-1.5 min-w-0 tabular-nums text-[11px]">
      <div style="background-color: var(--bg-subtle); border-color: var(--border-default);" class="inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border shrink-0">
        ${(state.visibleYears || [2026, 2027]).map(y => {
          const active = Number(state.selectedYear) === Number(y);
          return `<button type="button" onclick="appActions.setYear(${y})" style="border-radius: 5px !important;${active ? 'background-color: var(--hero-bg); color: #ffffff;' : 'color: var(--text-secondary);'}" class="h-5 px-1.5 text-[10px] font-bold leading-none transition cursor-pointer border-0 ${active ? '' : 'bg-transparent hover:opacity-80'}">${y}</button>`;
        }).join('')}
      </div>

      <span style="background-color: var(--border-default);" class="h-3.5 w-[1px] shrink-0"></span>

      <div style="-webkit-overflow-scrolling: touch; touch-action: pan-x;" class="as-month-scroller-sync flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar">
        ${showAllBtn ? `<button type="button" onclick="${allClick}" ${isAllActive ? 'data-month-active="1"' : ''} style="border-radius: 6px !important;${isAllActive ? 'background: var(--accent-grad); color: #ffffff;' : 'color: var(--text-primary);'}" class="h-6 px-2 text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer border-0 ${isAllActive ? 'font-bold' : 'bg-transparent hover:bg-black/5'}">${allLabel}</button>` : ''}
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => {
          const active = !isAllActive && Number(activeMonth) === m;
          return `<button type="button" onclick="${monthClickFn}(${m})" ${active ? 'data-month-active="1"' : ''} style="border-radius: 6px !important;${active ? 'background: var(--accent-grad); color: #ffffff;' : 'color: var(--text-primary);'}" class="h-6 px-2 text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer border-0 ${active ? 'font-bold' : 'bg-transparent hover:bg-black/5'}">T${m}</button>`;
        }).join('')}
      </div>

      ${showZenBtn ? `
        <span style="background-color: var(--border-default);" class="h-4 w-[1px] shrink-0"></span>
        <button type="button" onclick="appActions.toggleZenFullscreen()" title="${isExpanded ? 'Thu gọn về bình thường' : 'Mở rộng bảng'}" style="border-radius: 6px !important;${isExpanded ? 'background: var(--accent-grad); color: #ffffff;' : 'background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-primary);'}" class="shrink-0 h-6 px-2 text-[10px] font-semibold border flex items-center justify-center transition cursor-pointer">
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

  const myActive = (state.shows || []).filter(s => s && !s.isCancelled && !s.isHold && !s.isPersonalBusy && (s.memberIds || []).includes(uid));
  const todayShows = myActive.filter(s => s.startDate <= todayIso && s.endDate >= todayIso);
  const tmrShows = myActive.filter(s => s.startDate <= tmrIso && s.endDate >= tmrIso);

  let badge = 'TRỐNG LỊCH';
  let wrapStyle = 'background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-primary);';
  let pillStyle = 'background: var(--accent-grad); color: #ffffff;';
  let barStyle = 'background: var(--accent-grad);';
  let sentence = '';

  if (todayShows.length > 0) {
    badge = 'HÔM NAY';
    wrapStyle = 'background-color: var(--danger-soft); border-color: var(--danger-border); color: var(--text-primary);';
    pillStyle = 'background-color: var(--danger); color: #ffffff;';
    barStyle = 'background-color: var(--danger);';
    sentence = `Bạn có <b>${todayShows.length} show</b> tại <b>${escapeHtml(todayShows[0].location)}</b> — Kiểm tra pin, thẻ nhớ &amp; thiết bị sẵn sàng.`;
  } else if (tmrShows.length > 0) {
    badge = 'NGÀY MAI';
    wrapStyle = 'background-color: var(--warning-soft); border-color: var(--warning-border); color: var(--text-primary);';
    pillStyle = 'background-color: var(--warning); color: #ffffff;';
    barStyle = 'background-color: var(--warning);';
    sentence = `Ngày mai bạn có <b>${tmrShows.length} show</b> tại <b>${escapeHtml(tmrShows[0].location)}</b> — Chuẩn bị thiết bị sẵn sàng.`;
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
      .as-ticker-wrap:hover .as-ticker-track { animation-play-state: paused; }
      .as-ticker-progress-15s { animation: asTickerAutoHideBar 15s linear forwards; }
      .as-live-marquee-box {
        max-height: 56px;
        opacity: 1;
        transition: max-height 0.36s ease, opacity 0.28s ease;
      }
      .as-live-marquee-box.as-live-marquee-leaving {
        max-height: 0 !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
    </style>
    <div
      data-live-marquee="true"
      data-marquee-key="${escapeHtml(noticeKey)}"
      style="${wrapStyle}"
      class="as-live-marquee-box relative overflow-hidden rounded-[8px] border flex items-center gap-2 px-1.5 py-1"
    >
      <span style="${pillStyle}" class="px-1.5 py-0.5 rounded-[5px] text-[9px] font-bold uppercase tracking-wider shrink-0 inline-flex items-center gap-1">
        <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
        <span>${badge}</span>
      </span>
      <div style="color: var(--text-primary);" class="as-ticker-wrap flex-1 min-w-0 overflow-hidden text-[11px] font-medium">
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
        style="background-color: var(--bg-surface); color: var(--text-secondary);"
        class="w-5 h-5 rounded-[5px] border-0 text-[10px] font-bold inline-flex items-center justify-center shrink-0 cursor-pointer transition hover:opacity-80"
      >✕</button>
      <span style="${barStyle}" class="as-ticker-progress-15s pointer-events-none absolute left-0 bottom-0 h-[1.5px] opacity-85"></span>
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
  const isDark = isDarkModeActive();
  const activeHolds = (state.shows || []).filter(s =>
    s && s.isHold && !s.isPersonalBusy && !s.isCancelled &&
    (s.ownerId === uid || (s.memberIds || []).includes(uid))
  );
  const alertCount = totalAlerts > 0 ? totalAlerts : activeHolds.length;

  return `
    <header style="position: sticky; top: 0; padding-top: max(8px, env(safe-area-inset-top)); font-family: var(--app-font); background-color: var(--bg-header); border-color: var(--border-default); color: var(--text-primary);" class="as-sticky-header px-2 sm:px-3 pb-1.5 shrink-0 border-b z-30 space-y-1.5 tabular-nums">
      <div class="as-header-top-row flex items-center justify-between gap-1.5">
        <div class="flex items-center gap-2 min-w-0 shrink-0">
          <div onclick="appActions.tapLogoSecret()" style="border-radius: 11px !important; background-color: var(--hero-bg);" class="as-header-logo-box w-9 h-9 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer active:scale-95 text-white font-extrabold text-[11px]">
            <img data-brand-logo="true" src="${escapeHtml(logoSrc)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Action x Say" class="w-full h-full object-cover block" />
          </div>
          <div class="as-header-brand-stack min-w-0 leading-tight">
            <div class="as-header-brand-name text-[14px] font-extrabold tracking-tight truncate" style="color: var(--text-primary);">ACTION x SAY</div>
            <div class="as-header-brand-meta text-[10.5px] font-semibold flex items-center gap-1.5">
              <span style="color: var(--text-secondary);">${state.selectedYear}</span>
              <span class="inline-flex items-center gap-1" style="color: ${state.cloudSynced ? 'var(--ok)' : 'var(--warning)'};">
                <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${state.cloudSynced ? 'var(--ok)' : 'var(--warning)'};"></span>
                <span>${state.cloudSynced ? 'Cloud' : 'Local'}</span>
              </span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          ${state.isAdminMode ? `
            <button type="button" onclick="appActions.enterBackendPortal()" style="background: var(--accent-grad);" class="h-7 px-2.5 rounded-full text-white text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border-0 transition">
              ${H_SVG.shield}<span>ADMIN</span>
            </button>
          ` : ''}

          <button
            type="button"
            onclick="appActions.toggleThemeMode()"
            style="background-color: var(--bg-subtle); color: var(--text-primary); box-shadow: var(--shadow-card);"
            class="as-header-icon-btn w-8 h-8 rounded-full border-0 text-xs inline-flex items-center justify-center shrink-0 cursor-pointer transition"
            title="Đổi giao diện Sáng / Tối"
          >
            <i class="fa-regular ${isDark ? 'fa-sun text-amber-300' : 'fa-moon'}"></i>
          </button>

          <button type="button" id="as-header-bell-btn" onclick="holdBellActions.openBellDrawer()" style="background-color: var(--bg-subtle); color: var(--text-primary); box-shadow: var(--shadow-card);" class="as-header-icon-btn relative h-8 w-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 transition cursor-pointer ${alertCount > 0 ? 'has-alert' : ''}" title="Lịch giữ chỗ">
            ${H_SVG.bell}
            ${alertCount > 0 ? `<span id="as-header-bell-badge" style="color: #ffffff !important; background: var(--accent-grad);" class="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center leading-none">${alertCount}</span>` : ''}
          </button>

          <button type="button" onclick="appActions.openCrewPassModal()" title="Thẻ VIP & Hồ sơ" class="as-header-icon-btn w-8 h-8 rounded-full overflow-hidden shrink-0 cursor-pointer border-0 p-0 font-bold text-[10px] inline-flex items-center justify-center text-white" style="background-color: ${escapeHtml(curMem.bg || '#141416')};">
            ${avatarSrc
              ? `<img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(curMem.name)}" class="w-full h-full object-cover block" />`
              : `${escapeHtml((curMem.shortLabel || curMem.name || 'AS').slice(0, 2))}`
            }
          </button>
        </div>
      </div>

      ${!isExpanded ? renderLiveMarqueeHtml() : ''}

      ${!isExpanded && state.cloudSynced && state.readonlyMaintenanceMode === true && state.isAdminMode ? `
        <div style="background-color: var(--warning-soft); border-color: var(--warning-border); color: var(--warning);" class="border rounded-[6px] px-2.5 py-1 text-[10.5px] font-semibold flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            ${H_SVG.shield}<span class="truncate">Đang bật chế độ Bảo trì — thành viên đang thấy màn hình tạm khóa</span>
          </div>
          <button type="button" onclick="adminProActions.toggleMaintenanceMode()" class="px-2 py-0.5 rounded-[5px] bg-zinc-900 hover:bg-zinc-800 text-white text-[10px] font-bold shrink-0 cursor-pointer border-0 transition">Tắt bảo trì</button>
        </div>
      ` : ''}

      ${!isExpanded && state.studioBroadcast?.enabled && state.studioBroadcast?.text ? `
        <div data-studio-broadcast="true" style="background-color: var(--danger-soft); border-color: var(--danger-border); color: var(--danger);" class="border rounded-[6px] px-3 py-1 text-[11px] font-bold flex items-center gap-2">
          <span style="color: #ffffff !important; background-color: var(--danger) !important;" class="text-white text-[9.5px] font-bold px-2 py-0.5 rounded-[4px] shrink-0">THÔNG BÁO</span>
          <span class="flex-1 font-semibold truncate">${escapeHtml(state.studioBroadcast.text)}</span>
          <button
            type="button"
            onclick="if(window.appActions?.dismissBroadcast){window.appActions.dismissBroadcast();}else{document.querySelectorAll('[data-studio-broadcast]').forEach(el=>el.style.display='none');}"
            title="Đóng thông báo"
            aria-label="Đóng thông báo"
            style="background-color: var(--bg-surface); color: var(--danger);"
            class="w-5 h-5 rounded-[4px] border-0 text-[10px] font-bold flex items-center justify-center shrink-0 cursor-pointer transition"
          >✕</button>
        </div>
      ` : ''}

      ${isShowsTab ? `
        <div class="as-header-datebar-tray">
          ${renderUnifiedDateBarHtml('shows')}
          ${!isExpanded ? `
            <div class="as-datebar-show-actions hidden items-center gap-1.5 shrink-0">
              <button type="button" onclick="appActions.openZaloTomorrowModal()" style="border-radius: 6px !important; background: var(--accent-grad);" class="h-6 px-2.5 text-[10px] font-semibold text-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap border-0">${H_SVG.list}<span>Điểm danh Mai</span></button>
              <button type="button" onclick="appActions.toggleAllMonths()" style="border-radius: 6px !important;${state.filterAllMonthsInList ? 'background-color: var(--hero-bg); color: #ffffff;' : 'background-color: var(--bg-subtle); color: var(--text-primary);'}" class="h-6 px-2.5 text-[10px] font-semibold border-0 shrink-0 whitespace-nowrap">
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

export function renderBottomNavHtml() {
  const isMatrixOrCrew = state.activeTab === 'matrix' || state.activeTab === 'free_finder';
  const isDark = isDarkModeActive();

  const leftItems = [
    { id: 'home', active: state.activeTab === 'home', icon: 'fa-house', label: 'Home' },
    { id: 'shows', active: state.activeTab === 'shows', icon: 'fa-table-list', label: 'Lịch' },
    { id: 'matrix', active: isMatrixOrCrew, icon: 'fa-calendar-days', label: 'Bảng CT' }
  ];

  const rightItems = [
    { id: 'ctp', active: state.activeTab === 'ctp', icon: 'fa-file-invoice-dollar', label: 'CTP' },
    { id: 'owner_stats', active: state.activeTab === 'owner_stats', icon: 'fa-wallet', label: 'Công nợ' }
  ];

  const moreItems = [
    {
      icon: 'fa-calendar-xmark',
      label: 'Báo lịch bận',
      desc: 'Đánh dấu ngày bận cá nhân',
      onClick: 'bottomNavActions.closeMore(); busyActions.openModal();'
    },
    {
      icon: 'fa-share-nodes',
      label: 'Bàn giao show',
      desc: 'Giờ có mặt, Maps, Lead & Zalo',
      onClick: 'bottomNavActions.closeMore(); handoverActions.openModal();'
    },
    {
      icon: 'fa-pen-to-square',
      label: 'Note nhanh chi phí',
      desc: 'Ghi phát sinh show đang chạy',
      onClick: 'bottomNavActions.closeMore(); appActions.openQuickExpenseModal();'
    },
    {
      icon: isDark ? 'fa-sun' : 'fa-moon',
      label: isDark ? 'Giao diện Sáng' : 'Giao diện Tối',
      desc: isDark ? 'Chuyển sang Light Mode' : 'Chuyển sang Dark Mode',
      onClick: 'bottomNavActions.closeMore(); appActions.toggleThemeMode();'
    }
  ];

  const renderTabBtn = (item) => `
    <button
      type="button"
      onclick="bottomNavActions.closeMore(); window.asResetLandscapeChrome && window.asResetLandscapeChrome(); appActions.setTab('${item.id}')"
      style="background-color: ${item.active ? 'var(--accent-soft)' : 'transparent'}; color: ${item.active ? 'var(--accent)' : 'var(--text-muted)'};"
      class="as-bnav-tab-btn flex flex-col items-center justify-center py-1.5 px-1 gap-0.5 rounded-[12px] border-0 whitespace-nowrap transition cursor-pointer min-w-0 ${item.active ? 'font-extrabold' : 'font-semibold'}"
    >
      <i class="fa-solid ${item.icon} text-[14px]"></i>
      <span class="text-[8.5px] sm:text-[9.5px] tracking-tight leading-none truncate max-w-full">${item.label}</span>
    </button>
  `;

  return `
    <div
      id="as-bottom-more-backdrop"
      onclick="bottomNavActions.closeMore()"
      class="hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
    ></div>

    <div
      id="as-bottom-more-sheet"
      style="bottom: calc(74px + env(safe-area-inset-bottom, 0px)); right: max(12px, env(safe-area-inset-right, 0px)); font-family: var(--app-font); background-color: var(--bg-elevated); box-shadow: var(--shadow-dock);"
      class="hidden fixed sm:right-auto sm:left-1/2 sm:translate-x-[120px] z-50 w-[256px] rounded-[20px] overflow-hidden"
    >
      <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-4 py-2.5 border-b flex items-center justify-between">
        <span class="text-[10.5px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">Tiện ích thêm</span>
        <button type="button" onclick="bottomNavActions.closeMore()" style="background-color: var(--bg-surface); color: var(--text-secondary);" class="w-6 h-6 rounded-full border-0 text-[10px] font-bold inline-flex items-center justify-center cursor-pointer">✕</button>
      </div>
      <div class="p-2 space-y-1">
        ${moreItems.map(mi => `
          <button
            type="button"
            onclick="${mi.onClick}"
            style="background-color: transparent;"
            class="w-full p-2.5 rounded-[13px] border-0 hover:bg-black/5 active:scale-[0.99] flex items-center gap-2.5 text-left cursor-pointer transition"
          >
            <span style="background-color: var(--bg-subtle); color: var(--accent);" class="w-8 h-8 rounded-[10px] inline-flex items-center justify-center shrink-0">
              <i class="fa-solid ${mi.icon} text-[13px]"></i>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-[12px] font-bold leading-tight truncate" style="color: var(--text-primary);">${mi.label}</span>
              <span class="block text-[10px] leading-tight mt-0.5 truncate" style="color: var(--text-secondary);">${mi.desc}</span>
            </span>
          </button>
        `).join('')}
      </div>
    </div>

    <div
      style="font-family: var(--app-font);"
      class="as-bottom-nav-wrap shrink-0 z-40 pointer-events-none"
    >
      <nav class="pointer-events-auto grid grid-cols-7 gap-0.5 sm:gap-1 items-center">
        ${leftItems.map(renderTabBtn).join('')}

        <button
          type="button"
          onclick="bottomNavActions.closeMore(); appActions.openAddModal();"
          aria-label="Nổ Show"
          title="Nổ Show"
          class="as-bnav-bolt-btn flex flex-col items-center justify-center py-0.5 cursor-pointer border-0 bg-transparent active:scale-95 transition min-w-0"
        >
          <span
            style="background: var(--accent-grad); box-shadow: 0 6px 16px -6px rgba(234, 88, 12, 0.65);"
            class="as-bnav-bolt-pill w-11 h-9 sm:w-12 sm:h-9 rounded-[13px] text-white inline-flex items-center justify-center"
          >
            <i class="fa-solid fa-bolt text-[14px] text-white"></i>
          </span>
        </button>

        ${rightItems.map(renderTabBtn).join('')}

        <button
          type="button"
          onclick="bottomNavActions.toggleMore()"
          aria-label="Thêm tiện ích"
          title="Thêm"
          style="color: var(--text-muted);"
          class="as-bnav-tab-btn flex flex-col items-center justify-center py-1.5 px-1 gap-0.5 rounded-[12px] border-0 bg-transparent whitespace-nowrap transition cursor-pointer min-w-0 font-semibold"
        >
          <i class="fa-solid fa-bars text-[14px]"></i>
          <span class="text-[8.5px] sm:text-[9.5px] tracking-tight leading-none truncate max-w-full">Thêm</span>
        </button>
      </nav>
    </div>
  `;
}
