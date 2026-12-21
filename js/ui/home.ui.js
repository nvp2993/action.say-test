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
 * Render avatar mini vuông bo góc sắc gọn (5px) đồng bộ style toàn app
 */
function renderMiniAvatarHtml(mem, savedAvatars, sizeCls = 'w-6 h-6 text-[8.5px]', ringCls = 'ring-1 ring-white') {
  const prof = state.memberProfiles?.[mem.id] || {};
  const av = prof.avatarUrl || prof.avatar || savedAvatars[mem.id] || '';
  if (av) {
    return `<img src="${escapeHtml(av)}" alt="${escapeHtml(mem.name)}" loading="lazy" class="${sizeCls} rounded-[5px] object-cover ${ringCls} shrink-0" />`;
  }
  return `<span style="background:${mem.bg || '#334155'};color:${mem.text || '#ffffff'};" class="${sizeCls} rounded-[5px] font-bold ${ringCls} inline-flex items-center justify-center shrink-0">${escapeHtml(getMemberInitials(mem))}</span>`;
}

/**
 * Rút gọn danh sách tên nhân sự thông minh (không bị cắt cụt khi show 10+ người)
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
 * Tranh minh họa Flat Editorial mẫu #13 (Cameraman + Flycam + Clapperboard) kèm chuyển động mượt
 */
