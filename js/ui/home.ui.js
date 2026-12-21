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
      ctpTotal += tSum + eSum;
    });
  } catch {
    ctpTotal = 0;
  }

  let clientDebtRemain = 0;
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
      }
    });
  } catch {
    clientDebtRemain = 0;
  }

  return { ctpTotal, clientDebtRemain };
}

function formatCrewSummaryText(crewIds) {
  if (!Array.isArray(crewIds) || crewIds.length === 0) return 'Chưa phân công';
  if (crewIds.length <= 3) {
    return crewIds.map(mid => getMember(mid).name).join(', ');
  }
  const firstTwo = crewIds.slice(0, 2).map(mid => getMember(mid).name).join(', ');
  return `${firstTwo} +${crewIds.length - 2}`;
}

function buildMonthCalendarCells(year, month, selectedIso, officialShows) {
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
    const hasShow = officialShows.some(sh => getShowActiveDates(sh).includes(iso));
    const hasBusy = (state.shows || []).some(
      s => s && s.isPersonalBusy && !s.isCancelled && getShowActiveDates(s).includes(iso)
    );

    cells.push(`
      <button
        type="button"
        onclick="appActions.setHomeSelectedDate('${iso}')"
        class="relative h-9 w-9 mx-auto rounded-full flex items-center justify-center text-[12.5px] font-medium cursor-pointer transition border-0"
        style="${isSel
          ? 'background: var(--accent-grad); color: #ffffff; font-weight: 700;'
          : hasBusy
            ? 'background: transparent; color: var(--accent);'
            : 'background: transparent; color: var(--text-primary);'
        }"
      >
        <span>${d}</span>
        ${hasShow && !isSel ? `<span class="w-1 h-1 rounded-full absolute bottom-1" style="background-color: var(--accent);"></span>` : ''}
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
  const mySelectedShows = selectedStats.dayShows.filter(sh => (sh.memberIds || []).includes(uid) || sh.ownerId === uid);
  const myUpcomingShows = officialShows
    .filter(sh => sh.startDate >= todayIso && ((sh.memberIds || []).includes(uid) || sh.ownerId === uid))
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

  const featuredShow = mySelectedShows[0] || selectedStats.dayShows[0] || myUpcomingShows[0] || null;
  const nextList = myUpcomingShows.filter(sh => !featuredShow || sh.id !== featuredShow.id).slice(0, 4);

  const { ctpTotal, clientDebtRemain } = computeMyFinanceSummary(uid);
  const hideMoney = Boolean(state.hideMoneyMode);
  const moneyText = (val) => (hideMoney ? '••••••' : (val > 0 ? formatCompactMoneyPlain(val) : '0đ'));

  const curProf = state.memberProfiles?.[uid] || {};
  const myAvatarSrc = curProf.avatarUrl || curProf.avatar || savedAvatars[uid] || '';

  const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1;
  const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear;
  const nextMonth = targetMonth === 12 ? 1 : targetMonth + 1;
  const nextYear = targetMonth === 12 ? targetYear + 1 : targetYear;

  return `
    <main
      style="padding-top: max(12px, env(safe-area-inset-top)); padding-bottom: 84px; font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary); -webkit-overflow-scrolling: touch;"
      class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll tabular-nums"
    >
      <div class="max-w-5xl mx-auto px-3.5 sm:px-6 space-y-4">
        <!-- Header đồng bộ logo A×S -->
        <div class="flex items-center justify-between gap-2 pb-1">
          <div class="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onclick="appActions.openCrewPassModal()"
              class="w-9 h-9 rounded-[11px] overflow-hidden shrink-0 cursor-pointer border-0 p-0 font-extrabold text-[11.5px] flex items-center justify-center text-white"
              style="background-color: var(--hero-bg);"
            >
              ${myAvatarSrc
                ? `<img src="${escapeHtml(myAvatarSrc)}" alt="${escapeHtml(curMem.name)}" class="w-full h-full object-cover block" />`
                : `A×S`
              }
            </button>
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
            >
              <i class="fa-regular ${isDark ? 'fa-sun text-amber-300' : 'fa-moon'}"></i>
            </button>
            <button
              type="button"
              onclick="appActions.toggleHideMoneyMode()"
              class="as-humind-card w-8 h-8 rounded-full border-0 text-xs inline-flex items-center justify-center cursor-pointer"
              style="color: var(--text-primary);"
            >
              <i class="fa-regular ${hideMoney ? 'fa-eye-slash' : 'fa-eye'}"></i>
            </button>
            <button
              type="button"
              onclick="holdBellActions.openBellDrawer()"
              class="as-humind-card relative w-8 h-8 rounded-full border-0 text-xs inline-flex items-center justify-center cursor-pointer"
              style="color: var(--text-primary);"
            >
              <i class="fa-regular fa-bell"></i>
              ${activeHolds.length > 0 ? `<span style="background: var(--accent-grad);" class="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center">${activeHolds.length}</span>` : ''}
            </button>
          </div>
        </div>

        <!-- Lưới chính 12 cột -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <!-- Cột trái: Tiêu đề Editorial + Lịch tháng đầu đen -->
          <div class="lg:col-span-5 space-y-4">
            <div class="px-0.5">
              <div class="text-[26px] sm:text-[28px] font-bold tracking-tight leading-[1.15]">
                Quản lý <span class="font-serif-italic font-semibold" style="color: var(--accent);">Ekip</span> Thông minh
              </div>
              <p class="text-[12px] mt-1.5" style="color: var(--text-secondary);">
                Chào ${escapeHtml(curMem.name)} · ${escapeHtml(formatDayMonth(selectedIso))} có ${selectedStats.dayShows.length} show đang chạy.
              </p>
            </div>

            <div class="as-humind-card rounded-[20px] overflow-hidden">
              <div class="px-4 py-2.5 flex items-center justify-between text-white" style="background-color: var(--hero-bg);">
                <button type="button" onclick="appActions.setYear(${prevYear}); appActions.setMonth(${prevMonth});" class="w-7 h-7 rounded-full border-0 bg-transparent hover:bg-white/10 text-white cursor-pointer flex items-center justify-center text-sm">‹</button>
                <span class="text-[12.5px] font-bold tracking-wide">Tháng ${targetMonth}, ${targetYear}</span>
                <button type="button" onclick="appActions.setYear(${nextYear}); appActions.setMonth(${nextMonth});" class="w-7 h-7 rounded-full border-0 bg-transparent hover:bg-white/10 text-white cursor-pointer flex items-center justify-center text-sm">›</button>
              </div>
              <div class="px-3 pt-2.5 pb-1 grid grid-cols-7 text-center text-[10.5px] font-bold" style="color: var(--text-muted);">
                <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
              </div>
              <div class="px-3 pb-3 grid grid-cols-7 gap-y-0.5 text-center">
                ${buildMonthCalendarCells(targetYear, targetMonth, selectedIso, officialShows)}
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
                    <span class="as-bar-indicator" style="background-color: #0284c7;"></span><span>Rảnh</span>
                  </div>
                  <div class="text-[18px] font-extrabold mt-0.5">${selectedStats.free.length}</div>
                </div>
                <div>
                  <div class="flex items-center gap-1.5 text-[10.5px]" style="color: var(--text-secondary);">
                    <span class="as-bar-indicator" style="background-color: var(--warning);"></span><span>Giữ lịch</span>
                  </div>
                  <div class="text-[18px] font-extrabold mt-0.5">${activeHolds.length}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- Cột phải: Show nổi bật (dải Status đen) + Tài chính gọn + Lịch sắp tới -->
          <div class="lg:col-span-7 space-y-4">
            ${featuredShow ? (() => {
              const partner = getVisiblePartnerText(featuredShow);
              const crewIds = Array.isArray(featuredShow.memberIds) ? featuredShow.memberIds : [];
              const ownerObj = getMember(featuredShow.ownerId);
              return `
                <div onclick="appActions.openShowDetail('${escapeHtml(featuredShow.id)}')" class="as-humind-card rounded-[20px] overflow-hidden cursor-pointer">
                  <div class="px-4 py-2.5 flex items-center justify-between text-[11px] font-bold text-white" style="background-color: var(--hero-bg);">
                    <span>Show nổi bật · ${escapeHtml(formatDayMonth(featuredShow.startDate))}</span>
                    <span style="color: #4ade80;">${featuredShow.isHold ? 'Giữ lịch' : 'Đã chốt'}</span>
                  </div>
                  <div class="p-4 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-full flex items-center justify-center text-[12px] font-extrabold text-white shrink-0" style="background: var(--accent-grad);">${escapeHtml(getMemberInitials(ownerObj))}</div>
                        <div class="min-w-0">
                          <div class="text-[15px] font-extrabold truncate">${escapeHtml(featuredShow.location)}${partner ? ` <span class="font-medium" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}</div>
                          <div class="text-[11px]" style="color: var(--text-secondary);">Chủ show: <b>${escapeHtml(ownerObj.name)}</b></div>
                        </div>
                      </div>
                      <span class="text-[12px] font-bold shrink-0" style="color: var(--accent);">Chi tiết →</span>
                    </div>

                    <div class="rounded-[14px] p-3 text-[12px] space-y-1.5" style="background-color: var(--bg-subtle);">
                      <div class="flex items-center gap-1.5 text-[10.5px] font-bold" style="color: var(--text-secondary);">
                        <span class="as-bar-indicator" style="background-color: var(--accent);"></span><span>Chi tiết ekip</span>
                      </div>
                      <div class="flex justify-between gap-2"><span style="color: var(--text-muted);">Thành viên</span><span class="font-semibold text-right truncate">${escapeHtml(formatCrewSummaryText(crewIds))}</span></div>
                    </div>
                  </div>
                </div>
              `;
            })() : ''}

            <!-- 2 ô tài chính nhanh (chạm vào mở CTP / Công nợ) -->
            <div class="grid grid-cols-2 gap-3">
              <div onclick="appActions.setTab('ctp')" class="as-humind-card rounded-[16px] p-3.5 cursor-pointer">
                <div class="text-[10.5px] font-semibold" style="color: var(--text-muted);">CTP T${targetMonth}</div>
                <div class="text-[18px] font-extrabold mt-0.5" style="color: var(--accent);">${moneyText(ctpTotal)}</div>
              </div>
              <div onclick="appActions.setTab('owner_stats')" class="as-humind-card rounded-[16px] p-3.5 cursor-pointer">
                <div class="text-[10.5px] font-semibold" style="color: var(--text-muted);">Công nợ khách</div>
                <div class="text-[18px] font-extrabold mt-0.5" style="color: var(--danger);">${moneyText(clientDebtRemain)}</div>
              </div>
            </div>

            <!-- Danh sách Lịch sắp tới -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between px-1 text-[12.5px]">
                <span class="font-extrabold">Lịch sắp tới</span>
                <button type="button" onclick="appActions.setTab('shows')" class="text-[11.5px] font-bold cursor-pointer bg-transparent border-0 p-0" style="color: var(--accent);">Xem tất cả</button>
              </div>
              <div class="space-y-2">
                ${nextList.length === 0 ? `
                  <div class="as-humind-card rounded-[16px] p-4 text-center text-[12px]" style="color: var(--text-muted);">Chưa có show sắp tới nào khác.</div>
                ` : nextList.map(sh => {
                  const partner = getVisiblePartnerText(sh);
                  const ow = getMember(sh.ownerId);
                  return `
                    <div onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')" class="as-humind-card rounded-[16px] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer">
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="w-9 h-9 rounded-full flex items-center justify-center text-[10.5px] font-bold shrink-0" style="background-color: var(--bg-subtle); color: var(--text-primary);">${escapeHtml(formatDayMonth(sh.startDate))}</div>
                        <div class="min-w-0">
                          <div class="text-[13px] font-bold truncate">${escapeHtml(sh.location)}${partner ? ` <span class="font-normal" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}</div>
                          <div class="text-[11px] truncate" style="color: var(--text-secondary);">Chủ: ${escapeHtml(ow.name)} · ${escapeHtml(formatCrewSummaryText(sh.memberIds || []))}</div>
                        </div>
                      </div>
                      <i class="fa-solid fa-ellipsis text-[12px] shrink-0" style="color: var(--text-muted);"></i>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  `;
}
