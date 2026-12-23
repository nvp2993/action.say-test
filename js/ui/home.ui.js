import { state } from '../state/store.js';
import {
  escapeHtml,
  getMember,
  getTodayISO,
  formatDayMonth,
  getShowActiveDates
} from '../utils/helpers.js';
import { getActiveNonCancelledShows, getVisiblePartnerText } from '../services/show.service.js';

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

function readSavedAvatarsMap() {
  try {
    return JSON.parse(localStorage.getItem('as_member_avatars_2026') || '{}') || {};
  } catch {
    return {};
  }
}

function getMemberInitials(m) {
  const parts = String(m?.name || m?.shortLabel || 'AS').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
  }
  return String(m?.shortLabel || m?.name || 'AS').slice(0, 2).toUpperCase();
}

function formatDateRangeShort(sh) {
  const s = sh?.startDate || '';
  const e = sh?.endDate || s;
  if (!s) return '';
  if (!e || s === e) return formatDayMonth(s);
  const sp = String(s).split('-');
  const ep = String(e).split('-');
  if (sp.length === 3 && ep.length === 3 && sp[1] === ep[1]) {
    return `${Number(sp[2])}–${Number(ep[2])}/${Number(sp[1])}`;
  }
  return `${formatDayMonth(s)} – ${formatDayMonth(e)}`;
}

