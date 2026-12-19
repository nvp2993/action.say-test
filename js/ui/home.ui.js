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
  ensureOwnerFinRecord,
  calculateOwnerShowMetrics,
  getMemberExtrasForShow
} from '../services/finance.service.js';

/**
 * Đọc ảnh đại diện đã lưu từ localStorage (nếu có)
 */
function readSavedAvatarsMap() {
  try {
    return JSON.parse(localStorage.getItem('as_member_avatars_2026') || '{}') || {};
  } catch {
    return {};
  }
}

/**
 * Lấy viết tắt 2 ký tự từ tên thành viên
 */
function getMemberInitials(m) {
  const parts = String(m?.name || m?.shortLabel || 'AS').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
  }
  return String(m?.shortLabel || m?.name || 'AS').slice(0, 2).toUpperCase();
}

/**
 * Chọn ảnh nền tự động theo tên địa điểm / đối tác (có fallback gradient mượt nếu offline)
 */
function resolveShowCoverImage(location = '', partner = '') {
  const txt = `${location} ${partner}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

  if (txt.includes('phu quoc') || txt.includes('nha trang') || txt.includes('vung tau') || txt.includes('ho tram') || txt.includes('phan thiet') || txt.includes('bien')) {
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=640&q=70';
  }
  if (txt.includes('da lat') || txt.includes('bao loc') || txt.includes('sa pa') || txt.includes('nui')) {
    return 'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=640&q=70';
  }
  if (txt.includes('cuoi') || txt.includes('wedding') || txt.includes('tiec') || txt.includes('gala')) {
    return 'https://images.unsplash.com/photo-1519046904884-53103b34b206?auto=format&fit=crop&w=640&q=70';
  }
  if (txt.includes('studio') || txt.includes('tvc') || txt.includes('mv') || txt.includes('phim')) {
    return 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=640&q=70';
  }
  if (txt.includes('event') || txt.includes('su kien') || txt.includes('khanh thanh') || txt.includes('hoi nghi') || txt.includes('aeon')) {
    return 'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=640&q=70';
  }
  if (txt.includes('sai gon') || txt.includes('hcm') || txt.includes('thu duc') || txt.includes('binh duong') || txt.includes('vsip')) {
    return 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=640&q=70';
  }
  return 'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=720&q=72';
}

/**
 * Cộng/trừ ngày từ chuỗi YYYY-MM-DD
 */
function shiftIsoDate(isoStr, deltaDays) {
  const m = String(isoStr || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const dt = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays)
    : new Date(Date.now() + deltaDays * 86400000);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * Tính tải nhân sự cả team cho một ngày ISO cụ thể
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
 * Tính tổng CTP tháng hiện tại & tổng công nợ khách còn lại của user đang đăng nhập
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
      if (!sh || sh.isCancelled || sh.isHold || !sh.startDate || sh.ownerId !== uid) return;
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
 * Render avatar tròn nhỏ của 1 thành viên
 */
function renderMiniAvatarHtml(mem, savedAvatars, sizeCls = 'w-6 h-6 text-[8.5px]', ringCls = 'ring-2 ring-white') {
  const prof = state.memberProfiles?.[mem.id] || {};
  const av = prof.avatarUrl || prof.avatar || savedAvatars[mem.id] || '';
  if (av) {
    return `<img src="${escapeHtml(av)}" alt="${escapeHtml(mem.name)}" loading="lazy" class="${sizeCls} rounded-full object-cover ${ringCls} shrink-0" />`;
  }
  return `<span style="background:${mem.bg || '#334155'};color:${mem.text || '#ffffff'};" class="${sizeCls} rounded-full font-extrabold ${ringCls} inline-flex items-center justify-center shrink-0">${escapeHtml(getMemberInitials(mem))}</span>`;
}

export function renderHomeTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid) || { id: uid, name: 'Thành viên', bg: '#065f46', text: '#ffffff' };
  const members = Array.isArray(state.members) ? state.members : [];
  const totalCrew = Math.max(1, members.length);
  const savedAvatars = readSavedAvatarsMap();
  const todayIso = getTodayISO();

  // Danh sách show chính thức (không tính show hủy hoặc giữ lịch tạm)
  const officialShows = (getActiveNonCancelledShows() || []).filter(sh => sh && !sh.isHold);
  const activeHoldsCount = (state.shows || []).filter(
    s => s && s.isHold && !s.isCancelled && (s.ownerId === uid || (s.memberIds || []).includes(uid))
  ).length;

  // Dải 6 ngày quanh hôm nay: Hôm nay -> +5 ngày (hoặc hôm qua -> +4 ngày)
  const stripDates = [-1, 0, 1, 2, 3, 4].map(offset => shiftIsoDate(todayIso, offset));
  const selectedIso = state.homeSelectedDate && stripDates.includes(state.homeSelectedDate)
    ? state.homeSelectedDate
    : todayIso;

  const todayStats = computeDayTeamStats(todayIso, officialShows, members);
  const selectedStats = computeDayTeamStats(selectedIso, officialShows, members);

  // Tìm Hero Show: ưu tiên show của bản thân hôm nay -> show sắp tới của bản thân -> show hôm nay của team
  const myTodayShows = todayStats.dayShows.filter(sh => (sh.memberIds || []).includes(uid) || sh.ownerId === uid);
  const myUpcomingShows = officialShows
    .filter(sh => sh.startDate > todayIso && ((sh.memberIds || []).includes(uid) || sh.ownerId === uid))
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

  let heroShow = null;
  let heroMode = 'free'; // 'today' | 'upcoming' | 'team_today' | 'free'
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

  // Tính vòng tải Ekip cho ngày đang chọn
  const pct = Math.round((selectedStats.onSet.length / totalCrew) * 100);
  const circ = 2 * Math.PI * 18;
  const dashOffset = circ - (pct / 100) * circ;

  // Tài chính tháng hiện tại
  const { ctpTotal, clientDebtRemain } = computeMyFinanceSummary(uid);
  const hideMoney = Boolean(state.hideMoneyMode);
  const moneyText = (val) => (hideMoney ? '••••••' : (val > 0 ? formatCompactMoneyPlain(val) : '0đ'));
  const curMonthNum = Number(state.selectedMonth) || (new Date().getMonth() + 1);

  const curProf = state.memberProfiles?.[uid] || {};
  const myAvatarSrc = curProf.avatarUrl || curProf.avatar || savedAvatars[uid] || '';

  // Chuẩn bị Hero Card HTML
  const heroHtml = heroShow ? (() => {
    const partner = getVisiblePartnerText(heroShow);
    const coverImg = resolveShowCoverImage(heroShow.location, partner);
    const myRoles = Array.isArray(heroShow.roles?.[uid]) && heroShow.roles[uid].length
      ? heroShow.roles[uid].join(', ')
      : (heroShow.ownerId === uid ? 'Chủ show' : 'Thành viên');
    const crewIds = Array.isArray(heroShow.memberIds) ? heroShow.memberIds : [];
    const badgeLabel = heroMode === 'today'
      ? `LIVE • HÔM NAY (${formatDayMonth(todayIso)})`
      : heroMode === 'upcoming'
        ? `SẮP TỚI • ${formatDayMonth(heroShow.startDate)}`
        : `TEAM HÔM NAY • ${formatDayMonth(todayIso)}`;
    const badgeDotCls = heroMode === 'today' ? 'bg-rose-400 animate-pulse' : 'bg-[#38cab3]';
    const badgeWrapCls = heroMode === 'today'
      ? 'bg-rose-500/25 border-rose-400/35 text-rose-200'
      : 'bg-[#38cab3]/20 border-[#38cab3]/35 text-[#99f6e4]';

    return `
      <div
        onclick="appActions.openShowDetail('${escapeHtml(heroShow.id)}')"
        class="relative overflow-hidden rounded-[16px] bg-[#11151e] text-white p-3.5 sm:p-4 space-y-3 cursor-pointer shadow-md group"
      >
        <img
          src="${escapeHtml(coverImg)}"
          alt="${escapeHtml(heroShow.location)}"
          onerror="this.style.display='none'"
          class="absolute inset-0 w-full h-full object-cover opacity-50 group-hover:scale-105 transition-transform duration-500"
        />
        <div class="absolute inset-0 bg-gradient-to-tr from-[#0b0f17] via-[#0f172a]/85 to-[#0d2f2b]/55"></div>

        <div class="relative z-10 flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full backdrop-blur-xs border text-[9px] font-extrabold uppercase ${badgeWrapCls}">
            <span class="w-1.5 h-1.5 rounded-full ${badgeDotCls}"></span>
            <span>${escapeHtml(badgeLabel)}</span>
          </span>
          <span class="px-2 py-0.5 rounded-full bg-black/40 backdrop-blur-xs border border-white/10 font-mono text-[9px] text-[#5eead4] font-bold shrink-0">
            ${todayStats.dayShows.length} SHOW HÔM NAY
          </span>
        </div>

        <div class="relative z-10 space-y-1">
          <div class="text-[17px] sm:text-[18px] font-black tracking-tight leading-tight truncate">
            ${escapeHtml(heroShow.location)}${partner ? ` · ${escapeHtml(partner)}` : ''}
          </div>
          <div class="text-[10.5px] text-slate-200/90">
            Vai trò: <b class="text-white">${escapeHtml(myRoles)}</b> · Chủ: <b class="text-white">${escapeHtml(getMember(heroShow.ownerId).name)}</b>
          </div>
        </div>

        <div class="relative z-10 flex items-center justify-between gap-2 pt-0.5">
          <div class="flex items-center gap-2 min-w-0">
            <div class="flex items-center -space-x-1.5 shrink-0">
              ${crewIds.slice(0, 4).map(mid => renderMiniAvatarHtml(getMember(mid), savedAvatars, 'w-6 h-6 text-[8px]', 'ring-2 ring-[#0f172a]')).join('')}
              ${crewIds.length > 4 ? `<span class="w-6 h-6 rounded-full bg-slate-800 text-[8px] font-extrabold text-white ring-2 ring-[#0f172a] inline-flex items-center justify-center">+${crewIds.length - 4}</span>` : ''}
            </div>
            <span class="text-[10px] text-slate-300 truncate">${escapeHtml(crewIds.map(mid => getMember(mid).name).join(', ') || 'Chưa gán NS')}</span>
          </div>
          <button
            type="button"
            onclick="event.stopPropagation(); appActions.openQuickExpenseModal();"
            class="h-7 px-3 rounded-[8px] bg-[#f7b731] hover:bg-[#eab308] text-[#11151e] text-[10px] font-extrabold shrink-0 cursor-pointer shadow-xs transition"
          >Note chi</button>
        </div>
      </div>
    `;
  })() : `
    <div class="relative overflow-hidden rounded-[16px] bg-[#11151e] text-white p-4 space-y-2.5 shadow-md">
      <img
        src="https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=720&q=70"
        alt="Standby"
        onerror="this.style.display='none'"
        class="absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div class="absolute inset-0 bg-gradient-to-tr from-[#0b0f17] via-[#0f172a]/90 to-[#0d2f2b]/65"></div>
      <div class="relative z-10 flex items-center justify-between">
        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#38cab3]/20 border border-[#38cab3]/35 text-[#99f6e4] text-[9px] font-extrabold uppercase">
          <span class="w-1.5 h-1.5 rounded-full bg-[#38cab3]"></span>TRỐNG LỊCH • ${escapeHtml(formatDayMonth(todayIso))}
        </span>
        <span class="font-mono text-[9.5px] text-slate-300 font-bold">${totalCrew} NHÂN SỰ</span>
      </div>
      <div class="relative z-10">
        <div class="text-[16px] font-black tracking-tight">Hôm nay bạn chưa có show</div>
        <div class="text-[10.5px] text-slate-300 mt-0.5">Tranh thủ trả hậu kỳ, nghỉ ngơi hoặc bấm Nổ Show khi có lịch mới.</div>
      </div>
      <div class="relative z-10 pt-0.5 flex items-center gap-2">
        <button type="button" onclick="appActions.openAddModal()" class="h-7 px-3 rounded-[8px] bg-[#38cab3] text-[#0b0f17] text-[10px] font-extrabold cursor-pointer">+ Nổ Show ngay</button>
        <button type="button" onclick="appActions.setTab('shows')" class="h-7 px-3 rounded-[8px] bg-white/10 hover:bg-white/15 text-white text-[10px] font-bold cursor-pointer">Xem DS Show →</button>
      </div>
    </div>
  `;

  return `
    <main
      style="padding-top: max(12px, env(safe-area-inset-top)); font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif; -webkit-overflow-scrolling: touch;"
      class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll bg-[#f3f5f8] text-[#181a20] tabular-nums"
    >
      <div class="max-w-4xl mx-auto px-3.5 sm:px-5 pb-5 space-y-3">
        <!-- Header cá nhân Bento Studio -->
        <div class="flex items-center justify-between gap-2 pb-0.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onclick="appActions.openCrewPassModal()"
              title="Mở Thẻ VIP & Hồ sơ"
              class="relative w-9 h-9 sm:w-10 sm:h-10 rounded-[11px] overflow-hidden ring-2 ring-[#38cab3]/45 shrink-0 cursor-pointer active:scale-95 transition border-0 p-0"
              style="background:${curMem.bg || '#065f46'};color:${curMem.text || '#ffffff'};"
            >
              ${myAvatarSrc
                ? `<img src="${escapeHtml(myAvatarSrc)}" alt="${escapeHtml(curMem.name)}" class="w-full h-full object-cover block" />`
                : `<span class="w-full h-full flex items-center justify-center text-[11px] font-extrabold">${escapeHtml(getMemberInitials(curMem))}</span>`
              }
            </button>
            <div class="min-w-0 leading-tight">
              <div class="flex items-center gap-1.5">
                <span class="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#0f766e]">ACTION × SAY</span>
                <span class="inline-flex items-center gap-1 text-[8.5px] font-bold ${state.cloudSynced ? 'text-emerald-600' : 'text-slate-400'}">
                  <span class="w-1.5 h-1.5 rounded-full ${state.cloudSynced ? 'bg-emerald-500' : 'bg-slate-400'}"></span>
                  <span>${state.cloudSynced ? 'Cloud' : 'Local'}</span>
                </span>
              </div>
              <div class="text-[15.5px] sm:text-[17px] font-black tracking-tight text-[#181a20] truncate">Chào ${escapeHtml(curMem.name)}</div>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            ${state.isAdminMode ? `
              <button type="button" onclick="appActions.enterBackendPortal()" class="h-8 px-2.5 rounded-[10px] bg-[#181a20] text-[#5eead4] text-[10px] font-extrabold cursor-pointer transition">ADMIN</button>
            ` : ''}
            <button
              type="button"
              onclick="appActions.toggleHideMoneyMode()"
              title="${hideMoney ? 'Hiện số tiền' : 'Ẩn số tiền'}"
              class="w-8 h-8 rounded-[10px] bg-white border border-[#e5e9f0] hover:border-[#38cab3] text-slate-600 text-xs inline-flex items-center justify-center cursor-pointer transition"
            >
              <i class="fa-regular ${hideMoney ? 'fa-eye-slash' : 'fa-eye'}"></i>
            </button>
            <button
              type="button"
              onclick="holdBellActions.openBellDrawer()"
              title="Lịch giữ chỗ"
              class="relative w-8 h-8 rounded-[10px] bg-white border border-[#e5e9f0] hover:border-[#38cab3] text-slate-700 text-xs inline-flex items-center justify-center cursor-pointer transition"
            >
              <i class="fa-regular fa-bell"></i>
              ${activeHoldsCount > 0 ? `<span class="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[8.5px] font-bold flex items-center justify-center">${activeHoldsCount}</span>` : ''}
            </button>
          </div>
        </div>

        <!-- Bố cục Bento Responsive: 1 cột trên Mobile, 2 cột cân đối trên Desktop -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          <!-- Cột trái (Mobile nằm trên): Hero + 2 ô Bento + 4 nút nhanh -->
          <div class="space-y-3">
            ${heroHtml}

            <!-- 2 ô vuông: Vòng tải Ekip + Tài chính Tháng -->
            <div class="grid grid-cols-2 gap-2.5">
              <!-- Ô 1: Vòng tải Ekip -->
              <div
                onclick="appActions.toggleHomeFreeDrawer()"
                class="rounded-[16px] bg-white border ${state.homeFreeDrawerOpen ? 'border-[#38cab3] ring-1 ring-[#38cab3]/30' : 'border-[#e5e9f0]'} hover:border-[#38cab3] p-3 flex flex-col justify-between gap-2 cursor-pointer transition"
              >
                <div class="flex items-center justify-between gap-1">
                  <span class="text-[9.5px] font-extrabold uppercase text-slate-400 truncate">Tải Ekip ${escapeHtml(formatDayMonth(selectedIso))}</span>
                  <span class="text-[9px] font-bold text-[#0f766e] shrink-0">${state.homeFreeDrawerOpen ? 'Ẩn' : 'Xem'}</span>
                </div>
                <div class="flex items-center gap-2.5">
                  <div class="relative w-11 h-11 shrink-0">
                    <svg class="w-11 h-11 -rotate-90" viewBox="0 0 44 44">
                      <circle cx="22" cy="22" r="18" fill="none" stroke="#e2e8f0" stroke-width="4.5"/>
                      <circle cx="22" cy="22" r="18" fill="none" stroke="${pct >= 60 ? '#e11d48' : '#38cab3'}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${dashOffset}"/>
                    </svg>
                    <span class="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-extrabold text-[#181a20]">${selectedStats.onSet.length}/${totalCrew}</span>
                  </div>
                  <div class="leading-tight space-y-1 min-w-0">
                    <div class="text-[11px] font-extrabold text-[#0f766e]">${selectedStats.free.length} rảnh</div>
                    <div class="flex items-center -space-x-1">
                      ${selectedStats.free.slice(0, 4).map(m => renderMiniAvatarHtml(m, savedAvatars, 'w-4 h-4 text-[6.5px]', 'ring-1 ring-white')).join('')}
                      ${selectedStats.free.length > 4 ? `<span class="w-4 h-4 rounded-full bg-slate-100 text-slate-600 text-[6.5px] font-extrabold ring-1 ring-white inline-flex items-center justify-center">+${selectedStats.free.length - 4}</span>` : ''}
                    </div>
                  </div>
                </div>
              </div>

              <!-- Ô 2: Ví CTP & Công nợ kèm đồ thị sóng -->
              <div
                onclick="appActions.setTab('ctp')"
                class="relative overflow-hidden rounded-[16px] bg-white border border-[#e5e9f0] hover:border-[#38cab3] p-3 flex flex-col justify-between gap-2 cursor-pointer transition"
              >
                <div class="relative z-10 flex items-center justify-between">
                  <span class="text-[9.5px] font-extrabold uppercase text-slate-400">Tài chính T${curMonthNum}</span>
                  <i class="fa-solid fa-arrow-up-right-from-square text-[9px] text-slate-400"></i>
                </div>
                <div class="relative z-10 space-y-0.5">
                  <div class="font-mono text-[15px] font-black text-[#0f766e] leading-tight truncate">${moneyText(ctpTotal)}</div>
                  <div class="text-[9.5px] text-slate-500 truncate">Nợ khách: <b class="text-rose-500">${moneyText(clientDebtRemain)}</b></div>
                </div>
                <svg viewBox="0 0 120 34" preserveAspectRatio="none" class="pointer-events-none absolute inset-x-0 bottom-0 w-full h-8 opacity-30">
                  <defs>
                    <linearGradient id="asHomeSparkGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="#38cab3" stop-opacity="0.65"/>
                      <stop offset="100%" stop-color="#38cab3" stop-opacity="0"/>
                    </linearGradient>
                  </defs>
                  <path d="M0 28 C20 26, 28 18, 45 20 C62 22, 74 10, 92 12 C105 13, 112 5, 120 4 L120 34 L0 34 Z" fill="url(#asHomeSparkGrad)"/>
                  <path d="M0 28 C20 26, 28 18, 45 20 C62 22, 74 10, 92 12 C105 13, 112 5, 120 4" fill="none" stroke="#0f766e" stroke-width="1.8" stroke-linecap="round"/>
                </svg>
              </div>
            </div>

            ${state.homeFreeDrawerOpen ? `
              <div class="rounded-[14px] bg-[#f0fdfa] border border-[#99f6e4] p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[9.5px] font-extrabold uppercase text-[#0f766e]">Đang rảnh ngày ${escapeHtml(formatDayMonth(selectedIso))} (${selectedStats.free.length} người)</span>
                  <button type="button" onclick="appActions.openAddModal('${selectedIso}')" class="h-6 px-2 rounded-[5px] bg-[#38cab3] text-white text-[9.5px] font-extrabold cursor-pointer">+ Nổ show</button>
                </div>
                <div class="flex flex-wrap gap-1">
                  ${selectedStats.free.length
                    ? selectedStats.free.map(m => `<span class="px-2 py-0.5 rounded-[5px] bg-white border border-[#99f6e4] text-[10px] font-bold text-[#181a20]">${escapeHtml(m.name)}</span>`).join('')
                    : `<span class="text-[10.5px] text-slate-500">Cả ekip đều đã có lịch ngày này!</span>`
                  }
                </div>
              </div>
            ` : ''}

            <!-- 4 nút thao tác nhanh -->
            <div class="grid grid-cols-4 gap-2">
              <button type="button" onclick="appActions.openAddModal('${selectedIso}')" class="bg-white border border-[#e5e9f0] hover:border-[#38cab3] rounded-[12px] py-2.5 flex flex-col items-center gap-1 cursor-pointer active:scale-95 transition">
                <span class="w-7 h-7 rounded-[8px] bg-teal-50 text-[#0f766e] text-[11px] inline-flex items-center justify-center"><i class="fa-solid fa-bolt"></i></span>
                <span class="text-[9.5px] font-bold text-[#181a20]">Nổ Show</span>
              </button>
              <button type="button" onclick="holdBellActions.createQuickHold()" class="bg-white border border-[#e5e9f0] hover:border-[#38cab3] rounded-[12px] py-2.5 flex flex-col items-center gap-1 cursor-pointer active:scale-95 transition">
                <span class="w-7 h-7 rounded-[8px] bg-amber-50 text-amber-600 text-[11px] inline-flex items-center justify-center"><i class="fa-solid fa-clock"></i></span>
                <span class="text-[9.5px] font-bold text-[#181a20]">Giữ lịch</span>
              </button>
              <button type="button" onclick="appActions.openZaloTomorrowModal()" class="bg-white border border-[#e5e9f0] hover:border-[#38cab3] rounded-[12px] py-2.5 flex flex-col items-center gap-1 cursor-pointer active:scale-95 transition">
                <span class="w-7 h-7 rounded-[8px] bg-sky-50 text-sky-600 text-[11px] inline-flex items-center justify-center"><i class="fa-solid fa-clipboard-check"></i></span>
                <span class="text-[9.5px] font-bold text-[#181a20]">Điểm danh</span>
              </button>
              <button type="button" onclick="appActions.setTab('free_finder')" class="bg-white border border-[#e5e9f0] hover:border-[#38cab3] rounded-[12px] py-2.5 flex flex-col items-center gap-1 cursor-pointer active:scale-95 transition">
                <span class="w-7 h-7 rounded-[8px] bg-emerald-50 text-emerald-600 text-[11px] inline-flex items-center justify-center"><i class="fa-solid fa-magnifying-glass"></i></span>
                <span class="text-[9.5px] font-bold text-[#181a20]">Tìm người</span>
              </button>
            </div>
          </div>

          <!-- Cột phải (Mobile nằm dưới): Biểu đồ mật độ 6 ngày + Thẻ show có thumbnail địa điểm -->
          <div class="rounded-[16px] bg-white border border-[#e5e9f0] p-3.5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Mật độ show cả team</span>
              <span class="text-[10.5px] font-bold text-[#0f766e]">${escapeHtml(formatDayMonth(selectedIso))}: ${selectedStats.dayShows.length} show</span>
            </div>

            <!-- Cột biểu đồ đứng sát đáy -->
            <div class="grid grid-cols-6 gap-1.5 pt-1">
              ${stripDates.map(iso => {
                const st = computeDayTeamStats(iso, officialShows, members);
                const dayNum = Number(iso.split('-')[2]);
                const barH = Math.max(12, Math.round((st.onSet.length / totalCrew) * 46));
                const active = iso === selectedIso;
                const isToday = iso === todayIso;
                return `
                  <button type="button" onclick="appActions.setHomeSelectedDate('${iso}')" class="flex flex-col items-center gap-1 cursor-pointer group bg-transparent border-0 p-0">
                    <div class="w-full h-[48px] flex items-end justify-center">
                      <div style="height:${barH}px" class="w-full rounded-[6px] transition-all flex items-center justify-center ${
                        active
                          ? 'bg-[#11151e] text-white shadow-xs'
                          : st.dayShows.length >= 2
                            ? 'bg-[#ccfbf1] group-hover:bg-[#99f6e4] text-[#0f766e]'
                            : st.dayShows.length === 1
                              ? 'bg-[#e2e8f0] group-hover:bg-[#cbd5e1] text-[#181a20]'
                              : 'bg-slate-100 group-hover:bg-slate-200 text-slate-400'
                      }">
                        <span class="font-mono text-[9.5px] font-extrabold leading-none">${st.dayShows.length}</span>
                      </div>
                    </div>
                    <span class="text-[9.5px] font-bold ${active ? 'text-[#11151e]' : isToday ? 'text-[#0f766e]' : 'text-slate-400'}">${dayNum}${isToday ? '•' : ''}</span>
                  </button>
                `;
              }).join('')}
            </div>

            <!-- Danh sách Show của ngày đang chọn -->
            <div class="pt-2.5 border-t border-[#f1f5f9] space-y-2">
              ${selectedStats.dayShows.length ? selectedStats.dayShows.map(sh => {
                const partner = getVisiblePartnerText(sh);
                const crewIds = Array.isArray(sh.memberIds) ? sh.memberIds : [];
                const thumbImg = resolveShowCoverImage(sh.location, partner);
                const accent = sh.color || '#38cab3';
                return `
                  <div
                    onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                    class="flex items-center gap-2.5 p-2 rounded-[11px] bg-[#f8fafc] hover:bg-[#f1f5f9] border border-transparent hover:border-[#dce2ea] cursor-pointer transition"
                  >
                    <div style="background:${escapeHtml(accent)}" class="relative w-12 h-12 rounded-[9px] overflow-hidden shrink-0 shadow-2xs">
                      <img src="${escapeHtml(thumbImg)}" alt="${escapeHtml(sh.location)}" loading="lazy" onerror="this.style.display='none'" class="w-full h-full object-cover" />
                    </div>
                    <div class="flex-1 min-w-0 space-y-1">
                      <div class="flex items-center justify-between gap-1.5">
                        <div class="text-[11.5px] font-extrabold text-[#181a20] truncate">
                          ${escapeHtml(sh.location)}${partner ? ` <span class="font-medium text-slate-400">· ${escapeHtml(partner)}</span>` : ''}
                        </div>
                        <span class="font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded-[4px] bg-white border border-[#e2e8f0] text-slate-600 shrink-0">${crewIds.length} NS</span>
                      </div>
                      <div class="flex items-center gap-1.5 min-w-0">
                        <div class="flex items-center -space-x-1 shrink-0">
                          ${crewIds.slice(0, 3).map(mid => renderMiniAvatarHtml(getMember(mid), savedAvatars, 'w-4 h-4 text-[6.5px]', 'ring-1 ring-white')).join('')}
                        </div>
                        <span class="text-[9.5px] text-slate-500 truncate">${escapeHtml(crewIds.map(mid => getMember(mid).name).join(', ') || 'Chưa phân công')}</span>
                      </div>
                    </div>
                  </div>
                `;
              }).join('') : `
                <div class="py-5 text-center space-y-1.5">
                  <div class="text-[11px] font-semibold text-slate-400">Ngày ${escapeHtml(formatDayMonth(selectedIso))} cả team chưa có show</div>
                  <button type="button" onclick="appActions.openAddModal('${selectedIso}')" class="h-6 px-2.5 rounded-[6px] bg-[#f0fdfa] border border-[#99f6e4] text-[#0f766e] text-[10px] font-bold cursor-pointer">+ Tạo show ngày này</button>
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    </main>
  `;
}
