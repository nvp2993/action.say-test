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
  const startOffset = (first.getDay() + 6) % 7; // Mon = 0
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
  const total7Count = next7Days.reduce((s, d) => s + d.count, 0);
  const peak7Day = next7Days.reduce((best, d) => (d.count > best.count ? d : best), next7Days[0]);

  // Top 3 Bảng Vàng tháng đang chọn (MVP mini)
  const monthPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
  const medalLabels = ['🥇', '🥈', '🥉'];

  // Toàn bộ show sắp tới của user (cho vuốt ngang hết danh sách)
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

  // Radar tự động quét 4 lỗ hổng -> "Cần xử lý ngay" (2x2 Desktop / dọc Mobile, tự ẩn khi sạch việc)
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

  // Bảng Vàng đầy đủ (để tính vị thế của bạn)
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

        <div class="as-podium-stage p-4 flex flex-col justify-between min-h-[280px]">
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
                    <div class="as-podium-pedestal ${p.cls} w-full">
                      <span class="as-rank-ghost ${p.ghost}">${p.rank}</span>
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

    const partner =