function renderHeroIllustrationHtml() {
  return `
    <svg
      viewBox="0 0 190 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      class="pointer-events-none select-none w-[112px] sm:w-[124px] h-auto shrink-0 -mr-1 -mb-1"
    >
      <!-- Mảng sáng nền dịu -->
      <circle cx="106" cy="76" r="54" fill="#38cab3" opacity="0.12"/>
      <circle cx="142" cy="48" r="24" fill="#f7b731" opacity="0.16"/>

      <!-- Flycam bay lơ lửng nhẹ -->
      <g class="as-hero-drone">
        <g transform="translate(26 24) rotate(8)">
          <line x1="6" y1="10" x2="46" y2="10" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
          <ellipse cx="6" cy="7" rx="8" ry="2" fill="#5eead4"/>
          <ellipse cx="46" cy="7" rx="8" ry="2" fill="#5eead4"/>
          <rect x="16" y="7" width="20" height="9" rx="4.5" fill="#f8fafc"/>
          <circle cx="26" cy="18" r="3.5" fill="#f7b731"/>
        </g>
      </g>

      <!-- Nhân vật Cameraman -->
      <path d="M54 128 C54 96, 66 84, 88 84 C108 84, 118 96, 120 128 Z" fill="#38cab3"/>
      <path d="M70 102 C78 98, 92 98, 100 102" stroke="#0f172a" stroke-width="2" stroke-linecap="round" opacity="0.25"/>
      <rect x="81" y="72" width="12" height="14" rx="5" fill="#fdba94"/>
      <circle cx="87" cy="58" r="14.5" fill="#fed7aa"/>
      <path d="M72 55 C72 43, 80 38, 89 38 C98 38, 103 44, 103 53 L72 55 Z" fill="#f7b731"/>
      <path d="M72 54 L61 55 C60 52, 64 49, 72 50 Z" fill="#eab308"/>
      <circle cx="85" cy="58" r="1.4" fill="#181a20"/>
      <circle cx="94" cy="58" r="1.4" fill="#181a20"/>
      <path d="M86 64 Q90 67 94 64" stroke="#181a20" stroke-width="1.4" stroke-linecap="round"/>

      <!-- Máy quay Cinema trên vai -->
      <g class="as-hero-cam">
        <g transform="translate(94 44) rotate(-5)">
          <path d="M12 10 V3 H38 V10" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/>
          <rect x="4" y="10" width="46" height="29" rx="5" fill="#f8fafc"/>
          <rect x="11" y="17" width="18" height="12" rx="2" fill="#0f172a"/>
          <circle cx="38" cy="20" r="3" fill="#f43f5e" class="as-hero-rec"/>
          <circle cx="38" cy="29" r="2.2" fill="#38cab3"/>
          <path d="M50 15 L63 10 V38 L50 33 Z" fill="#cbd5e1"/>
          <rect x="61" y="12" width="4" height="24" rx="1.5" fill="#f7b731"/>
        </g>
      </g>

      <!-- Bảng Clapperboard gõ nhẹ khi hover -->
      <g transform="translate(114 94)">
        <rect x="0" y="10" width="42" height="24" rx="3" fill="#1e293b" stroke="#5eead4" stroke-width="1.4"/>
        <path d="M17 18 L26 22.5 L17 27 Z" fill="#f7b731"/>
        <g class="as-hero-clapper-top">
          <rect x="0" y="3" width="42" height="7" rx="1.5" fill="#f7b731"/>
          <path d="M8 3 L13 10 M19 3 L24 10 M30 3 L35 10" stroke="#111827" stroke-width="2.8"/>
        </g>
      </g>

      <!-- Đường chân đế & ánh sao -->
      <line x1="20" y1="128" x2="170" y2="128" stroke="#5eead4" stroke-width="1.8" stroke-linecap="round" opacity="0.45"/>
      <path class="as-hero-star" d="M158 26 L160 30 L164 32 L160 34 L158 38 L156 34 L152 32 L156 30 Z" fill="#f7b731"/>
      <circle cx="38" cy="86" r="2.8" fill="#f43f5e" opacity="0.85"/>
    </svg>
  `;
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

  const officialShows = (getActiveNonCancelledShows() || []).filter(sh => sh && !sh.isHold);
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

  // Danh sách show sắp tới của cá nhân (lấp cân cột trái trên Desktop)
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
        style="background: linear-gradient(135deg, #111827 0%, #162235 60%, #0f2b2a 100%); box-shadow: 0 12px 24px -14px rgba(15,23,42,0.5);"
        class="as-hero-card relative overflow-hidden rounded-[8px] border border-slate-800 text-white p-4 cursor-pointer group transition hover:border-slate-700 space-y-2.5"
      >
        <!-- Tầng 1 (Full chiều ngang): Trạng thái bên trái · Tổng show bên phải -->
        <div class="relative z-10 flex items-center justify-between gap-2 text-[10.5px]">
          <span class="inline-flex items-center gap-1.5 font-semibold text-slate-200">
            <span class="w-1.5 h-1.5 rounded-full ${isTodayLive ? 'bg-rose-400' : 'bg-[#38cab3]'}"></span>
            <span>${escapeHtml(statusLabel)}</span>
          </span>
          <span class="px-2 py-0.5 rounded-[4px] bg-white/[0.07] border border-white/10 font-semibold text-[#5eead4] shrink-0">${todayStats.dayShows.length} show team</span>
        </div>

        <!-- Tầng 2 (Cân đối 2 bên): Tên Show + Meta 1 dòng bên trái · Hình minh họa bên phải -->
        <div class="relative z-10 flex items-center justify-between gap-3 py-0.5">
          <div class="flex-1 min-w-0 space-y-1.5">
            <div class="text-[18px] sm:text-[19px] font-bold tracking-tight leading-snug text-white truncate">
              ${escapeHtml(heroShow.location)}${partner ? ` <span class="font-normal text-slate-400">· ${escapeHtml(partner)}</span>` : ''}
            </div>
            <div class="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-400">
              <span>Chủ: <span class="font-semibold text-slate-100">${escapeHtml(getMember(heroShow.ownerId).name)}</span></span>
              <span class="text-slate-600">•</span>
              <span>Vai trò: <span class="font-semibold text-[#5eead4]">${escapeHtml(myRolesText)}</span></span>
            </div>
          </div>

          ${renderHeroIllustrationHtml()}
        </div>

        <!-- Tầng 3 (Full chiều ngang): Avatar tách rõ + tóm tắt ekip thông minh · Chi tiết góc phải -->
        <div class="relative z-10 flex items-center justify-between gap-2 pt-2.5 border-t border-white/10">
          <div class="flex items-center gap-2 min-w-0">
            <div class="flex items-center gap-1 shrink-0">
              ${crewIds.slice(0, 3).map(mid => renderMiniAvatarHtml(getMember(mid), savedAvatars, 'w-6 h-6 text-[8.5px]', 'border border-white/25')).join('')}
              ${crewIds.length > 3 ? `<span class="h-6 px-1.5 rounded-[5px] bg-white/10 border border-white/15 text-[9.5px] font-bold text-[#5eead4] inline-flex items-center justify-center">+${crewIds.length - 3}</span>` : ''}
            </div>
            <span class="text-[11px] text-slate-300 truncate">${escapeHtml(crewSummary)}</span>
          </div>
          <span class="text-[10.5px] font-semibold text-[#5eead4] group-hover:translate-x-0.5 transition shrink-0">Chi tiết →</span>
        </div>
      </div>
    `;
  })() : `
    <div
      style="background: linear-gradient(135deg, #111827 0%, #162235 60%, #0f2b2a 100%); box-shadow: 0 12px 24px -14px rgba(15,23,42,0.5);"
      class="as-hero-card relative overflow-hidden rounded-[8px] border border-slate-800 text-white p-4 group space-y-2.5"
    >
      <div class="relative z-10 flex items-center justify-between gap-2 text-[10.5px]">
        <span class="inline-flex items-center gap-1.5 font-semibold text-slate-200">
          <span class="w-1.5 h-1.5 rounded-full bg-[#38cab3]"></span>
          <span>Trống lịch · ${escapeHtml(formatDayMonth(todayIso))}</span>
        </span>
        <span class="px-2 py-0.5 rounded-[4px] bg-white/[0.07] border border-white/10 font-semibold text-[#5eead4] shrink-0">${todayStats.dayShows.length} show team</span>
      </div>

      <div class="relative z-10 flex items-center justify-between gap-3 py-0.5">
        <div class="flex-1 min-w-0 space-y-1">
          <div class="text-[17px] font-bold tracking-tight text-white">Hôm nay bạn chưa có show</div>
          <div class="text-[11.5px] text-slate-300">Tranh thủ trả hậu kỳ, nghỉ ngơi hoặc lên lịch mới.</div>
        </div>
        ${renderHeroIllustrationHtml()}
      </div>

      <div class="relative z-10 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
        <button type="button" onclick="appActions.openAddModal('${todayIso}')" class="h-7 px-3 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-[#0b0f17] text-[11px] font-bold cursor-pointer transition">+ Nổ Show</button>
        <button type="button" onclick="appActions.setTab('shows')" class="text-[11px] font-semibold text-[#5eead4] hover:underline cursor-pointer bg-transparent border-0 p-0">Xem DS Show →</button>
      </div>
    </div>
  `;

  return `
    <style>
      @keyframes asHeroDroneFloat {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-4.5px); }
      }
      @keyframes asHeroStarTwinkle {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.45; transform: scale(0.84); }
      }
      @keyframes asHeroRecPulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.35; }
      }
      .as-hero-drone {
        animation: asHeroDroneFloat 3.4s ease-in-out infinite;
      }
      .as-hero-star {
        transform-box: fill-box;
        transform-origin: center;
        animation: asHeroStarTwinkle 2.8s ease-in-out infinite;
      }
      .as-hero-rec {
        animation: asHeroRecPulse 2.2s ease-in-out infinite;
      }
      .as-hero-clapper-top {
        transform-box: fill-box;
        transform-origin: 0% 100%;
        transform: rotate(-14deg);
        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .as-hero-card:hover .as-hero-clapper-top {
        transform: rotate(-2deg);
      }
      @media (prefers-reduced-motion: reduce) {
        .as-hero-drone,
        .as-hero-star,
        .as-hero-rec {
          animation: none !important;
        }
      }
    </style>
    <main
      style="padding-top: max(12px, env(safe-area-inset-top)); font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif; -webkit-overflow-scrolling: touch;"
      class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll bg-[#f4f6f9] text-[#181a20] tabular-nums"
    >
      <div class="max-w-6xl mx-auto px-3 sm:px-5 pb-5 space-y-3">
        <!-- Header cá nhân gọn sắc (không đặt nút Nổ Show ở Header) -->
        <div class="flex items-center justify-between gap-2 pb-2 border-b border-[#e5e9f0]">
          <div class="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onclick="appActions.openCrewPassModal()"
              title="Mở Thẻ VIP & Hồ sơ"
              class="relative w-9 h-9 rounded-[6px] overflow-hidden border border-[#dce2ea] shrink-0 cursor-pointer active:scale-95 transition p-0"
              style="background:${curMem.bg || '#065f46'};color:${curMem.text || '#ffffff'};"
            >
              ${myAvatarSrc
                ? `<img src="${escapeHtml(myAvatarSrc)}" alt="${escapeHtml(curMem.name)}" class="w-full h-full object-cover block" />`
                : `<span class="w-full h-full flex items-center justify-center text-[11px] font-bold">${escapeHtml(getMemberInitials(curMem))}</span>`
              }
            </button>
            <div class="min-w-0 leading-tight">
              <div class="flex items-center gap-1.5">
                <span class="text-[10px] font-bold uppercase tracking-wider text-[#0f766e]">ACTION × SAY</span>
                <span class="inline-flex items-center gap-1 text-[10px] font-medium ${state.cloudSynced ? 'text-emerald-600' : 'text-slate-400'}">
                  <span class="w-1.5 h-1.5 rounded-full ${state.cloudSynced ? 'bg-emerald-500' : 'bg-slate-400'}"></span>
                  <span>${state.cloudSynced ? 'Cloud' : 'Local'}</span>
                </span>
              </div>
              <div class="text-[15px] sm:text-[16px] font-bold tracking-tight text-[#181a20] truncate">Chào ${escapeHtml(curMem.name)}</div>
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            ${state.isAdminMode ? `
              <button type="button" onclick="appActions.enterBackendPortal()" class="h-8 px-2.5 rounded-[5px] bg-[#181a20] hover:bg-slate-800 text-[#5eead4] text-[10.5px] font-bold cursor-pointer transition">ADMIN</button>
            ` : ''}
            <button
              type="button"
              onclick="appActions.toggleHideMoneyMode()"
              title="${hideMoney ? 'Hiện số tiền' : 'Ẩn số tiền'}"
              class="w-8 h-8 rounded-[5px] bg-white border border-[#dce2ea] hover:border-[#38cab3] text-slate-600 text-xs inline-flex items-center justify-center cursor-pointer transition"
            >
              <i class="fa-regular ${hideMoney ? 'fa-eye-slash' : 'fa-eye'}"></i>
            </button>
            <button
              type="button"
              onclick="holdBellActions.openBellDrawer()"
              title="Lịch giữ chỗ"
              class="relative w-8 h-8 rounded-[5px] bg-white border border-[#dce2ea] hover:border-[#38cab3] text-slate-700 text-xs inline-flex items-center justify-center cursor-pointer transition"
            >
              <i class="fa-regular fa-bell"></i>
              ${activeHolds.length > 0 ? `<span class="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">${activeHolds.length}</span>` : ''}
            </button>
          </div>
        </div>

        <!-- Lưới 12 cột cân đối trên Desktop (5 trái – 7 phải), xếp dọc trên Mobile -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <!-- Cột trái (5/12): Hero + 2 ô chỉ số + 4 nút thao tác + Lịch sắp tới -->
          <div class="lg:col-span-5 space-y-3">
            ${heroHtml}

            <!-- 2 ô chỉ số: Tải Ekip & Tài chính -->
            <div class="grid grid-cols-2 gap-2.5">
              <div
                onclick="appActions.toggleHomeFreeDrawer()"
                class="rounded-[6px] bg-white border ${state.homeFreeDrawerOpen ? 'border-[#38cab3] ring-1 ring-[#38cab3]/25' : 'border-[#dce2ea]'} hover:border-[#38cab3] p-3 flex flex-col justify-between gap-2 cursor-pointer transition"
              >
                <div class="flex items-center justify-between gap-1">
                  <span class="text-[10.5px] font-semibold text-slate-500 truncate">Tải ekip ${escapeHtml(formatDayMonth(selectedIso))}</span>
                  <span class="text-[10.5px] font-semibold text-[#0f766e] shrink-0">${state.homeFreeDrawerOpen ? 'Ẩn' : 'Xem'}</span>
                </div>
                <div class="flex items-center gap-2.5">
                  <div class="relative w-11 h-11 shrink-0">
                    <svg class="w-11 h-11 -rotate-90" viewBox="0 0 44 44">
                      <circle cx="22" cy="22" r="18" fill="none" stroke="#e2e8f0" stroke-width="4.5"/>
                      <circle cx="22" cy="22" r="18" fill="none" stroke="${pct >= 65 ? '#e11d48' : '#38cab3'}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${dashOffset}"/>
                    </svg>
                    <span class="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-[#181a20]">${selectedStats.onSet.length}/${totalCrew}</span>
                  </div>
                  <div class="leading-tight space-y-1 min-w-0">
                    <div class="text-[12px] font-bold text-[#0f766e]">${selectedStats.free.length} rảnh</div>
                    <div class="flex items-center -space-x-1">
                      ${selectedStats.free.slice(0, 4).map(m => renderMiniAvatarHtml(m, savedAvatars, 'w-4 h-4 text-[6.5px]', 'ring-1 ring-white')).join('')}
                      ${selectedStats.free.length > 4 ? `<span class="w-4 h-4 rounded-[4px] bg-slate-100 text-slate-600 text-[7px] font-bold ring-1 ring-white inline-flex items-center justify-center">+${selectedStats.free.length - 4}</span>` : ''}
                    </div>
                  </div>
                </div>
              </div>

              <div
                onclick="appActions.setTab('ctp')"
                class="relative overflow-hidden rounded-[6px] bg-white border border-[#dce2ea] hover:border-[#38cab3] p-3 flex flex-col justify-between gap-2 cursor-pointer transition"
              >
                <div class="relative z-10 flex items-center justify-between">
                  <span class="text-[10.5px] font-semibold text-slate-500">Tài chính T${curMonthNum}</span>
                  <i class="fa-solid fa-arrow-up-right-from-square text-[10px] text-slate-400"></i>
                </div>
                <div class="relative z-10 space-y-0.5">
                  <div class="text-[16px] font-bold text-[#0f766e] leading-tight truncate">${moneyText(ctpTotal)}</div>
                  <div class="text-[10.5px] text-slate-500 truncate">Nợ khách: <span class="font-semibold text-rose-600">${moneyText(clientDebtRemain)}</span></div>
                </div>
                <svg viewBox="0 0 120 32" preserveAspectRatio="none" class="pointer-events-none absolute inset-x-0 bottom-0 w-full h-7 opacity-25">
                  <defs>
                    <linearGradient id="asHomeSparkGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="#38cab3" stop-opacity="0.65"/>
                      <stop offset="100%" stop-color="#38cab3" stop-opacity="0"/>
                    </linearGradient>
                  </defs>
                  <path d="M0 26 C20 24, 28 17, 45 19 C62 21, 74 10, 92 12 C105 13, 112 5, 120 4 L120 32 L0 32 Z" fill="url(#asHomeSparkGrad)"/>
                  <path d="M0 26 C20 24, 28 17, 45 19 C62 21, 74 10, 92 12 C105 13, 112 5, 120 4" fill="none" stroke="#0f766e" stroke-width="1.6" stroke-linecap="round"/>
                </svg>
              </div>
            </div>

            ${state.homeFreeDrawerOpen ? `
              <div class="rounded-[6px] bg-[#f0fdfa] border border-[#99f6e4] p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-semibold text-[#0f766e]">Đang rảnh ngày ${escapeHtml(formatDayMonth(selectedIso))} (${selectedStats.free.length} người)</span>
                  <button type="button" onclick="appActions.openAddModal('${selectedIso}')" class="h-6 px-2.5 rounded-[4px] bg-[#38cab3] text-white text-[10.5px] font-bold cursor-pointer">+ Nổ show</button>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  ${selectedStats.free.length
                    ? selectedStats.free.map(m => `<span class="px-2 py-0.5 rounded-[4px] bg-white border border-[#99f6e4] text-[11px] font-medium text-[#181a20]">${escapeHtml(m.name)}</span>`).join('')
                    : `<span class="text-[11px] text-slate-500">Cả ekip đều đã có lịch ngày này.</span>`
                  }
                </div>
              </div>
            ` : ''}

            <!-- 4 nút thao tác nhanh sắc gọn đồng bộ tông xám trung tính toàn app -->
            <div class="grid grid-cols-4 gap-2">
              <button type="button" onclick="appActions.openAddModal('${selectedIso}')" class="bg-white border border-[#dce2ea] hover:border-[#181a20] rounded-[6px] py-2.5 flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition">
                <span class="w-7 h-7 rounded-[5px] bg-[#f1f4f9] border border-[#dce2ea] text-[#181a20] text-[11.5px] inline-flex items-center justify-center"><i class="fa-solid fa-bolt"></i></span>
                <span class="text-[10.5px] font-semibold text-[#181a20]">Nổ Show</span>
              </button>
              <button type="button" onclick="holdBellActions.createQuickHold()" class="bg-white border border-[#dce2ea] hover:border-[#181a20] rounded-[6px] py-2.5 flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition">
                <span class="w-7 h-7 rounded-[5px] bg-[#f1f4f9] border border-[#dce2ea] text-[#181a20] text-[11.5px] inline-flex items-center justify-center"><i class="fa-solid fa-clock"></i></span>
                <span class="text-[10.5px] font-semibold text-[#181a20]">Giữ lịch</span>
              </button>
              <button type="button" onclick="appActions.openZaloTomorrowModal()" class="bg-white border border-[#dce2ea] hover:border-[#181a20] rounded-[6px] py-2.5 flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition">
                <span class="w-7 h-7 rounded-[5px] bg-[#f1f4f9] border border-[#dce2ea] text-[#181a20] text-[11.5px] inline-flex items-center justify-center"><i class="fa-solid fa-clipboard-check"></i></span>
                <span class="text-[10.5px] font-semibold text-[#181a20]">Điểm danh</span>
              </button>
              <button type="button" onclick="appActions.setTab('free_finder')" class="bg-white border border-[#dce2ea] hover:border-[#181a20] rounded-[6px] py-2.5 flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition">
                <span class="w-7 h-7 rounded-[5px] bg-[#f1f4f9] border border-[#dce2ea] text-[#181a20] text-[11.5px] inline-flex items-center justify-center"><i class="fa-solid fa-magnifying-glass"></i></span>
                <span class="text-[10.5px] font-semibold text-[#181a20]">Tìm người</span>
              </button>
            </div>

            <!-- Khối Lịch sắp tới của bạn (lấp cân cột trái trên Desktop) -->
            ${(myNextList.length > 0 || activeHolds.length > 0) ? `
              <div class="rounded-[6px] bg-white border border-[#dce2ea] p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-semibold text-slate-600">Lịch sắp tới của bạn</span>
                  <button type="button" onclick="appActions.setTab('shows')" class="text-[10.5px] font-semibold text-[#0f766e] hover:underline cursor-pointer bg-transparent border-0 p-0">Xem tất cả →</button>
                </div>
                <div class="divide-y divide-[#f1f5f9]">
                  ${myNextList.map(sh => {
                    const partner = getVisiblePartnerText(sh);
                    return `
                      <div onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')" class="py-1.5 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 rounded-[4px] px-1 -mx-1 transition">
                        <div class="flex items-center gap-2 min-w-0">
                          <span style="background:${escapeHtml(sh.color || '#38cab3')}" class="w-1 h-6 rounded-[2px] shrink-0"></span>
                          <div class="min-w-0">
                            <div class="text-[12px] font-semibold text-[#181a20] truncate">${escapeHtml(sh.location)}${partner ? ` <span class="font-normal text-slate-400">· ${escapeHtml(partner)}</span>` : ''}</div>
                            <div class="text-[10px] text-slate-500">Chủ: ${escapeHtml(getMember(sh.ownerId).name)}</div>
                          </div>
                        </div>
                        <span class="px-1.5 py-0.5 rounded-[4px] bg-[#f1f5f9] text-[#181a20] text-[10px] font-semibold shrink-0">${escapeHtml(formatDayMonth(sh.startDate))}</span>
                      </div>
                    `;
                  }).join('')}
                  ${activeHolds.slice(0, 2).map(h => `
                    <div onclick="holdBellActions.openBellDrawer()" class="py-1.5 last:pb-0 flex items-center justify-between gap-2 cursor-pointer hover:bg-amber-50/50 rounded-[4px] px-1 -mx-1 transition">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-1 h-6 rounded-[2px] bg-amber-400 shrink-0"></span>
                        <div class="min-w-0">
                          <div class="text-[11.5px] font-semibold text-amber-800 truncate">Giữ lịch: ${escapeHtml(String(h.location || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim() || h.location)}</div>
                          <div class="text-[10px] text-slate-500">Chủ: ${escapeHtml(getMember(h.ownerId).name)}</div>
                        </div>
                      </div>
                      <span class="px-1.5 py-0.5 rounded-[4px] bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold shrink-0">${escapeHtml(formatDayMonth(h.startDate))}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <!-- Cột phải (7/12): Biểu đồ mật độ 6 ngày + Danh sách show 2 cột trên Desktop (không lặp ảnh) -->
          <div class="lg:col-span-7 rounded-[6px] bg-white border border-[#dce2ea] p-3.5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11.5px] font-semibold text-slate-600">Mật độ show cả team</span>
              <div class="flex items-center gap-2">
                ${selectedIso !== todayIso ? `
                  <button type="button" onclick="appActions.setHomeSelectedDate('${todayIso}')" class="h-5 px-2 rounded-[4px] bg-[#f1f5f9] hover:bg-slate-200 text-[#181a20] text-[10px] font-semibold cursor-pointer transition">Hôm nay</button>
                ` : ''}
                <span class="text-[11px] font-semibold text-[#0f766e]">${escapeHtml(formatDayMonth(selectedIso))}: ${selectedStats.dayShows.length} show</span>
              </div>
            </div>

            <!-- Biểu đồ cột 6 ngày đứng sát đáy -->
            <div class="grid grid-cols-6 gap-1.5 pt-1">
              ${stripDates.map(iso => {
                const st = computeDayTeamStats(iso, officialShows, members);
                const dayNum = Number(String(iso).split('-')[2] || 0);
                const dowLbl = getDowShort(iso);
                const barH = Math.max(16, Math.round((st.onSet.length / totalCrew) * 44));
                const active = selectedIso === iso;
                const isToday = iso === todayIso;
                return `
                  <button type="button" onclick="appActions.setHomeSelectedDate('${iso}')" class="flex flex-col items-center gap-1 cursor-pointer group bg-transparent border-0 p-0">
                    <div class="w-full h-[46px] flex items-end justify-center">
                      <div style="height:${barH}px" class="w-full rounded-[4px] transition-all flex items-center justify-center ${
                        active
                          ? 'bg-[#181a20] text-white'
                          : st.dayShows.length >= 2
                            ? 'bg-[#ccfbf1] group-hover:bg-[#99f6e4] text-[#0f766e]'
                            : st.dayShows.length === 1
                              ? 'bg-[#e2e8f0] group-hover:bg-[#cbd5e1] text-[#334155]'
                              : 'bg-[#f1f5f9] group-hover:bg-[#e2e8f0] text-slate-400'
                      }">
                        <span class="text-[10px] font-bold leading-none">${st.dayShows.length}</span>
                      </div>
                    </div>
                    <span class="text-[10px] leading-none ${active ? 'font-bold text-[#181a20]' : isToday ? 'font-semibold text-[#0f766e]' : 'font-medium text-slate-400'}">
                      ${dayNum}${isToday ? '•' : ''} <span class="hidden sm:inline text-[9px] opacity-75">${dowLbl}</span>
                    </span>
                  </button>
                `;
              }).join('')}
            </div>

            <!-- Danh sách show ngày đang chọn: 1 cột trên Mobile, 2 cột gọn trên Desktop -->
            <div class="pt-2.5 border-t border-[#eaedf1]">
              ${selectedStats.dayShows.length ? `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                  ${selectedStats.dayShows.map(sh => {
                    const partner = getVisiblePartnerText(sh);
                    const crewIds = Array.isArray(sh.memberIds) ? sh.memberIds : [];
                    const isMine = crewIds.includes(uid) || sh.ownerId === uid;
                    const barColor = sh.color || '#38cab3';
                    return `
                      <div
                        onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                        class="flex items-stretch gap-2.5 p-2.5 rounded-[5px] ${isMine ? 'bg-[#f0fdfa]/60 border-[#99f6e4]' : 'bg-[#f8f9fa] border-[#eaedf1]'} hover:bg-white hover:border-[#38cab3] border cursor-pointer transition min-w-0"
                      >
                        <!-- Vạch màu địa điểm thật (thay cho ảnh lặp) -->
                        <span style="background:${escapeHtml(barColor)};" class="w-1.5 rounded-[2px] shrink-0"></span>
                        <div class="flex-1 min-w-0 space-y-1.5">
                          <div class="flex items-center justify-between gap-1.5">
                            <div class="text-[12.5px] font-semibold text-[#181a20] truncate">
                              ${escapeHtml(sh.location)}${partner ? ` <span class="font-normal text-slate-400">· ${escapeHtml(partner)}</span>` : ''}
                            </div>
                            <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-[4px] bg-white border border-[#dce2ea] text-slate-600 shrink-0">${crewIds.length} NS</span>
                          </div>
                          <div class="flex items-center justify-between gap-1.5 min-w-0">
                            <div class="flex items-center gap-1.5 min-w-0">
                              <div class="flex items-center -space-x-1 shrink-0">
                                ${crewIds.slice(0, 3).map(mid => renderMiniAvatarHtml(getMember(mid), savedAvatars, 'w-4 h-4 text-[6.5px]', 'ring-1 ring-white')).join('')}
                              </div>
                              <span class="text-[10.5px] text-slate-500 truncate">${escapeHtml(crewIds.map(mid => getMember(mid).name).join(', ') || 'Chưa gán')}</span>
                            </div>
                            <span class="text-[10px] text-slate-400 shrink-0">Chủ: <b class="font-medium text-slate-600">${escapeHtml(getMember(sh.ownerId).name)}</b></span>
                          </div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : `
                <div class="text-center py-6 text-[11.5px] text-slate-400 bg-[#f8f9fa] rounded-[5px] border border-dashed border-[#dce2ea]">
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
