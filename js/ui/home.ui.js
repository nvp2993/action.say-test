import { state } from '../state/store.js';
import {
  escapeHtml,
  getMember,
  getTodayISO,
  formatDayMonth,
  formatCompactMoneyPlain,
  getShowActiveDates
} from '../utils/helpers.js';
import { getActiveNonCancelledShows, getVisiblePartnerText } from '../services/show.service.js';
import {
  getCombinedCtpShows,
  calculateOwnerShowMetrics,
  getMemberExtrasForShow
} from '../services/finance.service.js';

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

function computeMyFinanceSummary(uid) {
  let ctpTotal = 0;
  let ctpPendingCount = 0;
  try {
    const ctpShows = getCombinedCtpShows() || [];
    ctpShows.forEach(sh => {
      if (!sh || (sh.isHold && !sh.countHoldForBilling)) return;
      const it = state.ctpItems?.[sh.id] || { tasks: {}, extras: [] };
      const myExtras = sh.ownerId === uid ? [] : (getMemberExtrasForShow(sh.id, uid) || []);
      const tSum = Object.values(it.tasks || {}).reduce(
        (s, v) => (v !== null && v !== undefined ? s + (Number(v) || 0) : s),
        0
      );
      const eSum = myExtras.reduce((s, ex) => s + (Number(ex?.amount) || 0), 0);
      const total = tSum + eSum;
      ctpTotal += total;
      if (total > 0 && !it.paid) ctpPendingCount++;
    });
  } catch {
    ctpTotal = 0;
    ctpPendingCount = 0;
  }

  let clientDebtRemain = 0;
  let clientDebtCount = 0;
  try {
    const targetYear = Number(state.selectedYear) || new Date().getFullYear();
    const targetMonth = Number(state.selectedMonth) || (new Date().getMonth() + 1);
    (state.shows || []).forEach(sh => {
      if (!sh || sh.isCancelled || sh.isHold || sh.isPersonalBusy || !sh.startDate || sh.ownerId !== uid) return;
      const [y, m] = String(sh.startDate).split('-').map(Number);
      if (y !== targetYear || m !== targetMonth) return;
      const metrics = calculateOwnerShowMetrics(sh);
      if (metrics && Number(metrics.remainingClientDebt) > 0) {
        clientDebtRemain += Number(metrics.remainingClientDebt) || 0;
        clientDebtCount++;
      }
    });
  } catch {
    clientDebtRemain = 0;
    clientDebtCount = 0;
  }

  return { ctpTotal, ctpPendingCount, clientDebtRemain, clientDebtCount };
}

