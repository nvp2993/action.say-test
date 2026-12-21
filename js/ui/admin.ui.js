import { state } from '../state/store.js';
import { ALL_YEARS, ADMIN_SWATCH_COLORS_30 } from '../config/constants.js';
import { escapeHtml, getMember, getSortedMembers, formatDayMonth } from '../utils/helpers.js';
import { isYearMonthLocked } from '../services/show.service.js';

const DEFAULT_STUDIO_LOGO = './assets/logo.png';
const FALLBACK_LOGO_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f172a'/%3E%3Ctext x='32' y='40' text-anchor='middle' font-family='Arial,sans-serif' font-weight='900' font-size='22' fill='%23fbbf24'%3EA%C3%97S%3C/text%3E%3C/svg%3E";

const PAGE_SIZE_SHOWS = 100;
const DEFAULT_TIMELINE_PAGE_SIZE = 50;

const CREW_DISTINCT_PALETTE = [
  '#0d9488',
  '#2563eb',
  '#e11d48',
  '#d97706',
  '#7c3aed',
  '#059669',
  '#db2777',
  '#0284c7',
  '#4f46e5',
  '#65a30d',
  '#ea580c',
  '#0891b2',
  '#9333ea'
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
  trendUp: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`,
  edit: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM5.92 19H5v-.92l9.06-9.06.92.92L5.92 19zM20.71 5.63l-2.34-2.34c-.2-.2-.45-.29-.71-.29s-.51.1-.7.29l-1.83 1.83 3.75 3.75 1.83-1.83c.39-.39.39-1.02 0-1.41z"/></svg>`,
  trash: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM8 9h8v10H8V9zm7.5-5l-1-1h-5l-1 1H5v2h14V4h-3.5z"/></svg>`,
  lock: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C9.243 2 7 4.243 7 7v3H6c-1.103 0-2 .897-2 2v8c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2v-8c0-1.103-.897-2-2-2h-1V7c0-2.757-2.243-5-5-5zm6 10 .002 8H6v-8h12zm-9-2V7c0-1.654 1.346-3 3-3s3 1.346 3 3v3H9z"/></svg>`,
  unlock: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M17 8V7c0-2.757-2.243-5-5-5S7 4.243 7 7v3H6c-1.103 0-2 .897-2 2v8c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2v-8c0-1.103-.897-2-2-2H9V7c0-1.654 1.346-3 3-3s3 1.346 3 3v1h2zm1 4 .002 8H6v-8h12z"/></svg>`,
  download: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="m12 16 4-5h-3V4h-2v7H8z"/><path d="M20 18H4v-7H2v7c0 1.103.897 2 2 2h16c1.103 0 2-.897 2-2v-7h-2v7z"/></svg>`,
  upload: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M11 15h2V9h3l-4-5-4 5h3z"/><path d="M20 18H4v-7H2v7c0 1.103.897 2 2 2h16c1.103 0 2-.897 2-2v-7h-2v7z"/></svg>`,
  bell: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M19 13.586V10c0-3.217-2.185-5.927-5.145-6.742C13.562 2.52 12.846 2 12 2s-1.562.52-1.855 1.258C7.185 4.074 5 6.783 5 10v3.586l-1.707 1.707A.996.996 0 0 0 3 16v2a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-2a.996.996 0 0 0-.293-.707L19 13.586zM19 17H5v-.586l1.707-1.707A.996.996 0 0 0 7 14v-4c0-2.757 2.243-5 5-5s5 2.243 5 5v4c0 .266.105.52.293.707L19 16.414V17zm-7 5a2.98 2.98 0 0 0 2.818-2H9.182A2.98 2.98 0 0 0 12 22z"/></svg>`,
  search: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M10 18a7.952 7.952 0 0 0 4.897-1.688l4.396 4.396 1.414-1.414-4.396-4.396A7.952 7.952 0 0 0 18 10c0-4.411-3.589-8-8-8s-8 3.589-8 8 3.589 8 8 8zm0-14c3.309 0 6 2.691 6 6s-2.691 6-6 6-6-2.691-6-6 2.691-6 6-6z"/></svg>`,
  reset: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 16c1.671 0 3-1.331 3-3s-1.329-3-3-3-3 1.331-3 3 1.329 3 3 3z"/><path d="M20.817 11.186a8.94 8.94 0 0 0-1.355-3.219 9.053 9.053 0 0 0-2.43-2.43 8.95 8.95 0 0 0-3.219-1.355 9.028 9.028 0 0 0-1.838-.18V2L8 5l3.975 3V6.002c.484-.002.968.044 1.435.14a6.961 6.961 0 0 1 2.502 1.053 7.005 7.005 0 0 1 1.892 1.892A6.967 6.967 0 0 1 19 13a7.032 7.032 0 0 1-.55 2.725 7.11 7.11 0 0 1-.644 1.188 7.2 7.2 0 0 1-.858 1.039 7.028 7.028 0 0 1-3.536 1.907 7.13 7.13 0 0 1-2.822 0 6.961 6.961 0 0 1-2.503-1.054 7.002 7.002 0 0 1-1.89-1.89A6.996 6.996 0 0 1 5 13H3a9.02 9.02 0 0 0 1.539 5.034 9.096 9.096 0 0 0 2.428 2.428A8.95 8.95 0 0 0 12 22a9.09 9.09 0 0 0 1.814-.183 9.014 9.014 0 0 0 3.218-1.355 8.886 8.886 0 0 0 1.331-1.099 9.228 9.228 0 0 0 1.1-1.332A8.952 8.952 0 0 0 21 13a9.09 9.09 0 0 0-.183-1.814z"/></svg>`
};