function getDaysUntil(fromIso, toIso) {
  if (!fromIso || !toIso) return 0;
  const a = new Date(`${fromIso}T00:00:00`);
  const b = new Date(`${toIso}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

function cleanHoldTitle(loc) {
  return String(loc || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim();
}

function computeDayTeamStats(dateIso, officialShows, members) {
  const dayShows = officialShows.filter(sh => getShowActiveDates(sh).includes(dateIso));
  const workingSet = new Set();
  dayShows.forEach(sh => {
    (sh.memberIds || []).forEach(mid => workingSet.add(mid));
  });
  const onSet = members.filter(m => workingSet.has(m.id));
  const free = members.filter(m => !workingSet.has(m.id));
  return { dayShows, onSet, free };
}

function renderCrewAvatarStack(crewIds, savedAvatars) {
  if (!Array.isArray(crewIds) || crewIds.length === 0) return '';
  const visible = crewIds.slice(0, 5);
  const extra = crewIds.length - visible.length;

  const chips = visible.map(mid => {
    const m = getMember(mid) || { id: mid, name: 'AS', bg: '#27272a' };
    const prof = state.memberProfiles?.[mid] || {};
    const src = prof.avatarUrl || prof.avatar || savedAvatars[mid] || '';
    return `
      <span
        title="${escapeHtml(m.name)}"
        class="w-7 h-7 rounded-full overflow-hidden inline-flex items-center justify-center text-[10px] font-extrabold text-white shrink-0 ring-2"
        style="background-color: ${escapeHtml(m.bg || '#27272a')}; --tw-ring-color: var(--hero-bg);"
      >
        ${src
          ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover block" />`
          : escapeHtml(getMemberInitials(m))
        }
      </span>
    `;
  }).join('');

  const extraChip = extra > 0
    ? `<span class="w-7 h-7 rounded-full inline-flex items-center justify-center text-[10px] font-bold text-zinc-200 shrink-0 ring-2" style="background-color: rgba(255,255,255,0.14); --tw-ring-color: var(--hero-bg);">+${extra}</span>`
    : '';

  return `<div class="flex items-center -space-x-1.5 shrink-0">${chips}${extraChip}</div>`;
}

function buildMonthCalendarCells(year, month, selectedIso, todayIso, officialShows) {
  const first = new Date(year, month - 1, 1);
  const totalDays = new Date(year, month, 0).getDate();
  const startOffset = (first.getDay() + 6) % 7;
  const cells = [];

  for (let i = 0; i < startOffset; i++) {
    cells.push(`<div class="h-9"></div>`);
  }

  for (let d = 1; d <= totalDays; d++) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isSel = iso === selectedIso;
    const isToday = iso === todayIso;
    const hasShow = officialShows.some(sh => getShowActiveDates(sh).includes(iso));
    const hasHold = (state.shows || []).some(
      s => s && s.isHold && !s.isPersonalBusy && !s.isCancelled && getShowActiveDates(s).includes(iso)
    );
    const hasBusy = (state.shows || []).some(
      s => s && s.isPersonalBusy && !s.isCancelled && getShowActiveDates(s).includes(iso)
    );

    const btnStyle = isSel
      ? 'background: var(--accent-grad); color: #ffffff; font-weight: 800;'
      : isToday
        ? 'background: var(--accent-soft); color: var(--accent); font-weight: 800;'
        : hasBusy
          ? 'background: transparent; color: var(--accent); font-weight: 600;'
          : 'background: transparent; color: var(--text-primary);';

    cells.push(`
      <button
        type="button"
        onclick="appActions.setHomeSelectedDate('${iso}')"
        class="relative h-9 w-9 mx-auto rounded-[11px] flex flex-col items-center justify-center text-[12.5px] font-semibold cursor-pointer transition border-0"
        style="${btnStyle}"
      >
        <span class="leading-none">${d}</span>
        ${!isSel && (hasShow || hasHold)
          ? `<span class="flex items-center gap-0.5 absolute bottom-1">
               ${hasShow ? `<span class="w-1 h-1 rounded-full" style="background-color: var(--accent);"></span>` : ''}
               ${hasHold ? `<span class="w-1 h-1 rounded-full" style="background-color: var(--warning);"></span>` : ''}
             </span>`
          : ''
        }
      </button>
    `);
  }

  return cells.join('');
}

export function renderHomeTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid) || { id: uid, name: 'Thành viên', bg: '#141416', text: '#ffffff' };
  const members = Array.isArray(state.members) ? state.members : [];
  const savedAvatars = readSavedAvatarsMap();
  const todayIso = getTodayISO();
  const isDark = isDarkModeActive();

  const targetYear = Number(state.selectedYear) || new Date().getFullYear();
  const targetMonth = Number(state.selectedMonth) || (new Date().getMonth() + 1);
  const selectedIso = state.homeSelectedDate || todayIso;

  const officialShows = (getActiveNonCancelledShows() || []).filter(sh => sh && !sh.isHold && !sh.isPersonalBusy);
  const activeHolds = (state.shows || []).filter(
    s => s && s.isHold && !s.isPersonalBusy && !s.isCancelled && (s.ownerId === uid || (s.memberIds || []).includes(uid))
  );

  const selectedStats = computeDayTeamStats(selectedIso, officialShows, members);

  const holdCrewSet = new Set();
  (state.shows || []).forEach(s => {
    if (!s || !s.isHold || s.isPersonalBusy || s.isCancelled) return;
    if (!getShowActiveDates(s).includes(selectedIso)) return;
    (s.memberIds || []).forEach(mid => holdCrewSet.add(mid));
  });
  const busyCrewList = selectedStats.onSet;
  const busyCrewIds = new Set(busyCrewList.map(m => m.id));
  const holdCrewList = members.filter(m => !busyCrewIds.has(m.id) && holdCrewSet.has(m.id));
  const freeCrewList = members.filter(m => !busyCrewIds.has(m.id) && !holdCrewSet.has(m.id));

  const dowLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const next7Days = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(`${todayIso}T00:00:00`);
    dt.setDate(dt.getDate() + i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const count = officialShows.filter(sh => getShowActiveDates(sh).includes(iso)).length;
    return {
      iso,
      dayNum: dt.getDate(),
      dowLabel: dowLabels[dt.getDay()],
      count,
      isToday: iso === todayIso,
      isSelected: iso === selectedIso
    };
  });
  const max7Count = Math.max(1, ...next7Days.map(d => d.count));
  const total7Count = next7Days.reduce((s, d) => s + d.count, 0);
  const peak7Day = next7Days.reduce((best, d) => (d.count > best.count ? d : best), next7Days[0]);

  const monthPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;

  const myUpcomingShows = officialShows
    .filter(sh => {
      const end = sh.endDate || sh.startDate || '';
      return end >= todayIso && ((sh.memberIds || []).includes(uid) || sh.ownerId === uid);
    })
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

  const heroShow = myUpcomingShows[0] || null;
  const upcomingNext = myUpcomingShows.slice(1);

  const heroBrief = heroShow?.handoverBrief || {};
  const heroHasCallSheet = Boolean(
    heroBrief.callTime || heroBrief.meetingPlace || heroBrief.contactPhone || heroBrief.contactName
  );
  const heroMapsHref = heroBrief.meetingPlace
    ? (/^https?:\/\//i.test(heroBrief.meetingPlace.trim())
      ? heroBrief.meetingPlace.trim()
      : `https://maps.google.com/?q=${encodeURIComponent(heroBrief.meetingPlace.trim())}`)
    : (heroShow ? `https://maps.google.com/?q=${encodeURIComponent(heroShow.location || '')}` : '');
  const heroTelHref = heroBrief.contactPhone
    ? `tel:${String(heroBrief.contactPhone).replace(/[^0-9+]/g, '')}`
    : '';
  const heroWeather = (heroShow && typeof window !== 'undefined' && typeof window.asGetShowWeather === 'function')
    ? window.asGetShowWeather(heroShow.location, heroShow.startDate || todayIso)
    : null;

  const dismissedAlerts = new Set(Array.isArray(state.homeDismissedAlerts) ? state.homeDismissedAlerts : []);
  const alertsExpanded = state.homeAlertsExpanded !== false;
  const urgentAlerts = [];

  const conflictNames = [];
  members.forEach(m => {
    const cnt = officialShows.filter(sh => getShowActiveDates(sh).includes(selectedIso) && (sh.memberIds || []).includes(m.id)).length;
    if (cnt >= 2) conflictNames.push(m.name);
  });
  if (conflictNames.length > 0) {
    urgentAlerts.push({
      id: `conflict_${selectedIso}`,
      tone: 'danger',
      icon: 'fa-triangle-exclamation',
      badge: 'Trùng lịch',
      title: `${conflictNames.slice(0, 2).join(', ')} trùng show ${formatDayMonth(selectedIso)}`,
      sub: `${selectedStats.dayShows.length} show chạy cùng ngày`,
      actionLabel: 'Xem lịch',
      onAction: `appActions.setTab('matrix')`
    });
  }

  const soonHolds = (state.shows || []).filter(s => {
    if (!s || !s.isHold || s.isPersonalBusy || s.isCancelled || !s.startDate) return false;
    const diff = getDaysUntil(todayIso, s.startDate);
    return diff >= 0 && diff <= 3;
  });
  if (soonHolds.length > 0) {
    const h0 = soonHolds[0];
    const diff0 = getDaysUntil(todayIso, h0.startDate);
    urgentAlerts.push({
      id: `hold_soon_${h0.id}`,
      tone: 'warning',
      icon: 'fa-clock',
      badge: 'Giữ lịch sát ngày',
      title: `${cleanHoldTitle(h0.location)} (${formatDayMonth(h0.startDate)}) còn ${diff0} ngày`,
      sub: `${soonHolds.length} lịch giữ chỗ chưa chốt`,
      actionLabel: 'Kiểm tra',
      onAction: `holdBellActions.openBellDrawer()`
    });
  }

  const zeroCtpShows = officialShows.filter(sh => {
    if (!sh || !(sh.memberIds || []).includes(uid)) return false;
    const endIso = sh.endDate || sh.startDate || '';
    if (!endIso || endIso > todayIso || !String(endIso).startsWith(monthPrefix)) return false;
    const it = state.ctpItems?.[sh.id] || { tasks: {}, extras: [] };
    const tSum = Object.values(it.tasks || {}).reduce((s, v) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
    const eSum = (it.extras || []).reduce((s, e) => s + (Number(e?.amount) || 0), 0);
    return (tSum + eSum) === 0;
  });
  if (zeroCtpShows.length > 0) {
    urgentAlerts.push({
      id: `zero_ctp_${monthPrefix}`,
      tone: 'accent',
      icon: 'fa-receipt',
      badge: 'Quên tiền CTP',
      title: `${zeroCtpShows.length} show đã chạy xong đang để 0đ`,
      sub: zeroCtpShows.slice(0, 2).map(s => `${s.location} (${formatDayMonth(s.startDate)})`).join(' · '),
      actionLabel: 'Điền CTP',
      onAction: `appActions.setTab('ctp')`
    });
  }

  const missingRoleShows = officialShows.filter(sh => {
    if (!sh || !sh.startDate) return false;
    const diff = getDaysUntil(todayIso, sh.startDate);
    if (diff < 0 || diff > 3) return false;
    const crew = Array.isArray(sh.memberIds) ? sh.memberIds : [];
    return crew.some(mid => !Array.isArray(sh.roles?.[mid]) || sh.roles[mid].filter(Boolean).length === 0);
  });
  if (missingRoleShows.length > 0) {
    const m0 = missingRoleShows[0];
    const cleanLoc = String(m0.location || '').trim();
    const displayLoc = cleanLoc ? (cleanLoc.charAt(0).toUpperCase() + cleanLoc.slice(1)) : 'Show';
    urgentAlerts.push({
      id: `missing_role_${m0.id}`,
      tone: 'warning',
      icon: 'fa-user-tag',
      badge: 'Thiếu vai trò',
      title: `${displayLoc} (${formatDayMonth(m0.startDate)}) chưa gắn vai trò`,
      sub: `${missingRoleShows.length} show sắp chạy thiếu phân vai`,
      actionLabel: 'Gắn vai trò',
      onAction: `appActions.openEditModal('${escapeHtml(m0.id)}')`
    });
  }

  const visibleAlerts = urgentAlerts.filter(a => !dismissedAlerts.has(a.id));

  const fullMonthBoard = members
    .map(m => {
      const cnt = officialShows.filter(sh => {
        if (!Array.isArray(sh.memberIds) || !sh.memberIds.includes(m.id)) return false;
        return getShowActiveDates(sh).some(d => String(d).startsWith(monthPrefix));
      }).length;
      return { member: m, count: cnt };
    })
    .sort((a, b) => b.count - a.count || String(a.member.name || '').localeCompare(String(b.member.name || ''), 'vi'));
  const mvpBoard = fullMonthBoard.filter(x => x.count > 0).slice(0, 3);
  const podiumBoard = [
    mvpBoard[1] ? { rank: 2, item: mvpBoard[1], cls: 'podium-2', ghost: 'rank-2' } : null,
    mvpBoard[0] ? { rank: 1, item: mvpBoard[0], cls: 'podium-1', ghost: 'rank-1' } : null,
    mvpBoard[2] ? { rank: 3, item: mvpBoard[2], cls: 'podium-3', ghost: 'rank-3' } : null
  ].filter(Boolean);
  const myRankIdx = fullMonthBoard.findIndex(x => x.member.id === uid);
  const myRank = myRankIdx >= 0 ? myRankIdx + 1 : members.length;
  const myMonthCount = myRankIdx >= 0 ? fullMonthBoard[myRankIdx].count : 0;
  const thirdCount = fullMonthBoard[2]?.count || 1;
  const gapToTop3 = Math.max(0, thirdCount - myMonthCount);
  const pctToTop3 = Math.min(100, Math.round((myMonthCount / Math.max(1, thirdCount)) * 100));

  const pendingPost = officialShows
    .filter(sh => {
      if (!sh) return false;
      const involved = (sh.memberIds || []).includes(uid) || sh.ownerId === uid;
      if (!involved) return false;
      const endIso = sh.endDate || sh.startDate || '';
      return endIso <= todayIso;
    })
    .sort((a, b) => {
      const aDone = a.postStatus === 'done' ? 1 : 0;
      const bDone = b.postStatus === 'done' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return String(b.endDate || b.startDate || '').localeCompare(String(a.endDate || a.startDate || ''));
    })
    .slice(0, 5)
    .map(sh => {
      const isDone = sh.postStatus === 'done';
      return {
        show: sh,
        isDone,
        badgeLabel: isDone ? 'Đã xong' : 'Chờ xử lý'
      };
    });
  const pendingPostCount = pendingPost.filter(x => !x.isDone).length;

  const curProf = state.memberProfiles?.[uid] || {};
  const myAvatarSrc = curProf.avatarUrl || curProf.avatar || savedAvatars[uid] || '';
  const logoSrc =
    state.customLogoDataUrl ||
    state.customLogoUrl ||
    state.studioLogoUrl ||
    (() => {
      try {
        return localStorage.getItem('as_custom_logo_2026') || '';
      } catch {
        return '';
      }
    })() ||
    './assets/logo.png';
  const fallbackLogoSvg =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23141416'/%3E%3Ctext x='32' y='40' text-anchor='middle' font-family='Arial,sans-serif' font-weight='900' font-size='22' fill='%23fb923c'%3EA%C3%97S%3C/text%3E%3C/svg%3E";

  const heroVectorSvg = `
    <svg viewBox="0 0 180 120" fill="none" xmlns="http://www.w3.org/2000/svg" class="hidden sm:block w-[132px] md:w-[148px] h-auto shrink-0 pointer-events-none select-none">
      <circle cx="104" cy="62" r="46" fill="rgba(251,146,60,0.13)"/>
      <circle cx="138" cy="32" r="18" fill="rgba(239,68,68,0.13)"/>
      <g transform="translate(88 12) rotate(-7)">
        <line x1="6" y1="10" x2="46" y2="10" stroke="#e2e8f0" stroke-width="1.8" stroke-linecap="round"/>
        <ellipse cx="6" cy="7" rx="8" ry="2" fill="#fb923c"/>
        <ellipse cx="46" cy="7" rx="8" ry="2" fill="#fb923c"/>
        <rect x="16" y="7" width="20" height="8" rx="4" fill="#ffffff"/>
        <circle cx="26" cy="17" r="3.2" fill="#ea580c"/>
      </g>
      <g transform="translate(34 44) rotate(-3)">
        <path d="M10 10 V4 H34 V10" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="4" y="10" width="44" height="26" rx="5" fill="#27272a" stroke="#52525b" stroke-width="1.2"/>
        <rect x="10" y="15" width="18" height="12" rx="2" fill="#f97316" fill-opacity="0.28" stroke="#fb923c" stroke-width="1.1"/>
        <circle cx="38" cy="18" r="2.6" fill="#ef4444"/>
        <circle cx="38" cy="26" r="2" fill="#fb923c"/>
        <path d="M48 15 L60 10 V36 L48 31 Z" fill="#18181b" stroke="#52525b" stroke-width="1.2"/>
        <rect x="59" y="12" width="4" height="22" rx="1.5" fill="#fb923c"/>
      </g>
      <g transform="translate(106 72) rotate(5)">
        <rect x="0" y="8" width="38" height="22" rx="3" fill="#18181b" stroke="#52525b" stroke-width="1.2"/>
        <path d="M15 15 L24 19 L15 23 Z" fill="#fb923c"/>
        <rect x="0" y="2" width="38" height="6" rx="1.5" fill="#fb923c"/>
        <path d="M7 2 L12 8 M17 2 L22 8 M27 2 L32 8" stroke="#18181b" stroke-width="2.4"/>
      </g>
      <circle cx="28" cy="36" r="2.5" fill="#fb923c" opacity="0.8"/>
      <circle cx="152" cy="54" r="2" fill="#f87171" opacity="0.7"/>
    </svg>
  `;

  const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1;
  const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear;
  const nextMonth = targetMonth === 12 ? 1 : targetMonth + 1;
  const nextYear = targetMonth === 12 ? targetYear + 1 : targetYear;

  const okColor = isDark ? '#34d399' : '#059669';
  const okSoft = isDark ? 'rgba(52, 211, 153, 0.12)' : 'rgba(16, 185, 129, 0.11)';

  const heroBlockHtml = (() => {
    const greetingHeader = `
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[20px] sm:text-[24px] font-extrabold tracking-tight leading-none text-white">
              Chào <span class="font-serif-italic font-semibold" style="color: #fb923c;">${escapeHtml(curMem.name)}</span>
            </span>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold" style="background-color: rgba(255,255,255,0.08); color: #d4d4d8;">
              ${escapeHtml(formatDayMonth(todayIso))} · ${freeCrewList.length} NS rảnh
            </span>
          </div>
        </div>
        ${activeHolds.length > 0 ? `
          <button
            type="button"
            onclick="holdBellActions.openBellDrawer()"
            class="px-2.5 py-1 rounded-full text-[10px] font-bold border-0 cursor-pointer shrink-0"
            style="background-color: rgba(251, 191, 36, 0.16); color: #fbbf24;"
          >
            ${activeHolds.length} giữ lịch
          </button>
        ` : ''}
      </div>
    `;

    if (!heroShow) {
      return `
        <section class="as-humind-card rounded-[22px] overflow-hidden h-full flex flex-col">
          <div class="p-4 sm:p-5 text-white flex-1 flex items-center justify-between gap-4" style="background-color: var(--hero-bg);">
            <div class="min-w-0 flex-1 space-y-3">
              ${greetingHeader}
              <div class="rounded-[16px] p-3.5 flex items-center justify-between gap-3" style="background-color: rgba(255,255,255,0.06);">
                <div class="min-w-0">
                  <div class="text-[13.5px] font-bold text-white">Hiện chưa có show sắp tới</div>
                  <div class="text-[11px] text-zinc-400 mt-0.5">Tranh thủ nghỉ ngơi hoặc lên kèo mới cho ekip.</div>
                </div>
                <button
                  type="button"
                  onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')"
                  class="px-3.5 py-2 rounded-[11px] text-[11px] font-bold text-white border-0 cursor-pointer shrink-0"
                  style="background: var(--accent-grad);"
                >
                  + Nổ show
                </button>
              </div>
            </div>
            ${heroVectorSvg}
          </div>
        </section>
      `;
    }

    const activeDates = getShowActiveDates(heroShow);
    const isRunningToday = activeDates.includes(todayIso);
    const diffDays = getDaysUntil(todayIso, heroShow.startDate);
    const statusPill = isRunningToday
      ? 'Đang chạy hôm nay'
      : diffDays === 1
        ? 'Ngày mai'
        : diffDays > 1
          ? `Còn ${diffDays} ngày`
          : formatDateRangeShort(heroShow);

    const partner = getVisiblePartnerText(heroShow);
    const ownerObj = getMember(heroShow.ownerId);
    const crewIds = Array.isArray(heroShow.memberIds) ? heroShow.memberIds : [];
    const myRoles = Array.isArray(heroShow.roles?.[uid]) ? heroShow.roles[uid].filter(Boolean).join(', ') : '';

    return `
      <section class="as-humind-card rounded-[22px] overflow-hidden h-full flex flex-col">
        <div class="p-4 sm:p-5 text-white flex-1" style="background-color: var(--hero-bg);">
          <div class="flex items-center justify-between gap-4">
            <div class="min-w-0 flex-1 space-y-3">
              ${greetingHeader}

              <div
                onclick="appActions.openShowDetail('${escapeHtml(heroShow.id)}')"
                class="rounded-[16px] p-3.5 sm:p-4 cursor-pointer transition hover:opacity-95"
                style="background-color: rgba(255, 255, 255, 0.065);"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold" style="background-color: rgba(251, 146, 60, 0.2); color: #fb923c;">
                      <span class="w-1.5 h-1.5 rounded-full" style="background-color: #fb923c;"></span>
                      <span>${escapeHtml(statusPill)}</span>
                    </span>
                    <span class="text-[11px] font-semibold text-zinc-300">
                      ${escapeHtml(formatDateRangeShort(heroShow))} (${activeDates.length || 1}n)
                    </span>
                    ${myRoles ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-zinc-100">${escapeHtml(myRoles)}</span>` : ''}
                  </div>
                  <span class="text-[11px] font-bold" style="color: #fb923c;">Chi tiết ↗</span>
                </div>

                <h2 class="text-[19px] sm:text-[22px] font-extrabold tracking-tight leading-snug mt-2 truncate text-white">
                  ${escapeHtml(heroShow.location)}${partner ? ` <span class="font-medium text-zinc-400">· ${escapeHtml(partner)}</span>` : ''}
                </h2>

                ${heroWeather ? `
                  <div class="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px] text-zinc-300">
                    <span class="px-2 py-0.5 rounded-full font-bold" style="background-color: rgba(255,255,255,0.09); color: #f4f4f6;">
                      <i class="fa-solid ${escapeHtml(heroWeather.icon)} mr-1 text-amber-300"></i>${escapeHtml(heroWeather.text)}${heroWeather.rain ? ` · ${escapeHtml(heroWeather.rain)}` : ''}
                    </span>
                    ${heroWeather.golden ? `<span class="text-zinc-400"><i class="fa-regular fa-sun mr-1 text-amber-300"></i>${escapeHtml(heroWeather.golden)}</span>` : ''}
                  </div>
                ` : ''}

                <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    ${renderCrewAvatarStack(crewIds, savedAvatars)}
                    <div class="text-[11.5px] text-zinc-300 truncate">
                      Chủ show: <strong class="text-white">${escapeHtml(ownerObj.name)}</strong> · ${crewIds.length} nhân sự
                    </div>
                  </div>
                </div>

                ${heroHasCallSheet ? `
                  <div onclick="event.stopPropagation();" class="mt-3 pt-2.5 flex flex-wrap items-center gap-1.5" style="border-top: 1px solid rgba(255,255,255,0.09);">
                    ${heroBrief.callTime ? `
                      <span class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-extrabold inline-flex items-center gap-1.5" style="background-color: rgba(255,255,255,0.12); color: #ffffff;">
                        <i class="fa-regular fa-clock text-amber-300"></i>${escapeHtml(heroBrief.callTime)} Có mặt
                      </span>
                    ` : ''}
                    ${heroMapsHref ? `
                      <a href="${escapeHtml(heroMapsHref)}" target="_blank" rel="noopener" class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-bold inline-flex items-center gap-1.5 no-underline" style="background-color: rgba(255,255,255,0.09); color: #e4e4e7;">
                        <i class="fa-solid fa-location-dot text-orange-400"></i>Mở Maps
                      </a>
                    ` : ''}
                    ${heroTelHref ? `
                      <a href="${escapeHtml(heroTelHref)}" class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-bold inline-flex items-center gap-1.5 no-underline" style="background-color: rgba(255,255,255,0.09); color: #e4e4e7;">
                        <i class="fa-solid fa-phone text-emerald-400"></i>Gọi Lead
                      </a>
                    ` : ''}
                    <button type="button" onclick="appActions.openQuickExpenseModal()" class="h-7 px-2.5 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-extrabold inline-flex items-center gap-1 text-white" style="background: var(--accent-grad);">
                      <i class="fa-solid fa-plus"></i>Chi phí
                    </button>
                    <button type="button" onclick="appActions.openCallSheetFromHome('${escapeHtml(heroShow.id)}')" class="h-7 px-2.5 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-bold ml-auto" style="background-color: rgba(255,255,255,0.07); color: #d4d4d8;">
                      Call Sheet
                    </button>
                  </div>
                ` : `
                  <div onclick="event.stopPropagation();" class="mt-3 pt-2.5 flex items-center justify-between gap-2 flex-wrap" style="border-top: 1px solid rgba(255,255,255,0.09);">
                    <span class="text-[11px] font-semibold text-amber-300">
                      <i class="fa-solid fa-circle-exclamation mr-1"></i>Chưa có thông tin (giờ có mặt, Maps, SĐT BTC)
                    </span>
                    <button type="button" onclick="appActions.openCallSheetFromHome('${escapeHtml(heroShow.id)}')" class="h-7 px-3 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-extrabold text-white" style="background: var(--accent-grad);">
                      Điền ngay →
                    </button>
                  </div>
                `}
              </div>
            </div>

            ${heroVectorSvg}
          </div>
        </div>

        ${upcomingNext.length > 0 ? `
          <div class="p-3 sm:px-5 sm:py-3" style="background-color: var(--bg-surface);">
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-[10px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">
                Lịch sắp tới của bạn (${upcomingNext.length})
              </span>
              <span class="text-[10px] font-semibold" style="color: var(--text-muted);">
                Kéo / vuốt ngang để xem →
              </span>
            </div>
            <div
              onmousedown="if(event.button!==0)return;const el=this;el.dataset.drag='1';el.dataset.sx=event.pageX;el.dataset.sl=el.scrollLeft;el.dataset.moved='0';"
              onmousemove="const el=this;if(el.dataset.drag!=='1')return;const dx=event.pageX-Number(el.dataset.sx||0);if(Math.abs(dx)>4)el.dataset.moved='1';el.scrollLeft=Number(el.dataset.sl||0)-dx;"
              onmouseup="const el=this;el.dataset.drag='0';setTimeout(()=>{el.dataset.moved='0';},0);"
              onmouseleave="this.dataset.drag='0';"
              style="-webkit-overflow-scrolling: touch; touch-action: pan-x; cursor: grab;"
              class="flex gap-2 overflow-x-auto no-scrollbar pb-0.5 select-none"
            >
              ${upcomingNext.map(sh => {
                const p = getVisiblePartnerText(sh);
                const ow = getMember(sh.ownerId);
                const days = getShowActiveDates(sh).length || 1;
                return `
                  <div
                    onclick="if(this.parentElement?.dataset?.moved==='1')return;appActions.openShowDetail('${escapeHtml(sh.id)}')"
                    class="min-w-[195px] sm:min-w-[220px] max-w-[245px] shrink-0 rounded-[12px] px-3 py-2 cursor-pointer transition flex items-center justify-between gap-2 hover:opacity-90"
                    style="background-color: var(--bg-subtle);"
                  >
                    <div class="min-w-0">
                      <div class="text-[10px] font-extrabold leading-tight" style="color: var(--accent);">
                        ${escapeHtml(formatDateRangeShort(sh))} <span style="opacity: 0.75;">(${days}n)</span>
                      </div>
                      <div class="text-[11.5px] font-bold truncate mt-0.5 leading-snug">${escapeHtml(sh.location)}</div>
                      <div class="text-[9.5px] truncate leading-tight" style="color: var(--text-muted);">${escapeHtml(p || ow.name)}</div>
                    </div>
                    <span class="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full shrink-0" style="background-color: var(--bg-surface); color: var(--text-secondary);">
                      ${(sh.memberIds || []).length} NS
                    </span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  })();

  return `
    <main
      style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary); -webkit-overflow-scrolling: touch;"
      class="as-home-main flex-1 min-h-0 overflow-y-auto custom-scroll px-3 sm:px-5 lg:px-7 tabular-nums"
    >
      <div class="w-full max-w-none space-y-4">

        <!-- Header -->
        <div class="flex items-center justify-between gap-2 pb-0.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <div
              onclick="appActions.tapLogoSecret()"
              class="w-9 h-9 rounded-[11px] overflow-hidden shrink-0 cursor-pointer flex items-center justify-center text-white font-extrabold text-[11px]"
              style="background-color: var(--hero-bg);"
            >
              <img
                data-brand-logo="true"
                src="${escapeHtml(logoSrc)}"
                onerror="this.onerror=null;this.src='${fallbackLogoSvg}'"
                alt="Action x Say"
                class="w-full h-full object-cover block"
              />
            </div>
            <div class="min-w-0 leading-tight">
              <div class="text-[14px] font-extrabold tracking-tight truncate">ACTION × SAY</div>
              <div class="text-[10.5px] font-semibold" style="color: var(--accent);">${state.cloudSynced ? 'Cloud • Live' : 'Local'}</div>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onclick="appActions.toggleThemeMode()"
              class="as-humind-card w-8 h-8 rounded-full border-0 text-xs inline-flex items-center justify-center cursor-pointer"
              style="color: var(--text-primary);"
              title="Đổi giao diện Sáng / Tối"
            >
              <i class="fa-regular ${isDark ? 'fa-sun text-amber-300' : 'fa-moon'}"></i>
            </button>
            <button
              type="button"
              onclick="holdBellActions.openBellDrawer()"
              class="as-humind-card relative w-8 h-8 rounded-full border-0 text-xs inline-flex items-center justify-center cursor-pointer"
              style="color: var(--text-primary);"
              title="Lịch giữ chỗ"
            >
              <i class="fa-regular fa-bell"></i>
              ${activeHolds.length > 0 ? `<span style="background: var(--accent-grad);" class="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center">${activeHolds.length}</span>` : ''}
            </button>
            <button
              type="button"
              onclick="appActions.openCrewPassModal()"
              title="Hồ sơ & Thẻ VIP"
              class="w-8 h-8 rounded-full overflow-hidden shrink-0 cursor-pointer border-0 p-0 font-bold text-[10px] inline-flex items-center justify-center text-white"
              style="background-color: ${escapeHtml(curMem.bg || '#141416')};"
            >
              ${myAvatarSrc
                ? `<img src="${escapeHtml(myAvatarSrc)}" alt="${escapeHtml(curMem.name)}" class="w-full h-full object-cover block" />`
                : escapeHtml(getMemberInitials(curMem))
              }
            </button>
          </div>
        </div>

        <!-- HÀNG 1: HERO (8 cột) + MẬT ĐỘ SHOW 7 NGÀY TỚI (4 cột) -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div class="lg:col-span-8">
            ${heroBlockHtml}
          </div>

          <div class="lg:col-span-4">
            <section class="as-humind-card rounded-[22px] p-4 sm:p-5 h-full flex flex-col justify-between gap-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="text-[13.5px] font-extrabold">Mật độ show 7 ngày tới</div>
                  <div class="text-[11px] mt-0.5" style="color: var(--text-muted);">Chạm cột ngày để xem lịch &amp; ekip</div>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0" style="background-color: var(--accent-soft); color: var(--accent);">
                  ${total7Count} show
                </span>
              </div>

              <div class="grid grid-cols-7 gap-1 items-end py-1">
                ${next7Days.map(d => {
                  const barH = d.count === 0 ? 6 : Math.max(20, Math.round((d.count / max7Count) * 76));
                  return `
                    <button
                      type="button"
                      onclick="appActions.setHomeSelectedDate('${escapeHtml(d.iso)}')"
                      class="flex flex-col items-center gap-1.5 py-1.5 px-1 rounded-[12px] border-0 cursor-pointer transition"
                      style="background-color: ${d.isSelected ? 'var(--accent-soft)' : 'transparent'};"
                    >
                      <span class="text-[10.5px] font-extrabold" style="color: ${d.count > 0 ? 'var(--accent)' : 'var(--text-muted)'};">${d.count}</span>
                      <div class="w-full h-[80px] flex items-end justify-center">
                        <span
                          class="w-3.5 sm:w-4 rounded-full transition-all"
                          style="height: ${barH}px; background: ${d.count > 0 ? 'var(--accent-grad)' : 'var(--bg-subtle)'};"
                        ></span>
                      </div>
                      <div class="leading-tight text-center">
                        <div class="text-[10.5px] font-extrabold" style="color: ${d.isSelected ? 'var(--accent)' : 'var(--text-primary)'};">${d.dayNum}</div>
                        <div class="text-[9px] font-semibold" style="color: var(--text-muted);">${d.isToday ? 'Nay' : d.dowLabel}</div>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>

              <div class="rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 text-[11px]" style="background-color: var(--bg-subtle);">
                <span style="color: var(--text-secondary);">Cao điểm tuần tới</span>
                <span class="font-extrabold" style="color: var(--text-primary);">
                  ${peak7Day && peak7Day.count > 0 ? `${peak7Day.dowLabel} ${peak7Day.dayNum}/${targetMonth} · ${peak7Day.count} show` : 'Tuần tới đang trống'}
                </span>
              </div>
            </section>
          </div>
        </div>

        ${visibleAlerts.length > 0 ? `
          <section class="as-humind-card rounded-[20px] overflow-hidden">
            <div class="px-4 py-2.5 flex items-center justify-between gap-2" style="${alertsExpanded ? 'border-bottom: 1px solid var(--border-subtle);' : ''}">
              <button
                type="button"
                onclick="appActions.toggleHomeAlertsExpanded()"
                class="flex items-center gap-2 min-w-0 bg-transparent border-0 p-0 cursor-pointer text-left"
              >
                <span class="w-2 h-2 rounded-full shrink-0" style="background-color: var(--danger);"></span>
                <span class="text-[12.5px] font-extrabold tracking-tight truncate" style="color: var(--text-primary);">Cần xử lý ngay</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0" style="background-color: var(--danger-soft); color: var(--danger);">
                  ${visibleAlerts.length} việc
                </span>
                ${!alertsExpanded ? `
                  <span class="hidden sm:inline text-[11px] font-medium truncate ml-1" style="color: var(--text-muted);">
                    — ${escapeHtml(visibleAlerts[0].title)}${visibleAlerts.length > 1 ? ` và ${visibleAlerts.length - 1} việc khác` : ''}
                  </span>
                ` : ''}
              </button>

              <button
                type="button"
                onclick="appActions.toggleHomeAlertsExpanded()"
                class="h-7 px-2.5 rounded-full text-[10.5px] font-bold border-0 cursor-pointer shrink-0 inline-flex items-center gap-1"
                style="background-color: var(--bg-subtle); color: var(--text-secondary);"
              >
                <span>${alertsExpanded ? 'Thu gọn' : 'Mở xem'}</span>
                <i class="fa-solid ${alertsExpanded ? 'fa-chevron-up' : 'fa-chevron-down'} text-[9px]"></i>
              </button>
            </div>

            ${alertsExpanded ? `
              <div class="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                ${visibleAlerts.map(item => {
                  const colorVar = item.tone === 'danger' ? 'var(--danger)' : item.tone === 'warning' ? 'var(--warning)' : 'var(--accent)';
                  const softVar = item.tone === 'danger' ? 'var(--danger-soft)' : item.tone === 'warning' ? 'var(--warning-soft)' : 'var(--accent-soft)';
                  return `
                    <div class="rounded-[14px] p-2.5 flex items-center justify-between gap-2.5 min-w-0" style="background-color: var(--bg-subtle);">
                      <div onclick="${item.onAction}" class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <span class="w-9 h-9 rounded-[11px] inline-flex items-center justify-center text-[13px] shrink-0" style="background-color: ${softVar}; color: ${colorVar};">
                          <i class="fa-solid ${escapeHtml(item.icon)}"></i>
                        </span>
                        <div class="min-w-0 flex-1">
                          <div class="text-[12px] font-extrabold truncate leading-snug" style="color: var(--text-primary);">${escapeHtml(item.title)}</div>
                          <div class="flex items-center gap-1.5 text-[10.5px] mt-0.5 min-w-0">
                            <span class="font-bold shrink-0" style="color: ${colorVar};">${escapeHtml(item.badge)}</span>
                            <span style="color: var(--text-muted);">·</span>
                            <span class="truncate" style="color: var(--text-secondary);">${escapeHtml(item.sub)}</span>
                          </div>
                        </div>
                      </div>

                      <div class="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onclick="${item.onAction}"
                          class="h-7 px-2.5 rounded-[9px] border-0 text-[10.5px] font-extrabold cursor-pointer whitespace-nowrap"
                          style="background-color: var(--bg-surface); color: ${colorVar};"
                        >${escapeHtml(item.actionLabel)}</button>
                        <button
                          type="button"
                          onclick="appActions.dismissHomeAlert('${escapeHtml(item.id)}')"
                          title="Ẩn nhắc nhở này"
                          aria-label="Ẩn nhắc nhở này"
                          class="w-7 h-7 rounded-[9px] border-0 text-[11px] font-bold cursor-pointer inline-flex items-center justify-center shrink-0"
                          style="background-color: var(--bg-surface); color: var(--text-muted);"
                        ><i class="fa-solid fa-check"></i></button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </section>
        ` : ''}

        <!-- HÀNG 2: KHỐI LỊCH & ĐIỀU PHỐI (BOX RIÊNG) + BỤC BẢNG VÀNG (BOX RIÊNG) -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section id="as-home-dispatch-card" class="lg:col-span-8 xl:col-span-9 as-humind-card rounded-[22px] overflow-hidden flex flex-col">
            <div class="px-4 py-2.5 flex items-center justify-between gap-2 text-white" style="background-color: var(--hero-bg);">
              <div class="flex items-center gap-2 min-w-0">
                <button type="button" onclick="appActions.setMonth(${prevMonth}); appActions.setYear(${prevYear});" class="w-7 h-7 rounded-full border-0 cursor-pointer text-white/80 hover:text-white flex items-center justify-center" style="background-color: rgba(255,255,255,0.08);">‹</button>
                <span class="text-[13px] font-extrabold truncate">Tháng ${targetMonth}, ${targetYear}</span>
                <button type="button" onclick="appActions.setMonth(${nextMonth}); appActions.setYear(${nextYear});" class="w-7 h-7 rounded-full border-0 cursor-pointer text-white/80 hover:text-white flex items-center justify-center" style="background-color: rgba(255,255,255,0.08);">›</button>
                ${selectedIso !== todayIso ? `
                  <button type="button" onclick="appActions.setHomeSelectedDate('${escapeHtml(todayIso)}')" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border-0 cursor-pointer" style="background-color: rgba(251,146,60,0.2); color: #fb923c;">Hôm nay</button>
                ` : ''}
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span class="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold" style="background-color: rgba(255,255,255,0.1); color: #e4e4e7;">
                  ${escapeHtml(formatDayMonth(selectedIso))} · ${selectedStats.dayShows.length} show
                </span>
                <button type="button" onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')" class="h-7 px-3 rounded-full text-[11px] font-extrabold text-white border-0 cursor-pointer" style="background: var(--accent-grad);">
                  + Nổ show
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-[380px_minmax(0,1fr)] items-stretch flex-1" style="background-color: var(--bg-surface); color: var(--text-primary);">
              <div class="p-3 md:border-r" style="border-color: var(--border-subtle);">
                <div class="rounded-[18px] overflow-hidden h-full flex flex-col justify-between" style="background-color: var(--bg-subtle);">
                  <div style="background-color: var(--bg-surface);" class="pb-2">
                    <div class="px-3 pt-3 pb-1 grid grid-cols-7 text-center text-[10.5px] font-bold" style="color: var(--text-muted);">
                      <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
                    </div>
                    <div class="px-3 pb-2 grid grid-cols-7 gap-y-0.5 text-center">
                      ${buildMonthCalendarCells(targetYear, targetMonth, selectedIso, todayIso, officialShows)}
                    </div>
                  </div>

                  <div class="flex-1 px-3.5 py-3 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2 text-[10px] whitespace-nowrap">
                        <span class="inline-flex items-center gap-1 font-extrabold" style="color: ${okColor};">
                          <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${okColor};"></span>
                          ${freeCrewList.length} Rảnh
                        </span>
                        <span class="inline-flex items-center gap-1 font-extrabold" style="color: var(--warning);">
                          <span class="w-1.5 h-1.5 rounded-full" style="background-color: var(--warning);"></span>
                          ${holdCrewList.length} Giữ
                        </span>
                        <span class="inline-flex items-center gap-1 font-extrabold" style="color: #ea580c;">
                          <span class="w-1.5 h-1.5 rounded-full" style="background-color: #ea580c;"></span>
                          ${busyCrewList.length} Đi show
                        </span>
                      </div>
                      <button
                        type="button"
                        onclick="appActions.setCheckDate('checkStart', '${escapeHtml(selectedIso)}'); appActions.setCheckDate('checkEnd', '${escapeHtml(selectedIso)}'); appActions.setTab('free_finder');"
                        class="px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer border-0 shrink-0 whitespace-nowrap"
                        style="background-color: var(--bg-surface); color: var(--accent);"
                      >Check nhiều ngày →</button>
                    </div>

                    <div class="flex flex-wrap gap-1.5">
                      ${freeCrewList.map(m => `
                        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[10.5px] font-bold" style="background-color: ${okSoft}; color: ${okColor};">
                          <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${okColor};"></span>
                          <span>${escapeHtml(m.name)}</span>
                        </span>
                      `).join('')}
                      ${holdCrewList.map(m => `
                        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[10.5px] font-bold" style="background-color: var(--warning-soft); color: var(--warning);">
                          <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--warning);"></span>
                          <span>${escapeHtml(m.name)}</span>
                        </span>
                      `).join('')}
                      ${busyCrewList.map(m => `
                        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[10.5px] font-semibold" style="background-color: var(--bg-surface); color: var(--text-secondary);">
                          <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: #ea580c;"></span>
                          <span>${escapeHtml(m.name)}</span>
                        </span>
                      `).join('')}
                    </div>
                  </div>
                </div>
              </div>

              <!-- Cột phải: Show ngày được chọn -->
              <div class="p-4 flex flex-col justify-between gap-4 border-t md:border-t-0 min-w-0" style="border-color: var(--border-subtle);">
                <div class="space-y-3 flex-1 flex flex-col">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">
                      Show ngày ${escapeHtml(formatDayMonth(selectedIso))}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold" style="background-color: rgba(234, 88, 12, 0.12); color: #ea580c;">
                      ${selectedStats.dayShows.length} show
                    </span>
                  </div>

                  ${selectedStats.dayShows.length === 0 ? (() => {
                    const funLines = [
                      'Khoảng lặng giữa những khung hình — tuyết rơi ngoài ô cửa, sạc lại pin chờ cú máy tiếp theo.',
                      'Mặt giấy trắng phủ sương lạnh — đủ tĩnh để thở, đủ mở để đón một kịch bản bất ngờ.',
                      'Gió mùa lướt qua trường quay vắng — rủ ekip làm ly cà phê nóng, giữ nhịp cho cú bứt tốc kế tiếp.'
                    ];
                    const daySeed = Number(String(selectedIso || '23').split('-')[2] || 23);
                    const funLine = funLines[daySeed % funLines.length];
                    const flakes = [
                      { left: '8%', size: 4, dur: '7.5s', delay: '0s', op: '0.65' },
                      { left: '20%', size: 6, dur: '9.2s', delay: '-2.5s', op: '0.45' },
                      { left: '34%', size: 3.5, dur: '6.8s', delay: '-4s', op: '0.7' },
                      { left: '49%', size: 5.5, dur: '8.8s', delay: '-1.2s', op: '0.5' },
                      { left: '63%', size: 4, dur: '7.9s', delay: '-5.2s', op: '0.6' },
                      { left: '77%', size: 6.5, dur: '10.1s', delay: '-3.1s', op: '0.4' },
                      { left: '89%', size: 4.5, dur: '7.2s', delay: '-6s', op: '0.65' }
                    ];
                    const treeStroke = isDark ? 'rgba(52, 211, 153, 0.36)' : 'rgba(5, 150, 105, 0.26)';
                    const treeFill = isDark ? 'rgba(16, 185, 129, 0.16)' : 'rgba(16, 185, 129, 0.11)';
                    const sceneBg = isDark
                      ? 'linear-gradient(135deg, rgba(34, 34, 43, 0.96) 0%, rgba(18, 28, 45, 0.92) 55%, rgba(28, 22, 34, 0.96) 100%)'
                      : 'linear-gradient(135deg, #eef1f5 0%, #e6edf5 58%, #f1ece8 100%)';
                    const snowSlopeFill = isDark ? 'rgba(226, 232, 240, 0.16)' : 'rgba(255, 255, 255, 0.88)';
                    const houseWallFill = isDark ? '#272732' : '#ffffff';
                    const houseRoofFill = isDark ? '#991b1b' : '#dc2626';
                    const windowGlow = isDark ? '#fbbf24' : '#f59e0b';
                    const garlandLights = [
                      { left: '8%', color: '#fbbf24', delay: '0s' },
                      { left: '20%', color: '#ef4444', delay: '-0.4s' },
                      { left: '32%', color: '#34d399', delay: '-0.9s' },
                      { left: '44%', color: '#38bdf8', delay: '-1.3s' },
                      { left: '56%', color: '#fb923c', delay: '-0.6s' },
                      { left: '68%', color: '#f472b6', delay: '-1.1s' },
                      { left: '80%', color: '#fbbf24', delay: '-1.5s' },
                      { left: '92%', color: '#34d399', delay: '-0.2s' }
                    ];
                    return `
                      <style>
                        @keyframes asSosPulse {
                          0%, 100% {
                            transform: scale(1);
                            box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.32), 0 8px 20px -10px rgba(220, 38, 38, 0.45);
                          }
                          50% {
                            transform: scale(1.015);
                            box-shadow: 0 0 0 6px rgba(220, 38, 38, 0), 0 10px 24px -10px rgba(220, 38, 38, 0.55);
                          }
                        }
                        @keyframes asSosBeacon {
                          0%, 100% { opacity: 1; transform: scale(1); }
                          50% { opacity: 0.4; transform: scale(1.2); }
                        }
                        @keyframes asSnowDrift {
                          0% { transform: translate3d(0, -18px, 0); opacity: 0; }
                          15% { opacity: 1; }
                          85% { opacity: 1; }
                          100% { transform: translate3d(-18px, 240px, 0); opacity: 0; }
                        }
                        @keyframes asQuoteFloat {
                          0%, 100% { transform: translateY(0px); }
                          50% { transform: translateY(-2px); }
                        }
                        @keyframes asOrnamentTwinkle {
                          0%, 100% { opacity: 0.42; transform: scale(0.9); }
                          50% { opacity: 1; transform: scale(1.22); }
                        }
                        @keyframes asWindowWarm {
                          0%, 100% { opacity: 0.72; }
                          50% { opacity: 1; }
                        }
                        .as-sos-rescue-btn { animation: asSosPulse 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
                        .as-sos-beacon-dot { animation: asSosBeacon 1.4s ease-in-out infinite; }
                        .as-snow-flake {
                          position: absolute;
                          top: -12px;
                          border-radius: 9999px;
                          pointer-events: none;
                          animation-name: asSnowDrift;
                          animation-timing-function: linear;
                          animation-iteration-count: infinite;
                        }
                        .as-quote-drift { animation: asQuoteFloat 3.6s ease-in-out infinite; }
                        .as-tree-light { animation: asOrnamentTwinkle 2.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
                        .as-house-glow { animation: asWindowWarm 3.2s ease-in-out infinite; }
                        @media (prefers-reduced-motion: reduce) {
                          .as-sos-rescue-btn, .as-sos-beacon-dot, .as-snow-flake, .as-quote-drift, .as-tree-light, .as-house-glow { animation: none !important; }
                        }
                      </style>
                      <div class="relative overflow-hidden rounded-[18px] px-4 sm:px-5 py-4 flex flex-col justify-between gap-3.5 flex-1 min-h-[276px] sm:min-h-[214px]" style="background: ${sceneBg}; border: 1px solid var(--border-subtle);">
                        <div class="pointer-events-none select-none absolute inset-x-0 top-0 h-5 z-10">
                          <svg viewBox="0 0 600 28" preserveAspectRatio="none" class="w-full h-full">
                            <path d="M0 4 Q75 18 150 5 T300 6 T450 5 T600 4" fill="none" stroke="${isDark ? 'rgba(255,255,255,0.22)' : 'rgba(20,20,22,0.16)'}" stroke-width="1.4"/>
                          </svg>
                          ${garlandLights.map(g => `
                            <span
                              class="as-tree-light absolute top-[6px] w-2 h-2 rounded-full"
                              style="left:${g.left};background:${g.color};box-shadow:0 0 8px ${g.color};animation-delay:${g.delay};"
                            ></span>
                          `).join('')}
                        </div>

                        ${flakes.map(f => `
                          <span
                            class="as-snow-flake"
                            style="left:${f.left};width:${f.size}px;height:${f.size}px;animation-duration:${f.dur};animation-delay:${f.delay};opacity:${f.op};background-color:${isDark ? '#e2e8f0' : '#ffffff'};box-shadow:0 0 6px ${isDark ? 'rgba(255,255,255,0.65)' : 'rgba(148,163,184,0.45)'};"
                          ></span>
                        `).join('')}

                        <svg viewBox="0 0 320 130" fill="none" xmlns="http://www.w3.org/2000/svg" class="pointer-events-none select-none absolute inset-x-2 sm:inset-x-auto sm:right-3 bottom-9 w-[calc(100%-16px)] sm:w-[270px] h-[92px] sm:h-auto z-0" preserveAspectRatio="xMidYMax meet">
                          <path d="M0 116 Q85 96 175 108 T320 100 V130 H0 Z" fill="${snowSlopeFill}"/>
                          <g transform="translate(36 46)">
                            <rect x="44" y="2" width="12" height="22" rx="2" fill="${isDark ? '#3f3f46' : '#94a3b8'}"/>
                            <path d="M4 38 L42 6 L80 38 Z" fill="${houseRoofFill}"/>
                            <path d="M10 35 L42 10 L74 35" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.88"/>
                            <rect x="12" y="38" width="60" height="36" rx="4" fill="${houseWallFill}" stroke="${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)'}"/>
                            <rect class="as-house-glow" x="21" y="47" width="14" height="14" rx="2.5" fill="${windowGlow}"/>
                            <rect class="as-house-glow" x="49" y="47" width="14" height="14" rx="2.5" fill="${windowGlow}" style="animation-delay:-1.4s;"/>
                            <rect x="37" y="54" width="10" height="20" rx="2" fill="#b45309"/>
                          </g>
                          <g transform="translate(128 22)">
                            <polygon points="44,2 47,10 56,10 49,15 51,23 44,18 37,23 39,15 32,10 41,10" fill="#fbbf24"/>
                            <path d="M44 22 L16 58 H32 L10 88 H32 L6 112 H82 L56 88 H78 L56 58 H72 Z" fill="${treeFill}" stroke="${treeStroke}" stroke-width="1.5" stroke-linejoin="round"/>
                            <rect x="38" y="112" width="12" height="10" rx="2" fill="#92400e" opacity="0.7"/>
                            <circle class="as-tree-light" cx="34" cy="54" r="3" fill="#f97316" style="animation-delay:0s;"/>
                            <circle class="as-tree-light" cx="56" cy="49" r="2.8" fill="#ef4444" style="animation-delay:-0.5s;"/>
                            <circle class="as-tree-light" cx="26" cy="84" r="3" fill="#fbbf24" style="animation-delay:-1s;"/>
                            <circle class="as-tree-light" cx="58" cy="83" r="3" fill="#38bdf8" style="animation-delay:-1.5s;"/>
                            <circle class="as-tree-light" cx="44" cy="103" r="3.2" fill="#f472b6" style="animation-delay:-0.8s;"/>
                          </g>
                          <g transform="translate(226 52)">
                            <circle cx="32" cy="54" r="20" fill="#ffffff" stroke="${isDark ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.12)'}"/>
                            <circle cx="32" cy="30" r="13" fill="#ffffff" stroke="${isDark ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.12)'}"/>
                            <path d="M20 22 H44 L41 12 H23 Z" fill="#dc2626"/>
                            <rect x="18" y="20" width="28" height="4" rx="2" fill="#ffffff"/>
                            <circle cx="28" cy="28" r="1.7" fill="#141416"/>
                            <circle cx="36" cy="28" r="1.7" fill="#141416"/>
                            <polygon points="32,31 41,33 32,35" fill="#f97316"/>
                            <rect x="22" y="40" width="20" height="5" rx="2.5" fill="#ef4444"/>
                            <circle cx="32" cy="49" r="1.8" fill="#141416"/>
                            <circle cx="32" cy="56" r="1.8" fill="#141416"/>
                          </g>
                        </svg>

                        <div class="relative z-10 space-y-2 min-w-0 pt-2">
                          <div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider" style="background-color: var(--accent-soft); color: var(--accent);">
                            <span>🎄 Intermission · ${escapeHtml(formatDayMonth(selectedIso))}</span>
                          </div>
                          <div class="w-full rounded-[14px] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style="background-color: ${isDark ? 'rgba(20, 20, 24, 0.72)' : 'rgba(255, 255, 255, 0.72)'}; border: 1px solid var(--border-subtle); backdrop-filter: blur(4px);">
                            <div class="space-y-1 min-w-0 flex-1">
                              <div class="text-[16px] sm:text-[18px] font-extrabold tracking-tight leading-snug" style="color: var(--text-primary);">
                                Ngày trống <span class="font-serif-italic font-semibold" style="color: var(--accent);">thơ mộng</span>.
                              </div>
                              <p class="as-quote-drift text-[12px] italic leading-relaxed" style="color: var(--text-secondary);">
                                “${escapeHtml(funLine)}”
                              </p>
                            </div>
                            <button
                              type="button"
                              onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')"
                              class="as-sos-rescue-btn h-9 px-4 rounded-[11px] text-[11.5px] font-black uppercase tracking-[0.1em] text-white cursor-pointer border-0 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 self-end sm:self-center"
                              style="background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%);"
                            >
                              <span class="as-sos-beacon-dot w-2 h-2 rounded-full bg-amber-300 shrink-0"></span>
                              <span>CỨU ĐÓI</span>
                            </button>
                          </div>
                        </div>

                        <div class="relative z-10 flex items-center justify-between gap-3 pt-16 sm:pt-2.5 border-t" style="border-color: var(--border-subtle);">
                          <div class="text-[11px] font-semibold truncate" style="color: var(--text-secondary);">
                            <span style="color: var(--ok); font-weight: 800;">${freeCrewList.length} NS rảnh</span> · Sẵn sàng nhận kèo gấp
                          </div>
                        </div>
                      </div>
                    `;
                  })() : `
                    <div class="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-2 max-h-[380px] overflow-y-auto no-scrollbar pr-0.5">
                      ${selectedStats.dayShows.map(sh => {
                        const partner = getVisiblePartnerText(sh);
                        const crewIds = Array.isArray(sh.memberIds) ? sh.memberIds : [];
                        const ownerObj = getMember(sh.ownerId);
                        const ownerProf = state.memberProfiles?.[sh.ownerId] || {};
                        const ownerAv = ownerProf.avatarUrl || ownerProf.avatar || savedAvatars[sh.ownerId] || '';
                        const crewText = crewIds.length > 0
                          ? crewIds.map(mid => getMember(mid).name).join(', ')
                          : 'Chưa phân công';
                        return `
                          <div
                            onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                            class="rounded-[14px] p-2.5 sm:p-3 cursor-pointer transition hover:opacity-90 flex items-center justify-between gap-2 min-w-0"
                            style="background-color: var(--bg-subtle); color: var(--text-primary);"
                          >
                            <div class="flex items-center gap-2 min-w-0 flex-1">
                              <div class="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center text-[10px] font-extrabold text-white shrink-0" style="background-color: ${escapeHtml(ownerObj.bg || '#27272a')};">
                                ${ownerAv
                                  ? `<img src="${escapeHtml(ownerAv)}" alt="${escapeHtml(ownerObj.name)}" class="w-full h-full object-cover block" />`
                                  : escapeHtml(getMemberInitials(ownerObj))
                                }
                              </div>
                              <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-1.5 min-w-0">
                                  <span class="text-[12px] font-extrabold truncate leading-snug" style="color: var(--text-primary);">
                                    ${escapeHtml(sh.location)}${partner ? ` <span class="font-medium" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}
                                  </span>
                                  <span class="px-1.5 py-[1px] rounded-full text-[9px] font-extrabold shrink-0" style="background-color: var(--bg-surface); color: var(--text-secondary);">
                                    ${escapeHtml(ownerObj.name)}
                                  </span>
                                </div>
                                <div class="text-[10.5px] truncate mt-0.5" style="color: var(--text-secondary);">
                                  Ekip: ${escapeHtml(crewText)}
                                </div>
                              </div>
                            </div>
                            <span class="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full shrink-0" style="background-color: var(--bg-surface); color: var(--text-secondary);">
                              ${crewIds.length} NS
                            </span>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  `}
                </div>
              </div>
            </div>
          </section>

          <section class="lg:col-span-4 xl:col-span-3 as-humind-card as-podium-stage rounded-[22px] p-4 flex flex-col justify-between min-h-[320px]">
            <div class="flex items-center justify-between text-[12.5px] gap-1">
              <span class="font-extrabold truncate">Bảng Vàng · T${targetMonth}</span>
              <button
                type="button"
                onclick="appActions.openLeaderboardModal()"
                class="text-[11px] font-bold bg-transparent border-0 p-0 cursor-pointer"
                style="color: var(--accent);"
              >Xem BXH →</button>
            </div>

            ${podiumBoard.length === 0 ? `
              <div class="my-auto py-8 text-center text-[11.5px]" style="color: var(--text-muted);">Chưa có dữ liệu thi đua tháng này.</div>
            ` : `
              <div class="grid grid-cols-3 items-end gap-2 pt-5 min-w-0">
                ${podiumBoard.map(p => {
                  const m = p.item.member;
                  const prof = state.memberProfiles?.[m.id] || {};
                  const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
                  const pedStyle = p.rank === 1
                    ? 'height:104px;border-top-left-radius:14px;border-top-right-radius:14px;background:linear-gradient(180deg,rgba(249,115,22,0.25) 0%,rgba(249,115,22,0.03) 100%);border-top:1.5px solid rgba(251,146,60,0.7);'
                    : p.rank === 2
                      ? 'height:74px;border-top-left-radius:14px;border-top-right-radius:14px;background:linear-gradient(180deg,rgba(148,163,184,0.18) 0%,rgba(148,163,184,0.02) 100%);border-top:1px solid rgba(148,163,184,0.5);'
                      : 'height:56px;border-top-left-radius:14px;border-top-right-radius:14px;background:linear-gradient(180deg,rgba(217,119,6,0.18) 0%,rgba(217,119,6,0.02) 100%);border-top:1px solid rgba(217,119,6,0.45);';
                  const ghostSize = p.rank === 1 ? '82px' : p.rank === 2 ? '60px' : '48px';
                  const ghostColor = p.rank === 1 ? 'var(--accent)' : p.rank === 2 ? 'var(--text-primary)' : 'var(--warning)';
                  const ghostOp = p.rank === 1 ? '0.24' : p.rank === 2 ? '0.14' : '0.22';
                  return `
                    <div class="flex flex-col items-center min-w-0">
                      <div class="relative mb-2 flex flex-col items-center">
                        ${p.rank === 1 ? `<i class="fa-solid fa-crown as-crown-float text-[14px] mb-1" style="color: var(--accent);"></i>` : `<div class="h-[18px]"></div>`}
                        <span
                          class="w-10 h-10 rounded-full overflow-hidden inline-flex items-center justify-center text-[10.5px] font-extrabold text-white shrink-0"
                          style="background-color: ${escapeHtml(m.bg || '#27272a')}; box-shadow: 0 6px 16px -6px rgba(0,0,0,0.45);"
                        >
                          ${av ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover block" />` : escapeHtml(getMemberInitials(m))}
                        </span>
                        <div class="text-[11px] font-extrabold mt-1.5 truncate max-w-full">${escapeHtml(m.name)}</div>
                        <div class="text-[10px] font-semibold" style="color: var(--text-muted);">${p.item.count} show</div>
                      </div>
                      <div class="as-podium-pedestal ${p.cls} w-full flex items-end justify-center pb-1.5 overflow-hidden" style="${pedStyle}">
                        <span class="as-rank-ghost ${p.ghost} font-black select-none pointer-events-none" style="font-size:${ghostSize};color:${ghostColor};opacity:${ghostOp};letter-spacing:-0.08em;line-height:0.78;">${p.rank}</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}

            <div class="rounded-[14px] p-3 mt-3 space-y-1.5" style="background-color: ${myRank === 1 && myMonthCount > 0 ? 'var(--accent-soft)' : 'var(--bg-subtle)'};">
              <div class="flex items-center justify-between gap-2 text-[11px]">
                <span class="font-extrabold truncate">
                  ${myRank === 1 && myMonthCount > 0 ? `👑 Bạn đang giữ #1 T${targetMonth}` : `Bạn #${myRank} · ${myMonthCount} show`}
                </span>
                <span class="text-[10px] font-bold shrink-0" style="color: var(--accent);">
                  ${myRank <= 3 && myMonthCount > 0 ? 'Trong bục' : `Còn ${gapToTop3} show vào bục`}
                </span>
              </div>
              ${!(myRank <= 3 && myMonthCount > 0) ? `
                <div class="h-1.5 rounded-full overflow-hidden" style="background-color: var(--bg-surface);">
                  <div class="h-full rounded-full" style="width: ${pctToTop3}%; background: var(--accent-grad);"></div>
                </div>
              ` : ''}
            </div>
          </section>
        </div>

        <!-- HÀNG 3: HẬU KỲ CẦN XỬ LÝ — 1 HÀNG 5 CỘT FULL MÀN HÌNH -->
        <section class="as-humind-card rounded-[22px] p-4 space-y-3" style="background-color: var(--bg-surface);">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-8 h-8 rounded-[10px] inline-flex items-center justify-center text-white shrink-0" style="background: var(--accent-grad);">
                <i class="fa-solid fa-clapperboard text-[12px]"></i>
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h2 class="text-[14px] font-extrabold leading-tight">Hậu kỳ cần xử lý</h2>
                  <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold" style="background-color: ${pendingPostCount > 0 ? 'var(--warning-soft)' : 'rgba(16, 185, 129, 0.14)'}; color: ${pendingPostCount > 0 ? 'var(--warning)' : '#059669'};">
                    ${pendingPostCount} chờ xử lý
                  </span>
                </div>
                <p class="text-[10.5px] truncate" style="color: var(--text-muted);">Chạm từng show để cập nhật trạng thái dựng &amp; trả file</p>
              </div>
            </div>
            <button
              type="button"
              onclick="appActions.setTab('shows')"
              class="h-8 px-3.5 rounded-full border-0 cursor-pointer text-[11px] font-extrabold shrink-0"
              style="background-color: var(--bg-subtle); color: var(--accent);"
            >Xem tất cả →</button>
          </div>

          ${pendingPost.length === 0
            ? `<div class="rounded-[12px] p-3 text-center text-[11.5px]" style="background-color: var(--bg-subtle); color: var(--text-muted);">Chưa có show nào kết thúc.</div>`
            : `
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                ${pendingPost.map(({ show: sh, isDone, badgeLabel }, idx) => {
                  const partner = getVisiblePartnerText(sh);
                  const isEditing = !isDone && sh.postStatus === 'editing';
                  const isUrgent = !isDone && (isEditing || idx === 0);
                  const isMid = !isDone && !isUrgent && idx <= 2;
                  const badgeBg = isDone
                    ? 'rgba(16, 185, 129, 0.16)'
                    : isUrgent
                      ? 'var(--accent-grad)'
                      : isMid
                        ? 'var(--warning-soft)'
                        : 'var(--bg-surface)';
                  const badgeColor = isDone
                    ? '#059669'
                    : isUrgent
                      ? '#ffffff'
                      : isMid
                        ? 'var(--warning)'
                        : 'var(--text-secondary)';
                  const cardBg = isDone
                    ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.13) 0%, var(--bg-subtle) 75%)'
                    : isUrgent
                      ? 'linear-gradient(135deg, rgba(249, 115, 22, 0.16) 0%, var(--bg-subtle) 72%)'
                      : isMid
                        ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.14) 0%, var(--bg-subtle) 75%)'
                        : 'var(--bg-subtle)';
                  const cardBorder = isDone
                    ? 'rgba(16, 185, 129, 0.28)'
                    : isUrgent
                      ? 'rgba(249, 115, 22, 0.30)'
                      : isMid
                        ? 'rgba(245, 158, 11, 0.26)'
                        : 'var(--border-subtle)';
                  const arrowBg = isDone
                    ? 'rgba(16, 185, 129, 0.16)'
                    : isUrgent
                      ? 'var(--accent-soft)'
                      : isMid
                        ? 'var(--warning-soft)'
                        : 'var(--bg-surface)';
                  const arrowColor = isDone
                    ? '#059669'
                    : isUrgent
                      ? 'var(--accent)'
                      : isMid
                        ? 'var(--warning)'
                        : 'var(--text-primary)';
                  return `
                    <button
                      type="button"
                      onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                      class="as-post-card ${isUrgent ? 'is-urgent' : ''} rounded-[15px] px-3.5 py-3 flex flex-col justify-between gap-2.5 text-left cursor-pointer min-w-0"
                      style="background: ${cardBg}; border: 1px solid ${cardBorder};"
                    >
                      <div class="flex items-center justify-between gap-2 text-[10.5px]">
                        <span class="font-extrabold" style="color: ${isDone ? '#059669' : isUrgent ? 'var(--accent)' : isMid ? 'var(--warning)' : 'var(--text-muted)'};">${escapeHtml(formatDateRangeShort(sh))}</span>
                        <span class="font-semibold shrink-0" style="color: var(--text-muted);">${isDone ? 'Xong' : 'Hậu kỳ'}</span>
                      </div>
                      <div class="text-[13px] font-extrabold truncate" style="color: var(--text-primary);">
                        ${escapeHtml(sh.location)}${partner ? ` <span class="font-normal" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}
                      </div>
                      <div class="flex items-center justify-between gap-2 pt-0.5">
                        <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold leading-none" style="background: ${badgeBg}; color: ${badgeColor};">
                          ${escapeHtml(badgeLabel)}
                        </span>
                        <span class="w-7 h-7 rounded-full inline-flex items-center justify-center text-[11px] shrink-0" style="background: ${arrowBg}; color: ${arrowColor};">→</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            `
          }
        </section>
      </div>
    </main>
  `;
}
