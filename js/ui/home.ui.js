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

function cleanHoldTitle(raw) {
  return String(raw || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim() || 'Giữ lịch';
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
    cells.push(`<div class="h-8"></div>`);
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
        class="relative h-8 w-8 mx-auto rounded-[10px] flex flex-col items-center justify-center text-[11.5px] font-semibold cursor-pointer transition border-0"
        style="${btnStyle}"
      >
        <span class="leading-none">${d}</span>
        ${!isSel && (hasShow || hasHold)
          ? `<span class="flex items-center gap-0.5 absolute bottom-0.5">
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

  // Biểu đồ mật độ show 7 ngày tới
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

  // Show sắp tới của user
  const myUpcomingShows = officialShows
    .filter(sh => {
      const end = sh.endDate || sh.startDate || '';
      return end >= todayIso && ((sh.memberIds || []).includes(uid) || sh.ownerId === uid);
    })
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

  const heroShow = myUpcomingShows[0] || null;
  const upcomingNext = myUpcomingShows.slice(1);

  // Live Call Sheet + Thời tiết/Golden Hour theo địa điểm show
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

  // Radar tự động quét 4 lỗ hổng -> "Cần xử lý ngay"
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
    urgentAlerts.push({
      id: `missing_role_${m0.id}`,
      tone: 'warning',
      icon: 'fa-user-tag',
      badge: 'Thiếu vai trò',
      title: `${m0.location} (${formatDayMonth(m0.startDate)}) chưa gắn vai trò`,
      sub: `${missingRoleShows.length} show sắp chạy thiếu phân vai`,
      actionLabel: 'Gắn vai',
      onAction: `appActions.openEditModal('${escapeHtml(m0.id)}')`
    });
  }

  const visibleAlerts = urgentAlerts.filter(a => !dismissedAlerts.has(a.id));

  // Bảng Vàng đầy đủ & Bục 3 bậc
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

  // Hậu kỳ cần xử lý
  const allPostCandidates = officialShows
    .filter(sh => {
      const endIso = sh.endDate || sh.startDate || '';
      return endIso && endIso <= todayIso && sh.postStatus !== 'done';
    })
    .sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
  const pendingPostCount = allPostCandidates.length;
  const pendingPost = allPostCandidates.slice(0, 5).map(sh => {
    const isDone = sh.postStatus === 'done';
    const badgeLabel = sh.postStatus === 'editing' ? 'Đang dựng' : 'Chờ xử lý';
    return { show: sh, isDone, badgeLabel };
  });

  const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1;
  const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear;
  const nextMonth = targetMonth === 12 ? 1 : targetMonth + 1;
  const nextYear = targetMonth === 12 ? targetYear + 1 : targetYear;

  const okColor = isDark ? '#34d399' : '#059669';
  const okSoft = isDark ? 'rgba(52, 211, 153, 0.12)' : 'rgba(16, 185, 129, 0.11)';

  const calendarCellsHtml = buildMonthCalendarCells(targetYear, targetMonth, selectedIso, todayIso, officialShows);

  const heroVectorSvg = `
    <svg viewBox="0 0 170 115" fill="none" class="hidden sm:block w-[138px] h-auto shrink-0">
      <circle cx="96" cy="58" r="44" fill="rgba(251,146,60,0.14)"/>
      <g transform="translate(82 10) rotate(-7)">
        <line x1="6" y1="10" x2="46" y2="10" stroke="#e2e8f0" stroke-width="1.8" stroke-linecap="round"/>
        <ellipse cx="6" cy="7" rx="8" ry="2" fill="#fb923c"/><ellipse cx="46" cy="7" rx="8" ry="2" fill="#fb923c"/>
        <rect x="16" y="7" width="20" height="8" rx="4" fill="#fff"/>
      </g>
      <g transform="translate(30 42)">
        <rect x="4" y="10" width="44" height="26" rx="5" fill="#27272a" stroke="#52525b"/>
        <rect x="10" y="15" width="18" height="12" rx="2" fill="#f97316" fill-opacity="0.3" stroke="#fb923c"/>
        <path d="M48 15 L60 10 V36 L48 31 Z" fill="#18181b" stroke="#52525b"/>
      </g>
      <g transform="translate(102 70) rotate(5)">
        <rect x="0" y="8" width="38" height="22" rx="3" fill="#18181b" stroke="#52525b"/>
        <rect x="0" y="2" width="38" height="6" rx="1.5" fill="#fb923c"/>
      </g>
    </svg>
  `;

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
    const owner = getMember(heroShow.ownerId);
    const rangeLabel = formatDateRangeShort(heroShow);
    const daysCount = Math.max(1, activeDates.length || 1);

    const callSheetBarHtml = heroHasCallSheet ? `
      <div class="pt-2 flex flex-wrap items-center gap-1.5" style="border-top: 1px solid rgba(255,255,255,0.09);">
        ${heroBrief.callTime ? `
          <span class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-extrabold inline-flex items-center gap-1.5" style="background: rgba(255,255,255,0.12); color: #fff;">
            <i class="fa-regular fa-clock text-amber-300"></i>${escapeHtml(heroBrief.callTime)} Có mặt
          </span>
        ` : ''}
        ${heroMapsHref ? `
          <a href="${escapeHtml(heroMapsHref)}" target="_blank" rel="noopener" class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-bold inline-flex items-center gap-1.5 no-underline" style="background: rgba(255,255,255,0.09); color: #e4e4e7;">
            <i class="fa-solid fa-location-dot text-orange-400"></i>Mở Maps
          </a>
        ` : ''}
        ${heroTelHref ? `
          <a href="${escapeHtml(heroTelHref)}" class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-bold inline-flex items-center gap-1.5 no-underline" style="background: rgba(255,255,255,0.09); color: #e4e4e7;">
            <i class="fa-solid fa-phone text-emerald-400"></i>Gọi Lead
          </a>
        ` : ''}
        <button type="button" onclick="appActions.openQuickExpenseModal()" class="h-7 px-2.5 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-extrabold inline-flex items-center gap-1 text-white" style="background: var(--accent-grad);">
          <i class="fa-solid fa-plus"></i>Chi phí
        </button>
        <button type="button" onclick="appActions.openCallSheetFromHome('${escapeHtml(heroShow.id)}')" class="h-7 px-2.5 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-bold ml-auto" style="background: rgba(255,255,255,0.07); color: #d4d4d8;">Call Sheet</button>
      </div>
    ` : `
      <div class="pt-2 flex items-center justify-between gap-2 flex-wrap" style="border-top: 1px solid rgba(255,255,255,0.09);">
        <span class="text-[11px] font-semibold text-amber-300"><i class="fa-solid fa-circle-exclamation mr-1"></i>Chưa có thông tin bàn giao (giờ có mặt, Maps, SĐT)</span>
        <button type="button" onclick="appActions.openCallSheetFromHome('${escapeHtml(heroShow.id)}')" class="h-7 px-3 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-extrabold text-white" style="background: var(--accent-grad);">Điền ngay →</button>
      </div>
    `;

    return `
      <section class="as-humind-card rounded-[22px] overflow-hidden h-full flex flex-col">
        <div class="p-4 sm:p-5 text-white flex-1 flex items-center justify-between gap-4" style="background-color: var(--hero-bg);">
          <div class="min-w-0 flex-1 space-y-3">
            ${greetingHeader}
            <div class="rounded-[16px] p-3.5 sm:p-4 space-y-2.5" style="background-color: rgba(255,255,255,0.065);">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold" style="background: rgba(251,146,60,0.22); color: #fb923c;">
                    <span class="w-1.5 h-1.5 rounded-full as-live-dot" style="background: #fb923c;"></span>${escapeHtml(statusPill)}
                  </span>
                  <span class="text-[11px] text-zinc-300 font-semibold">${escapeHtml(rangeLabel)} (${daysCount}n)</span>
                  ${heroWeather ? `
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold" style="background: rgba(255,255,255,0.09); color: #f4f4f6;">
                      <i class="fa-solid ${escapeHtml(heroWeather.icon)} mr-1" style="color: #fbbf24;"></i>${escapeHtml(heroWeather.text)}${heroWeather.rain ? ` · ${escapeHtml(heroWeather.rain)}` : ''}
                    </span>
                  ` : ''}
                </div>
                <button type="button" onclick="appActions.openShowDetail('${escapeHtml(heroShow.id)}')" class="bg-transparent border-0 text-[11px] font-bold cursor-pointer" style="color: #fb923c;">Chi tiết ↗</button>
              </div>

              <div class="flex items-baseline justify-between gap-2 flex-wrap">
                <h2 class="text-[20px] sm:text-[22px] font-extrabold tracking-tight truncate">
                  ${escapeHtml(heroShow.location)}${partner ? ` <span class="font-medium text-zinc-400">· ${escapeHtml(partner)}</span>` : ''}
                </h2>
                ${heroWeather?.golden ? `<span class="text-[10.5px] text-zinc-400"><i class="fa-regular fa-sun mr-1 text-amber-300"></i>${escapeHtml(heroWeather.golden)}</span>` : ''}
              </div>

              <div class="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>Chủ show: <b class="text-zinc-200">${escapeHtml(owner.name)}</b> · ${(heroShow.memberIds || []).length} NS</span>
                ${renderCrewAvatarStack(heroShow.memberIds || [], savedAvatars)}
              </div>

              ${callSheetBarHtml}
            </div>
          </div>
          ${heroVectorSvg}
        </div>

        ${upcomingNext.length > 0 ? `
          <div class="px-4 sm:px-5 py-3" style="background-color: var(--bg-surface);">
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-[10px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">Lịch sắp tới của bạn (${upcomingNext.length})</span>
              <span class="text-[10px]" style="color: var(--text-muted);">Vuốt ngang →</span>
            </div>
            <div class="flex gap-2 overflow-x-auto no-scrollbar">
              ${upcomingNext.map(sh => {
                const pText = getVisiblePartnerText(sh);
                const dCnt = Math.max(1, getShowActiveDates(sh).length || 1);
                return `
                  <div onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')" class="min-w-[205px] shrink-0 rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 cursor-pointer" style="background-color: var(--bg-subtle);">
                    <div class="min-w-0">
                      <div class="text-[10px] font-extrabold" style="color: var(--accent);">${escapeHtml(formatDateRangeShort(sh))} (${dCnt}n)</div>
                      <div class="text-[11.5px] font-bold truncate">${escapeHtml(sh.location)}</div>
                      <div class="text-[9.5px] truncate" style="color: var(--text-muted);">${escapeHtml(pText || getMember(sh.ownerId)?.name || '')}</div>
                    </div>
                    <span class="text-[9.5px] font-bold px-2 py-0.5 rounded-full shrink-0" style="background-color: var(--bg-surface); color: var(--text-secondary);">${(sh.memberIds || []).length} NS</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  })();

  const densityBlockHtml = `
    <section class="as-humind-card rounded-[22px] p-4 sm:p-5 h-full flex flex-col justify-between gap-3">
      <div class="flex items-start justify-between gap-2">
        <div>
          <div class="text-[13.5px] font-extrabold">Mật độ show 7 ngày tới</div>
          <div class="text-[11px]" style="color: var(--text-muted);">Chạm cột ngày để xem lịch &amp; ekip</div>
        </div>
        <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold" style="background: var(--accent-soft); color: var(--accent);">${total7Count} show</span>
      </div>
      <div class="grid grid-cols-7 gap-1 items-end py-1">
        ${next7Days.map(col => {
          const barH = col.count > 0 ? Math.max(16, Math.round((col.count / max7Count) * 76)) : 6;
          return `
            <button type="button" onclick="appActions.setHomeSelectedDate('${col.iso}')" class="flex flex-col items-center gap-1.5 py-1 rounded-[12px] border-0 bg-transparent cursor-pointer">
              <span class="text-[10.5px] font-extrabold" style="color: ${col.count ? 'var(--accent)' : 'var(--text-muted)'};">${col.count}</span>
              <div class="w-full h-[80px] flex items-end justify-center">
                <span class="w-3.5 rounded-full" style="height: ${barH}px; background: ${col.count ? 'var(--accent-grad)' : 'var(--bg-subtle)'};"></span>
              </div>
              <div class="text-[10px] font-bold leading-tight" style="color: ${col.isSelected ? 'var(--accent)' : 'var(--text-primary)'};">${col.dayNum}<span class="block text-[9px] font-medium" style="color: var(--text-muted);">${col.isToday ? 'Nay' : col.dowLabel}</span></div>
            </button>
          `;
        }).join('')}
      </div>
      <div class="rounded-[12px] px-3 py-2 flex items-center justify-between text-[11px]" style="background-color: var(--bg-subtle);">
        <span style="color: var(--text-secondary);">Cao điểm tuần tới</span>
        <span class="font-extrabold">${escapeHtml(peak7Day.dowLabel)} ${escapeHtml(formatDayMonth(peak7Day.iso))} · ${peak7Day.count} show</span>
      </div>
    </section>
  `;

  const alertsBlockHtml = visibleAlerts.length === 0 ? '' : `
    <section class="as-humind-card rounded-[20px] overflow-hidden">
      <div class="px-4 py-2.5 flex items-center justify-between gap-2" style="${alertsExpanded ? 'border-bottom: 1px solid var(--border-subtle);' : ''}">
        <button
          type="button"
          onclick="appActions.toggleHomeAlertsExpanded()"
          class="flex items-center gap-2 min-w-0 bg-transparent border-0 p-0 cursor-pointer text-left"
        >
          <span class="w-2 h-2 rounded-full as-live-dot shrink-0" style="background-color: var(--danger);"></span>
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
        <div class="p-3 grid grid-cols-1 md:grid-cols-2 gap-2">
          ${visibleAlerts.map(item => {
            const colorVar = item.tone === 'danger' ? 'var(--danger)' : item.tone === 'warning' ? 'var(--warning)' : 'var(--accent)';
            const softVar = item.tone === 'danger' ? 'var(--danger-soft)' : item.tone === 'warning' ? 'var(--warning-soft)' : 'var(--accent-soft)';
            return `
              <div class="rounded-[14px] p-2.5 flex items-center justify-between gap-2.5 min-w-0 transition" style="background-color: var(--bg-subtle);">
                <div onclick="${item.onAction}" class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                  <span class="w-9 h-9 rounded-[11px] inline-flex items-center justify-center text-[13px] shrink-0" style="background-color: ${softVar}; color: ${colorVar};">
                    <i class="fa-solid ${item.icon}"></i>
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
                    title="Đánh dấu đã xong"
                    aria-label="Đánh dấu đã xong"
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
  `;

  const dispatchBoardHtml = `
    <section class="as-humind-card rounded-[22px] overflow-hidden">
      <div class="px-4 py-2.5 flex items-center justify-between gap-2 text-white" style="background-color: var(--hero-bg);">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" onclick="appActions.setMonth(${prevMonth})" aria-label="Tháng trước" class="w-7 h-7 rounded-full border-0 text-white cursor-pointer" style="background: rgba(255,255,255,0.08);">‹</button>
          <span class="text-[13px] font-extrabold truncate">Tháng ${targetMonth}, ${targetYear}</span>
          <button type="button" onclick="appActions.setMonth(${nextMonth})" aria-label="Tháng sau" class="w-7 h-7 rounded-full border-0 text-white cursor-pointer" style="background: rgba(255,255,255,0.08);">›</button>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold" style="background: rgba(255,255,255,0.1);">${escapeHtml(formatDayMonth(selectedIso))} · ${selectedStats.dayShows.length} show</span>
          <button type="button" onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')" class="h-7 px-3 rounded-full border-0 cursor-pointer text-[11px] font-extrabold text-white" style="background: var(--accent-grad);">+ Nổ show</button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-[336px_minmax(0,0.84fr)_332px]">
        <div class="p-3 lg:border-r" style="border-color: var(--border-subtle);">
          <div class="rounded-[18px] overflow-hidden" style="background-color: var(--bg-subtle);">
            <div class="p-3" style="background-color: var(--bg-surface);">
              <div class="grid grid-cols-7 text-center text-[10.5px] font-bold pb-1" style="color: var(--text-muted);">
                <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
              </div>
              <div class="grid grid-cols-7 gap-y-0.5 text-center">${calendarCellsHtml}</div>
            </div>
            <div class="p-3 space-y-2">
              <div class="flex items-center justify-between text-[10.5px]">
                <div class="flex items-center gap-2 font-extrabold">
                  <span style="color: ${okColor};">• ${freeCrewList.length} Rảnh</span>
                  <span style="color: var(--warning);">• ${holdCrewList.length} Giữ</span>
                  <span style="color: var(--accent);">• ${busyCrewList.length} Đi show</span>
                </div>
                <button type="button" onclick="appActions.setTab('free_finder')" class="bg-transparent border-0 font-bold cursor-pointer" style="color: var(--accent);">Check →</button>
              </div>
              <div class="flex flex-wrap gap-1">
                ${members.map(mem => {
                  const isBusy = busyCrewIds.has(mem.id);
                  const isHoldMem = !isBusy && holdCrewList.some(x => x.id === mem.id);
                  const chipStyle = !isBusy && !isHoldMem
                    ? `background-color: ${okSoft}; color: ${okColor};`
                    : isHoldMem
                      ? 'background-color: var(--warning-soft); color: var(--warning);'
                      : 'background-color: var(--bg-surface); color: var(--text-secondary);';
                  return `
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] text-[10px] font-bold" style="${chipStyle}">
                      <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${escapeHtml(mem.bg || 'var(--accent)')};"></span>${escapeHtml(mem.name)}
                    </span>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="p-3.5 lg:border-r flex flex-col justify-between gap-2.5" style="border-color: var(--border-subtle);">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">Show ngày ${escapeHtml(formatDayMonth(selectedIso))}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold" style="background: var(--accent-soft); color: var(--accent);">${selectedStats.dayShows.length} show</span>
          </div>
          ${selectedStats.dayShows.length === 0 ? `
            <div class="flex-1 rounded-[16px] p-4 flex flex-col justify-between gap-3" style="background-color: var(--bg-subtle);">
              <div>
                <div class="text-[10px] font-extrabold uppercase" style="color: var(--accent);">Intermission · ${escapeHtml(formatDayMonth(selectedIso))}</div>
                <div class="text-[16px] font-extrabold mt-0.5">Ngày trống <span class="font-serif-italic" style="color: var(--accent);">thơ mộng</span>.</div>
              </div>
              <button type="button" onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')" class="h-9 w-full rounded-[11px] border-0 cursor-pointer text-white font-black text-[11px]" style="background: linear-gradient(135deg, #ef4444, #b91c1c);">● CỨU ĐÓI</button>
            </div>
          ` : `
            <div class="space-y-2 max-h-[340px] overflow-y-auto no-scrollbar">
              ${selectedStats.dayShows.map(sh => {
                const partner = getVisiblePartnerText(sh);
                const crewNames = (sh.memberIds || []).map(mid => getMember(mid)?.name).filter(Boolean).join(', ');
                const owner = getMember(sh.ownerId);
                return `
                  <div onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')" class="rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 cursor-pointer" style="background-color: var(--bg-subtle);">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="w-7 h-7 rounded-full text-white text-[9.5px] font-extrabold flex items-center justify-center shrink-0" style="background-color: ${escapeHtml(owner?.bg || '#ea580c')};">${escapeHtml(getMemberInitials(owner))}</span>
                      <div class="min-w-0">
                        <div class="text-[12px] font-extrabold truncate">${escapeHtml(sh.location)}${partner ? ` <span class="font-normal" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}</div>
                        <div class="text-[10px] truncate" style="color: var(--text-secondary);">Ekip: ${escapeHtml(crewNames || 'Chưa gán')}</div>
                      </div>
                    </div>
                    <span class="px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0" style="background-color: var(--bg-surface);">${(sh.memberIds || []).length} NS</span>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div
          class="as-podium-stage p-4 flex flex-col justify-between min-h-[280px]"
          style="background: radial-gradient(ellipse 90% 45% at 50% 0%, rgba(251, 146, 60, 0.16), transparent 72%);"
        >
          <div class="flex items-center justify-between">
            <span class="text-[12.5px] font-extrabold">Bảng Vàng · T${targetMonth}</span>
            <button type="button" onclick="appActions.openLeaderboardModal()" class="bg-transparent border-0 text-[10.5px] font-bold cursor-pointer" style="color: var(--accent);">BXH →</button>
          </div>

          ${podiumBoard.length === 0 ? `
            <div class="my-auto py-8 text-center text-[11.5px]" style="color: var(--text-muted);">Chưa có dữ liệu Bảng Vàng tháng này.</div>
          ` : `
            <div class="grid grid-cols-3 items-end gap-2 pt-6 min-w-0">
              ${podiumBoard.map(p => {
                const mem = p.item.member;
                const av = state.memberProfiles?.[mem.id]?.avatarUrl || state.memberProfiles?.[mem.id]?.avatar || savedAvatars[mem.id] || '';
                const pedHeight = p.rank === 1 ? '104px' : p.rank === 2 ? '74px' : '56px';
                const pedBg = p.rank === 1
                  ? 'linear-gradient(180deg, rgba(249, 115, 22, 0.25) 0%, rgba(249, 115, 22, 0.03) 100%)'
                  : p.rank === 2
                    ? 'linear-gradient(180deg, rgba(148, 163, 184, 0.18) 0%, rgba(148, 163, 184, 0.02) 100%)'
                    : 'linear-gradient(180deg, rgba(217, 119, 6, 0.18) 0%, rgba(217, 119, 6, 0.02) 100%)';
                const pedBorder = p.rank === 1
                  ? '1.5px solid rgba(251, 146, 60, 0.7)'
                  : p.rank === 2
                    ? '1px solid rgba(148, 163, 184, 0.5)'
                    : '1px solid rgba(217, 119, 6, 0.45)';
                const ghostSize = p.rank === 1 ? '86px' : p.rank === 2 ? '64px' : '52px';
                const ghostColor = p.rank === 1 ? 'var(--accent)' : p.rank === 2 ? 'var(--text-primary)' : 'var(--warning)';
                const ghostOpacity = p.rank === 1 ? '0.24' : p.rank === 2 ? '0.14' : '0.22';
                return `
                  <div class="flex flex-col items-center min-w-0">
                    <div class="relative mb-2 flex flex-col items-center">
                      ${p.rank === 1 ? `<i class="fa-solid fa-crown as-crown-float text-[14px] mb-1" style="color: var(--accent);"></i>` : `<div class="h-[18px]"></div>`}
                      <span
                        class="w-10 h-10 rounded-full overflow-hidden text-white text-[11px] font-black flex items-center justify-center shrink-0"
                        style="background-color: ${escapeHtml(mem.bg || '#ea580c')}; box-shadow: 0 6px 16px -6px rgba(0,0,0,0.45);"
                      >
                        ${av
                          ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(mem.name)}" class="w-full h-full object-cover block" />`
                          : escapeHtml(getMemberInitials(mem))
                        }
                      </span>
                      <div class="text-[11.5px] font-extrabold mt-1.5 truncate max-w-full">${escapeHtml(mem.name)}</div>
                      <div class="text-[10px] font-semibold" style="color: var(--text-muted);">${p.item.count} show</div>
                    </div>
                    <div
                      class="as-podium-pedestal ${p.cls} w-full flex items-end justify-center pb-1.5 overflow-hidden"
                      style="height: ${pedHeight}; background: ${pedBg}; border-top: ${pedBorder}; border-top-left-radius: 14px; border-top-right-radius: 14px;"
                    >
                      <span
                        class="as-rank-ghost ${p.ghost} font-black select-none pointer-events-none"
                        style="font-size: ${ghostSize}; color: ${ghostColor}; opacity: ${ghostOpacity}; letter-spacing: -0.08em; line-height: 0.78;"
                      >${p.rank}</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}

          <div class="pt-3 mt-2 space-y-1.5" style="border-top: 1px dashed var(--border-subtle);">
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-bold">${myRank === 1 ? '👑 Bạn đang giữ #1' : `Bạn #${myRank} · ${myMonthCount} show`}</span>
              <span class="font-bold" style="color: var(--accent);">${myRank <= 3 ? 'Trong bục' : `Còn ${gapToTop3} show vào bục`}</span>
            </div>
            ${myRank > 3 ? `
              <div class="h-1.5 rounded-full overflow-hidden" style="background-color: var(--bg-subtle);">
                <div class="h-full rounded-full" style="width: ${pctToTop3}%; background: var(--accent-grad);"></div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    </section>
  `;

  const postSectionHtml = pendingPost.length === 0 ? '' : `
    <section class="as-humind-card rounded-[22px] p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-8 h-8 rounded-[10px] inline-flex items-center justify-center text-white shrink-0" style="background: var(--accent-grad);"><i class="fa-solid fa-clapperboard text-[12px]"></i></span>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-[14px] font-extrabold leading-tight">Hậu kỳ cần xử lý</h2>
              <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold" style="background-color: var(--bg-subtle); color: var(--text-secondary);">${pendingPostCount} chờ xử lý</span>
            </div>
            <p class="text-[10.5px] truncate" style="color: var(--text-muted);">Chạm từng show để cập nhật trạng thái dựng &amp; trả file</p>
          </div>
        </div>
        <button type="button" onclick="appActions.setTab('shows')" class="h-8 px-3.5 rounded-full border-0 cursor-pointer text-[11px] font-extrabold shrink-0" style="background-color: var(--bg-subtle); color: var(--accent);">Xem tất cả →</button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        ${pendingPost.map(({ show: sh, isDone, badgeLabel }) => {
          const isUrgent = !isDone && sh.postStatus === 'editing';
          const dateStr = formatDateRangeShort(sh);
          return `
            <button
              type="button"
              onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
              class="as-post-card ${isUrgent ? 'is-urgent' : ''} rounded-[15px] px-3.5 py-3 flex flex-col justify-between gap-2.5 text-left cursor-pointer min-w-0"
              style="background: ${isUrgent ? 'linear-gradient(135deg, rgba(249, 115, 22, 0.14) 0%, var(--bg-subtle) 68%)' : 'var(--bg-subtle)'}; border: 1px solid ${isUrgent ? 'rgba(249, 115, 22, 0.24)' : 'var(--border-subtle)'};"
            >
              <div class="flex items-center justify-between gap-2 text-[10.5px]">
                <span class="font-extrabold" style="color: ${isUrgent ? 'var(--accent)' : 'var(--text-muted)'};">${escapeHtml(dateStr)}</span>
                <span class="font-semibold shrink-0" style="color: var(--text-muted);">${isDone ? 'Xong' : 'Hậu kỳ'}</span>
              </div>
              <div class="text-[13.5px] font-extrabold truncate" style="color: var(--text-primary);">${escapeHtml(sh.location)}</div>
              <div class="flex items-center justify-between gap-2 pt-0.5">
                <span
                  class="px-2.5 py-1 rounded-full text-[10px] font-extrabold leading-none"
                  style="${isDone ? `background-color: ${okSoft}; color: ${okColor};` : isUrgent ? 'background: var(--accent-grad); color: #fff;' : 'background-color: var(--bg-surface); color: var(--text-secondary);'}"
                >${escapeHtml(badgeLabel)}</span>
                <span class="w-7 h-7 rounded-full inline-flex items-center justify-center text-[11px] shrink-0" style="background-color: var(--bg-surface); color: var(--text-primary);">→</span>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    </section>
  `;

  return `
    <div
      style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary);"
      class="as-home-main flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll px-3 sm:px-5 lg:px-7 pt-3.5 pb-28 tabular-nums"
    >
      <div class="max-w-[1440px] mx-auto space-y-4">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div class="lg:col-span-8">${heroBlockHtml}</div>
          <div class="lg:col-span-4">${densityBlockHtml}</div>
        </div>
        ${alertsBlockHtml}
        ${dispatchBoardHtml}
        ${postSectionHtml}
      </div>
    </div>
  `;
}
