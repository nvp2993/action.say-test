import { state } from '../state/store.js';
import { ALL_YEARS, ADMIN_SWATCH_COLORS_30 } from '../config/constants.js';
import { escapeHtml, getMember, getSortedMembers, formatDayMonth, showToast } from '../utils/helpers.js';
import { isYearMonthLocked } from '../services/show.service.js';
import { pushAdminConfigToCloud } from '../services/admin.service.js';

const DEFAULT_STUDIO_LOGO = './assets/logo.png';
const FALLBACK_LOGO_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23141416'/%3E%3Ctext x='32' y='40' text-anchor='middle' font-family='Arial,sans-serif' font-weight='900' font-size='22' fill='%23fb923c'%3EA%C3%97S%3C/text%3E%3C/svg%3E";

const PAGE_SIZE_SHOWS = 100;
const DEFAULT_TIMELINE_PAGE_SIZE = 50;

const CREW_DISTINCT_PALETTE = [
  '#ea580c',
  '#2563eb',
  '#e11d48',
  '#d97706',
  '#7c3aed',
  '#059669',
  '#db2777',
  '#0284c7',
  '#4f46e5',
  '#65a30d',
  '#f97316',
  '#0891b2',
  '#9333ea'
];

// Danh sách giao diện dịp đặc biệt hiển thị ở thẻ ngày trống Trang chủ
const SEASONAL_THEME_OPTIONS = [
  { id: 'auto',      icon: '✨', label: 'Tự động',    desc: 'Theo tháng lễ trong năm', preview: 'linear-gradient(135deg, #f97316 0%, #dc2626 100%)' },
  { id: 'none',      icon: '◻️', label: 'Tắt / Gọn',  desc: 'Tối giản, không hiệu ứng', preview: 'linear-gradient(135deg, #27272a 0%, #141416 100%)' },
  { id: 'christmas', icon: '🎄', label: 'Noel',       desc: 'Tuyết rơi, cây thông, đèn', preview: 'linear-gradient(135deg, #065f46 0%, #991b1b 100%)' },
  { id: 'tet',       icon: '🧧', label: 'Tết',        desc: 'Hoa mai rơi, đèn lồng đỏ', preview: 'linear-gradient(135deg, #dc2626 0%, #f59e0b 100%)' },
  { id: 'midautumn', icon: '🏮', label: 'Trung Thu',  desc: 'Trăng rằm & đèn lồng',     preview: 'linear-gradient(135deg, #312e81 0%, #d97706 100%)' },
  { id: 'halloween', icon: '🎃', label: 'Halloween',  desc: 'Đêm bí ngô & dơi bay',     preview: 'linear-gradient(135deg, #4c1d95 0%, #ea580c 100%)' },
  { id: 'summer',    icon: '🌴', label: 'Mùa Hè',     desc: 'Nắng vàng, biển xanh',     preview: 'linear-gradient(135deg, #0284c7 0%, #f59e0b 100%)' }
];