function renderSectionHeadingHtml(title, rightHtml = '') {
  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <span class="w-[3px] h-3.5 rounded-full bg-[#38cab3] shrink-0"></span>
        <h3 class="text-[11.5px] font-bold uppercase tracking-wider text-[#22252f]">${escapeHtml(title)}</h3>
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

function resolveMemberPinValue(member) {
  if (!member) return '1234';
  const id = member.id;
  const fromStateHints = state.memberPinHints?.[id];
  const fromStatePins = state.memberPins?.[id];
  const fromMemberObj = member.pin || member.pinCode;
  const fromProfile = state.memberProfiles?.[id]?.pin;
  let fromStorage = '';
  try {
    const parsed = JSON.parse(localStorage.getItem('as_member_pin_hints_2026') || '{}');
    if (parsed && parsed[id]) fromStorage = parsed[id];
  } catch {}

  const raw = fromStateHints || fromStatePins || fromMemberObj || fromProfile || fromStorage || '1234';
  return String(raw).trim() || '1234';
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
  const ringColors = ['#f34343', '#38cab3', '#22c55e', '#f59e0b', '#38bdf8', '#ec4899', '#6366f1'];

  const visiblePages = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - curPage) <= 1) {
      visiblePages.push(p);
    } else if (visiblePages[visiblePages.length - 1] !== '...') {
      visiblePages.push('...');
    }
  }

  return `
    <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs flex flex-col space-y-3">
      ${renderSectionHeadingHtml(`Timeline lịch sử chỉnh sửa (${totalItems}/${allItems.length})`, `
        <span class="text-[11px] text-slate-400">Trang ${curPage}/${totalPages}</span>
      `)}

      <div class="flex flex-wrap items-center gap-2">
        <div class="relative flex-1 min-w-[180px]">
          <input
            id="adm-log-search-inp"
            type="text"
            value="${escapeHtml(state.adminLogSearch || '')}"
            oninput="state.adminLogSearch = this.value; state.adminLogPage = 1; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline('adm-log-search-inp');"
            placeholder="Tìm người sửa, địa điểm, thao tác..."
            class="w-full h-8 pl-8 pr-3 rounded-[5px] bg-white border border-[#eaedf1] text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#38cab3]"
          />
          <span class="text-slate-400 absolute left-2.5 top-2">${ICONS.search}</span>
        </div>

        <select
          onchange="state.adminLogActor = this.value; state.adminLogPage = 1; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
          class="h-8 px-2.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:border-[#38cab3]"
        >
          <option value="all" ${actorFilter === 'all' ? 'selected' : ''}>Tất cả nhân sự</option>
          ${actorOptions.map(name => `<option value="${escapeHtml(name)}" ${actorFilter === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
        </select>

        <select
          onchange="state.adminLogSource = this.value; state.adminLogPage = 1; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
          class="h-8 px-2.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:border-[#38cab3]"
        >
          <option value="all" ${sourceFilter === 'all' ? 'selected' : ''}>Tất cả nguồn</option>
          <option value="log" ${sourceFilter === 'log' ? 'selected' : ''}>Nhật ký chỉnh sửa</option>
          <option value="show" ${sourceFilter === 'show' ? 'selected' : ''}>Lịch sử Show</option>
        </select>

        <select
          onchange="state.adminLogPageSize = Number(this.value) || 50; state.adminLogPage = 1; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
          class="h-8 px-2.5 rounded-[5px] bg-white border border-[#eaedf1] text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:border-[#38cab3]"
        >
          <option value="30" ${pageSize === 30 ? 'selected' : ''}>30 / trang</option>
          <option value="50" ${pageSize === 50 ? 'selected' : ''}>50 / trang</option>
          <option value="100" ${pageSize === 100 ? 'selected' : ''}>100 / trang</option>
          <option value="9999" ${pageSize >= 9999 ? 'selected' : ''}>Hiện tất cả</option>
        </select>
      </div>

      <div class="max-h-[520px] overflow-y-auto custom-scroll pt-2 pr-1">
        ${pageItems.length === 0 ? `
          <div class="text-slate-400 py-10 text-center text-xs">Không tìm thấy lịch sử hoạt động phù hợp</div>
        ` : `
          <ol class="relative border-l border-[#eaedf1] ml-2.5 space-y-3">
            ${pageItems.map((item, idx) => {
              const ringColor = ringColors[(startIdx + idx) % ringColors.length];
              const isLog = item.source === 'log';
              return `
                <li class="ml-4 ${item.showId ? 'cursor-pointer hover:bg-[#f8f9fa] -mx-1.5 px-1.5 py-1 rounded-[5px] transition-colors' : 'py-0.5'}" ${item.showId ? `onclick="adminProActions.openInspectShow('${escapeHtml(item.showId)}')"` : ''}>
                  <span style="border-color: ${ringColor};" class="absolute -left-[6px] mt-1.5 w-2.5 h-2.5 rounded-full bg-white border-[2px]"></span>
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="text-xs font-bold text-[#22252f] truncate">${escapeHtml(item.actor)}</span>
                      <span class="px-1.5 py-[1px] rounded-[3px] text-[9px] font-bold shrink-0 ${isLog ? 'bg-[#38cab3]/15 text-[#22a08c]' : 'bg-[#eef0f7] text-slate-500'}">
                        ${isLog ? 'Log' : 'Show'}
                      </span>
                    </div>
                    <span class="text-[10.5px] text-slate-400 shrink-0">${escapeHtml(item.time)}</span>
                  </div>
                  <p class="text-[11px] text-slate-600 mt-0.5 leading-snug">${escapeHtml(item.text)}</p>
                </li>
              `;
            }).join('')}
          </ol>
        `}
      </div>

      ${totalPages > 1 ? `
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#eaedf1] text-xs tabular-nums">
          <span class="text-[11px] text-slate-400">
            Hiển thị ${startIdx + 1}–${Math.min(totalItems, startIdx + effectiveSize)} / ${totalItems} bản ghi
          </span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              ${curPage <= 1 ? 'disabled' : ''}
              onclick="state.adminLogPage = ${curPage - 1}; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
              class="px-2.5 h-7 rounded-[4px] border border-[#eaedf1] text-[11px] font-semibold transition ${curPage <= 1 ? 'bg-slate-50 text-slate-300 cursor-not-allowed' : 'bg-white hover:bg-slate-50 text-slate-700'}"
            >‹</button>
            ${visiblePages.map(p => p === '...'
              ? `<span class="px-1.5 text-slate-400 text-[11px]">…</span>`
              : `<button
                  type="button"
                  onclick="state.adminLogPage = ${p}; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
                  class="min-w-[28px] h-7 px-2 rounded-[4px] text-[11px] font-bold transition ${
                    p === curPage
                      ? 'bg-[#38cab3] text-white'
                      : 'bg-white hover:bg-slate-50 text-slate-600 border border-[#eaedf1]'
                  }"
                >${p}</button>`
            ).join('')}
            <button
              type="button"
              ${curPage >= totalPages ? 'disabled' : ''}
              onclick="state.adminLogPage = ${curPage + 1}; window.asRefreshAdminTimeline && window.asRefreshAdminTimeline();"
              class="px-2.5 h-7 rounded-[4px] border border-[#eaedf1] text-[11px] font-semibold transition ${curPage >= totalPages ? 'bg-slate-50 text-slate-300 cursor-not-allowed' : 'bg-white hover:bg-slate-50 text-slate-700'}"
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
    return `<div class="py-1.5 flex items-center justify-between text-xs"><span class="font-semibold text-slate-900">${escapeHtml(m.name)}</span><span class="text-[#0f766e] text-[11px]">${escapeHtml(r)}</span></div>`;
  }).join('');

  const extList = (sh.externalCrew || []).map((ext, idx) => {
    const label = String(ext?.name || '').trim() || `NS ${idx + 1}`;
    const r = Array.isArray(ext?.roles) && ext.roles.length ? ext.roles.join(', ') : 'Freelancer';
    return `<div class="py-1.5 flex items-center justify-between text-xs"><span class="font-semibold text-slate-800">${escapeHtml(label)} <span class="text-[10px] text-slate-400">(CTV)</span></span><span class="text-slate-500 text-[11px]">${escapeHtml(r)}</span></div>`;
  }).join('');

  const combinedCrewHtml = (crewList + extList) || '<div class="py-2 text-slate-400 text-xs">Chưa gán nhân sự</div>';
  const totalCrewCount = (sh.memberIds || []).length + (sh.externalCrew || []).length;

  return `
    <div onclick="adminProActions.closeInspectShow()" class="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div onclick="event.stopPropagation()" class="w-full max-w-md bg-white rounded-xl border border-[#eaedf1] p-5 space-y-3 text-xs shadow-2xl max-h-[88dvh] overflow-y-auto">
        <div class="flex items-start justify-between border-b border-[#eaedf1] pb-2.5">
          <div>
            <div class="flex items-center gap-2">
              <span class="w-[3px] h-3.5 rounded-full bg-[#38cab3]"></span>
              <span class="text-[10px] font-bold text-[#0f766e] uppercase tracking-wider">Chi tiết Show #${sh.stt || '-'}</span>
            </div>
            <h3 class="text-sm font-bold text-slate-900 mt-1">${escapeHtml(sh.location || '')} ${sh.partner ? `<span class="text-slate-400 font-normal text-xs">(${escapeHtml(sh.partner)})</span>` : ''}</h3>
          </div>
          <button type="button" onclick="adminProActions.closeInspectShow()" class="w-7 h-7 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 font-bold text-slate-600 flex items-center justify-center">✕</button>
        </div>

        <div class="divide-y divide-[#eaedf1] tabular-nums text-xs">
          <div class="py-1.5 flex justify-between"><span class="text-slate-400">Thời gian</span><span class="font-semibold text-slate-900">${escapeHtml(formatDayMonth(sh.startDate))}${sh.endDate && sh.endDate !== sh.startDate ? ' → ' + escapeHtml(formatDayMonth(sh.endDate)) : ''}</span></div>
          <div class="py-1.5 flex justify-between"><span class="text-slate-400">Chủ show</span><span class="font-semibold text-slate-900">${escapeHtml(ownerName)}</span></div>
          <div class="py-1.5 flex justify-between"><span class="text-slate-400">Người tạo</span><span class="font-semibold text-slate-900">${escapeHtml(creatorName)}</span></div>
        </div>

        <div>
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Ekip (${totalCrewCount} người)</div>
          <div class="divide-y divide-[#eaedf1]">${combinedCrewHtml}</div>
        </div>

        ${sh.note ? `<div class="p-2.5 rounded-lg bg-[#f8f9fa] border border-[#eaedf1] text-slate-600 text-[11.5px]"><b>Ghi chú:</b> ${escapeHtml(sh.note)}</div>` : ''}

        <div class="grid grid-cols-2 gap-2 pt-1.5">
          <button type="button" onclick="adminProActions.deleteShowFromAdmin('${escapeHtml(sh.id)}')" class="py-2 rounded-[5px] bg-[#f34343] hover:bg-[#dc2626] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition">
            ${ICONS.trash}<span>Xóa Show</span>
          </button>
          <button type="button" onclick="adminProActions.closeInspectShow()" class="py-2 rounded-[5px] bg-[#343a40] hover:bg-[#23272b] text-white font-semibold text-xs transition">Đóng</button>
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
    <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3.5">
      ${renderSectionHeadingHtml(`Danh sách toàn bộ Show (${totalItems})`, `
        <span class="text-[11px] text-slate-400">Trang ${curPage}/${totalPages} • ${PAGE_SIZE_SHOWS} show/trang</span>
      `)}

      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="relative w-full sm:w-64">
          <input
            type="text"
            value="${escapeHtml(state.adminSearch || '')}"
            oninput="state.adminTablePage = 1; adminProActions.setAdminSearch(this.value);"
            placeholder="Tìm địa điểm, chủ show, ekip..."
            class="w-full h-8 pl-8 pr-3 rounded-[5px] bg-white border border-[#eaedf1] text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#38cab3]"
          />
          <span class="text-slate-400 absolute left-2.5 top-2">${ICONS.search}</span>
        </div>

        <select
          onchange="state.adminTableScope = this.value; state.adminTablePage = 1; adminProActions.setAdminSearch(state.adminSearch || '');"
          class="h-8 px-3 rounded-[5px] bg-[#38cab3] text-white font-semibold text-xs cursor-pointer focus:outline-none"
        >
          ${scopeOptions.map(o => `<option value="${o.id}" class="bg-white text-slate-900" ${scope === o.id ? 'selected' : ''}>Lọc: ${o.label}</option>`).join('')}
        </select>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full border-collapse border border-[#eaedf1] text-xs tabular-nums">
          <thead>
            <tr class="bg-white text-[#22252f] font-bold text-[11.5px]">
              <th class="border border-[#eaedf1] py-2 px-2.5 text-center w-14">STT</th>
              <th class="border border-[#eaedf1] py-2 px-2.5 text-left whitespace-nowrap">Ngày chạy</th>
              <th class="border border-[#eaedf1] py-2 px-2.5 text-left">Địa điểm / Khách hàng</th>
              <th class="border border-[#eaedf1] py-2 px-2.5 text-left whitespace-nowrap">Chủ show</th>
              <th class="border border-[#eaedf1] py-2 px-2.5 text-left">Ê-kíp tham gia</th>
              <th class="border border-[#eaedf1] py-2 px-2.5 text-left whitespace-nowrap">Nguồn nhập</th>
              <th class="border border-[#eaedf1] py-2 px-2.5 text-center whitespace-nowrap">Trạng thái</th>
              <th class="border border-[#eaedf1] py-2 px-2.5 text-center w-20">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${pageShows.length === 0 ? `
              <tr>
                <td colspan="8" class="border border-[#eaedf1] py-8 text-center text-slate-400 text-xs">Chưa có dữ liệu show phù hợp</td>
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

              let statusBadge = `<span class="inline-block px-2 py-0.5 rounded-[4px] bg-[#38cab3]/12 text-[#22a08c] font-semibold text-[10.5px]">Chính thức</span>`;
              if (sh.isCancelled) {
                statusBadge = `<span class="inline-block px-2 py-0.5 rounded-[4px] bg-[#f34343]/12 text-[#e11d48] font-semibold text-[10.5px]">Đã hủy</span>`;
              } else if (sh.isHold) {
                statusBadge = `<span class="inline-block px-2 py-0.5 rounded-[4px] bg-[#f7b731]/15 text-[#d97706] font-semibold text-[10.5px]">Giữ lịch</span>`;
              }

              return `
                <tr class="hover:bg-[#f8f9fa] transition-colors">
                  <td class="border border-[#eaedf1] py-2 px-2.5 text-center text-slate-500 text-[11.5px]">#${String(globalStt).padStart(2, '0')}</td>
                  <td class="border border-[#eaedf1] py-2 px-2.5 font-semibold text-slate-800 whitespace-nowrap text-[11.5px]">${escapeHtml(dateRange)}</td>
                  <td class="border border-[#eaedf1] py-2 px-2.5 text-slate-900">
                    <span class="font-bold text-xs ${sh.isCancelled ? 'line-through text-rose-600' : ''}">${escapeHtml(sh.location || '')}</span>
                    ${sh.partner ? `<span class="text-slate-400 text-[11px] ml-1">(${escapeHtml(sh.partner)})</span>` : ''}
                  </td>
                  <td class="border border-[#eaedf1] py-2 px-2.5 text-slate-700 font-semibold whitespace-nowrap text-[11.5px]">${escapeHtml(owner.name)}</td>
                  <td class="border border-[#eaedf1] py-2 px-2.5 text-slate-500 max-w-[220px] truncate text-[11.5px]" title="${escapeHtml(crewStr)}">${escapeHtml(crewStr)}</td>
                  <td class="border border-[#eaedf1] py-2 px-2.5 text-slate-400 whitespace-nowrap text-[11px]">${escapeHtml(sourceText)}</td>
                  <td class="border border-[#eaedf1] py-2 px-2.5 text-center whitespace-nowrap">${statusBadge}</td>
                  <td class="border border-[#eaedf1] py-2 px-2.5 text-center whitespace-nowrap">
                    <div class="inline-flex items-center gap-1">
                      <button type="button" onclick="adminProActions.openInspectShow('${escapeHtml(sh.id)}')" title="Xem chi tiết" class="w-6 h-6 rounded-[4px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white inline-flex items-center justify-center transition">
                        ${ICONS.edit}
                      </button>
                      <button type="button" onclick="adminProActions.deleteShowFromAdmin('${escapeHtml(sh.id)}')" title="Xóa show" class="w-6 h-6 rounded-[4px] bg-[#ee335e] hover:bg-[#d6244d] text-white inline-flex items-center justify-center transition">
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
          <span class="text-[11px] text-slate-400">
            Hiển thị ${startIdx + 1}–${Math.min(totalItems, startIdx + PAGE_SIZE_SHOWS)} / ${totalItems} show
          </span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              ${curPage <= 1 ? 'disabled' : ''}
              onclick="state.adminTablePage = ${curPage - 1}; adminProActions.setAdminSearch(state.adminSearch || '');"
              class="px-2.5 h-7 rounded-[4px] border border-[#eaedf1] text-[11px] font-semibold transition ${curPage <= 1 ? 'bg-slate-50 text-slate-300 cursor-not-allowed' : 'bg-white hover:bg-slate-50 text-slate-700'}"
            >‹</button>
            ${pageNumbers.map(p => `
              <button
                type="button"
                onclick="state.adminTablePage = ${p}; adminProActions.setAdminSearch(state.adminSearch || '');"
                class="min-w-[28px] h-7 px-2 rounded-[4px] text-[11px] font-bold transition ${
                  p === curPage
                    ? 'bg-[#38cab3] text-white'
                    : 'bg-white hover:bg-slate-50 text-slate-600 border border-[#eaedf1]'
                }"
              >${p}</button>
            `).join('')}
            <button
              type="button"
              ${curPage >= totalPages ? 'disabled' : ''}
              onclick="state.adminTablePage = ${curPage + 1}; adminProActions.setAdminSearch(state.adminSearch || '');"
              class="px-2.5 h-7 rounded-[4px] border border-[#eaedf1] text-[11px] font-semibold transition ${curPage >= totalPages ? 'bg-slate-50 text-slate-300 cursor-not-allowed' : 'bg-white hover:bg-slate-50 text-slate-700'}"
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
    <div class="inline-flex p-0.5 rounded-[5px] bg-[#f4f6fa] border border-[#eaedf1] text-[10px] font-semibold">
      <button type="button" onclick="adminProActions.setPerfPeriodMode('month')" class="px-2 py-0.5 rounded-[4px] transition ${perfMode === 'month' ? 'bg-[#38cab3] text-white' : 'text-slate-500 hover:text-slate-900'}">Theo Tháng</button>
      <button type="button" onclick="adminProActions.setPerfPeriodMode('year')" class="px-2 py-0.5 rounded-[4px] transition ${perfMode === 'year' ? 'bg-[#38cab3] text-white' : 'text-slate-500 hover:text-slate-900'}">Theo Năm</button>
    </div>
    ${perfMode === 'month' ? `
      <select onchange="adminProActions.setPerfPeriodValue(this.value)" class="h-6 px-1.5 rounded-[5px] bg-white border border-[#eaedf1] text-[10.5px] font-semibold text-slate-700 focus:outline-none focus:border-[#38cab3]">
        ${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => `<option value="${m}" ${perfMonth === m ? 'selected' : ''}>Tháng ${m}/${perfYear}</option>`).join('')}
      </select>
    ` : `
      <select onchange="adminProActions.setPerfPeriodValue(this.value)" class="h-6 px-1.5 rounded-[5px] bg-white border border-[#eaedf1] text-[10.5px] font-semibold text-slate-700 focus:outline-none focus:border-[#38cab3]">
        ${yearOptions.map(y => `<option value="${y}" ${perfYear === y ? 'selected' : ''}>Năm ${y}</option>`).join('')}
      </select>
    `}
  `;

  const top3 = ranked.slice(0, 3);
  const restList = ranked.slice(3);

  return `
    <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs flex flex-col space-y-4">
      ${renderSectionHeadingHtml(`Thi đua ekip (${periodShows.length} show)`, filterControlsHtml)}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
        ${top3.map((m, idx) => {
          const rank = idx + 1;
          const pct = m.cnt > 0 ? Math.min(100, Math.max(8, Math.round((m.cnt / maxCnt) * 100))) : 0;
          const sharePct = periodShows.length > 0 ? Math.round((m.cnt / periodShows.length) * 100) : 0;
          const isFirst = rank === 1 && m.cnt > 0;
          return `
            <div class="p-3 rounded-lg border ${isFirst ? 'bg-[#f0fdfa]/65 border-[#38cab3]/50' : 'bg-[#f8f9fa] border-[#eaedf1]'} space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="w-5 h-5 rounded-[4px] inline-flex items-center justify-center text-[10px] font-extrabold shrink-0 ${isFirst ? 'bg-[#0f766e] text-white' : 'bg-[#22252f] text-white'}">#${rank}</span>
                  <span class="text-xs font-extrabold text-[#181a20] uppercase truncate">${escapeHtml(m.shortLabel || m.name)}</span>
                  ${isFirst ? `<span class="px-1.5 py-[1px] rounded-[3px] bg-amber-100 text-amber-800 text-[9px] font-bold uppercase shrink-0">MVP</span>` : ''}
                </div>
                <div class="text-right shrink-0">
                  <span class="text-xs font-extrabold ${isFirst ? 'text-[#0f766e]' : 'text-[#22252f]'}">${m.cnt} show</span>
                  <span class="text-[10px] text-slate-400 ml-0.5">(${sharePct}%)</span>
                </div>
              </div>
              <div class="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                <div style="width: ${pct}%;" class="h-full rounded-full ${isFirst ? 'bg-[#0f766e]' : 'bg-[#38cab3]'} transition-all duration-300"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${restList.length > 0 ? `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 pt-2 border-t border-[#eaedf1] tabular-nums">
          ${restList.map((m, idx) => {
            const rank = idx + 4;
            const pct = m.cnt > 0 ? Math.min(100, Math.max(6, Math.round((m.cnt / maxCnt) * 100))) : 0;
            const sharePct = periodShows.length > 0 ? Math.round((m.cnt / periodShows.length) * 100) : 0;
            return `
              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-[10px] font-bold text-slate-400 w-5 shrink-0">#${String(rank).padStart(2, '0')}</span>
                    <span class="text-xs font-bold text-[#22252f] uppercase truncate">${escapeHtml(m.shortLabel || m.name)}</span>
                  </div>
                  <div class="inline-flex items-center gap-1 text-[10.5px] shrink-0">
                    <span class="font-bold text-slate-700">${m.cnt} show</span>
                    <span class="text-[10px] text-slate-400">(${sharePct}%)</span>
                  </div>
                </div>
                <div class="w-full h-1.5 rounded-full bg-[#eef2f6] overflow-hidden">
                  <div style="width: ${pct}%;" class="h-full rounded-full bg-[#64748b] transition-all duration-300"></div>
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
      <div class="bg-white rounded-xl border border-[#eaedf1] shadow-2xs overflow-hidden">
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eaedf1]">
          <div class="p-4 flex items-center gap-3.5">
            <div class="w-10 h-10 rounded-full bg-[#38cab3] text-white flex items-center justify-center shrink-0">${ICONS.bag}</div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11.5px] text-slate-500 truncate">Show chính thức</span>
                <span class="px-2 py-0.5 rounded-full bg-[#38cab3]/15 text-[#22a08c] font-semibold text-[10px] shrink-0">+${holdCount} giữ lịch</span>
              </div>
              <div class="text-base font-extrabold text-[#22252f] mt-1">${totalShowsCount.toLocaleString('vi-VN')}</div>
            </div>
          </div>

          <div class="p-4 flex items-center gap-3.5">
            <div class="w-10 h-10 rounded-full bg-[#f7b731] text-white flex items-center justify-center shrink-0">${ICONS.bolt}</div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11.5px] text-slate-500 truncate">Đã nhập hôm nay</span>
                <span class="px-2 py-0.5 rounded-full bg-[#f34343]/15 text-[#e11d48] font-semibold text-[10px] shrink-0">${Number(todayKey.split('-')[2])}/${curMonth}</span>
              </div>
              <div class="text-base font-extrabold text-[#22252f] mt-1">${addedTodayCount.toLocaleString('vi-VN')}</div>
            </div>
          </div>

          <div class="p-4 flex items-center gap-3.5">
            <div class="w-10 h-10 rounded-full bg-[#f34343] text-white flex items-center justify-center shrink-0">${ICONS.external}</div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11.5px] text-slate-500 truncate">Đã chạy T${curMonth}/${curYear}</span>
                <span class="px-2 py-0.5 rounded-full bg-[#38cab3]/15 text-[#22a08c] font-semibold text-[10px] shrink-0">${completedPct}%</span>
              </div>
              <div class="text-base font-extrabold text-[#22252f] mt-1">${completedThisMonthCount} <span class="text-[11px] font-normal text-slate-400">/ ${thisMonthShows.length}</span></div>
            </div>
          </div>

          <div class="p-4 flex items-center gap-3.5">
            <div class="w-10 h-10 rounded-full bg-[#45aaf2] text-white flex items-center justify-center shrink-0">${ICONS.card}</div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11.5px] text-slate-500 truncate">Sắp chạy T${curMonth}/${curYear}</span>
                <span class="px-2 py-0.5 rounded-full bg-[#38cab3]/15 text-[#22a08c] font-semibold text-[10px] shrink-0">Hôm nay: ${runningTodayCount}</span>
              </div>
              <div class="text-base font-extrabold text-[#22252f] mt-1">${upcomingThisMonthCount.toLocaleString('vi-VN')}</div>
            </div>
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

  const addBtnHtml = `
    <button type="button" onclick="adminProActions.toggleAddMemberForm()" class="px-3 py-1.5 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-semibold text-xs transition">
      ${isAdding ? 'Đóng form' : '+ Thêm nhân sự'}
    </button>
  `;

  return `
    <div class="space-y-4 tabular-nums">
      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3.5">
        ${renderSectionHeadingHtml(`Danh sách nhân sự (${membersSorted.length})`, addBtnHtml)}

        ${isAdding ? `
          <div class="p-3.5 rounded-lg bg-[#f8f9fa] border border-[#eaedf1] space-y-2.5">
            <div class="font-bold text-[11px] text-slate-600 uppercase">Thêm thành viên mới</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input id="adm-add-name" type="text" placeholder="Tên gọi (VD: Minh, Huy...)" class="px-3 py-2 rounded-[5px] bg-white border border-[#eaedf1] text-xs font-semibold" />
              <input id="adm-add-legal" type="text" placeholder="Họ tên CCCD / Book vé" class="px-3 py-2 rounded-[5px] bg-white border border-[#eaedf1] text-xs font-semibold uppercase" />
              <div class="flex items-center gap-2">
                <input id="adm-add-color" type="color" value="#334155" class="w-8 h-8 rounded-[5px] border border-[#eaedf1] cursor-pointer shrink-0 bg-white p-0.5" />
                <input id="adm-add-order" type="number" min="1" max="50" value="${membersSorted.length + 1}" placeholder="Cột" class="w-16 px-2 py-1.5 rounded-[5px] bg-white border border-[#eaedf1] text-xs font-bold text-center" />
                <button type="button" onclick="adminProActions.addNewMember()" class="flex-1 py-2 rounded-[5px] bg-[#343a40] hover:bg-[#23272b] text-white font-semibold text-xs">Lưu mới</button>
              </div>
            </div>
          </div>
        ` : ''}

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-3 pt-1">
          ${membersSorted.map((m, idx) => {
            const isEd = editId === m.id;
            const curPin = resolveMemberPinValue(m);
            const prof = state.memberProfiles?.[m.id] || {};
            const legalVal = state.officialLegalNames?.[m.id] || prof.fullName || '';
            const ord = m.order ?? (idx + 1);
            const accent = CREW_DISTINCT_PALETTE[idx % CREW_DISTINCT_PALETTE.length];

            return `
              <div class="p-3.5 rounded-lg bg-[#f8f9fa]/80 hover:bg-[#f8f9fa] border border-[#eaedf1] space-y-2.5 transition">
                <div class="flex items-start justify-between gap-2.5">
                  <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <span style="background:${m.bg || accent};color:${m.text || '#fff'}" class="px-2.5 py-1 rounded-[5px] text-[11px] font-bold shrink-0 mt-0.5">${escapeHtml(m.name)}</span>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[10.5px] font-bold text-slate-400">#${String(ord).padStart(2, '0')}</span>
                        <span class="text-xs font-bold text-[#22252f] truncate">${escapeHtml(legalVal || m.name)}</span>
                      </div>
                      <div class="flex items-center gap-2 flex-wrap mt-1 text-[11px]">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-white border border-[#eaedf1] text-slate-700 font-semibold">
                          ${ICONS.lock}<span>PIN: <b class="text-[#0f766e]">${escapeHtml(curPin)}</b></span>
                        </span>
                        ${prof.phone ? `<span class="text-slate-500">SĐT: <b class="text-slate-700">${escapeHtml(prof.phone)}</b></span>` : ''}
                        ${prof.bankAcc ? `<span class="text-slate-400 truncate">STK: ${escapeHtml(prof.bankAcc)}</span>` : ''}
                      </div>
                    </div>
                  </div>

                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" onclick="adminProActions.toggleEditMember('${escapeHtml(m.id)}')" class="px-2.5 py-1.5 rounded-[5px] font-semibold text-[11px] inline-flex items-center gap-1 transition ${isEd ? 'bg-[#343a40] text-white' : 'bg-white hover:bg-slate-100 border border-[#eaedf1] text-slate-700'}">
                      ${isEd ? 'Đóng' : `${ICONS.edit}<span>Sửa</span>`}
                    </button>
                    <button type="button" onclick="adminProActions.deleteMemberFromAdmin('${escapeHtml(m.id)}')" title="Xóa nhân sự" class="w-7 h-7 rounded-[5px] bg-[#ee335e] hover:bg-[#d6244d] text-white flex items-center justify-center transition">
                      ${ICONS.trash}
                    </button>
                  </div>
                </div>

                ${isEd ? `
                  <div class="p-3 rounded-lg bg-white border border-[#eaedf1] space-y-2.5">
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label class="text-[10px] font-bold text-slate-400 uppercase">Tên hiển thị</label>
                        <input id="adm-ed-name-${escapeHtml(m.id)}" type="text" value="${escapeHtml(m.name)}" class="w-full mt-1 px-2.5 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] text-xs font-bold" />
                      </div>
                      <div>
                        <label class="text-[10px] font-bold text-slate-400 uppercase">Họ tên book vé (CCCD)</label>
                        <input id="adm-ed-legal-${escapeHtml(m.id)}" type="text" value="${escapeHtml(legalVal)}" placeholder="NGUYỄN VĂN A" class="w-full mt-1 px-2.5 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] text-xs font-bold uppercase" />
                      </div>
                      <div class="flex items-end gap-2">
                        <div class="flex-1">
                          <label class="text-[10px] font-bold text-slate-400 uppercase">Thứ tự cột</label>
                          <input id="adm-ed-ord-${escapeHtml(m.id)}" type="number" min="1" max="50" value="${ord}" class="w-full mt-1 px-2 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] text-xs font-bold text-center" />
                        </div>
                        <div>
                          <label class="text-[10px] font-bold text-slate-400 uppercase block">Màu</label>
                          <input id="adm-ed-col-${escapeHtml(m.id)}" type="color" value="${m.bg || '#334155'}" class="w-8 h-8 mt-1 rounded-[5px] border border-[#eaedf1] cursor-pointer bg-white p-0.5" />
                        </div>
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#eaedf1]">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[10px] font-bold text-slate-400 uppercase">Mã PIN:</span>
                        <input id="adm-ed-pin-${escapeHtml(m.id)}" type="text" inputmode="numeric" maxlength="4" value="${escapeHtml(curPin)}" class="w-16 px-2 py-1 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] font-bold text-center text-xs" />
                        <button type="button" onclick="adminProActions.resetMemberPinDefault('${escapeHtml(m.id)}')" class="px-2 py-1 rounded-[4px] bg-[#eef0f7] text-slate-700 font-semibold text-[11px]">Reset 1234</button>
                        <button type="button" onclick="adminProActions.copyAuthPassForMember('${escapeHtml(m.id)}')" class="px-2 py-1 rounded-[4px] bg-[#45aaf2] text-white font-semibold text-[11px]">Copy Pass</button>
                      </div>
                      <button type="button" onclick="adminProActions.saveMemberAllInOne('${escapeHtml(m.id)}')" class="px-3.5 py-1.5 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-semibold text-xs transition">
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
    primaryColor: '#0f766e',
    dangerColor: '#dc2626',
    secondaryColor: '#f7b731',
    fontFamily: 'Be Vietnam Pro',
    baseFontSize: '13'
  };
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
      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3.5">
        ${renderSectionHeadingHtml('Giao diện & Font chữ toàn App (Theme Config)', `
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="adminProActions.resetThemeConfig()" class="px-2.5 py-1.5 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 text-slate-700 font-semibold text-xs cursor-pointer transition">Khôi phục mặc định</button>
            <button type="button" onclick="adminProActions.saveThemeConfig()" style="background-color: var(--accent, #0f766e);" class="px-3.5 py-1.5 rounded-[5px] text-white font-semibold text-xs cursor-pointer transition">Lưu giao diện</button>
          </div>
        `)}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-[6px] bg-[#f8f9fa] border border-[#eaedf1]">
            <span class="font-semibold text-slate-700">Màu nút chính (Accent)</span>
            <input id="adm-th-primary" type="color" value="${escapeHtml(tc.primaryColor || '#0f766e')}" class="w-8 h-7 rounded-[4px] border border-[#dce2ea] cursor-pointer bg-white p-0.5" />
          </div>
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-[6px] bg-[#f8f9fa] border border-[#eaedf1]">
            <span class="font-semibold text-slate-700">Màu nút NỔ SHOW</span>
            <input id="adm-th-danger" type="color" value="${escapeHtml(tc.dangerColor || '#dc2626')}" class="w-8 h-7 rounded-[4px] border border-[#dce2ea] cursor-pointer bg-white p-0.5" />
          </div>
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-[6px] bg-[#f8f9fa] border border-[#eaedf1]">
            <span class="font-semibold text-slate-700">Màu nút phụ / Note chi</span>
            <input id="adm-th-secondary" type="color" value="${escapeHtml(tc.secondaryColor || '#f7b731')}" class="w-8 h-7 rounded-[4px] border border-[#dce2ea] cursor-pointer bg-white p-0.5" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span class="text-[11px] font-semibold text-slate-500">Font chữ toàn App:</span>
            <select id="adm-th-font" class="w-full mt-1 h-8 px-2.5 border border-[#eaedf1] rounded-[5px] font-semibold bg-[#f8f9fa]">
              ${['Be Vietnam Pro', 'Inter', 'System UI'].map(f => `<option value="${f}" ${(tc.fontFamily || 'Be Vietnam Pro') === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div>
            <span class="text-[11px] font-semibold text-slate-500">Cỡ chữ cơ bản:</span>
            <select id="adm-th-size" class="w-full mt-1 h-8 px-2.5 border border-[#eaedf1] rounded-[5px] font-semibold bg-[#f8f9fa]">
              <option value="12" ${String(tc.baseFontSize) === '12' ? 'selected' : ''}>Nhỏ gọn (12px)</option>
              <option value="13" ${String(tc.baseFontSize || '13') === '13' ? 'selected' : ''}>Chuẩn (13px)</option>
              <option value="14" ${String(tc.baseFontSize) === '14' ? 'selected' : ''}>Lớn dễ đọc (14px)</option>
            </select>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3.5">
        ${renderSectionHeadingHtml('Đơn giá CTP mặc định', `
          <button type="button" onclick="adminProActions.saveCtpRates()" class="px-3.5 py-1.5 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-semibold text-xs transition">Lưu đơn giá</button>
        `)}
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div><span class="text-[11px] text-slate-500">Quay 1 ngày:</span><input id="adm-r-quay1" type="text" value="${Number(rates.quay1Day || 1500000).toLocaleString('vi-VN')}" class="w-full mt-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-bold bg-[#f8f9fa] focus:bg-white focus:border-[#38cab3] focus:outline-none" /></div>
          <div><span class="text-[11px] text-slate-500">Quay từ 2 ngày:</span><input id="adm-r-quayN" type="text" value="${Number(rates.quayMultiDay || 1200000).toLocaleString('vi-VN')}" class="w-full mt-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-bold bg-[#f8f9fa] focus:bg-white focus:border-[#38cab3] focus:outline-none" /></div>
          <div><span class="text-[11px] text-slate-500">Chụp 1 ngày:</span><input id="adm-r-chup1" type="text" value="${Number(rates.chup1Day || 1500000).toLocaleString('vi-VN')}" class="w-full mt-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-bold bg-[#f8f9fa] focus:bg-white focus:border-[#38cab3] focus:outline-none" /></div>
          <div><span class="text-[11px] text-slate-500">Chụp từ 2 ngày:</span><input id="adm-r-chupN" type="text" value="${Number(rates.chupMultiDay || 1200000).toLocaleString('vi-VN')}" class="w-full mt-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-bold bg-[#f8f9fa] focus:bg-white focus:border-[#38cab3] focus:outline-none" /></div>
          <div><span class="text-[11px] text-slate-500">Dựng Video:</span><input id="adm-r-dung" type="text" value="${Number(rates.dung || 1000000).toLocaleString('vi-VN')}" class="w-full mt-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-bold bg-[#f8f9fa] focus:bg-white focus:border-[#38cab3] focus:outline-none" /></div>
          <div><span class="text-[11px] text-slate-500">Flycam:</span><input id="adm-r-flycam" type="text" value="${Number(rates.flycam || 1000000).toLocaleString('vi-VN')}" class="w-full mt-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-bold bg-[#f8f9fa] focus:bg-white focus:border-[#38cab3] focus:outline-none" /></div>
          <div><span class="text-[11px] text-slate-500">Làm hình:</span><input id="adm-r-lamhinh" type="text" value="${Number(rates.lamhinh || 300000).toLocaleString('vi-VN')}" class="w-full mt-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-bold bg-[#f8f9fa] focus:bg-white focus:border-[#38cab3] focus:outline-none" /></div>
          <div><span class="text-[11px] text-slate-500">Gimbal:</span><input id="adm-r-gimbal" type="text" value="${Number(rates.gimbal || 200000).toLocaleString('vi-VN')}" class="w-full mt-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-bold bg-[#f8f9fa] focus:bg-white focus:border-[#38cab3] focus:outline-none" /></div>
        </div>
      </div>

      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3.5">
        ${renderSectionHeadingHtml('Màu địa điểm trên Bảng Công Tác', `
          <button type="button" onclick="adminProActions.saveAndApplyColors()" class="px-3.5 py-1.5 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-semibold text-xs transition">Lưu &amp; Áp Dụng</button>
        `)}

        <div class="p-3 rounded-lg bg-[#f8f9fa] border border-[#eaedf1] space-y-2.5">
          <div class="flex gap-2">
            <input id="adm-new-col-kw" type="text" placeholder="Thêm địa điểm mới (VD: Đi ăn đám cưới, Măng Đen...)" class="flex-1 px-3 py-1.5 border border-[#eaedf1] rounded-[5px] font-semibold bg-white text-xs" />
            <input id="adm-new-col-hex" type="color" value="${pickedNewHex}" onchange="adminProActions.pickNewColorSwatch(this.value)" class="w-8 h-8 rounded-[5px] border border-[#eaedf1] cursor-pointer shrink-0 bg-white p-0.5" />
            <button type="button" onclick="adminProActions.addColorRule()" class="px-3.5 py-1.5 rounded-[5px] bg-[#343a40] text-white font-semibold text-xs shrink-0">Thêm</button>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10.5px] text-slate-400 mr-1">Chọn nhanh:</span>
            ${ADMIN_SWATCH_COLORS_30.map(hex => `
              <button type="button" onclick="adminProActions.pickNewColorSwatch('${hex}')" title="${hex}"
                style="background:${hex}"
                class="w-4 h-4 rounded-full border ${pickedNewHex.toLowerCase() === hex.toLowerCase() ? 'ring-2 ring-slate-900 border-slate-900 scale-110' : 'border-black/15'} transition-transform cursor-pointer"></button>
            `).join('')}
          </div>
        </div>

        <div class="space-y-1.5">
          <div class="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Địa điểm tùy chỉnh riêng (${customRules.length})</div>
          ${customRules.length > 0 ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              ${customRules.map(r => `
                <div style="background:${r.color}" class="px-2.5 py-1.5 rounded-lg border border-black/10 flex items-center gap-2">
                  <input type="color" value="${r.color}" onchange="adminProActions.updateColorRule(${r._idx}, 'color', this.value)" class="w-5 h-5 rounded-full border cursor-pointer shrink-0 bg-transparent" />
                  <input type="text" value="${escapeHtml(r.keyword || '')}" oninput="adminProActions.updateColorRule(${r._idx}, 'keyword', this.value)" class="flex-1 min-w-0 px-2 py-0.5 rounded-[4px] bg-white/90 font-bold text-slate-900 text-[11.5px]" />
                  <button type="button" onclick="adminProActions.removeColorRule(${r._idx})" class="w-5 h-5 rounded-[4px] bg-white/90 hover:bg-white text-rose-600 font-bold text-[10px] shrink-0">✕</button>
                </div>
              `).join('')}
            </div>
          ` : `<div class="text-[11px] text-slate-400 italic px-1">Chưa có địa điểm tùy chỉnh riêng.</div>`}
        </div>

        <div class="pt-2 border-t border-[#eaedf1] space-y-2">
          <div class="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Bảng màu mặc định</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${defaultGroups.map(g => {
              const edited = allRules.find(r => r?.id === g.id);
              const curColor = edited ? edited.color : g.color;
              const curKw = edited ? edited.keyword : g.keyword;
              return `
                <div style="background:${curColor}" class="px-2.5 py-1.5 rounded-lg border border-black/10 flex items-center gap-2">
                  <input type="color" value="${curColor}" onchange="adminProActions.updateDefaultColorGroup('${g.id}', 'color', this.value, '${escapeHtml(g.keyword)}', '${g.color}')" class="w-5 h-5 rounded-full border cursor-pointer shrink-0 bg-transparent" />
                  ${g.isOther
                    ? `<span class="flex-1 px-2 py-0.5 rounded-[4px] bg-white/85 font-semibold text-slate-700 text-[11.5px] truncate">${escapeHtml(g.keyword)}</span>`
                    : `<input type="text" value="${escapeHtml(curKw)}" oninput="adminProActions.updateDefaultColorGroup('${g.id}', 'keyword', this.value, '${escapeHtml(g.keyword)}', '${g.color}')" class="flex-1 min-w-0 px-2 py-0.5 rounded-[4px] bg-white/90 font-bold text-slate-900 text-[11.5px]" />`
                  }
                  ${edited ? `<button type="button" title="Khôi phục màu gốc" onclick="adminProActions.resetDefaultColorGroup('${g.id}')" class="w-5 h-5 rounded-[4px] bg-white/90 hover:bg-white text-slate-700 flex items-center justify-center shrink-0">${ICONS.reset}</button>` : ''}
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
      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3">
        ${renderSectionHeadingHtml('Logo thương hiệu Studio')}
        <div class="flex items-center gap-3 flex-wrap pt-1">
          <div class="w-11 h-11 rounded-lg bg-[#f8f9fa] border border-[#eaedf1] flex items-center justify-center overflow-hidden shrink-0">
            <img src="${escapeHtml(curLogo)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Logo" class="w-full h-full object-contain" />
          </div>
          <button type="button" onclick="adminProActions.triggerLogoUpload()" class="px-3.5 py-1.5 rounded-[5px] bg-[#343a40] hover:bg-[#23272b] text-white font-semibold text-xs inline-flex items-center gap-1.5 transition">
            ${ICONS.upload}<span>Chọn ảnh logo mới</span>
          </button>
          ${state.customLogoDataUrl ? `<button type="button" onclick="adminProActions.resetLogoDefault()" class="px-3.5 py-1.5 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 transition">${ICONS.reset}<span>Dùng logo mặc định</span></button>` : ''}
          <input id="adm-logo-file-input" type="file" accept="image/*" onchange="adminProActions.handleLogoUpload(this)" class="hidden" />
        </div>
      </div>

      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3">
        ${renderSectionHeadingHtml('Sao lưu & Backup dữ liệu (.JSON)')}
        <div class="flex flex-wrap gap-2 pt-1">
          <button type="button" onclick="adminProActions.exportFullJsonBackup()" class="px-3.5 py-1.5 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-semibold text-xs inline-flex items-center gap-1.5 transition">
            ${ICONS.download}<span>Tải file Backup (.JSON)</span>
          </button>
          <button type="button" onclick="adminProActions.triggerRestoreJsonFile()" class="px-3.5 py-1.5 rounded-[5px] bg-[#17a2b8] hover:bg-[#138496] text-white font-semibold text-xs inline-flex items-center gap-1.5 transition">
            ${ICONS.upload}<span>Khôi phục từ file (.JSON)</span>
          </button>
          <button type="button" onclick="adminProActions.copyFullJsonToClipboard()" class="px-3.5 py-1.5 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 text-slate-700 font-semibold text-xs transition">Copy JSON</button>
          <input id="adm-restore-json-input" type="file" accept=".json,application/json" onchange="adminProActions.handleRestoreJsonFile(this)" class="hidden" />
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-2.5">
          ${renderSectionHeadingHtml('Khóa bảo trì (Maintenance Mode)', `
            <span class="px-2 py-0.5 rounded-[4px] text-[10px] font-bold ${state.readonlyMaintenanceMode ? 'bg-[#f34343]/15 text-[#e11d48]' : 'bg-[#38cab3]/15 text-[#22a08c]'}">
              ${state.readonlyMaintenanceMode ? 'ĐANG BẢO TRÌ' : 'HOẠT ĐỘNG'}
            </span>
          `)}
          <p class="text-[11.5px] text-slate-500">Bật khi cần hiển thị màn hình bảo trì toàn trang cho thành viên trong lúc đối soát dữ liệu (Admin vẫn thao tác bình thường).</p>
          <input
            id="adm-maint-note-inp"
            type="text"
            value="${escapeHtml(state.studioBroadcast?.maintenanceNote || '')}"
            placeholder="Ghi chú bảo trì (VD: Đối soát công nợ T12 • Mở lại lúc 14:00)..."
            class="w-full px-3 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] font-semibold text-xs focus:bg-white focus:border-[#38cab3] focus:outline-none"
          />
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="adminProActions.toggleMaintenanceMode()" class="px-3.5 py-1.5 rounded-[5px] font-semibold text-xs text-white inline-flex items-center gap-1.5 transition cursor-pointer ${state.readonlyMaintenanceMode ? 'bg-[#38cab3] hover:bg-[#2eb8a2]' : 'bg-[#f34343] hover:bg-[#dc2626]'}">
              ${state.readonlyMaintenanceMode ? `${ICONS.unlock}<span>Tắt khóa bảo trì</span>` : `${ICONS.lock}<span>Bật khóa bảo trì</span>`}
            </button>
            <button type="button" onclick="adminProActions.saveMaintenanceNote()" class="px-3 py-1.5 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 text-slate-700 font-semibold text-xs transition cursor-pointer">
              Lưu ghi chú
            </button>
          </div>
        </div>

        <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-2.5">
          ${renderSectionHeadingHtml('Bật / Ẩn năm hiển thị')}
          <p class="text-[11.5px] text-slate-500">Chọn các năm xuất hiện trên thanh chọn đầu ứng dụng.</p>
          <div class="flex flex-wrap gap-1.5">
            ${ALL_YEARS.map(yr => `<button type="button" onclick="adminProActions.toggleYear(${yr})" class="px-3 py-1 rounded-[5px] font-bold text-xs border transition ${state.visibleYears.includes(yr) ? 'bg-[#38cab3] border-[#38cab3] text-white' : 'bg-[#eef0f7] border-transparent text-slate-600'}">${yr}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-2.5">
          ${renderSectionHeadingHtml(`Khóa sổ tháng (${lockYear})`, `
            <div class="flex items-center gap-1.5">
              ${lockedCountInYear > 0 ? `<span class="px-2 py-0.5 rounded-[4px] bg-[#f34343]/15 text-[#e11d48] text-[10px] font-bold">Đã khóa ${lockedCountInYear}/12</span>` : ''}
              <div class="flex gap-1 bg-[#f4f6fa] p-0.5 rounded-[5px]">
                ${ALL_YEARS.map(yr => `<button type="button" onclick="adminProActions.setLockViewYear(${yr})" class="px-2 py-0.5 rounded-[4px] text-[10.5px] font-bold ${lockYear === yr ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'}">${yr}</button>`).join('')}
              </div>
            </div>
          `)}
          <div class="grid grid-cols-6 gap-1.5">
            ${[1,2,3,4,5,6,7,8,9,10,11,12].map(m => {
              const locked = isAdminMonthLockedDirect(lockYear, m);
              return `<button type="button" onclick="adminProActions.toggleLockMonthAdmin(${m})" title="${locked ? `Tháng ${m}/${lockYear} đang khóa — bấm để mở` : `Bấm để khóa sổ Tháng ${m}/${lockYear}`}" class="py-1.5 rounded-[5px] font-bold text-[10.5px] border inline-flex items-center justify-center gap-1 cursor-pointer transition ${locked ? 'bg-[#f34343] text-white border-[#f34343] shadow-2xs' : 'bg-[#f8f9fa] hover:bg-slate-100 text-slate-700 border-[#eaedf1]'}">${locked ? ICONS.lock : ICONS.unlock}<span>T${m}</span></button>`;
            }).join('')}
          </div>
        </div>

        <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-2.5">
          ${renderSectionHeadingHtml('Thông báo ghim đầu App', `
            <span class="px-2 py-0.5 rounded-[4px] text-[10px] font-bold ${bc.enabled ? 'bg-[#38cab3]/15 text-[#22a08c]' : 'bg-[#eef0f7] text-slate-500'}">${bc.enabled ? 'ĐANG PHÁT' : 'ĐANG TẮT'}</span>
          `)}
          <input id="adm-broadcast-inp" type="text" value="${escapeHtml(bc.text || '')}" placeholder="VD: Chốt bill CTP tháng trước ngày 03..." class="w-full px-3 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] font-semibold text-xs" />
          <div class="flex gap-2">
            <button type="button" onclick="adminProActions.publishBroadcast()" class="flex-1 py-1.5 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition">
              ${ICONS.bell}<span>Lưu &amp; phát ngay</span>
            </button>
            ${bc.enabled ? `<button type="button" onclick="adminProActions.disableBroadcast()" class="px-3 py-1.5 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 text-slate-700 font-semibold text-xs transition">Tắt</button>` : ''}
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-2.5">
        ${renderSectionHeadingHtml(`Thùng rác khôi phục show đã xóa (${trash.length})`)}
        <div class="space-y-1.5 max-h-44 overflow-y-auto custom-scroll">
          ${trash.length === 0
            ? `<div class="text-slate-400 text-xs">Thùng rác trống.</div>`
            : trash.map(sh => `
                <div class="p-2 rounded-lg bg-[#f8f9fa] border border-[#eaedf1] flex items-center justify-between gap-2 text-xs">
                  <span class="font-semibold truncate">${escapeHtml(sh.location)} <span class="text-slate-400 font-normal">(${escapeHtml(formatDayMonth(sh.startDate))})</span></span>
                  <button type="button" onclick="adminProActions.restoreDeletedShow('${escapeHtml(sh.id)}')" class="px-2.5 py-1 rounded-[4px] bg-[#38cab3] text-white font-semibold text-[11px] inline-flex items-center gap-1 shrink-0">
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
  if (!state.isAdminMode) {
    return `
      <div style="padding-top: max(18px, env(safe-area-inset-top));" class="as-admin-portal w-full h-[100dvh] bg-[#f8f9fa] text-slate-900 flex items-center justify-center p-4">
        <div class="w-full max-w-sm bg-white border border-[#eaedf1] rounded-xl p-6 space-y-4 shadow-lg">
          <div class="flex items-center gap-2.5">
            <span class="w-[3px] h-5 rounded-full bg-[#38cab3]"></span>
            <div>
              <h2 class="font-extrabold text-sm text-[#22252f] uppercase tracking-wide">Studio Control</h2>
              <div class="text-[11.5px] text-slate-400">Đăng nhập quản trị hệ thống</div>
            </div>
          </div>
          ${state.adminLoginInput.error ? `<div class="text-[#e11d48] text-xs font-bold">${escapeHtml(state.adminLoginInput.error)}</div>` : ''}
          <input type="email" value="${escapeHtml(state.adminLoginInput.email)}" placeholder="Email Admin" oninput="state.adminLoginInput.email = this.value" class="w-full px-3.5 py-2 bg-[#f8f9fa] border border-[#eaedf1] rounded-[5px] text-xs text-slate-900 focus:bg-white focus:border-[#38cab3] focus:outline-none" />
          <input type="password" value="${escapeHtml(state.adminLoginInput.password)}" placeholder="Mật khẩu Firebase Auth" oninput="state.adminLoginInput.password = this.value" class="w-full px-3.5 py-2 bg-[#f8f9fa] border border-[#eaedf1] rounded-[5px] text-xs text-slate-900 focus:bg-white focus:border-[#38cab3] focus:outline-none" />
          <button type="button" onclick="appActions.submitBackendAdminLogin()" class="w-full bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-semibold py-2 rounded-[5px] text-xs transition">Đăng Nhập Quản Trị</button>
          <button type="button" onclick="appActions.exitBackendPortal()" class="w-full text-slate-400 hover:text-slate-700 text-[11.5px] py-1">← Quay lại Lịch Show</button>
        </div>
      </div>
    `;
  }

  const membersSorted = getSortedMembers();
  const filteredShows = getFilteredAdminShows();
  const curAdminTab = state.adminTab || 'overview';
  const curLogo = getAdminLogoSrc();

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
    <div class="as-admin-portal w-full h-[100dvh] bg-[#f8f9fa] text-slate-900 flex flex-col lg:flex-row overflow-hidden">
      <!-- VERTICAL LEFT SIDEBAR (DESKTOP) -->
      <aside class="hidden lg:flex w-60 shrink-0 bg-white border-r border-[#eaedf1] flex-col justify-between">
        <div class="p-4 space-y-5">
          <div class="flex items-center gap-2.5 px-2 pt-1 pb-3 border-b border-[#eaedf1]">
            <img src="${escapeHtml(curLogo)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Action x Say" class="w-8 h-8 rounded-lg object-contain bg-slate-900 p-1 shrink-0" />
            <div class="min-w-0">
              <div class="font-extrabold text-sm text-[#22252f] tracking-tight truncate">STUDIO CONTROL</div>
              <div class="text-[11px] font-semibold text-[#22a08c] truncate">Action &amp; Say</div>
            </div>
          </div>

          <div class="space-y-4">
            ${navGroups.map(group => `
              <div class="space-y-1">
                <div class="px-3 pb-1 text-[10px] font-bold text-[#a3aed0] uppercase tracking-[0.14em]">${group.heading}</div>
                ${group.items.map(t => {
                  const isAct = curAdminTab === t.id;
                  return `
                    <button
                      type="button"
                      onclick="adminProActions.setAdminTab('${t.id}')"
                      class="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs transition ${
                        isAct
                          ? 'bg-[#38cab3]/12 text-[#22a08c] font-bold'
                          : 'text-[#4d5875] hover:bg-[#f8f9fa] hover:text-slate-900 font-medium'
                      }"
                    >
                      <span class="${isAct ? 'text-[#38cab3]' : 'text-[#7b8191]'} shrink-0">${t.icon}</span>
                      <span>${t.label}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            `).join('')}
          </div>
        </div>

        <div class="p-4 border-t border-[#eaedf1] space-y-2">
          <button type="button" onclick="adminProActions.exportFullJsonBackup()" class="w-full py-2 px-3 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 text-slate-800 font-semibold text-xs flex items-center justify-center gap-1.5 transition">
            <span class="text-[#7b8191]">${ICONS.download}</span>
            <span>Backup JSON</span>
          </button>
          <button type="button" onclick="appActions.exitBackendPortal()" class="w-full py-2 px-3 rounded-[5px] bg-[#343a40] hover:bg-[#23272b] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition">
            <span>← Quay lại Lịch Show</span>
          </button>
        </div>
      </aside>

      <!-- MAIN RIGHT SHELL -->
      <div class="flex-1 min-w-0 min-h-0 flex flex-col">
        <header style="padding-top: max(10px, env(safe-area-inset-top));" class="bg-white border-b border-[#eaedf1] px-3 sm:px-6 pb-2.5 shrink-0 flex items-center justify-between gap-2 tabular-nums">
          <div class="flex items-center gap-2 min-w-0">
            <img src="${escapeHtml(curLogo)}" onerror="this.onerror=null;this.src='${FALLBACK_LOGO_SVG}'" alt="Logo" class="lg:hidden w-8 h-8 rounded-lg object-contain bg-slate-900 p-1 shrink-0" />
            <div class="min-w-0 flex flex-col lg:flex-row lg:items-center lg:gap-2">
              <h1 class="lg:hidden font-extrabold text-[11.5px] leading-tight text-[#22252f] tracking-tight truncate">ADMIN</h1>
              <span class="mt-0.5 lg:mt-0 inline-flex items-center w-fit px-1.5 lg:px-2.5 py-[1px] lg:py-0.5 rounded-[4px] bg-[#38cab3]/15 text-[#22a08c] font-bold text-[10px] lg:text-[11px] shrink-0 whitespace-nowrap">
                ${(state.shows || []).length.toLocaleString('vi-VN')} Shows
              </span>
              <span class="text-[11px] text-slate-400 hidden sm:inline truncate">Action Media x Say Studios • Hệ thống điều hành trung tâm</span>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button type="button" onclick="adminProActions.exportFullJsonBackup()" title="Tải Backup JSON" aria-label="Backup JSON" class="lg:hidden w-7 h-7 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 text-slate-700 inline-flex items-center justify-center shrink-0 transition">
              ${ICONS.download}
            </button>
            <button type="button" onclick="appActions.logoutAdminToNormalUser()" class="h-7 lg:h-auto px-2.5 lg:px-3 lg:py-1.5 rounded-[5px] bg-[#f34343] hover:bg-[#dc2626] text-white font-semibold text-[11px] lg:text-xs whitespace-nowrap transition">
              <span class="sm:hidden">Đăng xuất</span>
              <span class="hidden sm:inline">Đăng xuất Admin</span>
            </button>
            <button type="button" onclick="appActions.exitBackendPortal()" class="h-7 lg:h-auto px-2.5 lg:px-3 lg:py-1.5 rounded-[5px] bg-[#343a40] hover:bg-[#23272b] text-white font-semibold text-[11px] lg:text-xs whitespace-nowrap transition">← Về App</button>
          </div>
        </header>

        <div
          id="as-admin-scroll-body"
          onscroll="window.asHandleAdminDockScroll && window.asHandleAdminDockScroll(this)"
          class="flex-1 min-h-0 overflow-y-auto custom-scroll p-3.5 sm:p-6 text-xs pb-20 lg:pb-12"
        >
          <div class="max-w-7xl mx-auto">
            ${bodyHtml}
          </div>
        </div>
      </div>

      <!-- MOBILE FLOATING BOTTOM DOCK GỌN THẤP, SÁT ĐÁY TRÊN iOS -->
      <div
        id="as-admin-mobile-dock"
        role="navigation"
        aria-label="Điều hướng Admin"
        style="padding-bottom: max(4px, env(safe-area-inset-bottom));"
        class="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-2 pt-1 pointer-events-none transition-all duration-200 ease-out"
      >
        <div class="pointer-events-auto max-w-md mx-auto bg-white/95 backdrop-blur-md border border-[#dce2ea] rounded-[10px] shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] px-1 py-1 grid grid-cols-5 gap-0.5">
          ${flatTabs.map(t => {
            const isAct = curAdminTab === t.id;
            return `
              <button
                type="button"
                onclick="adminProActions.setAdminTab('${t.id}')"
                class="relative flex flex-col items-center justify-center py-1 px-0.5 rounded-[6px] transition-all cursor-pointer active:scale-95 ${
                  isAct
                    ? 'bg-[#f1f5f9] text-[#181a20] font-bold'
                    : 'text-[#94a3b8] hover:text-slate-600 font-medium'
                }"
              >
                <span class="${isAct ? 'text-[#181a20]' : 'text-[#94a3b8]'}">${t.icon}</span>
                <span class="text-[9.5px] leading-none mt-1 tracking-tight truncate max-w-full">${t.label}</span>
                ${isAct ? `<span class="w-3 h-[2px] rounded-full bg-[#38cab3] mt-0.5"></span>` : `<span class="w-3 h-[2px] mt-0.5 opacity-0"></span>`}
              </button>
            `;
          }).join('')}
        </div>
      </div>

      ${renderAdminInspectModalHtml()}
    </div>
  `;
}