function formatCrewSummaryText(crewIds) {
  if (!Array.isArray(crewIds) || crewIds.length === 0) return 'Chưa phân công';
  if (crewIds.length <= 3) {
    return crewIds.map(mid => getMember(mid).name).join(', ');
  }
  const firstTwo = crewIds.slice(0, 2).map(mid => getMember(mid).name).join(', ');
  return `${firstTwo} +${crewIds.length - 2}`;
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
  const startOffset = (first.getDay() + 6) % 7; // Mon = 0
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

  // Phân tách 3 trạng thái ekip trong ngày được chọn: Rảnh / Giữ lịch / Đi show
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

  // Biểu đồ mật độ show 7 ngày tới (tính từ hôm nay)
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

  // Top 3 Bảng Vàng tháng đang chọn (MVP mini)
  const monthPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
  const mvpBoard = members
    .map(m => {
      const cnt = officialShows.filter(sh => {
        if (!Array.isArray(sh.memberIds) || !sh.memberIds.includes(m.id)) return false;
        const dates = getShowActiveDates(sh);
        return dates.some(d => String(d).startsWith(monthPrefix));
      }).length;
      return { member: m, count: cnt };
    })
    .filter(x => x.count > 0)
    .sort((a, b) => b.count - a.count || String(a.member.name || '').localeCompare(String(b.member.name || ''), 'vi'))
    .slice(0, 3);
  const medalLabels = ['🥇', '🥈', '🥉'];

  const myUpcomingShows = officialShows
    .filter(sh => {
      const end = sh.endDate || sh.startDate || '';
      return end >= todayIso && ((sh.memberIds || []).includes(uid) || sh.ownerId === uid);
    })
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

  const heroShow = myUpcomingShows[0] || null;
  const upcomingNext = myUpcomingShows.slice(1, 4);

  const pendingPost = officialShows
    .filter(sh => sh.postStatus !== 'done' && ((sh.memberIds || []).includes(uid) || sh.ownerId === uid))
    .slice(0, 5);

  const { ctpTotal, ctpPendingCount, clientDebtRemain, clientDebtCount } = computeMyFinanceSummary(uid);
  const hideMoney = Boolean(state.hideMoneyMode);
  const moneyText = (val) => (hideMoney ? '••••••' : (val > 0 ? formatCompactMoneyPlain(val) : '0đ'));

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

  // Vector phẳng tối giản (máy quay + flycam + clapperboard)
  const heroVectorSvg = `
    <svg viewBox="0 0 180 120" fill="none" xmlns="http://www.w3.org/2000/svg" class="hidden sm:block w-[136px] md:w-[152px] h-auto shrink-0 pointer-events-none select-none">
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

  // 1. HERO: CHÀO USER + SHOW GẦN NHẤT + LỊCH SẮP TỚI GỌN NHẸ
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

                <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    ${renderCrewAvatarStack(crewIds, savedAvatars)}
                    <div class="text-[11.5px] text-zinc-300 truncate">
                      Chủ show: <strong class="text-white">${escapeHtml(ownerObj.name)}</strong> · ${crewIds.length} nhân sự
                    </div>
                  </div>
                </div>
              </div>
            </div>

            ${heroVectorSvg}
          </div>
        </div>

        ${upcomingNext.length > 0 ? `
          <div class="p-3 sm:px-5 sm:py-3" style="background-color: var(--bg-surface);">
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-[10px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">Lịch sắp tới của bạn (${upcomingNext.length})</span>
              <button
                type="button"
                onclick="appActions.setTab('shows')"
                class="text-[10.5px] font-bold cursor-pointer bg-transparent border-0 p-0"
                style="color: var(--accent);"
              >
                Xem tất cả →
              </button>
            </div>
            <div class="flex sm:grid sm:grid-cols-3 gap-2 overflow-x-auto no-scrollbar pb-0.5">
              ${upcomingNext.map(sh => {
                const p = getVisiblePartnerText(sh);
                const ow = getMember(sh.ownerId);
                const days = getShowActiveDates(sh).length || 1;
                return `
                  <div
                    onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                    class="min-w-[186px] sm:min-w-0 shrink-0 rounded-[12px] px-2.5 py-2 cursor-pointer transition flex items-center justify-between gap-2"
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
              onclick="appActions.toggleHideMoneyMode()"
              class="as-humind-card w-8 h-8 rounded-full border-0 text-xs inline-flex items-center justify-center cursor-pointer"
              style="color: var(--text-primary);"
              title="Ẩn / Hiện số tiền"
            >
              <i class="fa-regular ${hideMoney ? 'fa-eye-slash' : 'fa-eye'}"></i>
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

        <!-- HÀNG 1: HERO (8 cột Desktop) + 2 Ô TÀI CHÍNH CÔNG NỢ & CTP (4 cột Desktop) -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div class="lg:col-span-8">
            ${heroBlockHtml}
          </div>

          <div class="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-3">
            <div
              onclick="appActions.setTab('owner_stats')"
              class="as-humind-card rounded-[20px] p-4 cursor-pointer flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider" style="color: var(--text-muted);">
                  <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--danger);"></span>
                  <span>Công nợ T${targetMonth}</span>
                </div>
                <div class="text-[20px] sm:text-[24px] font-extrabold tracking-tight mt-1 truncate" style="color: var(--danger);">
                  ${moneyText(clientDebtRemain)}
                </div>
                <div class="text-[11px] mt-0.5" style="color: var(--text-muted);">
                  ${clientDebtCount > 0 ? `${clientDebtCount} show chưa thu đủ` : 'Đã thu gọn kỳ này'}
                </div>
              </div>
              <span class="w-8 h-8 rounded-full inline-flex items-center justify-center text-[12px] font-bold shrink-0" style="background-color: var(--danger-soft); color: var(--danger);">
                →
              </span>
            </div>

            <div
              onclick="appActions.setTab('ctp')"
              class="as-humind-card rounded-[20px] p-4 cursor-pointer flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider" style="color: var(--text-muted);">
                  <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--accent);"></span>
                  <span>CTP T${targetMonth}</span>
                </div>
                <div class="text-[20px] sm:text-[24px] font-extrabold tracking-tight mt-1 truncate" style="color: var(--accent);">
                  ${moneyText(ctpTotal)}
                </div>
                <div class="text-[11px] mt-0.5" style="color: var(--text-muted);">
                  ${ctpPendingCount > 0 ? `${ctpPendingCount} show chờ nhận` : 'Xem chi tiết bill CTP'}
                </div>
              </div>
              <span class="w-8 h-8 rounded-full inline-flex items-center justify-center text-[12px] font-bold shrink-0" style="background-color: var(--accent-soft); color: var(--accent);">
                →
              </span>
            </div>
          </div>
        </div>

        <!-- HÀNG 2: LỊCH THÁNG (5 cột) + TOÀN BỘ SHOW NGÀY ĐƯỢC CHỌN (7 cột) — LIỀN KỀ NHAU -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">

          <!-- Lịch tháng -->
          <div class="lg:col-span-5">
            <section class="as-humind-card rounded-[20px] overflow-hidden">
              <div class="px-4 py-2.5 flex items-center justify-between text-white" style="background-color: var(--hero-bg);">
                <button
                  type="button"
                  onclick="appActions.setYear(${prevYear}); appActions.setMonth(${prevMonth});"
                  class="w-7 h-7 rounded-full border-0 bg-transparent hover:bg-white/10 text-white cursor-pointer flex items-center justify-center text-sm"
                >‹</button>
                <div class="flex items-center gap-2">
                  <span class="text-[12.5px] font-bold tracking-wide">Tháng ${targetMonth}, ${targetYear}</span>
                  ${selectedIso !== todayIso ? `
                    <button
                      type="button"
                      onclick="appActions.setHomeSelectedDate('${escapeHtml(todayIso)}')"
                      class="px-2 py-0.5 rounded-full text-[9.5px] font-bold border-0 cursor-pointer"
                      style="background-color: rgba(251, 146, 60, 0.2); color: #fb923c;"
                    >Hôm nay</button>
                  ` : ''}
                </div>
                <button
                  type="button"
                  onclick="appActions.setYear(${nextYear}); appActions.setMonth(${nextMonth});"
                  class="w-7 h-7 rounded-full border-0 bg-transparent hover:bg-white/10 text-white cursor-pointer flex items-center justify-center text-sm"
                >›</button>
              </div>

              <div class="px-3 pt-2.5 pb-1 grid grid-cols-7 text-center text-[10.5px] font-bold" style="color: var(--text-muted);">
                <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
              </div>
              <div class="px-3 pb-3 grid grid-cols-7 gap-y-0.5 text-center">
                ${buildMonthCalendarCells(targetYear, targetMonth, selectedIso, todayIso, officialShows)}
              </div>

              <div class="px-4 py-3 grid grid-cols-3 gap-2" style="background-color: var(--bg-subtle);">
                <div>
                  <div class="flex items-center gap-1.5 text-[10.5px]" style="color: var(--text-secondary);">
                    <span class="as-bar-indicator" style="background-color: var(--accent);"></span><span>Show ngày</span>
                  </div>
                  <div class="text-[18px] font-extrabold mt-0.5">${selectedStats.dayShows.length}</div>
                </div>
                <div>
                  <div class="flex items-center gap-1.5 text-[10.5px]" style="color: var(--text-secondary);">
                    <span class="as-bar-indicator" style="background-color: ${okColor};"></span><span>Rảnh</span>
                  </div>
                  <div class="text-[18px] font-extrabold mt-0.5">${freeCrewList.length}</div>
                </div>
                <div>
                  <div class="flex items-center gap-1.5 text-[10.5px]" style="color: var(--text-secondary);">
                    <span class="as-bar-indicator" style="background-color: var(--warning);"></span><span>Giữ lịch</span>
                  </div>
                  <div class="text-[18px] font-extrabold mt-0.5">${activeHolds.length}</div>
                </div>
              </div>
            </section>
          </div>

          <!-- Toàn bộ show trong ngày được chọn -->
          <div class="lg:col-span-7">
            <section class="as-humind-card rounded-[20px] overflow-hidden">
              <div class="px-4 py-2.5 flex items-center justify-between text-[11.5px] font-bold text-white" style="background-color: var(--hero-bg);">
                <span>Toàn bộ show ngày · ${escapeHtml(formatDayMonth(selectedIso))}</span>
                <div class="flex items-center gap-2.5">
                  <span style="color: #4ade80;">${selectedStats.dayShows.length} show</span>
                  <button
                    type="button"
                    onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')"
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold text-white border-0 cursor-pointer"
                    style="background: var(--accent-grad);"
                  >+ Nổ show</button>
                </div>
              </div>

              <div class="p-3.5 sm:p-4 space-y-2.5">
                ${selectedStats.dayShows.length === 0 ? `
                  <div class="rounded-[14px] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[12px]" style="background-color: var(--bg-subtle); color: var(--text-muted);">
                    <span>Ngày ${escapeHtml(formatDayMonth(selectedIso))} chưa có show chính thức nào.</span>
                    <button
                      type="button"
                      onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')"
                      class="px-3.5 py-1.5 rounded-[9px] text-[11px] font-bold text-white cursor-pointer border-0 shrink-0"
                      style="background: var(--accent-grad);"
                    >+ Nổ show ngày này</button>
                  </div>
                ` : selectedStats.dayShows.map(sh => {
                  const partner = getVisiblePartnerText(sh);
                  const crewIds = Array.isArray(sh.memberIds) ? sh.memberIds : [];
                  const ownerObj = getMember(sh.ownerId);
                  const isMine = crewIds.includes(uid) || sh.ownerId === uid;
                  const myRoles = Array.isArray(sh.roles?.[uid]) ? sh.roles[uid].filter(Boolean).join(', ') : '';
                  const postText = sh.postStatus === 'done' ? 'Đã giao' : sh.postStatus === 'editing' ? 'Đang dựng' : 'Chờ chép';
                  return `
                    <div
                      onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                      class="rounded-[14px] p-3.5 cursor-pointer transition space-y-2"
                      style="background-color: var(--bg-subtle);"
                    >
                      <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3 min-w-0">
                          <div class="w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white shrink-0" style="background: var(--accent-grad);">
                            ${escapeHtml(getMemberInitials(ownerObj))}
                          </div>
                          <div class="min-w-0">
                            <div class="text-[13.5px] font-extrabold truncate">
                              ${escapeHtml(sh.location)}${partner ? ` <span class="font-medium" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}
                            </div>
                            <div class="text-[11px] truncate" style="color: var(--text-secondary);">
                              Chủ show: <b>${escapeHtml(ownerObj.name)}</b>${isMine && myRoles ? ` · Bạn: <b style="color: var(--accent);">${escapeHtml(myRoles)}</b>` : ''}
                            </div>
                          </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold" style="background-color: var(--bg-surface); color: var(--accent);">${postText}</span>
                          <span class="text-[11px] font-bold" style="color: var(--accent);">→</span>
                        </div>
                      </div>
                      <div class="flex justify-between gap-2 text-[11px] pt-1.5 border-t" style="border-color: var(--border-subtle);">
                        <span style="color: var(--text-muted);">Ekip (${crewIds.length})</span>
                        <span class="font-semibold text-right truncate">${escapeHtml(formatCrewSummaryText(crewIds))}</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          </div>
        </div>

        <!-- HÀNG 3: CHECK EKIP & HẬU KỲ (7 cột) + MẬT ĐỘ 7 NGÀY & TOP 3 BẢNG VÀNG (5 cột) -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">

          <!-- Check Ekip + Hậu kỳ cần xử lý -->
          <div class="lg:col-span-7 lg:order-2 space-y-4">
            <section class="as-humind-card rounded-[20px] p-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="text-[12.5px] font-extrabold">
                    Check Ekip · ${escapeHtml(formatDayMonth(selectedIso))}
                  </div>
                  <div class="flex flex-wrap items-center gap-3 text-[11px] mt-0.5" style="color: var(--text-muted);">
                    <span class="inline-flex items-center gap-1 font-bold" style="color: ${okColor};">
                      <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${okColor};"></span>
                      ${freeCrewList.length} Rảnh
                    </span>
                    <span class="inline-flex items-center gap-1 font-bold" style="color: var(--warning);">
                      <span class="w-1.5 h-1.5 rounded-full" style="background-color: var(--warning);"></span>
                      ${holdCrewList.length} Giữ lịch
                    </span>
                    <span class="inline-flex items-center gap-1 font-bold" style="color: var(--accent);">
                      <span class="w-1.5 h-1.5 rounded-full" style="background-color: var(--accent);"></span>
                      ${busyCrewList.length} Đi show
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onclick="appActions.setCheckDate('checkStart', '${escapeHtml(selectedIso)}'); appActions.setCheckDate('checkEnd', '${escapeHtml(selectedIso)}'); appActions.setTab('free_finder');"
                  class="px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer border-0"
                  style="background-color: var(--accent-soft); color: var(--accent);"
                >
                  Check nhiều ngày →
                </button>
              </div>

              <div class="flex flex-wrap gap-1.5">
                ${freeCrewList.map(m => `
                  <span
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-[11px] font-bold"
                    style="background-color: ${okSoft}; color: ${okColor};"
                  >
                    <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${okColor};"></span>
                    <span>${escapeHtml(m.name)}</span>
                  </span>
                `).join('')}

                ${holdCrewList.map(m => `
                  <span
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-[11px] font-bold"
                    style="background-color: var(--warning-soft); color: var(--warning);"
                  >
                    <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--warning);"></span>
                    <span>${escapeHtml(m.name)} · Giữ</span>
                  </span>
                `).join('')}

                ${busyCrewList.map(m => `
                  <span
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-[11px] font-semibold"
                    style="background-color: var(--bg-subtle); color: var(--text-muted);"
                  >
                    <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--accent);"></span>
                    <span>${escapeHtml(m.name)} · Đi show</span>
                  </span>
                `).join('')}
              </div>
            </section>

            <section class="as-humind-card rounded-[20px] p-4 space-y-2.5">
              <div class="flex items-center justify-between text-[12.5px]">
                <span class="font-extrabold">Hậu kỳ cần xử lý</span>
                <span class="text-[11px] font-bold" style="color: var(--warning);">${pendingPost.length} show</span>
              </div>
              <div class="space-y-1.5">
                ${pendingPost.length === 0
                  ? `<div class="rounded-[12px] p-3 text-center text-[11.5px]" style="background-color: var(--bg-subtle); color: var(--text-muted);">Không có show tồn hậu kỳ.</div>`
                  : pendingPost.map(sh => {
                    const stLabel = sh.postStatus === 'editing' ? 'Đang dựng' : 'Chờ chép file';
                    const partner = getVisiblePartnerText(sh);
                    return `
                      <div
                        onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                        class="px-3 py-2.5 rounded-[12px] flex items-center justify-between gap-2 cursor-pointer transition"
                        style="background-color: var(--bg-subtle);"
                      >
                        <div class="min-w-0">
                          <div class="text-[12px] font-bold truncate">${escapeHtml(sh.location)}${partner ? ` <span class="font-normal" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}</div>
                          <div class="text-[10.5px]" style="color: var(--text-muted);">${escapeHtml(formatDateRangeShort(sh))}</div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0" style="background-color: var(--warning-soft); color: var(--warning);">${stLabel}</span>
                      </div>
                    `;
                  }).join('')
                }
              </div>
            </section>
          </div>

          <!-- Mật độ 7 ngày tới + Top 3 Bảng Vàng -->
          <div class="lg:col-span-5 lg:order-1 space-y-4">
            <section class="as-humind-card rounded-[20px] p-4 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <div class="text-[12.5px] font-extrabold">Mật độ show 7 ngày tới</div>
                  <div class="text-[10.5px]" style="color: var(--text-muted);">Chạm vào cột ngày để xem lịch chi tiết</div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold" style="background-color: var(--accent-soft); color: var(--accent);">
                  ${next7Days.reduce((s, d) => s + d.count, 0)} show
                </span>
              </div>

              <div class="grid grid-cols-7 gap-1.5 items-end pt-1">
                ${next7Days.map(d => {
                  const barH = d.count === 0 ? 6 : Math.max(18, Math.round((d.count / max7Count) * 52));
                  return `
                    <button
                      type="button"
                      onclick="appActions.setHomeSelectedDate('${escapeHtml(d.iso)}')"
                      class="flex flex-col items-center gap-1.5 p-1.5 rounded-[12px] border-0 cursor-pointer transition"
                      style="background-color: ${d.isSelected ? 'var(--accent-soft)' : 'transparent'};"
                    >
                      <span class="text-[10px] font-extrabold" style="color: ${d.count > 0 ? 'var(--accent)' : 'var(--text-muted)'};">${d.count}</span>
                      <div class="w-full h-[54px] flex items-end justify-center">
                        <span
                          class="w-4 rounded-full transition-all"
                          style="height: ${barH}px; background: ${d.count > 0 ? 'var(--accent-grad)' : 'var(--bg-subtle)'};"
                        ></span>
                      </div>
                      <div class="leading-tight text-center">
                        <div class="text-[10px] font-extrabold" style="color: ${d.isSelected ? 'var(--accent)' : 'var(--text-primary)'};">${d.dayNum}</div>
                        <div class="text-[9px] font-semibold" style="color: var(--text-muted);">${d.isToday ? 'Nay' : d.dowLabel}</div>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            </section>

            <section class="as-humind-card rounded-[20px] p-4 space-y-2.5">
              <div class="flex items-center justify-between text-[12.5px]">
                <span class="font-extrabold">Top 3 Bảng Vàng · T${targetMonth}</span>
                <button
                  type="button"
                  onclick="appActions.openCrewPassModal()"
                  class="text-[11px] font-bold bg-transparent border-0 p-0 cursor-pointer"
                  style="color: var(--accent);"
                >Xem BXH →</button>
              </div>
              <div class="space-y-1.5">
                ${mvpBoard.length === 0 ? `
                  <div class="rounded-[12px] p-3 text-center text-[11.5px]" style="background-color: var(--bg-subtle); color: var(--text-muted);">Chưa có dữ liệu thi đua tháng này.</div>
                ` : mvpBoard.map((item, idx) => {
                  const m = item.member;
                  const prof = state.memberProfiles?.[m.id] || {};
                  const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
                  return `
                    <div class="px-3 py-2 rounded-[13px] flex items-center justify-between gap-2" style="background-color: var(--bg-subtle);">
                      <div class="flex items-center gap-2.5 min-w-0">
                        <span class="text-[14px] leading-none shrink-0">${medalLabels[idx] || `#${idx + 1}`}</span>
                        <span
                          class="w-7 h-7 rounded-full overflow-hidden inline-flex items-center justify-center text-[10px] font-extrabold text-white shrink-0"
                          style="background-color: ${escapeHtml(m.bg || '#27272a')};"
                        >
                          ${av ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover block" />` : escapeHtml(getMemberInitials(m))}
                        </span>
                        <span class="text-[12px] font-bold truncate">${escapeHtml(m.name)}</span>
                      </div>
                      <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0" style="background-color: var(--bg-surface); color: var(--accent);">
                        ${item.count} show
                      </span>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  `;
}