const ICONS = {
  dashboard: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M10 3H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1zM9 9H5V5h4v4zm11-6h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1zm-1 6h-4V5h4v4zm-9 4H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1zm-1 6H5v-4h4v4zm8-6c-2.206 0-4 1.794-4 4s1.794 4 4 4 4-1.794 4-4-1.794-4-4-4zm0 6c-1.103 0-2-.897-2-2s.897-2 2-2 2 .897 2 2-.897 2-2 2z"/></svg>`,
  activity: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm0 18c-4.411 0-8-3.589-8-8s3.589-8 8-8 8 3.589 8 8-3.589 8-8 8z"/><path d="M13 7h-2v6h6v-2h-4z"/></svg>`,
  users: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M16.604 11.048a5.67 5.67 0 0 0 .751-3.44c-.179-1.784-1.175-3.361-2.803-4.44l-1.105 1.666c1.119.742 1.8 1.799 1.918 2.974a3.693 3.693 0 0 1-1.072 2.986l-1.192 1.192 1.618.475C18.951 13.701 19 17.957 19 18h2c0-1.789-.956-5.285-4.396-6.952z"/><path d="M9.5 12c2.206 0 4-1.794 4-4s-1.794-4-4-4-4 1.794-4 4 1.794 4 4 4zm0-6c1.103 0 2 .897 2 2s-.897 2-2 2-2-.897-2-2 .897-2 2-2zm1.5 7H8c-3.309 0-6 2.691-6 6v1h2v-1c0-2.206 1.794-4 4-4h3c2.206 0 4 1.794 4 4v1h2v-1c0-3.309-2.691-6-6-6z"/></svg>`,
  layers: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M22 7.999a1 1 0 0 0-.516-.874l-9.022-5a1.003 1.003 0 0 0-.968 0l-8.978 4.96a1 1 0 0 0-.003 1.748l9.022 5.04a.995.995 0 0 0 .973.001l8.978-5A1 1 0 0 0 22 7.999zm-9.977 3.855L5.06 7.965l6.917-3.822 6.964 3.859-6.918 3.852z"/><path d="M20.515 11.126 12 15.856l-8.515-4.73-.971 1.748 9 5a1 1 0 0 0 .971 0l9-5-.97-1.748z"/><path d="M20.515 15.126 12 19.856l-8.515-4.73-.971 1.748 9 5a1 1 0 0 0 .971 0l9-5-.97-1.748z"/></svg>`,
  shield: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20.995 6.9a.998.998 0 0 0-.548-.795l-8-4a1 1 0 0 0-.895 0l-8 4a1.002 1.002 0 0 0-.547.795c-.011.107-.961 10.767 8.589 15.014a.987.987 0 0 0 .812 0c9.55-4.247 8.6-14.906 8.589-15.014zM12 19.897C5.231 16.625 4.911 9.642 4.966 7.635L12 4.118l7.029 3.515c.037 1.989-.328 9.018-7.029 12.264z"/><path d="m11 12.586-2.293-2.293-1.414 1.414L11 15.414l5.707-5.707-1.414-1.414z"/></svg>`,
  bag: `<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M5 22h14c1.103 0 2-.897 2-2V9a1 1 0 0 0-1-1h-3V7c0-2.757-2.243-5-5-5S7 4.243 7 7v1H4a1 1 0 0 0-1 1v11c0 1.103.897 2 2 2zM9 7c0-1.654 1.346-3 3-3s3 1.346 3 3v1H9V7zm-4 3h2v2h2v-2h6v2h2v-2h2l.002 10H5V10z"/></svg>`,
  bolt: `<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M11 21h-1l1-7H7.5c-.88 0-.33-.75-.31-.78C8.48 10.94 10.42 7.54 13.01 3h1l-1 7h3.51c.4 0 .62.19.4.66C12.97 17.55 11 21 11 21z"/></svg>`,
  external: `<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="m13 3 3.293 3.293-7 7 1.414 1.414 7-7L21 11V3z"/><path d="M19 19H5V5h7l-2-2H5c-1.103 0-2 .897-2 2v14c0 1.103.897 2 2 2h14c1.103 0 2-.897 2-2v-5l-2-2v7z"/></svg>`,
  card: `<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.103 0-2 .897-2 2v12c0 1.103.897 2 2 2h16c1.103 0 2-.897 2-2V6c0-1.103-.897-2-2-2zM4 6h16v2H4V6zm0 12v-6h16.001l.001 6H4z"/><path d="M6 14h6v2H6z"/></svg>`,
  edit: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM5.92 19H5v-.92l9.06-9.06.92.92L5.92 19zM20.71 5.63l-2.34-2.34c-.2-.2-.45-.29-.71-.29s-.51.1-.7.29l-1.83 1.83 3.75 3.75 1.83-1.83c.39-.39.39-1.02 0-1.41z"/></svg>`,
  trash: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM8 9h8v10H8V9zm7.5-5l-1-1h-5l-1 1H5v2h14V4h-3.5z"/></svg>`,
  lock: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C9.243 2 7 4.243 7 7v3H6c-1.103 0-2 .897-2 2v8c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2v-8c0-1.103-.897-2-2-2h-1V7c0-2.757-2.243-5-5-5zm6 10 .002 8H6v-8h12zm-9-2V7c0-1.654 1.346-3 3-3s3 1.346 3 3v3H9z"/></svg>`,
  unlock: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M17 8V7c0-2.757-2.243-5-5-5S7 4.243 7 7v3H6c-1.103 0-2 .897-2 2v8c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2v-8c0-1.103-.897-2-2-2H9V7c0-1.654 1.346-3 3-3s3 1.346 3 3v1h2zm1 4 .002 8H6v-8h12z"/></svg>`,
  download: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="m12 16 4-5h-3V4h-2v7H8z"/><path d="M20 18H4v-7H2v7c0 1.103.897 2 2 2h16c1.103 0 2-.897 2-2v-7h-2v7z"/></svg>`,
  upload: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M11 15h2V9h3l-4-5-4 5h3z"/><path d="M20 18H4v-7H2v7c0 1.103.897 2 2 2h16c1.103 0 2-.897 2-2v-7h-2v7z"/></svg>`,
  bell: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M19 13.586V10c0-3.217-2.185-5.927-5.145-6.742C13.562 2.52 12.846 2 12 2s-1.562.52-1.855 1.258C7.185 4.074 5 6.783 5 10v3.586l-1.707 1.707A.996.996 0 0 0 3 16v2a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-2a.996.996 0 0 0-.293-.707L19 13.586zM19 17H5v-.586l1.707-1.707A.996.996 0 0 0 7 14v-4c0-2.757 2.243-5 5-5s5 2.243 5 5v4c0 .266.105.52.293.707L19 16.414V17zm-7 5a2.98 2.98 0 0 0 2.818-2H9.182A2.98 2.98 0 0 0 12 22z"/></svg>`,
  search: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M10 18a7.952 7.952 0 0 0 4.897-1.688l4.396 4.396 1.414-1.414-4.396-4.396A7.952 7.952 0 0 0 18 10c0-4.411-3.589-8-8-8s-8 3.589-8 8 3.589 8 8 8zm0-14c3.309 0 6 2.691 6 6s-2.691 6-6 6-6-2.691-6-6 2.691-6 6-6z"/></svg>`,
  reset: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 16c1.671 0 3-1.331 3-3s-1.329-3-3-3-3 1.331-3 3 1.329 3 3 3z"/><path d="M20.817 11.186a8.94 8.94 0 0 0-1.355-3.219 9.053 9.053 0 0 0-2.43-2.43 8.95 8.95 0 0 0-3.219-1.355 9.028 9.028 0 0 0-1.838-.18V2L8 5l3.975 3V6.002c.484-.002.968.044 1.435.14a6.961 6.961 0 0 1 2.502 1.053 7.005 7.005 0 0 1 1.892 1.892A6.967 6.967 0 0 1 19 13a7.032 7.032 0 0 1-.55 2.725 7.11 7.11 0 0 1-.644 1.188 7.2 7.2 0 0 1-.858 1.039 7.028 7.028 0 0 1-3.536 1.907 7.13 7.13 0 0 1-2.822 0 6.961 6.961 0 0 1-2.503-1.054 7.002 7.002 0 0 1-1.89-1.89A6.996 6.996 0 0 1 5 13H3a9.02 9.02 0 0 0 1.539 5.034 9.096 9.096 0 0 0 2.428 2.428A8.95 8.95 0 0 0 12 22a9.09 9.09 0 0 0 1.814-.183 9.014 9.014 0 0 0 3.218-1.355 8.886 8.886 0 0 0 1.331-1.099 9.228 9.228 0 0 0 1.1-1.332A8.952 8.952 0 0 0 21 13a9.09 9.09 0 0 0-.183-1.814z"/></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`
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

/**
 * Đọc mã chủ đề dịp đặc biệt đang bật (ưu tiên Cloud rồi fallback localStorage)
 */
function getActiveHomeSeasonTheme() {
  const fromCloud = state.studioBroadcast?.homeSeasonTheme || state.themeConfig?.homeSeasonTheme;
  if (fromCloud) return String(fromCloud);
  try {
    return localStorage.getItem('as_home_season_theme_2026') || 'auto';
  } catch {
    return 'auto';
  }
}

function renderSectionHeadingHtml(title, rightHtml = '') {
  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span style="background: var(--accent-grad);" class="w-[3.5px] h-4 rounded-full shrink-0"></span>
        <h3 style="color: var(--text-primary);" class="text-[12px] font-extrabold uppercase tracking-wider truncate">${escapeHtml(title)}</h3>
      </div>
      ${rightHtml ? `<div class="flex items-center gap-1.5 flex-wrap">${rightHtml}</div>` : ''}
    </div>
  `;
}

function getAdminLogoSrc() {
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

/**
 * Đọc map năm tham gia team của nhân sự (fallback localStorage)
 */
function readSavedJoinYearsMap() {
  try {
    return JSON.parse(localStorage.getItem('as_member_join_years_2026') || '{}') || {};
  } catch {
    return {};
  }
}

/**
 * Lấy năm tham gia team của 1 nhân sự
 */
function resolveMemberJoinYear(member) {
  if (!member) return '';
  const id = member.id;
  const fromMember = member.joinYear;
  const fromProfile = state.memberProfiles?.[id]?.joinYear;
  const fromStorage = readSavedJoinYearsMap()[id];
  const raw = String(fromMember || fromProfile || fromStorage || '').replace(/[^0-9]/g, '').slice(0, 4);
  return raw;
}

function getShowCreatedTimestamp(sh) {
  const raw = sh?.updatedAt ?? sh?.createdAt ?? 0;
  if (typeof raw === 'number') return raw > 0 ? raw : 0;
  if (raw && typeof raw.toMillis === 'function') return raw.toMillis();
  if (raw && typeof raw.seconds === 'number') return raw.seconds * 1000;
  const parsed = Date.parse(String(raw || ''));
  return Number.isNaN(parsed) || parsed <= 0 ? 0 : parsed;
}

function getLocalDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCreatedDayKey(ts) {
  if (!ts || Number(ts) <= 0) return 'unknown';
  const d = new Date(Number(ts));
  if (Number.isNaN(d.getTime())) return 'unknown';
  return getLocalDateKey(d);
}

function formatCreatedTime(ts) {
  if (!ts || Number(ts) <= 0) return '';
  const d = new Date(Number(ts));
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

if (typeof window !== 'undefined' && !window.__asAdminDockBound) {
  window.__asAdminDockBound = true;
  const adminLastScroll = new WeakMap();

  window.asHandleAdminDockScroll = function (el) {
    const dock = document.getElementById('as-admin-mobile-dock');
    if (!dock || !el || typeof el.scrollTop !== 'number') return;

    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 16) {
      dock.classList.remove('translate-y-[125%]', 'opacity-0', 'pointer-events-none');
      return;
    }

    const st = Math.max(0, Math.min(el.scrollTop, maxScroll));
    const prev = adminLastScroll.get(el) ?? st;
    const delta = st - prev;
    adminLastScroll.set(el, st);

    if (st <= 14 || delta < -6) {
      dock.classList.remove('translate-y-[125%]', 'opacity-0', 'pointer-events-none');
    } else if (delta > 6) {
      dock.classList.add('translate-y-[125%]', 'opacity-0', 'pointer-events-none');
    }
  };

  window.asRefreshAdminTimeline = function (refocusId = '') {
    let caretPos = null;
    if (refocusId) {
      const active = document.getElementById(refocusId);
      if (active && typeof active.selectionStart === 'number') {
        caretPos = active.selectionStart;
      }
    }
    if (window.adminProActions?.setAdminSearch) {
      window.adminProActions.setAdminSearch(state.adminSearch || '');
    }
    if (refocusId) {
      requestAnimationFrame(() => {
        const nextInp = document.getElementById(refocusId);
        if (nextInp) {
          nextInp.focus({ preventScroll: true });
          if (caretPos !== null) {
            try { nextInp.setSelectionRange(caretPos, caretPos); } catch {}
          }
        }
      });
    }
  };

  /**
   * Bật/tắt & đổi giao diện dịp đặc biệt cho Trang chủ ngay trong Admin, đồng bộ lên Cloud
   */
  window.asSetHomeSeasonTheme = function (themeId) {
    const cleanId = String(themeId || 'auto');
    state.themeConfig = { ...(state.themeConfig || {}), homeSeasonTheme: cleanId };
    state.studioBroadcast = { ...(state.studioBroadcast || {}), homeSeasonTheme: cleanId };
    try {
      localStorage.setItem('as_home_season_theme_2026', cleanId);
    } catch {}

    const opt = SEASONAL_THEME_OPTIONS.find(o => o.id === cleanId);
    if (typeof showToast === 'function') {
      showToast(`Trang chủ: ${opt ? `${opt.icon} ${opt.label}` : cleanId}`);
    }

    try {
      if (typeof pushAdminConfigToCloud === 'function') {
        Promise.resolve(pushAdminConfigToCloud()).catch(() => {});
      }
    } catch {}

    if (window.adminProActions?.setAdminTab) {
      window.adminProActions.setAdminTab(state.adminTab || 'pricing');
    }
  };

  /**
   * Lưu năm vào team kèm dữ liệu nhân sự khi chỉnh sửa trong Admin
   */
  window.asSaveMemberWithJoinYear = function (memberId) {
    const inp = document.getElementById(`adm-ed-joinyear-${memberId}`);
    const cleanYear = String(inp?.value || '').replace(/[^0-9]/g, '').slice(0, 4);

    const target = (state.members || []).find(item => item && item.id === memberId);
    if (target) {
      if (cleanYear) target.joinYear = cleanYear;
      else delete target.joinYear;
    }

    if (!state.memberProfiles) state.memberProfiles = {};
    state.memberProfiles[memberId] = {
      ...(state.memberProfiles[memberId] || {}),
      joinYear: cleanYear
    };

    try {
      const savedMap = readSavedJoinYearsMap();
      if (cleanYear) savedMap[memberId] = cleanYear;
      else delete savedMap[memberId];
      localStorage.setItem('as_member_join_years_2026', JSON.stringify(savedMap));
    } catch {}

    if (window.adminProActions?.saveMemberAllInOne) {
      window.adminProActions.saveMemberAllInOne(memberId);
    } else if (typeof pushAdminConfigToCloud === 'function') {
      Promise.resolve(pushAdminConfigToCloud()).catch(() => {});
    }
  };

  /**
   * Thêm nhân sự mới và gắn luôn Năm vào team nếu có nhập
   */
  window.asAddNewMemberWithJoinYear = function () {
    const yearInp = document.getElementById('adm-add-joinyear');
    const cleanYear = String(yearInp?.value || '').replace(/[^0-9]/g, '').slice(0, 4);
    const prevIds = new Set((state.members || []).map(item => item?.id).filter(Boolean));

    if (window.adminProActions?.addNewMember) {
      window.adminProActions.addNewMember();
    }

    if (cleanYear) {
      const added = (state.members || []).find(item => item && item.id && !prevIds.has(item.id));
      if (added) {
        added.joinYear = cleanYear;
        if (!state.memberProfiles) state.memberProfiles = {};
        state.memberProfiles[added.id] = {
          ...(state.memberProfiles[added.id] || {}),
          joinYear: cleanYear
        };
        try {
          const savedMap = readSavedJoinYearsMap();
          savedMap[added.id] = cleanYear;
          localStorage.setItem('as_member_join_years_2026', JSON.stringify(savedMap));
        } catch {}
        if (typeof pushAdminConfigToCloud === 'function') {
          Promise.resolve(pushAdminConfigToCloud()).catch(() => {});
        }
      }
    }
  };
}

function getFilteredAdminShows() {
  const q = String(state.adminSearch || '').trim().toLowerCase();
  const scope = state.adminTableScope || 'all';
  const todayKey = getLocalDateKey(new Date());
  const curMonthPrefix = todayKey.slice(0, 8);

  const list = [...(state.shows || [])].sort((a, b) => {
    const ta = getShowCreatedTimestamp(a);
    const tb = getShowCreatedTimestamp(b);
    if (tb !== ta) return tb - ta;
    return (Number(b?.stt) || 0) - (Number(a?.stt) || 0) || String(b?.id || '').localeCompare(String(a?.id || ''));
  });

  return list.filter(sh => {
    if (!sh) return false;
    if (scope === 'today') {
      const ts = getShowCreatedTimestamp(sh);
      if (!(ts > 0 && getCreatedDayKey(ts) === todayKey)) return false;
    } else if (scope === 'month') {
      const st = String(sh.startDate || '');
      const en = String(sh.endDate || sh.startDate || '');
      if (!(st.startsWith(curMonthPrefix) || en.startsWith(curMonthPrefix))) return false;
    } else if (scope === 'hold') {
      if (!sh.isHold) return false;
    }

    if (!q) return true;
    const crew = (sh.memberIds || []).map(id => getMember(id).name).join(' ');
    const ext = (sh.externalCrew || []).map(p => p?.name || '').join(' ');
    const owner = sh.ownerId ? getMember(sh.ownerId).name : '';
    const creator = (sh.creatorId || sh.createdBy) ? getMember(sh.creatorId || sh.createdBy).name : '';
    const hay = `${sh.stt || ''} ${sh.location || ''} ${sh.partner || ''} ${owner} ${creator} ${crew} ${ext} ${sh.startDate || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

function buildCombinedTimelineItems() {
  const rawLogs = Array.isArray(state.activityLogs) ? state.activityLogs : [];

  const fromLogs = rawLogs.map((l, idx) => {
    const rawTs = Number(l?.ts || l?.timestamp || l?.createdAt || 0);
    return {
      id: l?.id || `log_${idx}`,
      actor: String(l?.actor || 'Thành viên').trim() || 'Thành viên',
      text: String(l?.text || '').trim(),
      time: String(l?.time || '').trim(),
      ts: rawTs > 0 ? rawTs : (Date.now() - idx * 1000),
      source: 'log'
    };
  }).filter(item => item.text);

  const fromShows = [...(state.shows || [])]
    .filter(s => s && getShowCreatedTimestamp(s) > 0)
    .map(sh => {
      const updatedTs = Number(sh?.updatedAt) || 0;
      const createdTs = Number(sh?.createdAt) || 0;
      const ts = getShowCreatedTimestamp(sh);
      const isEdited = updatedTs > 0 && createdTs > 0 && updatedTs > createdTs + 15000;
      const dayKey = getCreatedDayKey(ts);
      const timeStr = formatCreatedTime(ts);
      const [, m, d] = dayKey.split('-');
      const dateShort = dayKey !== 'unknown' ? `${Number(d)}/${Number(m)}` : '';
      const creatorId = sh.creatorId || sh.createdBy || sh.ownerId;
      const actor = creatorId ? getMember(creatorId).name : 'Hệ thống';
      const prefix = sh.isCancelled
        ? 'Hủy show'
        : sh.isHold
        ? 'Giữ lịch'
        : isEdited
        ? 'Cập nhật show'
        : 'Tạo show';

      return {
        id: `show_${sh.id}_${ts}`,
        actor,
        text: `${prefix}: ${sh.location || ''}${sh.partner ? ` (${sh.partner})` : ''} • chạy ${formatDayMonth(sh.startDate)}`,
        time: `${timeStr} ${dateShort}`.trim(),
        ts,
        source: 'show',
        showId: sh.id
      };
    });

  const merged = [...fromLogs, ...fromShows];
  merged.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return merged;
}

function renderActivityTimelineCardHtml() {
  const allItems = buildCombinedTimelineItems();
  const q = String(state.adminLogSearch || '').trim().toLowerCase();
  const actorFilter = state.adminLogActor || 'all';
  const sourceFilter = state.adminLogSource || 'all';
  const pageSize = Number(state.adminLogPageSize) || DEFAULT_TIMELINE_PAGE_SIZE;

  const actorOptions = Array.from(new Set(allItems.map(i => i.actor).filter(Boolean)))
    .sort((a, b) => a.localeCompare(b, 'vi'));

  const filtered = allItems.filter(item => {
    if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
    if (actorFilter !== 'all' && item.actor !== actorFilter) return false;
    if (!q) return true;
    const hay = `${item.actor} ${item.text} ${item.time}`.toLowerCase();
    return hay.includes(q);
  });

  const totalItems = filtered.length;
  const effectiveSize = pageSize >= 9999 ? Math.max(1, totalItems) : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalItems / effectiveSize));
  const curPage = Math.min(Math.max(1, Number(state.adminLogPage) || 1), totalPages);
  const startIdx = (curPage - 1) * effectiveSize;
  const pageItems = filtered.slice(startIdx, startIdx + effectiveSize);
  const ringColors = ['#ea580c', '#dc2626', '#10b981', '#f59e0b', '#38bdf8', '#a855f7', '#ec4899'];

  const visiblePages = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - curPage) <= 1) {
      visiblePages.push(p);
    } else if (visiblePages[visiblePages.length - 1] !== '...') {
      visiblePages.push('...');
    }
  }

  return `
    <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border flex flex-col space-y-3">
      ${renderSectionHeadingHtml(`Timeline lịch sử chỉnh sửa (${totalItems}/${allItems.length})`, `
        <span style="color: var(--text-muted);" class="text-[11px] font-semibold">Trang ${curPage}/${totalPages}</span>
      `)}

      <div class="flex flex-wrap items-center gap-2">
        <div class="relative flex-1 min-w-[180px]">
          <input
            id="adm-log-search-inp"
            type="text"
            value="${escapeHtml(state.adminLogSearch || '')}"
            oninput="state.adminLogSearch = this.value; state.adminLogPage = 1; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline('adm-log-search-inp');"
            placeholder="Tìm người sửa, địa điểm, thao tác..."
            style="background-color: var(--bg-subtle); color: var(--text-primary);"
            class="w-full h-9 pl-8 pr-3 rounded-[11px] border-0 text-xs focus:outline-none"
          />
          <span style="color: var(--text-muted);" class="absolute left-2.5 top-2.5">${ICONS.search}</span>
        </div>

        <select
          onchange="state.adminLogActor = this.value; state.adminLogPage = 1; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
          style="background-color: var(--bg-subtle); color: var(--text-primary);"
          class="h-9 px-3 rounded-[11px] border-0 text-xs font-semibold cursor-pointer focus:outline-none"
        >
          <option value="all" ${actorFilter === 'all' ? 'selected' : ''}>Tất cả nhân sự</option>
          ${actorOptions.map(name => `<option value="${escapeHtml(name)}" ${actorFilter === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
        </select>

        <select
          onchange="state.adminLogSource = this.value; state.adminLogPage = 1; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
          style="background-color: var(--bg-subtle); color: var(--text-primary);"
          class="h-9 px-3 rounded-[11px] border-0 text-xs font-semibold cursor-pointer focus:outline-none"
        >
          <option value="all" ${sourceFilter === 'all' ? 'selected' : ''}>Tất cả nguồn</option>
          <option value="log" ${sourceFilter === 'log' ? 'selected' : ''}>Nhật ký chỉnh sửa</option>
          <option value="show" ${sourceFilter === 'show' ? 'selected' : ''}>Lịch sử Show</option>
        </select>

        <select
          onchange="state.adminLogPageSize = Number(this.value) || 50; state.adminLogPage = 1; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
          style="background-color: var(--bg-subtle); color: var(--text-primary);"
          class="h-9 px-3 rounded-[11px] border-0 text-xs font-semibold cursor-pointer focus:outline-none"
        >
          <option value="30" ${pageSize === 30 ? 'selected' : ''}>30 / trang</option>
          <option value="50" ${pageSize === 50 ? 'selected' : ''}>50 / trang</option>
          <option value="100" ${pageSize === 100 ? 'selected' : ''}>100 / trang</option>
          <option value="9999" ${pageSize >= 9999 ? 'selected' : ''}>Hiện tất cả</option>
        </select>
      </div>

      <div class="max-h-[520px] overflow-y-auto custom-scroll pt-2 pr-1">
        ${pageItems.length === 0 ? `
          <div style="color: var(--text-muted);" class="py-10 text-center text-xs">Không tìm thấy lịch sử hoạt động phù hợp</div>
        ` : `
          <ol style="border-color: var(--border-subtle);" class="relative border-l ml-2.5 space-y-3">
            ${pageItems.map((item, idx) => {
              const ringColor = ringColors[(startIdx + idx) % ringColors.length];
              const isLog = item.source === 'log';
              return `
                <li class="ml-4 ${item.showId ? 'cursor-pointer hover:opacity-85 -mx-1.5 px-1.5 py-1 rounded-[10px] transition' : 'py-0.5'}" ${item.showId ? `onclick="adminProActions.openInspectShow('${escapeHtml(item.showId)}')"` : ''}>
                  <span style="border-color: ${ringColor}; background-color: var(--bg-surface);" class="absolute -left-[6px] mt-1.5 w-2.5 h-2.5 rounded-full border-[2px]"></span>
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span style="color: var(--text-primary);" class="text-xs font-extrabold truncate">${escapeHtml(item.actor)}</span>
                      <span style="${isLog ? 'background-color: var(--accent-soft); color: var(--accent);' : 'background-color: var(--bg-subtle); color: var(--text-secondary);'}" class="px-2 py-[1px] rounded-full text-[9px] font-bold shrink-0">
                        ${isLog ? 'Log' : 'Show'}
                      </span>
                    </div>
                    <span style="color: var(--text-muted);" class="text-[10.5px] shrink-0">${escapeHtml(item.time)}</span>
                  </div>
                  <p style="color: var(--text-secondary);" class="text-[11.5px] mt-0.5 leading-snug">${escapeHtml(item.text)}</p>
                </li>
              `;
            }).join('')}
          </ol>
        `}
      </div>

      ${totalPages > 1 ? `
        <div style="border-color: var(--border-subtle);" class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t text-xs tabular-nums">
          <span style="color: var(--text-muted);" class="text-[11px]">
            Hiển thị ${startIdx + 1}–${Math.min(totalItems, startIdx + effectiveSize)} / ${totalItems} bản ghi
          </span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              ${curPage <= 1 ? 'disabled' : ''}
              onclick="state.adminLogPage = ${curPage - 1}; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="px-2.5 h-7 rounded-[8px] border-0 text-[11px] font-bold transition disabled:opacity-35 cursor-pointer"
            >‹</button>
            ${visiblePages.map(p => p === '...'
              ? `<span style="color: var(--text-muted);" class="px-1.5 text-[11px]">…</span>`
              : `<button
                  type="button"
                  onclick="state.adminLogPage = ${p}; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
                  style="${p === curPage ? 'background: var(--accent-grad); color: #ffffff;' : 'background-color: var(--bg-subtle); color: var(--text-secondary);'}"
                  class="min-w-[28px] h-7 px-2 rounded-[8px] border-0 text-[11px] font-bold cursor-pointer transition"
                >${p}</button>`
            ).join('')}
            <button
              type="button"
              ${curPage >= totalPages ? 'disabled' : ''}
              onclick="state.adminLogPage = ${curPage + 1}; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="px-2.5 h-7 rounded-[8px] border-0 text-[11px] font-bold transition disabled:opacity-35 cursor-pointer"
            >›</button>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderAdminInspectModalHtml() {
  const showId = state.adminInspectShowId;
  if (!showId) return '';
  const sh = (state.shows || []).find(s => s && s.id === showId);
  if (!sh) return '';

  const ownerName = sh.ownerId ? getMember(sh.ownerId).name : 'Chưa gán';
  const creatorName = (sh.creatorId || sh.createdBy) ? getMember(sh.creatorId || sh.createdBy).name : 'Dữ liệu gốc';
  const crewList = (sh.memberIds || []).map(mid => {
    const m = getMember(mid);
    const r = Array.isArray(sh.roles?.[mid]) ? sh.roles[mid].join(', ') : (sh.roles?.[mid] || 'Tham gia');
    return `<div class="py-1.5 flex items-center justify-between text-xs"><span style="color: var(--text-primary);" class="font-bold">${escapeHtml(m.name)}</span><span style="color: var(--accent);" class="text-[11px] font-semibold">${escapeHtml(r)}</span></div>`;
  }).join('');

  const extList = (sh.externalCrew || []).map((ext, idx) => {
    const label = String(ext?.name || '').trim() || `NS ${idx + 1}`;
    const r = Array.isArray(ext?.roles) && ext.roles.length ? ext.roles.join(', ') : 'Freelancer';
    return `<div class="py-1.5 flex items-center justify-between text-xs"><span style="color: var(--text-primary);" class="font-bold">${escapeHtml(label)} <span style="color: var(--text-muted);" class="text-[10px]">(CTV)</span></span><span style="color: var(--text-secondary);" class="text-[11px]">${escapeHtml(r)}</span></div>`;
  }).join('');

  const combinedCrewHtml = (crewList + extList) || `<div style="color: var(--text-muted);" class="py-2 text-xs">Chưa gán nhân sự</div>`;
  const totalCrewCount = (sh.memberIds || []).length + (sh.externalCrew || []).length;

  return `
    <div onclick="adminProActions.closeInspectShow()" class="fixed inset-0 z-50 bg-black/60 backdrop-blur-[3px] flex items-center justify-center p-4">
      <div onclick="event.stopPropagation()" style="background-color: var(--bg-elevated); color: var(--text-primary); border: 1px solid var(--border-default); box-shadow: 0 28px 70px -20px rgba(0,0,0,0.6);" class="w-full max-w-md rounded-[22px] p-5 space-y-3.5 text-xs max-h-[88dvh] overflow-y-auto custom-scroll">
        <div style="border-color: var(--border-subtle);" class="flex items-start justify-between border-b pb-3 gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span style="background: var(--accent-grad);" class="w-[3px] h-3.5 rounded-full"></span>
              <span style="color: var(--accent);" class="text-[10px] font-extrabold uppercase tracking-wider">Chi tiết Show #${sh.stt || '-'}</span>
            </div>
            <h3 class="text-[15px] font-extrabold mt-1 truncate">${escapeHtml(sh.location || '')} ${sh.partner ? `<span style="color: var(--text-muted);" class="font-medium text-xs">(${escapeHtml(sh.partner)})</span>` : ''}</h3>
          </div>
          <button type="button" onclick="adminProActions.closeInspectShow()" style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="w-8 h-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer">${ICONS.close}</button>
        </div>

        <div style="background-color: var(--bg-subtle);" class="p-3 rounded-[14px] space-y-1.5 tabular-nums text-xs">
          <div class="flex justify-between"><span style="color: var(--text-muted);">Thời gian</span><span class="font-extrabold">${escapeHtml(formatDayMonth(sh.startDate))}${sh.endDate && sh.endDate !== sh.startDate ? ' → ' + escapeHtml(formatDayMonth(sh.endDate)) : ''}</span></div>
          <div class="flex justify-between"><span style="color: var(--text-muted);">Chủ show</span><span class="font-bold">${escapeHtml(ownerName)}</span></div>
          <div class="flex justify-between"><span style="color: var(--text-muted);">Người tạo</span><span class="font-bold">${escapeHtml(creatorName)}</span></div>
        </div>

        <div>
          <div style="color: var(--text-muted);" class="text-[10px] font-extrabold uppercase tracking-wider mb-1">Ekip (${totalCrewCount} người)</div>
          <div style="border-color: var(--border-subtle);" class="divide-y">${combinedCrewHtml}</div>
        </div>

        ${sh.note ? `<div style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="p-3 rounded-[12px] text-[11.5px]"><b style="color: var(--text-primary);">Ghi chú:</b> ${escapeHtml(sh.note)}</div>` : ''}

        <div class="grid grid-cols-2 gap-2 pt-1">
          <button type="button" onclick="adminProActions.deleteShowFromAdmin('${escapeHtml(sh.id)}')" style="background-color: var(--danger-soft); color: var(--danger);" class="h-10 rounded-[12px] border-0 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition">
            ${ICONS.trash}<span>Xóa Show</span>
          </button>
          <button type="button" onclick="adminProActions.closeInspectShow()" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-10 rounded-[12px] border-0 font-bold text-xs cursor-pointer transition">Đóng</button>
        </div>
      </div>
    </div>
  `;
}

function renderShowSummaryTableHtml(filteredShows, todayKey) {
  const scope = state.adminTableScope || 'all';
  const scopeOptions = [
    { id: 'all', label: 'Tất cả show' },
    { id: 'today', label: 'Nhập hôm nay' },
    { id: 'month', label: 'Trong tháng này' },
    { id: 'hold', label: 'Lịch giữ chỗ' }
  ];

  const totalItems = filteredShows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE_SHOWS));
  const curPage = Math.min(Math.max(1, Number(state.adminTablePage) || 1), totalPages);
  const startIdx = (curPage - 1) * PAGE_SIZE_SHOWS;
  const pageShows = filteredShows.slice(startIdx, startIdx + PAGE_SIZE_SHOWS);
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  return `
    <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3.5">
      ${renderSectionHeadingHtml(`Danh sách toàn bộ Show (${totalItems})`, `
        <span style="color: var(--text-muted);" class="text-[11px] font-semibold">Trang ${curPage}/${totalPages} • ${PAGE_SIZE_SHOWS} show/trang</span>
      `)}

      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="relative w-full sm:w-64">
          <input
            type="text"
            value="${escapeHtml(state.adminSearch || '')}"
            oninput="state.adminTablePage = 1; adminProActions.setAdminSearch(this.value);"
            placeholder="Tìm địa điểm, chủ show, ekip..."
            style="background-color: var(--bg-subtle); color: var(--text-primary);"
            class="w-full h-9 pl-8 pr-3 rounded-[11px] border-0 text-xs focus:outline-none"
          />
          <span style="color: var(--text-muted);" class="absolute left-2.5 top-2.5">${ICONS.search}</span>
        </div>

        <select
          onchange="state.adminTableScope = this.value; state.adminTablePage = 1; adminProActions.setAdminSearch(state.adminSearch || '');"
          style="background: var(--accent-grad); color: #ffffff;"
          class="h-9 px-3 rounded-[11px] border-0 font-bold text-xs cursor-pointer focus:outline-none"
        >
          ${scopeOptions.map(o => `<option value="${o.id}" style="background-color: var(--bg-surface); color: var(--text-primary);" ${scope === o.id ? 'selected' : ''}>Lọc: ${o.label}</option>`).join('')}
        </select>
      </div>

      <div style="border-color: var(--border-subtle);" class="overflow-x-auto rounded-[14px] border">
        <table class="w-full border-collapse text-xs tabular-nums">
          <thead>
            <tr style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="font-extrabold text-[11px]">
              <th style="border-color: var(--border-subtle);" class="border-b py-2.5 px-2.5 text-center w-14">STT</th>
              <th style="border-color: var(--border-subtle);" class="border-b py-2.5 px-2.5 text-left whitespace-nowrap">Ngày chạy</th>
              <th style="border-color: var(--border-subtle);" class="border-b py-2.5 px-2.5 text-left">Địa điểm / Khách hàng</th>
              <th style="border-color: var(--border-subtle);" class="border-b py-2.5 px-2.5 text-left whitespace-nowrap">Chủ show</th>
              <th style="border-color: var(--border-subtle);" class="border-b py-2.5 px-2.5 text-left">Ê-kíp tham gia</th>
              <th style="border-color: var(--border-subtle);" class="border-b py-2.5 px-2.5 text-left whitespace-nowrap">Nguồn nhập</th>
              <th style="border-color: var(--border-subtle);" class="border-b py-2.5 px-2.5 text-center whitespace-nowrap">Trạng thái</th>
              <th style="border-color: var(--border-subtle);" class="border-b py-2.5 px-2.5 text-center w-20">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${pageShows.length === 0 ? `
              <tr>
                <td colspan="8" style="color: var(--text-muted);" class="py-8 text-center text-xs">Chưa có dữ liệu show phù hợp</td>
              </tr>
            ` : pageShows.map((sh, i) => {
              const globalStt = startIdx + i + 1;
              const owner = getMember(sh.ownerId);
              const ts = getShowCreatedTimestamp(sh);
              const dayKey = getCreatedDayKey(ts);
              const timeStr = formatCreatedTime(ts);

              const internalCrew = (sh.memberIds || []).map(id => getMember(id).name);
              const externalCrew = (sh.externalCrew || []).map((p, eIdx) => String(p?.name || '').trim() || `NS ${eIdx + 1}`);
              const crewStr = [...internalCrew, ...externalCrew].join(', ') || '-';

              const startFmt = formatDayMonth(sh.startDate);
              const endFmt = sh.endDate && sh.endDate !== sh.startDate ? formatDayMonth(sh.endDate) : '';
              const dateRange = endFmt ? `${startFmt} → ${endFmt}` : startFmt;

              let sourceText = 'Import cũ';
              if (dayKey === todayKey) sourceText = `Hôm nay ${timeStr}`;
              else if (dayKey !== 'unknown') {
                const [, m, d] = dayKey.split('-');
                sourceText = `${Number(d)}/${Number(m)} ${timeStr}`;
              }

              let statusBadge = `<span style="background-color: var(--ok-soft); color: var(--ok);" class="inline-block px-2 py-0.5 rounded-full font-bold text-[10px]">Chính thức</span>`;
              if (sh.isCancelled) {
                statusBadge = `<span style="background-color: var(--danger-soft); color: var(--danger);" class="inline-block px-2 py-0.5 rounded-full font-bold text-[10px]">Đã hủy</span>`;
              } else if (sh.isHold) {
                statusBadge = `<span style="background-color: var(--warning-soft); color: var(--warning);" class="inline-block px-2 py-0.5 rounded-full font-bold text-[10px]">Giữ lịch</span>`;
              }

              return `
                <tr style="border-color: var(--border-subtle);" class="border-t hover:opacity-90 transition-opacity">
                  <td style="color: var(--text-muted);" class="py-2 px-2.5 text-center text-[11px] font-semibold">#${String(globalStt).padStart(2, '0')}</td>
                  <td style="color: var(--accent);" class="py-2 px-2.5 font-bold whitespace-nowrap text-[11.5px]">${escapeHtml(dateRange)}</td>
                  <td class="py-2 px-2.5">
                    <span class="font-bold text-xs ${sh.isCancelled ? 'line-through' : ''}" style="color: ${sh.isCancelled ? 'var(--danger)' : 'var(--text-primary)'};">${escapeHtml(sh.location || '')}</span>
                    ${sh.partner ? `<span style="color: var(--text-muted);" class="text-[11px] ml-1">(${escapeHtml(sh.partner)})</span>` : ''}
                  </td>
                  <td style="color: var(--text-primary);" class="py-2 px-2.5 font-semibold whitespace-nowrap text-[11.5px]">${escapeHtml(owner.name)}</td>
                  <td style="color: var(--text-secondary);" class="py-2 px-2.5 max-w-[220px] truncate text-[11.5px]" title="${escapeHtml(crewStr)}">${escapeHtml(crewStr)}</td>
                  <td style="color: var(--text-muted);" class="py-2 px-2.5 whitespace-nowrap text-[11px]">${escapeHtml(sourceText)}</td>
                  <td class="py-2 px-2.5 text-center whitespace-nowrap">${statusBadge}</td>
                  <td class="py-2 px-2.5 text-center whitespace-nowrap">
                    <div class="inline-flex items-center gap-1">
                      <button type="button" onclick="adminProActions.openInspectShow('${escapeHtml(sh.id)}')" title="Xem chi tiết" style="background-color: var(--accent-soft); color: var(--accent);" class="w-7 h-7 rounded-[8px] border-0 inline-flex items-center justify-center cursor-pointer transition">
                        ${ICONS.edit}
                      </button>
                      <button type="button" onclick="adminProActions.deleteShowFromAdmin('${escapeHtml(sh.id)}')" title="Xóa show" style="background-color: var(--danger-soft); color: var(--danger);" class="w-7 h-7 rounded-[8px] border-0 inline-flex items-center justify-center cursor-pointer transition">
                        ${ICONS.trash}
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      ${totalPages > 1 ? `
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs tabular-nums">
          <span style="color: var(--text-muted);" class="text-[11px]">
            Hiển thị ${startIdx + 1}–${Math.min(totalItems, startIdx + PAGE_SIZE_SHOWS)} / ${totalItems} show
          </span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              ${curPage <= 1 ? 'disabled' : ''}
              onclick="state.adminTablePage = ${curPage - 1}; adminProActions.setAdminSearch(state.adminSearch || '');"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="px-2.5 h-7 rounded-[8px] border-0 text-[11px] font-bold transition disabled:opacity-35 cursor-pointer"
            >‹</button>
            ${pageNumbers.map(p => `
              <button
                type="button"
                onclick="state.adminTablePage = ${p}; adminProActions.setAdminSearch(state.adminSearch || '');"
                style="${p === curPage ? 'background: var(--accent-grad); color: #ffffff;' : 'background-color: var(--bg-subtle); color: var(--text-secondary);'}"
                class="min-w-[28px] h-7 px-2 rounded-[8px] border-0 text-[11px] font-bold cursor-pointer transition"
              >${p}</button>
            `).join('')}
            <button
              type="button"
              ${curPage >= totalPages ? 'disabled' : ''}
              onclick="state.adminTablePage = ${curPage + 1}; adminProActions.setAdminSearch(state.adminSearch || '');"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="px-2.5 h-7 rounded-[8px] border-0 text-[11px] font-bold transition disabled:opacity-35 cursor-pointer"
            >›</button>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderCrewLeaderboardHtml(membersSorted) {
  const now = new Date();
  const perfMode = state.adminPerfMode || 'month';
  const perfYear = Number(state.adminPerfYear) || Number(state.selectedYear) || now.getFullYear();
  const perfMonth = Number(state.adminPerfMonth) || (now.getMonth() + 1);
  const monthPrefix = `${perfYear}-${String(perfMonth).padStart(2, '0')}-`;
  const yearPrefix = `${perfYear}-`;

  const periodShows = (state.shows || []).filter(s => {
    if (!s || s.isCancelled || s.isHold) return false;
    const start = String(s.startDate || '');
    const end = String(s.endDate || s.startDate || '');
    if (perfMode === 'year') return start.startsWith(yearPrefix) || end.startsWith(yearPrefix);
    return start.startsWith(monthPrefix) || end.startsWith(monthPrefix);
  });

  const ranked = membersSorted
    .map(m => ({ ...m, cnt: periodShows.filter(s => (s.memberIds || []).includes(m.id)).length }))
    .sort((a, b) => (b.cnt !== a.cnt ? b.cnt - a.cnt : (a.order ?? 99) - (b.order ?? 99)));

  const maxCnt = Math.max(1, ...ranked.map(r => r.cnt));
  const yearOptions = Array.from(new Set([...(state.visibleYears || [2026, 2027]), perfYear])).sort((a, b) => a - b);

  const filterControlsHtml = `
    <div style="background-color: var(--bg-subtle);" class="inline-flex p-0.5 rounded-[9px] text-[10.5px] font-bold">
      <button type="button" onclick="adminProActions.setPerfPeriodMode('month')" style="${perfMode === 'month' ? 'background: var(--accent-grad); color: #ffffff;' : 'background: transparent; color: var(--text-secondary);'}" class="px-2.5 py-1 rounded-[7px] border-0 cursor-pointer transition">Theo Tháng</button>
      <button type="button" onclick="adminProActions.setPerfPeriodMode('year')" style="${perfMode === 'year' ? 'background: var(--accent-grad); color: #ffffff;' : 'background: transparent; color: var(--text-secondary);'}" class="px-2.5 py-1 rounded-[7px] border-0 cursor-pointer transition">Theo Năm</button>
    </div>
    ${perfMode === 'month' ? `
      <select onchange="adminProActions.setPerfPeriodValue(this.value)" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-7 px-2.5 rounded-[9px] border-0 text-[10.5px] font-bold cursor-pointer focus:outline-none">
        ${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => `<option value="${m}" ${perfMonth === m ? 'selected' : ''}>Tháng ${m}/${perfYear}</option>`).join('')}
      </select>
    ` : `
      <select onchange="adminProActions.setPerfPeriodValue(this.value)" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-7 px-2.5 rounded-[9px] border-0 text-[10.5px] font-bold cursor-pointer focus:outline-none">
        ${yearOptions.map(y => `<option value="${y}" ${perfYear === y ? 'selected' : ''}>Năm ${y}</option>`).join('')}
      </select>
    `}
  `;

  const top3 = ranked.slice(0, 3);
  const restList = ranked.slice(3);

  return `
    <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border flex flex-col space-y-4">
      ${renderSectionHeadingHtml(`Thi đua ekip (${periodShows.length} show)`, filterControlsHtml)}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
        ${top3.map((m, idx) => {
          const rank = idx + 1;
          const pct = m.cnt > 0 ? Math.min(100, Math.max(8, Math.round((m.cnt / maxCnt) * 100))) : 0;
          const sharePct = periodShows.length > 0 ? Math.round((m.cnt / periodShows.length) * 100) : 0;
          const isFirst = rank === 1 && m.cnt > 0;
          return `
            <div style="background-color: ${isFirst ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; border-color: ${isFirst ? 'rgba(249,115,22,0.35)' : 'var(--border-subtle)'};" class="p-3.5 rounded-[15px] border space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span style="${isFirst ? 'background: var(--accent-grad); color: #ffffff;' : 'background-color: var(--hero-bg); color: #ffffff;'}" class="w-5 h-5 rounded-[6px] inline-flex items-center justify-center text-[10px] font-black shrink-0">#${rank}</span>
                  <span style="color: var(--text-primary);" class="text-xs font-extrabold uppercase truncate">${escapeHtml(m.shortLabel || m.name)}</span>
                  ${isFirst ? `<span style="background: var(--accent-grad); color: #ffffff;" class="px-1.5 py-[1px] rounded-full text-[8.5px] font-black uppercase shrink-0">MVP</span>` : ''}
                </div>
                <div class="text-right shrink-0">
                  <span class="text-xs font-extrabold" style="color: ${isFirst ? 'var(--accent)' : 'var(--text-primary)'};">${m.cnt} show</span>
                  <span style="color: var(--text-muted);" class="text-[10px] ml-0.5">(${sharePct}%)</span>
                </div>
              </div>
              <div style="background-color: var(--bg-surface);" class="w-full h-1.5 rounded-full overflow-hidden">
                <div style="width: ${pct}%; background: ${isFirst ? 'var(--accent-grad)' : 'var(--text-secondary)'};" class="h-full rounded-full transition-all duration-300"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${restList.length > 0 ? `
        <div style="border-color: var(--border-subtle);" class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 pt-3 border-t tabular-nums">
          ${restList.map((m, idx) => {
            const rank = idx + 4;
            const pct = m.cnt > 0 ? Math.min(100, Math.max(6, Math.round((m.cnt / maxCnt) * 100))) : 0;
            const sharePct = periodShows.length > 0 ? Math.round((m.cnt / periodShows.length) * 100) : 0;
            return `
              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span style="color: var(--text-muted);" class="text-[10px] font-bold w-5 shrink-0">#${String(rank).padStart(2, '0')}</span>
                    <span style="color: var(--text-primary);" class="text-xs font-bold uppercase truncate">${escapeHtml(m.shortLabel || m.name)}</span>
                  </div>
                  <div class="inline-flex items-center gap-1 text-[10.5px] shrink-0">
                    <span style="color: var(--text-primary);" class="font-bold">${m.cnt} show</span>
                    <span style="color: var(--text-muted);" class="text-[10px]">(${sharePct}%)</span>
                  </div>
                </div>
                <div style="background-color: var(--bg-subtle);" class="w-full h-1.5 rounded-full overflow-hidden">
                  <div style="width: ${pct}%; background-color: var(--text-muted);" class="h-full rounded-full transition-all duration-300 opacity-65"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function renderOverviewTabHtml(membersSorted) {
  const allShows = Array.isArray(state.shows) ? state.shows : [];
  const validShows = allShows.filter(s => s && !s.isCancelled && !s.isHold);
  const holdCount = allShows.filter(s => s && !s.isCancelled && s.isHold).length;
  const totalShowsCount = validShows.length;

  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const monthPrefix = `${curYear}-${String(curMonth).padStart(2, '0')}-`;

  const addedTodayCount = allShows.filter(s => {
    const ts = getShowCreatedTimestamp(s);
    return ts > 0 && getCreatedDayKey(ts) === todayKey;
  }).length;

  const thisMonthShows = validShows.filter(s => {
    const start = String(s.startDate || '');
    const end = String(s.endDate || s.startDate || '');
    return start.startsWith(monthPrefix) || end.startsWith(monthPrefix);
  });

  const completedThisMonthCount = thisMonthShows.filter(s => {
    const end = String(s.endDate || s.startDate || '');
    return end && end < todayKey;
  }).length;

  const upcomingThisMonthCount = thisMonthShows.filter(s => {
    const end = String(s.endDate || s.startDate || '');
    return end && end >= todayKey;
  }).length;

  const runningTodayCount = validShows.filter(s => {
    const start = String(s.startDate || '');
    const end = String(s.endDate || s.startDate || '');
    return start && start <= todayKey && end >= todayKey;
  }).length;

  const completedPct = thisMonthShows.length ? Math.round((completedThisMonthCount / thisMonthShows.length) * 100) : 0;

  return `
    <div class="space-y-4 tabular-nums">
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <!-- Hero KPI -->
        <div style="background: var(--hero-bg); box-shadow: var(--shadow-card);" class="p-4 rounded-[20px] flex items-center gap-3.5 text-white">
          <div style="background: var(--accent-grad);" class="w-10 h-10 rounded-[13px] text-white flex items-center justify-center shrink-0">${ICONS.bag}</div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] text-zinc-400 font-semibold truncate">Show chính thức</span>
              <span style="background-color: rgba(251,146,60,0.2); color: #fb923c;" class="px-2 py-0.5 rounded-full font-bold text-[10px] shrink-0">+${holdCount} giữ</span>
            </div>
            <div class="text-[20px] font-black leading-tight mt-1">${totalShowsCount.toLocaleString('vi-VN')}</div>
          </div>
        </div>

        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="p-4 rounded-[20px] border flex items-center gap-3.5">
          <div style="background-color: var(--warning-soft); color: var(--warning);" class="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0">${ICONS.bolt}</div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span style="color: var(--text-secondary);" class="text-[11px] font-semibold truncate">Đã nhập hôm nay</span>
              <span style="background-color: var(--accent-soft); color: var(--accent);" class="px-2 py-0.5 rounded-full font-bold text-[10px] shrink-0">${Number(todayKey.split('-')[2])}/${curMonth}</span>
            </div>
            <div style="color: var(--text-primary);" class="text-[20px] font-black leading-tight mt-1">${addedTodayCount.toLocaleString('vi-VN')}</div>
          </div>
        </div>

        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="p-4 rounded-[20px] border flex items-center gap-3.5">
          <div style="background-color: var(--ok-soft); color: var(--ok);" class="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0">${ICONS.external}</div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span style="color: var(--text-secondary);" class="text-[11px] font-semibold truncate">Đã chạy T${curMonth}/${curYear}</span>
              <span style="background-color: var(--ok-soft); color: var(--ok);" class="px-2 py-0.5 rounded-full font-bold text-[10px] shrink-0">${completedPct}%</span>
            </div>
            <div style="color: var(--text-primary);" class="text-[20px] font-black leading-tight mt-1">${completedThisMonthCount} <span style="color: var(--text-muted);" class="text-xs font-semibold">/ ${thisMonthShows.length}</span></div>
          </div>
        </div>

        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="p-4 rounded-[20px] border flex items-center gap-3.5">
          <div style="background-color: var(--accent-soft); color: var(--accent);" class="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0">${ICONS.card}</div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span style="color: var(--text-secondary);" class="text-[11px] font-semibold truncate">Sắp chạy T${curMonth}/${curYear}</span>
              <span style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="px-2 py-0.5 rounded-full font-bold text-[10px] shrink-0">Nay: ${runningTodayCount}</span>
            </div>
            <div style="color: var(--text-primary);" class="text-[20px] font-black leading-tight mt-1">${upcomingThisMonthCount.toLocaleString('vi-VN')}</div>
          </div>
        </div>
      </div>

      ${renderCrewLeaderboardHtml(membersSorted)}
    </div>
  `;
}

function renderActivityTabHtml(filteredShows) {
  const todayKey = getLocalDateKey(new Date());
  return `
    <div class="space-y-4 tabular-nums">
      ${renderActivityTimelineCardHtml()}
      ${renderShowSummaryTableHtml(filteredShows, todayKey)}
    </div>
  `;
}

function renderCrewTabHtml(membersSorted) {
  const editId = state.adminEditMemberId || null;
  const isAdding = !!state.adminAddMemberOpen;
  const currentYear = new Date().getFullYear();

  const addBtnHtml = `
    <button type="button" onclick="adminProActions.toggleAddMemberForm()" style="background: var(--accent-grad);" class="h-8 px-3.5 rounded-[10px] border-0 text-white font-bold text-xs cursor-pointer transition">
      ${isAdding ? 'Đóng form' : '+ Thêm nhân sự'}
    </button>
  `;

  return `
    <div class="space-y-4 tabular-nums">
      <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3.5">
        ${renderSectionHeadingHtml(`Danh sách nhân sự (${membersSorted.length})`, addBtnHtml)}

        ${isAdding ? `
          <div style="background-color: var(--bg-subtle);" class="p-4 rounded-[16px] space-y-2.5">
            <div style="color: var(--accent);" class="font-extrabold text-[11px] uppercase tracking-wider">Thêm thành viên mới</div>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input id="adm-add-name" type="text" placeholder="Tên gọi (VD: Minh, Huy...)" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-9 px-3 rounded-[10px] border-0 text-xs font-semibold focus:outline-none" />
              <input id="adm-add-legal" type="text" placeholder="Họ tên CCCD / Book vé" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-9 px-3 rounded-[10px] border-0 text-xs font-semibold uppercase focus:outline-none" />
              <input id="adm-add-joinyear" type="number" min="2015" max="${currentYear + 1}" value="${currentYear}" placeholder="Năm vào (VD: 2024)" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-9 px-3 rounded-[10px] border-0 text-xs font-bold focus:outline-none" />
              <div class="flex items-center gap-2">
                <input id="adm-add-color" type="color" value="#ea580c" class="w-9 h-9 rounded-[10px] border-0 cursor-pointer shrink-0 bg-transparent" />
                <input id="adm-add-order" type="number" min="1" max="50" value="${membersSorted.length + 1}" placeholder="Cột" style="background-color: var(--bg-surface); color: var(--text-primary);" class="w-16 h-9 px-2 rounded-[10px] border-0 text-xs font-bold text-center focus:outline-none" />
                <button type="button" onclick="window.asAddNewMemberWithJoinYear()" style="background: var(--accent-grad);" class="flex-1 h-9 rounded-[10px] border-0 text-white font-extrabold text-xs cursor-pointer">Lưu mới</button>
              </div>
            </div>
          </div>
        ` : ''}

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-3 pt-1">
          ${membersSorted.map((m, idx) => {
            const isEd = editId === m.id;
            const joinYear = resolveMemberJoinYear(m);
            const prof = state.memberProfiles?.[m.id] || {};
            const legalVal = state.officialLegalNames?.[m.id] || prof.fullName || '';
            const ord = m.order ?? (idx + 1);
            const accent = CREW_DISTINCT_PALETTE[idx % CREW_DISTINCT_PALETTE.length];

            return `
              <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="p-3.5 rounded-[16px] border space-y-2.5 transition">
                <div class="flex items-start justify-between gap-2.5">
                  <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <span style="background:${m.bg || accent};color:${m.text || '#fff'}" class="px-2.5 py-1 rounded-[9px] text-[11px] font-extrabold shrink-0 mt-0.5">${escapeHtml(m.name)}</span>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span style="color: var(--text-muted);" class="text-[10.5px] font-bold">#${String(ord).padStart(2, '0')}</span>
                        <span style="color: var(--text-primary);" class="text-xs font-extrabold truncate">${escapeHtml(legalVal || m.name)}</span>
                      </div>
                      <div class="flex items-center gap-2 flex-wrap mt-1 text-[11px]">
                        <span style="background-color: ${joinYear ? 'var(--accent-soft)' : 'var(--bg-surface)'}; color: ${joinYear ? 'var(--accent)' : 'var(--text-muted)'};" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] font-bold">
                          <span>${joinYear ? `Since ${escapeHtml(joinYear)}` : 'Chưa gắn năm vào'}</span>
                        </span>
                        ${prof.phone ? `<span style="color: var(--text-secondary);">SĐT: <b style="color: var(--text-primary);">${escapeHtml(prof.phone)}</b></span>` : ''}
                        ${prof.bankAcc ? `<span style="color: var(--text-muted);" class="truncate">STK: ${escapeHtml(prof.bankAcc)}</span>` : ''}
                      </div>
                    </div>
                  </div>

                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" onclick="adminProActions.toggleEditMember('${escapeHtml(m.id)}')" style="${isEd ? 'background-color: var(--hero-bg); color: #ffffff;' : 'background-color: var(--bg-surface); color: var(--text-primary);'}" class="h-7 px-2.5 rounded-[9px] border-0 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition">
                      ${isEd ? 'Đóng' : `${ICONS.edit}<span>Sửa</span>`}
                    </button>
                    <button type="button" onclick="adminProActions.deleteMemberFromAdmin('${escapeHtml(m.id)}')" title="Xóa nhân sự" style="background-color: var(--danger-soft); color: var(--danger);" class="w-7 h-7 rounded-[9px] border-0 flex items-center justify-center cursor-pointer transition">
                      ${ICONS.trash}
                    </button>
                  </div>
                </div>

                ${isEd ? `
                  <div style="background-color: var(--bg-surface);" class="p-3.5 rounded-[14px] space-y-2.5">
                    <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <div>
                        <label style="color: var(--text-muted);" class="text-[10px] font-bold uppercase">Tên hiển thị</label>
                        <input id="adm-ed-name-${escapeHtml(m.id)}" type="text" value="${escapeHtml(m.name)}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full mt-1 h-8 px-2.5 rounded-[9px] border-0 text-xs font-bold focus:outline-none" />
                      </div>
                      <div>
                        <label style="color: var(--text-muted);" class="text-[10px] font-bold uppercase">Họ tên book vé (CCCD)</label>
                        <input id="adm-ed-legal-${escapeHtml(m.id)}" type="text" value="${escapeHtml(legalVal)}" placeholder="NGUYỄN VĂN A" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full mt-1 h-8 px-2.5 rounded-[9px] border-0 text-xs font-bold uppercase focus:outline-none" />
                      </div>
                      <div>
                        <label style="color: var(--accent);" class="text-[10px] font-bold uppercase">Năm vào team</label>
                        <input id="adm-ed-joinyear-${escapeHtml(m.id)}" type="number" min="2015" max="${currentYear + 1}" value="${escapeHtml(joinYear)}" placeholder="VD: 2023" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full mt-1 h-8 px-2.5 rounded-[9px] border-0 text-xs font-bold focus:outline-none" />
                      </div>
                      <div class="flex items-end gap-2">
                        <div class="flex-1">
                          <label style="color: var(--text-muted);" class="text-[10px] font-bold uppercase">Thứ tự cột</label>
                          <input id="adm-ed-ord-${escapeHtml(m.id)}" type="number" min="1" max="50" value="${ord}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full mt-1 h-8 px-2 rounded-[9px] border-0 text-xs font-bold text-center focus:outline-none" />
                        </div>
                        <div>
                          <label style="color: var(--text-muted);" class="text-[10px] font-bold uppercase block">Màu</label>
                          <input id="adm-ed-col-${escapeHtml(m.id)}" type="color" value="${m.bg || '#334155'}" class="w-8 h-8 mt-1 rounded-[9px] border-0 cursor-pointer bg-transparent" />
                        </div>
                      </div>
                    </div>

                    <div style="border-color: var(--border-subtle);" class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t">
                      <div class="flex items-center gap-2 flex-wrap">
                        <span style="color: var(--text-muted);" class="inline-flex items-center gap-1 text-[10.5px] font-semibold">
                          ${ICONS.lock}<span>Bảo mật PIN</span>
                        </span>
                        <button type="button" onclick="adminProActions.resetMemberPinDefault('${escapeHtml(m.id)}')" style="background-color: var(--warning-soft); color: var(--warning);" class="h-7 px-3 rounded-[8px] border-0 font-bold text-[11px] cursor-pointer transition">Reset PIN về 1234</button>
                      </div>
                      <button type="button" onclick="window.asSaveMemberWithJoinYear('${escapeHtml(m.id)}')" style="background: var(--accent-grad);" class="h-8 px-4 rounded-[10px] border-0 text-white font-extrabold text-xs cursor-pointer transition">
                        Lưu thay đổi
                      </button>
                    </div>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderPricingAndColorsTabHtml() {
  const rates = state.ctpRatesConfig || {};
  const tc = state.themeConfig || {
    primaryColor: '#ea580c',
    dangerColor: '#dc2626',
    secondaryColor: '#f59e0b',
    fontFamily: 'Be Vietnam Pro',
    baseFontSize: '13'
  };
  const activeSeason = getActiveHomeSeasonTheme();
  const allRules = Array.isArray(state.customColorRules) ? state.customColorRules : [];
  const customRules = allRules
    .map((r, idx) => ({ ...r, _idx: idx }))
    .filter(r => !String(r?.id || '').startsWith('def_'));
  const pickedNewHex = state.adminNewColorHex || '#f4c29f';

  const defaultGroups = [
    { id: 'def_muine',   keyword: 'Mũi Né, Nha Trang, Tây Ninh', color: '#f4c29f' },
    { id: 'def_hotram',  keyword: 'Hồ Tràm, Vũng Tàu',           color: '#c9b8df' },
    { id: 'def_ninhchu', keyword: 'Ninh Chữ, Cam Ranh, Cưới, LK', color: '#9ec999' },
    { id: 'def_saigon',  keyword: 'Sài Gòn, SG, Củ Chi, TSN',    color: '#9ad0f0' },
    { id: 'def_hcm',     keyword: 'HCM, Cần Giờ, Nhà Bè',        color: '#bce3cf' },
    { id: 'def_cantho',  keyword: 'Cần Thơ, Bận',                color: '#f5dc82' },
    { id: 'def_dalat',   keyword: 'Đà Lạt, ĐL',                  color: '#d2e391' },
    { id: 'def_kega',    keyword: 'Kê Gà, Phú Quốc',             color: '#faeec7' },
    { id: 'def_longan',  keyword: 'Long An, Hà Nội, Đồng Nai',   color: '#cfd6dc' },
    { id: 'def_other',   keyword: 'Các địa điểm khác (Mặc định)', color: '#dce9fa', isOther: true }
  ];

  return `
    <div class="space-y-4 tabular-nums">
      <!-- BẬT / TẮT GIAO DIỆN DỊP ĐẶC BIỆT TRÊN TRANG CHỦ -->
      <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3.5">
        ${renderSectionHeadingHtml('Giao diện Dịp Đặc Biệt (Trang chủ)', `
          <span style="background-color: var(--accent-soft); color: var(--accent);" class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">
            Đồng bộ Cloud cho cả ekip
          </span>
        `)}
        <p style="color: var(--text-secondary);" class="text-[11.5px]">
          Chọn nhanh khung cảnh hiển thị trên thẻ <b>Ngày trống</b> ở Trang chủ (Noel, Tết, Trung Thu, Halloween, Mùa Hè hoặc Tắt về tối giản). Chạm để áp dụng ngay.
        </p>

        <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          ${SEASONAL_THEME_OPTIONS.map(opt => {
            const isActive = activeSeason === opt.id;
            return `
              <button
                type="button"
                onclick="window.asSetHomeSeasonTheme && window.asSetHomeSeasonTheme('${opt.id}')"
                style="background-color: ${isActive ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; border: 1.5px solid ${isActive ? 'var(--accent)' : 'transparent'};"
                class="p-2.5 rounded-[15px] text-left cursor-pointer transition flex flex-col justify-between gap-2 active:scale-[0.98]"
              >
                <div class="flex items-center justify-between gap-1">
                  <span style="background: ${opt.preview};" class="w-7 h-7 rounded-[9px] inline-flex items-center justify-center text-[13px] shadow-xs shrink-0">${opt.icon}</span>
                  ${isActive ? `<span style="background: var(--accent-grad);" class="px-1.5 py-[1px] rounded-full text-[8.5px] font-black text-white">BẬT</span>` : ''}
                </div>
                <div class="min-w-0">
                  <div style="color: ${isActive ? 'var(--accent)' : 'var(--text-primary)'};" class="text-[11.5px] font-extrabold truncate">${opt.label}</div>
                  <div style="color: var(--text-muted);" class="text-[9.5px] leading-tight mt-0.5 line-clamp-2">${opt.desc}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <!-- THEME CONFIG -->
      <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3.5">
        ${renderSectionHeadingHtml('Giao diện & Font chữ toàn App (Theme Config)', `
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="adminProActions.resetThemeConfig()" style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="h-8 px-3 rounded-[10px] border-0 font-bold text-xs cursor-pointer transition">Khôi phục</button>
            <button type="button" onclick="adminProActions.saveThemeConfig()" style="background: var(--accent-grad);" class="h-8 px-3.5 rounded-[10px] border-0 text-white font-extrabold text-xs cursor-pointer transition">Lưu giao diện</button>
          </div>
        `)}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div style="background-color: var(--bg-subtle);" class="flex items-center justify-between gap-2 p-3 rounded-[13px]">
            <span style="color: var(--text-primary);" class="font-bold">Màu nút chính (Accent)</span>
            <input id="adm-th-primary" type="color" value="${escapeHtml(tc.primaryColor || '#ea580c')}" class="w-8 h-7 rounded-[7px] border-0 cursor-pointer bg-transparent" />
          </div>
          <div style="background-color: var(--bg-subtle);" class="flex items-center justify-between gap-2 p-3 rounded-[13px]">
            <span style="color: var(--text-primary);" class="font-bold">Màu nút NỔ SHOW</span>
            <input id="adm-th-danger" type="color" value="${escapeHtml(tc.dangerColor || '#dc2626')}" class="w-8 h-7 rounded-[7px] border-0 cursor-pointer bg-transparent" />
          </div>
          <div style="background-color: var(--bg-subtle);" class="flex items-center justify-between gap-2 p-3 rounded-[13px]">
            <span style="color: var(--text-primary);" class="font-bold">Màu nút phụ / Note chi</span>
            <input id="adm-th-secondary" type="color" value="${escapeHtml(tc.secondaryColor || '#f59e0b')}" class="w-8 h-7 rounded-[7px] border-0 cursor-pointer bg-transparent" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span style="color: var(--text-muted);" class="text-[11px] font-bold">Font chữ toàn App:</span>
            <select id="adm-th-font" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full mt-1 h-9 px-3 border-0 rounded-[11px] font-bold focus:outline-none">
              ${['Be Vietnam Pro', 'Inter', 'System UI'].map(f => `<option value="${f}" ${(tc.fontFamily || 'Be Vietnam Pro') === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div>
            <span style="color: var(--text-muted);" class="text-[11px] font-bold">Cỡ chữ cơ bản:</span>
            <select id="adm-th-size" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full mt-1 h-9 px-3 border-0 rounded-[11px] font-bold focus:outline-none">
              <option value="12" ${String(tc.baseFontSize) === '12' ? 'selected' : ''}>Nhỏ gọn (12px)</option>
              <option value="13" ${String(tc.baseFontSize || '13') === '13' ? 'selected' : ''}>Chuẩn (13px)</option>
              <option value="14" ${String(tc.baseFontSize) === '14' ? 'selected' : ''}>Lớn dễ đọc (14px)</option>
            </select>
          </div>
        </div>
      </div>

      <!-- ĐƠN GIÁ CTP -->
      <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3.5">
        ${renderSectionHeadingHtml('Đơn giá CTP mặc định', `
          <button type="button" onclick="adminProActions.saveCtpRates()" style="background: var(--accent-grad);" class="h-8 px-3.5 rounded-[10px] border-0 text-white font-extrabold text-xs cursor-pointer transition">Lưu đơn giá</button>
        `)}
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          ${[
            ['adm-r-quay1', 'Quay 1 ngày', rates.quay1Day || 1500000],
            ['adm-r-quayN', 'Quay từ 2 ngày', rates.quayMultiDay || 1200000],
            ['adm-r-chup1', 'Chụp 1 ngày', rates.chup1Day || 1500000],
            ['adm-r-chupN', 'Chụp từ 2 ngày', rates.chupMultiDay || 1200000],
            ['adm-r-dung', 'Dựng Video', rates.dung || 1000000],
            ['adm-r-flycam', 'Flycam', rates.flycam || 1000000],
            ['adm-r-lamhinh', 'Làm hình', rates.lamhinh || 300000],
            ['adm-r-gimbal', 'Gimbal', rates.gimbal || 200000]
          ].map(([id, lbl, val]) => `
            <div style="background-color: var(--bg-subtle);" class="p-2.5 rounded-[13px]">
              <span style="color: var(--text-muted);" class="text-[10.5px] font-bold block">${lbl}</span>
              <input id="${id}" type="text" value="${Number(val).toLocaleString('vi-VN')}" style="color: var(--text-primary);" class="w-full mt-1 bg-transparent border-0 font-extrabold text-[13px] focus:outline-none" />
            </div>
          `).join('')}
        </div>
      </div>

      <!-- MÀU ĐỊA ĐIỂM -->
      <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3.5">
        ${renderSectionHeadingHtml('Màu địa điểm trên Bảng Công Tác', `
          <button type="button" onclick="adminProActions.saveAndApplyColors()" style="background: var(--accent-grad);" class="h-8 px-3.5 rounded-[10px] border-0 text-white font-extrabold text-xs cursor-pointer transition">Lưu &amp; Áp Dụng</button>
        `)}

        <div style="background-color: var(--bg-subtle);" class="p-3.5 rounded-[15px] space-y-2.5">
          <div class="flex gap-2">
            <input id="adm-new-col-kw" type="text" placeholder="Thêm địa điểm mới (VD: Đi ăn đám cưới, Măng Đen...)" style="background-color: var(--bg-surface); color: var(--text-primary);" class="flex-1 h-9 px-3 border-0 rounded-[10px] font-semibold text-xs focus:outline-none" />
            <input id="adm-new-col-hex" type="color" value="${pickedNewHex}" onchange="adminProActions.pickNewColorSwatch(this.value)" class="w-9 h-9 rounded-[10px] border-0 cursor-pointer shrink-0 bg-transparent" />
            <button type="button" onclick="adminProActions.addColorRule()" style="background-color: var(--hero-bg);" class="h-9 px-4 rounded-[10px] border-0 text-white font-bold text-xs shrink-0 cursor-pointer">Thêm</button>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span style="color: var(--text-muted);" class="text-[10.5px] font-semibold mr-1">Chọn nhanh:</span>
            ${ADMIN_SWATCH_COLORS_30.map(hex => `
              <button type="button" onclick="adminProActions.pickNewColorSwatch('${hex}')" title="${hex}"
                style="background:${hex}"
                class="w-4 h-4 rounded-full border ${pickedNewHex.toLowerCase() === hex.toLowerCase() ? 'ring-2 ring-orange-500 border-white scale-110' : 'border-black/15'} transition-transform cursor-pointer"></button>
            `).join('')}
          </div>
        </div>

        <div class="space-y-1.5">
          <div style="color: var(--text-muted);" class="text-[10.5px] font-extrabold uppercase tracking-wider">Địa điểm tùy chỉnh riêng (${customRules.length})</div>
          ${customRules.length > 0 ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              ${customRules.map(r => `
                <div style="background:${r.color}" class="px-2.5 py-1.5 rounded-[11px] border border-black/10 flex items-center gap-2">
                  <input type="color" value="${r.color}" onchange="adminProActions.updateColorRule(${r._idx}, 'color', this.value)" class="w-5 h-5 rounded-full border cursor-pointer shrink-0 bg-transparent" />
                  <input type="text" value="${escapeHtml(r.keyword || '')}" oninput="adminProActions.updateColorRule(${r._idx}, 'keyword', this.value)" class="flex-1 min-w-0 px-2 py-0.5 rounded-[6px] bg-white/90 font-bold text-slate-900 text-[11.5px] border-0" />
                  <button type="button" onclick="adminProActions.removeColorRule(${r._idx})" class="w-5 h-5 rounded-[6px] bg-white/90 hover:bg-white text-rose-600 font-bold text-[10px] shrink-0 border-0 cursor-pointer">✕</button>
                </div>
              `).join('')}
            </div>
          ` : `<div style="color: var(--text-muted);" class="text-[11px] italic px-1">Chưa có địa điểm tùy chỉnh riêng.</div>`}
        </div>

        <div style="border-color: var(--border-subtle);" class="pt-3 border-t space-y-2">
          <div style="color: var(--text-muted);" class="text-[10.5px] font-extrabold uppercase tracking-wider">Bảng màu mặc định</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${defaultGroups.map(g => {
              const edited = allRules.find(r => r?.id === g.id);
              const curColor = edited ? edited.color : g.color;
              const curKw = edited ? edited.keyword : g.keyword;
              return `
                <div style="background:${curColor}" class="px-2.5 py-1.5 rounded-[11px] border border-black/10 flex items-center gap-2">
                  <input type="color" value="${curColor}" onchange="adminProActions.updateDefaultColorGroup('${g.id}', 'color', this.value, '${escapeHtml(g.keyword)}', '${g.color}')" class="w-5 h-5 rounded-full border cursor-pointer shrink-0 bg-transparent" />
                  ${g.isOther
                    ? `<span class="flex-1 px-2 py-0.5 rounded-[6px] bg-white/85 font-semibold text-slate-700 text-[11.5px] truncate">${escapeHtml(g.keyword)}</span>`
                    : `<input type="text" value="${escapeHtml(curKw)}" oninput="adminProActions.updateDefaultColorGroup('${g.id}', 'keyword', this.value, '${escapeHtml(g.keyword)}', '${g.color}')" class="flex-1 min-w-0 px-2 py-0.5 rounded-[6px] bg-white/90 font-bold text-slate-900 text-[11.5px] border-0" />`
                  }
                  ${edited ? `<button type="button" title="Khôi phục màu gốc" onclick="adminProActions.resetDefaultColorGroup('${g.id}')" class="w-5 h-5 rounded-[6px] bg-white/90 hover:bg-white text-slate-700 flex items-center justify-center shrink-0 border-0 cursor-pointer">${ICONS.reset}</button>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

function isAdminMonthLockedDirect(year, month) {
  const lm = state.lockedMonths;
  const key = `${year}-${Number(month)}`;
  const paddedKey = `${year}-${String(Number(month)).padStart(2, '0')}`;
  if (Array.isArray(lm)) {
    return lm.includes(key) || lm.includes(paddedKey);
  }
  if (lm && typeof lm === 'object') {
    return Boolean(lm[key] || lm[paddedKey]);
  }
  return Boolean(isYearMonthLocked(year, month));
}

function renderSystemTabHtml() {
  const lockYear = Number(state.adminLockViewYear) || 2026;
  const lockedCountInYear = [1,2,3,4,5,6,7,8,9,10,11,12].filter(m => isAdminMonthLockedDirect(lockYear, m)).length;
  const trash = state.deletedShowsTrash || [];
  const bc = state.studioBroadcast || { enabled: false, text: '' };
  const curLogo = getAdminLogoSrc();

  return `
    <div class="space-y-4 tabular-nums">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3">
          ${renderSectionHeadingHtml('Logo thương hiệu Studio')}
          <div class="flex items-center gap-3 flex-wrap pt-1">
            <div style="background-color: var(--hero-bg);" class="w-12 h-12 rounded-[14px] flex items-center justify-center overflow-hidden shrink-0">
              <img src="${escapeHtml(curLogo)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Logo" class="w-full h-full object-cover" />
            </div>
            <button type="button" onclick="adminProActions.triggerLogoUpload()" style="background: var(--accent-grad);" class="h-9 px-4 rounded-[11px] border-0 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition">
              ${ICONS.upload}<span>Chọn ảnh logo mới</span>
            </button>
            ${state.customLogoDataUrl ? `<button type="button" onclick="adminProActions.resetLogoDefault()" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-9 px-3.5 rounded-[11px] border-0 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition">${ICONS.reset}<span>Mặc định</span></button>` : ''}
            <input id="adm-logo-file-input" type="file" accept="image/*" onchange="adminProActions.handleLogoUpload(this)" class="hidden" />
          </div>
        </div>

        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3">
          ${renderSectionHeadingHtml('Sao lưu & Backup dữ liệu (.JSON)')}
          <div class="flex flex-wrap gap-2 pt-1">
            <button type="button" onclick="adminProActions.exportFullJsonBackup()" style="background: var(--accent-grad);" class="h-9 px-3.5 rounded-[11px] border-0 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition">
              ${ICONS.download}<span>Tải Backup</span>
            </button>
            <button type="button" onclick="adminProActions.triggerRestoreJsonFile()" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-9 px-3.5 rounded-[11px] border-0 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition">
              ${ICONS.upload}<span>Khôi phục JSON</span>
            </button>
            <button type="button" onclick="adminProActions.copyFullJsonToClipboard()" style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="h-9 px-3.5 rounded-[11px] border-0 font-bold text-xs cursor-pointer transition">Copy JSON</button>
            <input id="adm-restore-json-input" type="file" accept=".json,application/json" onchange="adminProActions.handleRestoreJsonFile(this)" class="hidden" />
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3">
          ${renderSectionHeadingHtml('Khóa bảo trì (Maintenance Mode)', `
            <span style="${state.readonlyMaintenanceMode ? 'background-color: var(--danger-soft); color: var(--danger);' : 'background-color: var(--ok-soft); color: var(--ok);'}" class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">
              ${state.readonlyMaintenanceMode ? 'ĐANG BẢO TRÌ' : 'HOẠT ĐỘNG'}
            </span>
          `)}
          <p style="color: var(--text-secondary);" class="text-[11.5px]">Bật khi cần hiển thị màn hình bảo trì toàn trang cho thành viên trong lúc đối soát dữ liệu (Admin vẫn thao tác bình thường).</p>
          <input
            id="adm-maint-note-inp"
            type="text"
            value="${escapeHtml(state.studioBroadcast?.maintenanceNote || '')}"
            placeholder="Ghi chú bảo trì (VD: Đối soát công nợ T12 • Mở lại lúc 14:00)..."
            style="background-color: var(--bg-subtle); color: var(--text-primary);"
            class="w-full h-9 px-3 rounded-[11px] border-0 font-semibold text-xs focus:outline-none"
          />
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="adminProActions.toggleMaintenanceMode()" style="background: ${state.readonlyMaintenanceMode ? 'var(--ok)' : 'var(--danger)'};" class="h-9 px-4 rounded-[11px] border-0 font-bold text-xs text-white inline-flex items-center gap-1.5 transition cursor-pointer">
              ${state.readonlyMaintenanceMode ? `${ICONS.unlock}<span>Tắt khóa bảo trì</span>` : `${ICONS.lock}<span>Bật khóa bảo trì</span>`}
            </button>
            <button type="button" onclick="adminProActions.saveMaintenanceNote()" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-9 px-3.5 rounded-[11px] border-0 font-bold text-xs transition cursor-pointer">
              Lưu ghi chú
            </button>
          </div>
        </div>

        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3">
          ${renderSectionHeadingHtml('Bật / Ẩn năm hiển thị')}
          <p style="color: var(--text-secondary);" class="text-[11.5px]">Chọn các năm xuất hiện trên thanh chọn đầu ứng dụng.</p>
          <div class="flex flex-wrap gap-1.5">
            ${ALL_YEARS.map(yr => `<button type="button" onclick="adminProActions.toggleYear(${yr})" style="${state.visibleYears.includes(yr) ? 'background: var(--accent-grad); color: #ffffff;' : 'background-color: var(--bg-subtle); color: var(--text-secondary);'}" class="h-8 px-3.5 rounded-[10px] border-0 font-extrabold text-xs cursor-pointer transition">${yr}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3">
          ${renderSectionHeadingHtml(`Khóa sổ tháng (${lockYear})`, `
            <div class="flex items-center gap-1.5">
              ${lockedCountInYear > 0 ? `<span style="background-color: var(--danger-soft); color: var(--danger);" class="px-2 py-0.5 rounded-full text-[10px] font-extrabold">Đã khóa ${lockedCountInYear}/12</span>` : ''}
              <div style="background-color: var(--bg-subtle);" class="flex gap-1 p-0.5 rounded-[9px]">
                ${ALL_YEARS.map(yr => `<button type="button" onclick="adminProActions.setLockViewYear(${yr})" style="${lockYear === yr ? 'background-color: var(--bg-surface); color: var(--text-primary);' : 'background: transparent; color: var(--text-muted);'}" class="px-2 py-0.5 rounded-[7px] border-0 text-[10.5px] font-bold cursor-pointer">${yr}</button>`).join('')}
              </div>
            </div>
          `)}
          <div class="grid grid-cols-6 gap-1.5">
            ${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => {
              const locked = isAdminMonthLockedDirect(lockYear, m);
              return `<button type="button" onclick="adminProActions.toggleLockMonthAdmin(${m})" title="${locked ? `Tháng ${m}/${lockYear} đang khóa — bấm để mở` : `Bấm để khóa sổ Tháng ${m}/${lockYear}`}" style="${locked ? 'background-color: var(--danger); color: #ffffff;' : 'background-color: var(--bg-subtle); color: var(--text-primary);'}" class="h-8 rounded-[10px] border-0 font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer transition">${locked ? ICONS.lock : ICONS.unlock}<span>T${m}</span></button>`;
            }).join('')}
          </div>
        </div>

        <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-3">
          ${renderSectionHeadingHtml('Thông báo ghim đầu App', `
            <span style="${bc.enabled ? 'background-color: var(--accent-soft); color: var(--accent);' : 'background-color: var(--bg-subtle); color: var(--text-muted);'}" class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">${bc.enabled ? 'ĐANG PHÁT' : 'ĐANG TẮT'}</span>
          `)}
          <input id="adm-broadcast-inp" type="text" value="${escapeHtml(bc.text || '')}" placeholder="VD: Chốt bill CTP tháng trước ngày 03..." style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-3 rounded-[11px] border-0 font-semibold text-xs focus:outline-none" />
          <div class="flex gap-2">
            <button type="button" onclick="adminProActions.publishBroadcast()" style="background: var(--accent-grad);" class="flex-1 h-9 rounded-[11px] border-0 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition">
              ${ICONS.bell}<span>Lưu &amp; phát ngay</span>
            </button>
            ${bc.enabled ? `<button type="button" onclick="adminProActions.disableBroadcast()" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-9 px-3.5 rounded-[11px] border-0 font-bold text-xs cursor-pointer transition">Tắt</button>` : ''}
          </div>
        </div>
      </div>

      <div style="background-color: var(--bg-surface); border-color: var(--border-subtle); box-shadow: var(--shadow-card);" class="rounded-[20px] p-4 sm:p-5 border space-y-2.5">
        ${renderSectionHeadingHtml(`Thùng rác khôi phục show đã xóa (${trash.length})`)}
        <div class="space-y-1.5 max-h-44 overflow-y-auto custom-scroll">
          ${trash.length === 0
            ? `<div style="color: var(--text-muted);" class="text-xs py-2">Thùng rác trống.</div>`
            : trash.map(sh => `
                <div style="background-color: var(--bg-subtle);" class="p-2.5 rounded-[12px] flex items-center justify-between gap-2 text-xs">
                  <span style="color: var(--text-primary);" class="font-bold truncate">${escapeHtml(sh.location)} <span style="color: var(--text-muted);" class="font-normal">(${escapeHtml(formatDayMonth(sh.startDate))})</span></span>
                  <button type="button" onclick="adminProActions.restoreDeletedShow('${escapeHtml(sh.id)}')" style="background: var(--accent-grad);" class="h-7 px-3 rounded-[9px] border-0 text-white font-bold text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer">
                    ${ICONS.reset}<span>Khôi phục</span>
                  </button>
                </div>
              `).join('')}
        </div>
      </div>
    </div>
  `;
}

export function renderAdminPortalHtml() {
  const isDark = isDarkModeActive();
  const curLogo = getAdminLogoSrc();

  // Màn hình đăng nhập Admin đồng bộ Obsidian + Sunset Coral
  if (!state.isAdminMode) {
    return `
      <div
        style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary); padding-top: max(18px, env(safe-area-inset-top)); padding-bottom: max(18px, env(safe-area-inset-bottom)); background-image: radial-gradient(circle at 86% 14%, rgba(249, 115, 22, 0.14), transparent 44%), radial-gradient(circle at 12% 88%, rgba(220, 38, 38, 0.08), transparent 44%);"
        class="as-admin-portal w-full h-[100dvh] flex items-center justify-center p-4 tabular-nums"
      >
        <div
          style="background-color: var(--bg-elevated); border: 1px solid var(--border-default); box-shadow: var(--shadow-card);"
          class="w-full max-w-[380px] rounded-[24px] p-6 space-y-4 relative overflow-hidden"
        >
          <span aria-hidden="true" class="pointer-events-none select-none absolute -right-4 -top-4 text-[82px] font-black tracking-tighter leading-none opacity-[0.04] rotate-[16deg]">A×S</span>

          <div class="relative z-10 flex items-center gap-3">
            <img src="${escapeHtml(curLogo)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Logo" class="w-10 h-10 rounded-[12px] object-cover bg-zinc-900 shrink-0" />
            <div>
              <h2 class="font-extrabold text-[15px] uppercase tracking-wide leading-tight">Studio Control</h2>
              <div style="color: var(--accent);" class="text-[11px] font-bold">Đăng nhập quản trị hệ thống</div>
            </div>
          </div>

          ${state.adminLoginInput.error ? `<div style="background-color: var(--danger-soft); color: var(--danger);" class="px-3 py-2 rounded-[11px] text-xs font-bold">${escapeHtml(state.adminLoginInput.error)}</div>` : ''}

          <div class="relative z-10 space-y-2.5">
            <input type="email" value="${escapeHtml(state.adminLoginInput.email)}" placeholder="Email Admin" oninput="state.adminLoginInput.email = this.value" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 border-0 rounded-[12px] text-xs font-semibold focus:outline-none" />
            <input type="password" value="${escapeHtml(state.adminLoginInput.password)}" placeholder="Mật khẩu Firebase Auth" oninput="state.adminLoginInput.password = this.value" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 border-0 rounded-[12px] text-xs font-semibold focus:outline-none" />
          </div>

          <div class="relative z-10 space-y-2 pt-1">
            <button type="button" onclick="appActions.submitBackendAdminLogin()" style="background: var(--accent-grad);" class="w-full h-10 rounded-[12px] border-0 text-white font-extrabold text-xs cursor-pointer transition active:scale-[0.98]">Đăng Nhập Quản Trị</button>
            <button type="button" onclick="appActions.exitBackendPortal()" style="color: var(--text-muted);" class="w-full h-8 bg-transparent border-0 text-[11.5px] font-semibold cursor-pointer hover:opacity-80">← Quay lại Lịch Show</button>
          </div>
        </div>
      </div>
    `;
  }

  const membersSorted = getSortedMembers();
  const filteredShows = getFilteredAdminShows();
  const curAdminTab = state.adminTab || 'overview';

  const navGroups = [
    {
      heading: 'MAIN',
      items: [
        { id: 'overview', label: 'Tổng Quan', icon: ICONS.dashboard },
        { id: 'activity', label: 'Hoạt Động', icon: ICONS.activity }
      ]
    },
    {
      heading: 'QUẢN LÝ',
      items: [
        { id: 'crew',    label: 'Nhân Sự',   icon: ICONS.users },
        { id: 'pricing', label: 'Thiết Lập', icon: ICONS.layers }
      ]
    },
    {
      heading: 'HỆ THỐNG',
      items: [
        { id: 'system',  label: 'Hệ Thống',  icon: ICONS.shield }
      ]
    }
  ];

  const flatTabs = navGroups.flatMap(g => g.items);

  let bodyHtml = '';
  if (curAdminTab === 'activity') bodyHtml = renderActivityTabHtml(filteredShows);
  else if (curAdminTab === 'crew') bodyHtml = renderCrewTabHtml(membersSorted);
  else if (curAdminTab === 'pricing') bodyHtml = renderPricingAndColorsTabHtml();
  else if (curAdminTab === 'system') bodyHtml = renderSystemTabHtml();
  else bodyHtml = renderOverviewTabHtml(membersSorted);

  return `
    <div style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary);" class="as-admin-portal w-full h-[100dvh] flex flex-col lg:flex-row overflow-hidden">
      <!-- VERTICAL LEFT SIDEBAR (DESKTOP) -->
      <aside style="background-color: var(--bg-surface); border-color: var(--border-subtle);" class="hidden lg:flex w-60 shrink-0 border-r flex-col justify-between">
        <div class="p-4 space-y-5">
          <div style="border-color: var(--border-subtle);" class="flex items-center gap-2.5 px-2 pt-1 pb-3.5 border-b">
            <img src="${escapeHtml(curLogo)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Action x Say" class="w-9 h-9 rounded-[11px] object-cover bg-zinc-900 shrink-0" />
            <div class="min-w-0 leading-tight">
              <div class="font-extrabold text-[13.5px] tracking-tight truncate">STUDIO CONTROL</div>
              <div style="color: var(--accent);" class="text-[10.5px] font-bold truncate">Action × Say</div>
            </div>
          </div>

          <div class="space-y-4">
            ${navGroups.map(group => `
              <div class="space-y-1">
                <div style="color: var(--text-muted);" class="px-3 pb-1 text-[9.5px] font-extrabold uppercase tracking-[0.14em]">${group.heading}</div>
                ${group.items.map(t => {
                  const isAct = curAdminTab === t.id;
                  return `
                    <button
                      type="button"
                      onclick="adminProActions.setAdminTab('${t.id}')"
                      style="background-color: ${isAct ? 'var(--accent-soft)' : 'transparent'}; color: ${isAct ? 'var(--accent)' : 'var(--text-secondary)'};"
                      class="w-full flex items-center gap-3 px-3 py-2.5 rounded-[12px] border-0 text-xs cursor-pointer transition ${isAct ? 'font-extrabold' : 'font-semibold hover:opacity-85'}"
                    >
                      <span class="shrink-0">${t.icon}</span>
                      <span>${t.label}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            `).join('')}
          </div>
        </div>

        <div style="border-color: var(--border-subtle);" class="p-4 border-t space-y-2">
          <button type="button" onclick="adminProActions.exportFullJsonBackup()" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-3 rounded-[11px] border-0 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition">
            <span>${ICONS.download}</span>
            <span>Backup JSON</span>
          </button>
          <button type="button" onclick="appActions.exitBackendPortal()" style="background-color: var(--hero-bg);" class="w-full h-9 px-3 rounded-[11px] border-0 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition">
            <span>← Quay lại Lịch Show</span>
          </button>
        </div>
      </aside>

      <!-- MAIN RIGHT SHELL -->
      <div class="flex-1 min-w-0 min-h-0 flex flex-col">
        <header style="padding-top: max(10px, env(safe-area-inset-top)); background-color: var(--bg-header); border-color: var(--border-subtle);" class="border-b px-3 sm:px-6 pb-2.5 shrink-0 flex items-center justify-between gap-2 tabular-nums">
          <div class="flex items-center gap-2 min-w-0">
            <img src="${escapeHtml(curLogo)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Logo" class="lg:hidden w-8 h-8 rounded-[10px] object-cover bg-zinc-900 shrink-0" />
            <div class="min-w-0 flex flex-col lg:flex-row lg:items-center lg:gap-2.5">
              <h1 class="lg:hidden font-extrabold text-[12px] leading-tight tracking-tight truncate">ADMIN</h1>
              <span style="background-color: var(--accent-soft); color: var(--accent);" class="mt-0.5 lg:mt-0 inline-flex items-center w-fit px-2 lg:px-2.5 py-[1px] lg:py-0.5 rounded-full font-extrabold text-[10px] lg:text-[11px] shrink-0 whitespace-nowrap">
                ${(state.shows || []).length.toLocaleString('vi-VN')} Shows
              </span>
              <span style="color: var(--text-muted);" class="text-[11px] font-medium hidden sm:inline truncate">Action Media × Say Studios • Hệ thống điều hành trung tâm</span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              type="button"
              onclick="appActions.toggleThemeMode()"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="w-8 h-8 rounded-full border-0 text-xs inline-flex items-center justify-center shrink-0 cursor-pointer transition"
              title="Đổi giao diện Sáng / Tối"
            >
              <i class="fa-regular ${isDark ? 'fa-sun text-amber-300' : 'fa-moon'}"></i>
            </button>
            <button type="button" onclick="adminProActions.exportFullJsonBackup()" title="Tải Backup JSON" aria-label="Backup JSON" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="lg:hidden w-8 h-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer transition">
              ${ICONS.download}
            </button>
            <button type="button" onclick="appActions.logoutAdminToNormalUser()" style="background-color: var(--danger-soft); color: var(--danger);" class="h-8 px-3 rounded-[10px] border-0 font-extrabold text-[11px] lg:text-xs whitespace-nowrap cursor-pointer transition">
              <span class="sm:hidden">Thoát</span>
              <span class="hidden sm:inline">Đăng xuất Admin</span>
            </button>
            <button type="button" onclick="appActions.exitBackendPortal()" style="background: var(--accent-grad);" class="h-8 px-3 rounded-[10px] border-0 text-white font-extrabold text-[11px] lg:text-xs whitespace-nowrap cursor-pointer transition">← Về App</button>
          </div>
        </header>

        <div
          id="as-admin-scroll-body"
          onscroll="window.asHandleAdminDockScroll && window.asHandleAdminDockScroll(this)"
          class="flex-1 min-h-0 overflow-y-auto custom-scroll p-3.5 sm:p-6 text-xs pb-24 lg:pb-12"
        >
          <div class="max-w-7xl mx-auto">
            ${bodyHtml}
          </div>
        </div>
      </div>

      <!-- MOBILE FLOATING BOTTOM DOCK ĐỒNG BỘ APP -->
      <div
        id="as-admin-mobile-dock"
        role="navigation"
        aria-label="Điều hướng Admin"
        style="padding-bottom: max(6px, env(safe-area-inset-bottom));"
        class="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-2.5 pt-1 pointer-events-none transition-all duration-200 ease-out"
      >
        <div
          style="background-color: var(--bg-elevated); border-color: var(--border-default); box-shadow: var(--shadow-dock);"
          class="pointer-events-auto max-w-md mx-auto backdrop-blur-md border rounded-[18px] px-1.5 py-1.5 grid grid-cols-5 gap-1"
        >
          ${flatTabs.map(t => {
            const isAct = curAdminTab === t.id;
            return `
              <button
                type="button"
                onclick="adminProActions.setAdminTab('${t.id}')"
                style="background-color: ${isAct ? 'var(--accent-soft)' : 'transparent'}; color: ${isAct ? 'var(--accent)' : 'var(--text-muted)'};"
                class="flex flex-col items-center justify-center py-1.5 px-0.5 rounded-[12px] border-0 transition-all cursor-pointer active:scale-95 ${isAct ? 'font-extrabold' : 'font-semibold'}"
              >
                <span>${t.icon}</span>
                <span class="text-[9.5px] leading-none mt-1 tracking-tight truncate max-w-full">${t.label}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      ${renderAdminInspectModalHtml()}
    </div>
  `;
}
