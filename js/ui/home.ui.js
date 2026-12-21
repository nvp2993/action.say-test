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

/**
 * Đọc bản đồ avatar đã lưu trong localStorage
 */
function readSavedAvatarsMap() {
  try {
    return JSON.parse(localStorage.getItem('as_member_avatars_2026') || '{}') || {};
  } catch {
    return {};
  }
}

/**
 * Lấy 2 ký tự viết tắt tên nhân sự để hiển thị khi chưa có ảnh đại diện
 */
function getMemberInitials(m) {
  const parts = String(m?.name || m?.shortLabel || 'AS').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
  }
  return String(m?.shortLabel || m?.name || 'AS').slice(0, 2).toUpperCase();
}

/**
 * Cộng/trừ số ngày từ chuỗi ISO YYYY-MM-DD
 */
function shiftIsoDate(isoStr, deltaDays) {
  const m = String(isoStr || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const dt = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays)
    : new Date(Date.now() + deltaDays * 86400000);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * Lấy nhãn thứ ngắn gọn (T2 -> CN) từ chuỗi ISO
 */
function getDowShort(isoStr) {
  const m = String(isoStr || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  const dow = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
  return dow === 0 ? 'CN' : `T${dow + 1}`;
}

/**
 * Tính tải nhân sự của cả ekip trong 1 ngày cụ thể
 */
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

/**
 * Tổng hợp nhanh CTP tháng hiện tại & Công nợ khách chưa thu của người dùng
 */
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

/**
 * Render avatar mini vuông bo góc sắc gọn (5px) đồng bộ style toàn app
 */
function renderMiniAvatarHtml(mem, savedAvatars, sizeCls = 'w-6 h-6 text-[8.5px]', ringCls = 'ring-1 ring-white/20') {
  const prof = state.memberProfiles?.[mem.id] || {};
  const av = prof.avatarUrl || prof.avatar || savedAvatars[mem.id] || '';
  if (av) {
    return `<img src="${escapeHtml(av)}" alt="${escapeHtml(mem.name)}" loading="lazy" class="${sizeCls} rounded-[5px] object-cover ${ringCls} shrink-0" />`;
  }
  return `<span style="background:${mem.bg || '#334155'};color:${mem.text || '#ffffff'};" class="${sizeCls} rounded-[5px] font-bold ${ringCls} inline-flex items-center justify-center shrink-0">${escapeHtml(getMemberInitials(mem))}</span>`;
}

/**
 * Rút gọn danh sách tên nhân sự thông minh
 */
function formatCrewSummaryText(crewIds) {
  if (!Array.isArray(crewIds) || crewIds.length === 0) return 'Chưa phân công';
  if (crewIds.length <= 3) {
    return crewIds.map(mid => getMember(mid).name).join(', ');
  }
  const firstTwo = crewIds.slice(0, 2).map(mid => getMember(mid).name).join(', ');
  return `${firstTwo} và +${crewIds.length - 2} người`;
}

/**
 * Tính số ngày còn lại từ todayIso tới targetIso
 */
function diffDaysFromToday(todayIso, targetIso) {
  const p1 = String(todayIso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const p2 = String(targetIso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!p1 || !p2) return 0;
  const d1 = new Date(Number(p1[1]), Number(p1[2]) - 1, Number(p1[3]));
  const d2 = new Date(Number(p2[1]), Number(p2[2]) - 1, Number(p2[3]));
  return Math.max(0, Math.round((d2 - d1) / 86400000));
}

/**
 * Render màn hình chính (Tab Home)
 */
export function renderHomeTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid) || { id: uid, name: 'Thành viên', bg: '#065f46', text: '#ffffff' };
  const members = Array.isArray(state.members) ? state.members : [];
  const totalCrew = Math.max(1, members.length);
  const savedAvatars = readSavedAvatarsMap();
  const todayIso = getTodayISO();
  const isDark = isDarkModeActive();

  const officialShows = (getActiveNonCancelledShows() || []).filter(sh => sh && !sh.isHold && !sh.isPersonalBusy);
  const activeHolds = (state.shows || []).filter(
    s => s && s.isHold && !s.isPersonalBusy && !s.isCancelled && (s.ownerId === uid || (s.memberIds || []).includes(uid))
  );

  // Dải 6 ngày quanh hôm nay (Hôm qua -> +4 ngày tới)
  const stripDates = [-1, 0, 1, 2, 3, 4].map(offset => shiftIsoDate(todayIso, offset));
  const selectedIso = state.homeSelectedDate && stripDates.includes(state.homeSelectedDate)
    ? state.homeSelectedDate
    : todayIso;

  const todayStats = computeDayTeamStats(todayIso, officialShows, members);
  const selectedStats = computeDayTeamStats(selectedIso, officialShows, members);

  const myTodayShows = todayStats.dayShows.filter(sh => (sh.memberIds || []).includes(uid) || sh.ownerId === uid);
  const myUpcomingShows = officialShows
    .filter(sh => sh.startDate > todayIso && ((sh.memberIds || []).includes(uid) || sh.ownerId === uid))
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

  let heroShow = null;
  let heroMode = 'free';
  if (myTodayShows.length > 0) {
    heroShow = myTodayShows[0];
    heroMode = 'today';
  } else if (myUpcomingShows.length > 0) {
    heroShow = myUpcomingShows[0];
    heroMode = 'upcoming';
  } else if (todayStats.dayShows.length > 0) {
    heroShow = todayStats.dayShows[0];
    heroMode = 'team_today';
  }

  const myNextList = myUpcomingShows
    .filter(sh => !heroShow || sh.id !== heroShow.id)
    .slice(0, 3);

  const pct = Math.round((selectedStats.onSet.length / totalCrew) * 100);
  const circ = 2 * Math.PI * 18;
  const dashOffset = circ - (pct / 100) * circ;

  const { ctpTotal, clientDebtRemain } = computeMyFinanceSummary(uid);
  const hideMoney = Boolean(state.hideMoneyMode);
  const moneyText = (val) => (hideMoney ? '••••••' : (val > 0 ? formatCompactMoneyPlain(val) : '0đ'));
  const curMonthNum = Number(state.selectedMonth) || (new Date().getMonth() + 1);

  const curProf = state.memberProfiles?.[uid] || {};
  const myAvatarSrc = curProf.avatarUrl || curProf.avatar || savedAvatars[uid] || '';

  const heroHtml = heroShow ? (() => {
    const partner = getVisiblePartnerText(heroShow);
    const myRolesText = Array.isArray(heroShow.roles?.[uid]) && heroShow.roles[uid].length
      ? heroShow.roles[uid].filter(Boolean).join(', ')
      : (heroShow.ownerId === uid ? 'Chủ show' : 'Thành viên');
    const crewIds = Array.isArray(heroShow.memberIds) ? heroShow.memberIds : [];
    const crewSummary = formatCrewSummaryText(crewIds);
    const isTodayLive = heroMode === 'today';
    const daysLeft = heroMode === 'upcoming' ? diffDaysFromToday(todayIso, heroShow.startDate) : 0;
    const statusLabel = isTodayLive
      ? `Hôm nay · ${formatDayMonth(todayIso)}`
      : heroMode === 'upcoming'
        ? `${daysLeft === 1 ? 'Ngày mai' : `Còn ${daysLeft} ngày`} · ${formatDayMonth(heroShow.startDate)}`
        : `Team hôm nay · ${formatDayMonth(todayIso)}`;

    return `
      <div
        onclick="appActions.openShowDetail('${escapeHtml(heroShow.id)}')"
        style="background-color: var(--hero-bg); border-color: var(--hero-border);"
        class="rounded-[8px] border text-white p-4 cursor-pointer group transition space-y-3"
      >
        <div class="flex items-center justify-between gap-2 text-[10.5px]">
          <span class="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
            <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${isTodayLive ? 'var(--danger)' : 'var(--accent)'};"></span>
            <span>${escapeHtml(statusLabel)}</span>
          </span>
          <span class="px-2 py-0.5 rounded-[4px] bg-white/10 font-semibold text-zinc-200 shrink-0">${todayStats.dayShows.length} show team</span>
        </div>

        <div class="space-y-1">
          <div class="text-[19px] sm:text-[20px] font-bold tracking-tight leading-snug text-white truncate">
            ${escapeHtml(heroShow.location)}${partner ? ` <span class="font-normal text-zinc-400">· ${escapeHtml(partner)}</span>` : ''}
          </div>
          <div class="flex items-center gap-1.5 flex-wrap text-[11px] text-zinc-400">
            <span>Chủ: <span class="font-semibold text-zinc-100">${escapeHtml(getMember(heroShow.ownerId).name)}</span></span>
            <span class="text-zinc-600">•</span>
            <span>Vai trò: <span class="font-semibold" style="color: var(--accent);">${escapeHtml(myRolesText)}</span></span>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-white/10">
          <div class="flex items-center gap-2 min-w-0">
            <div class="flex items-center gap-1 shrink-0">
              ${crewIds.slice(0, 3).map(mid => renderMiniAvatarHtml(getMember(mid), savedAvatars, 'w-6 h-6 text-[8.5px]', 'border border-white/20')).join('')}
              ${crewIds.length > 3 ? `<span class="h-6 px-1.5 rounded-[5px] bg-white/10 border border-white/15 text-[9.5px] font-bold text-zinc-200 inline-flex items-center justify-center">+${crewIds.length - 3}</span>` : ''}
            </div>
            <span class="text-[11px] text-zinc-300 truncate">${escapeHtml(crewSummary)}</span>
          </div>
          <span class="text-[10.5px] font-semibold group-hover:translate-x-0.5 transition shrink-0" style="color: var(--accent);">Chi tiết →</span>
        </div>
      </div>
    `;
  })() : `
    <div
      style="background-color: var(--hero-bg); border-color: var(--hero-border);"
      class="rounded-[8px] border text-white p-4 space-y-3"
    >
      <div class="flex items-center justify-between gap-2 text-[10.5px]">
        <span class="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
          <span class="w-1.5 h-1.5 rounded-full" style="background-color: var(--accent);"></span>
          <span>Trống lịch · ${escapeHtml(formatDayMonth(todayIso))}</span>
        </span>
        <span class="px-2 py-0.5 rounded-[4px] bg-white/10 font-semibold text-zinc-200 shrink-0">${todayStats.dayShows.length} show team</span>
      </div>

      <div class="space-y-1">
        <div class="text-[17px] font-bold tracking-tight text-white">Hôm nay bạn chưa có show</div>
        <div class="text-[11.5px] text-zinc-400">Tranh thủ trả hậu kỳ, nghỉ ngơi hoặc lên lịch mới.</div>
      </div>

      <div class="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
        <button type="button" onclick="appActions.openAddModal('${todayIso}')" style="background-color: var(--accent);" class="h-7 px-3 rounded-[5px] text-white text-[11px] font-bold cursor-pointer transition">+ Nổ Show</button>
        <button type="button" onclick="appActions.setTab('shows')" style="color: var(--accent);" class="text-[11px] font-semibold hover:underline cursor-pointer bg-transparent border-0 p-0">Xem DS Show →</button>
      </div>
    </div>
  `;

  return `
    <main
      style="padding-top: max(12px, env(safe-area-inset-top)); padding-bottom: 78px; font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary); -webkit-overflow-scrolling: touch;"
      class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll tabular-nums"
    >
      <div class="max-w-6xl mx-auto px-3 sm:px-5 space-y-3">
        <!-- Header cá nhân gọn sắc -->
        <div style="border-color: var(--border-subtle);" class="flex items-center justify-between gap-2 pb-2.5 border-b">
          <div class="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onclick="appActions.openCrewPassModal()"
              title="Mở Thẻ VIP & Hồ sơ"
              class="relative w-9 h-9 rounded-[6px] overflow-hidden border shrink-0 cursor-pointer active:scale-95 transition p-0"
              style="background:${curMem.bg || '#065f46'};color:${curMem.text || '#ffffff'}; border-color: var(--border-default);"
            >
              ${myAvatarSrc
                ? `<img src="${escapeHtml(myAvatarSrc)}" alt="${escapeHtml(curMem.name)}" class="w-full h-full object-cover block" />`
                : `<span class="w-full h-full flex items-center justify-center text-[11px] font-bold">${escapeHtml(getMemberInitials(curMem))}</span>`
              }
            </button>
            <div class="min-w-0 leading-tight">
              <div class="flex items-center gap-1.5">
                <span class="text-[10px] font-bold uppercase tracking-wider" style="color: var(--accent);">ACTION × SAY</span>
                <span class="inline-flex items-center gap-1 text-[10px] font-medium" style="color: ${state.cloudSynced ? 'var(--accent)' : 'var(--text-muted)'};">
                  <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${state.cloudSynced ? 'var(--accent)' : 'var(--text-muted)'};"></span>
                  <span>${state.cloudSynced ? 'Cloud' : 'Local'}</span>
                </span>
              </div>
              <div class="text-[15.5px] sm:text-[16px] font-bold tracking-tight truncate">Chào ${escapeHtml(curMem.name)}</div>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            ${state.isAdminMode ? `
              <button type="button" onclick="appActions.enterBackendPortal()" style="background-color: var(--bg-elevated); border-color: var(--border-default); color: var(--accent);" class="h-8 px-2.5 rounded-[5px] border text-[10.5px] font-bold cursor-pointer transition">ADMIN</button>
            ` : ''}
            <button
              type="button"
              onclick="appActions.toggleThemeMode()"
              title="${isDark ? 'Chuyển sang Light Mode' : 'Chuyển sang Dark Mode'}"
              style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-secondary);"
              class="w-8 h-8 rounded-[5px] border text-xs inline-flex items-center justify-center cursor-pointer transition"
            >
              <i class="fa-regular ${isDark ? 'fa-sun text-amber-300' : 'fa-moon'}"></i>
            </button>
            <button
              type="button"
              onclick="appActions.toggleHideMoneyMode()"
              title="${hideMoney ? 'Hiện số tiền' : 'Ẩn số tiền'}"
              style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-secondary);"
              class="w-8 h-8 rounded-[5px] border text-xs inline-flex items-center justify-center cursor-pointer transition"
            >
              <i class="fa-regular ${hideMoney ? 'fa-eye-slash' : 'fa-eye'}"></i>
            </button>
            <button
              type="button"
              onclick="holdBellActions.openBellDrawer()"
              title="Lịch giữ chỗ"
              style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-primary);"
              class="relative w-8 h-8 rounded-[5px] border text-xs inline-flex items-center justify-center cursor-pointer transition"
            >
              <i class="fa-regular fa-bell"></i>
              ${activeHolds.length > 0 ? `<span style="background-color: var(--danger);" class="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center">${activeHolds.length}</span>` : ''}
            </button>
          </div>
        </div>

        <!-- Lưới 12 cột cân đối trên Desktop (5 trái – 7 phải), xếp dọc trên Mobile -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <!-- Cột trái (5/12) -->
          <div class="lg:col-span-5 space-y-3">
            ${heroHtml}

            <!-- 2 ô chỉ số: Tải Ekip & Tài chính -->
            <div class="grid grid-cols-2 gap-2.5">
              <div
                onclick="appActions.toggleHomeFreeDrawer()"
                style="background-color: var(--bg-surface); border-color: ${state.homeFreeDrawerOpen ? 'var(--accent)' : 'var(--border-default)'};"
                class="rounded-[6px] border p-3 flex flex-col justify-between gap-2 cursor-pointer transition"
              >
                <div class="flex items-center justify-between gap-1">
                  <span class="text-[10.5px] font-semibold truncate" style="color: var(--text-secondary);">Tải ekip ${escapeHtml(formatDayMonth(selectedIso))}</span>
                  <span class="text-[10.5px] font-semibold shrink-0" style="color: var(--accent);">${state.homeFreeDrawerOpen ? 'Ẩn' : 'Xem'}</span>
                </div>
                <div class="flex items-center gap-2.5">
                  <div class="relative w-11 h-11 shrink-0">
                    <svg class="w-11 h-11 -rotate-90" viewBox="0 0 44 44">
                      <circle cx="22" cy="22" r="18" fill="none" stroke="${isDark ? '#2b2b2b' : '#e4e4e7'}" stroke-width="4.5"/>
                      <circle cx="22" cy="22" r="18" fill="none" stroke="${pct >= 65 ? '#dc2626' : 'var(--accent)'}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${dashOffset}"/>
                    </svg>
                    <span class="absolute inset-0 flex items-center justify-center text-[11px] font-bold">${selectedStats.onSet.length}/${totalCrew}</span>
                  </div>
                  <div class="leading-tight space-y-1 min-w-0">
                    <div class="text-[12px] font-bold" style="color: var(--accent);">${selectedStats.free.length} rảnh</div>
                    <div class="flex items-center -space-x-1">
                      ${selectedStats.free.slice(0, 4).map(m => renderMiniAvatarHtml(m, savedAvatars, 'w-4 h-4 text-[6.5px]', 'ring-1 ring-white/20')).join('')}
                      ${selectedStats.free.length > 4 ? `<span style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="w-4 h-4 rounded-[4px] text-[7px] font-bold inline-flex items-center justify-center">+${selectedStats.free.length - 4}</span>` : ''}
                    </div>
                  </div>
                </div>
              </div>

              <div
                onclick="appActions.setTab('ctp')"
                style="background-color: var(--bg-surface); border-color: var(--border-default);"
                class="rounded-[6px] border p-3 flex flex-col justify-between gap-2 cursor-pointer transition"
              >
                <div class="flex items-center justify-between">
                  <span class="text-[10.5px] font-semibold" style="color: var(--text-secondary);">Tài chính T${curMonthNum}</span>
                  <i class="fa-solid fa-arrow-up-right-from-square text-[10px]" style="color: var(--text-muted);"></i>
                </div>
                <div class="space-y-0.5">
                  <div class="text-[17px] font-bold leading-tight truncate" style="color: var(--accent);">${moneyText(ctpTotal)}</div>
                  <div class="text-[10.5px] truncate" style="color: var(--text-secondary);">Nợ khách: <span class="font-semibold" style="color: var(--danger);">${moneyText(clientDebtRemain)}</span></div>
                </div>
              </div>
            </div>

            ${state.homeFreeDrawerOpen ? `
              <div style="background-color: var(--bg-surface); border-color: var(--accent);" class="rounded-[6px] border p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-semibold" style="color: var(--accent);">Đang rảnh ngày ${escapeHtml(formatDayMonth(selectedIso))} (${selectedStats.free.length} người)</span>
                  <button type="button" onclick="appActions.openAddModal('${selectedIso}')" style="background-color: var(--accent);" class="h-6 px-2.5 rounded-[4px] text-white text-[10.5px] font-bold cursor-pointer">+ Nổ show</button>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  ${selectedStats.free.length
                    ? selectedStats.free.map(m => `<span style="background-color: var(--bg-subtle); border-color: var(--border-default);" class="px-2 py-0.5 rounded-[4px] border text-[11px] font-medium">${escapeHtml(m.name)}</span>`).join('')
                    : `<span class="text-[11px]" style="color: var(--text-muted);">Cả ekip đều đã có lịch ngày này.</span>`
                  }
                </div>
              </div>
            ` : ''}

            <!-- 4 nút thao tác nhanh phẳng trung tính -->
            <div class="grid grid-cols-4 gap-2">
              ${[
                { icon: 'fa-bolt', label: 'Nổ Show', onclick: `appActions.openAddModal('${selectedIso}')` },
                { icon: 'fa-clock', label: 'Giữ lịch', onclick: 'holdBellActions.createQuickHold()' },
                { icon: 'fa-clipboard-check', label: 'Điểm danh', onclick: 'appActions.openZaloTomorrowModal()' },
                { icon: 'fa-magnifying-glass', label: 'Tìm người', onclick: "appActions.setTab('free_finder')" }
              ].map(btn => `
                <button type="button" onclick="${btn.onclick}" style="background-color: var(--bg-surface); border-color: var(--border-default);" class="border rounded-[6px] py-2.5 flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition">
                  <span style="background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-primary);" class="w-7 h-7 rounded-[5px] border text-[11.5px] inline-flex items-center justify-center"><i class="fa-solid ${btn.icon}"></i></span>
                  <span class="text-[10.5px] font-semibold">${btn.label}</span>
                </button>
              `).join('')}
            </div>

            <!-- Khối Lịch sắp tới của bạn -->
            ${(myNextList.length > 0 || activeHolds.length > 0) ? `
              <div style="background-color: var(--bg-surface); border-color: var(--border-default);" class="rounded-[6px] border p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-semibold" style="color: var(--text-secondary);">Lịch sắp tới của bạn</span>
                  <button type="button" onclick="appActions.setTab('shows')" style="color: var(--accent);" class="text-[10.5px] font-semibold hover:underline cursor-pointer bg-transparent border-0 p-0">Xem tất cả →</button>
                </div>
                <div class="divide-y" style="border-color: var(--border-subtle);">
                  ${myNextList.map(sh => {
                    const partner = getVisiblePartnerText(sh);
                    return `
                      <div onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')" class="py-1.5 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 cursor-pointer rounded-[4px] px-1 -mx-1 transition">
                        <div class="flex items-center gap-2 min-w-0">
                          <span style="background:${escapeHtml(sh.color || '#38cab3')}" class="w-1 h-6 rounded-[2px] shrink-0"></span>
                          <div class="min-w-0">
                            <div class="text-[12px] font-semibold truncate">${escapeHtml(sh.location)}${partner ? ` <span class="font-normal" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}</div>
                            <div class="text-[10px]" style="color: var(--text-secondary);">Chủ: ${escapeHtml(getMember(sh.ownerId).name)}</div>
                          </div>
                        </div>
                        <span style="background-color: var(--bg-subtle); color: var(--text-primary);" class="px-1.5 py-0.5 rounded-[4px] text-[10px] font-semibold shrink-0">${escapeHtml(formatDayMonth(sh.startDate))}</span>
                      </div>
                    `;
                  }).join('')}
                  ${activeHolds.slice(0, 2).map(h => `
                    <div onclick="holdBellActions.openBellDrawer()" class="py-1.5 last:pb-0 flex items-center justify-between gap-2 cursor-pointer rounded-[4px] px-1 -mx-1 transition">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-1 h-6 rounded-[2px] bg-amber-400 shrink-0"></span>
                        <div class="min-w-0">
                          <div class="text-[11.5px] font-semibold truncate" style="color: var(--warning);">Giữ lịch: ${escapeHtml(String(h.location || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim() || h.location)}</div>
                          <div class="text-[10px]" style="color: var(--text-secondary);">Chủ: ${escapeHtml(getMember(h.ownerId).name)}</div>
                        </div>
                      </div>
                      <span style="background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--warning);" class="px-1.5 py-0.5 rounded-[4px] border text-[10px] font-semibold shrink-0">${escapeHtml(formatDayMonth(h.startDate))}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <!-- Cột phải (7/12): Biểu đồ mật độ 6 ngày + Danh sách show 2 cột -->
          <div style="background-color: var(--bg-surface); border-color: var(--border-default);" class="lg:col-span-7 rounded-[6px] border p-3.5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11.5px] font-semibold" style="color: var(--text-secondary);">Mật độ show cả team</span>
              <div class="flex items-center gap-2">
                ${selectedIso !== todayIso ? `
                  <button type="button" onclick="appActions.setHomeSelectedDate('${todayIso}')" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-5 px-2 rounded-[4px] text-[10px] font-semibold cursor-pointer transition">Hôm nay</button>
                ` : ''}
                <span class="text-[11px] font-semibold" style="color: var(--accent);">${escapeHtml(formatDayMonth(selectedIso))}: ${selectedStats.dayShows.length} show</span>
              </div>
            </div>

            <div class="grid grid-cols-6 gap-1.5 pt-1">
              ${stripDates.map(iso => {
                const st = computeDayTeamStats(iso, officialShows, members);
                const dayNum = Number(String(iso).split('-')[2] || 0);
                const dowLbl = getDowShort(iso);
                const barH = Math.max(18, Math.round((st.onSet.length / totalCrew) * 44));
                const active = selectedIso === iso;
                const isToday = iso === todayIso;
                return `
                  <button type="button" onclick="appActions.setHomeSelectedDate('${iso}')" class="flex flex-col items-center gap-1 cursor-pointer bg-transparent border-0 p-0">
                    <div class="w-full h-[46px] flex items-end justify-center">
                      <div style="height:${barH}px; background-color: ${active ? 'var(--accent)' : 'var(--bg-subtle)'}; color: ${active ? '#ffffff' : 'var(--text-secondary)'};" class="w-full rounded-[4px] transition-all flex items-center justify-center">
                        <span class="text-[10px] font-bold leading-none">${st.dayShows.length}</span>
                      </div>
                    </div>
                    <span class="text-[10px] leading-none" style="color: ${active ? 'var(--text-primary)' : isToday ? 'var(--accent)' : 'var(--text-muted)'}; font-weight: ${active ? '700' : '500'};">
                      ${dayNum}${isToday ? '•' : ''} <span class="hidden sm:inline text-[9px] opacity-75">${dowLbl}</span>
                    </span>
                  </button>
                `;
              }).join('')}
            </div>

            <div style="border-color: var(--border-subtle);" class="pt-2.5 border-t">
              ${selectedStats.dayShows.length ? `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                  ${selectedStats.dayShows.map(sh => {
                    const partner = getVisiblePartnerText(sh);
                    const crewIds = Array.isArray(sh.memberIds) ? sh.memberIds : [];
                    const barColor = sh.color || '#38cab3';
                    return `
                      <div
                        onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                        style="background-color: var(--bg-subtle); border-color: var(--border-default);"
                        class="flex items-stretch gap-2.5 p-2.5 rounded-[5px] border cursor-pointer transition min-w-0"
                      >
                        <span style="background:${escapeHtml(barColor)};" class="w-1.5 rounded-[2px] shrink-0"></span>
                        <div class="flex-1 min-w-0 space-y-1.5">
                          <div class="flex items-center justify-between gap-1.5">
                            <div class="text-[12.5px] font-semibold truncate">
                              ${escapeHtml(sh.location)}${partner ? ` <span class="font-normal" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}
                            </div>
                            <span style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-secondary);" class="text-[10px] font-semibold px-1.5 py-0.5 rounded-[4px] border shrink-0">${crewIds.length} NS</span>
                          </div>
                          <div class="flex items-center justify-between gap-1.5 min-w-0">
                            <div class="flex items-center gap-1.5 min-w-0">
                              <div class="flex items-center -space-x-1 shrink-0">
                                ${crewIds.slice(0, 3).map(mid => renderMiniAvatarHtml(getMember(mid), savedAvatars, 'w-4 h-4 text-[6.5px]', 'ring-1 ring-white/20')).join('')}
                              </div>
                              <span class="text-[10.5px] truncate" style="color: var(--text-secondary);">${escapeHtml(crewIds.map(mid => getMember(mid).name).join(', ') || 'Chưa gán')}</span>
                            </div>
                            <span class="text-[10px] shrink-0" style="color: var(--text-muted);">Chủ: <b class="font-medium" style="color: var(--text-secondary);">${escapeHtml(getMember(sh.ownerId).name)}</b></span>
                          </div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : `
                <div style="background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-muted);" class="text-center py-6 text-[11.5px] rounded-[5px] border border-dashed">
                  Ngày ${escapeHtml(formatDayMonth(selectedIso))} cả team đang trống lịch.
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    </main>
  `;
}
