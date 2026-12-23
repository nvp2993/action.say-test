import { state } from '../state/store.js';
import { OWNER_STATUS_OPTIONS, CREW_CTP_STATUS_OPTIONS } from '../config/constants.js';
import { escapeHtml, getShowDays, getMember, formatCompactMoneyPlain } from '../utils/helpers.js';
import { getVisiblePartnerText } from '../services/show.service.js';
import { calculateOwnerShowMetrics, calculateCrewShowMetrics, getDefaultRateForTask, getCrewExtrasForOwnerShow } from '../services/finance.service.js';

const DEBT_SVG = {
  send: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`,
  save: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
  empty: `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/></svg>`,
  bolt: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
  edit: `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
  chevUp: `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>`,
  chevDown: `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`
};

/**
 * Chỉ tính tiền với show chính thức hoặc lịch giữ được bật tính phí
 */
function shouldCountShowMoney(sh) {
  return !sh?.isHold || Boolean(sh?.countHoldForBilling);
}

/**
 * Xóa tiền tố giữ lịch ở tên địa điểm show
 */
function cleanHoldTitle(loc) {
  return String(loc || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim();
}

/**
 * Tách ngày / tháng / năm an toàn từ ISO string, D/M string hoặc Date
 */
function parseDateParts(rawDate) {
  if (!rawDate) return null;
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return { day: rawDate.getDate(), month: rawDate.getMonth() + 1, year: rawDate.getFullYear() };
  }
  const str = String(rawDate).trim();
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) return { year: Number(isoMatch[1]), month: Number(isoMatch[2]), day: Number(isoMatch[3]) };
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?/);
  if (dmyMatch) return { day: Number(dmyMatch[1]), month: Number(dmyMatch[2]), year: dmyMatch[3] ? Number(dmyMatch[3]) : Number(state.selectedYear || new Date().getFullYear()) };
  const dt = new Date(str);
  if (!Number.isNaN(dt.getTime())) return { day: dt.getDate(), month: dt.getMonth() + 1, year: dt.getFullYear() };
  return null;
}

/**
 * Định dạng khoảng ngày gọn (VD: 2/12, 3-5/12, 30/11-2/12)
 */
function formatShowDateRange(sh, days) {
  const start = parseDateParts(sh?.startDate);
  if (!start) return '';
  const totalDays = Math.max(1, Number(days || getShowDays(sh) || 1));
  let end = parseDateParts(sh?.endDate);
  if (!end) {
    const startObj = new Date(start.year, start.month - 1, start.day);
    startObj.setDate(startObj.getDate() + totalDays - 1);
    end = { day: startObj.getDate(), month: startObj.getMonth() + 1, year: startObj.getFullYear() };
  }
  const sameDay = totalDays <= 1 || (start.day === end.day && start.month === end.month && start.year === end.year);
  if (sameDay) return `${start.day}/${start.month}`;
  if (start.month === end.month && start.year === end.year) return `${start.day}-${end.day}/${start.month}`;
  return `${start.day}/${start.month}-${end.day}/${end.month}`;
}

/**
 * Kiểm tra thẻ show đang mở rộng hay thu gọn
 */
function isShowBodyExpanded(showId) {
  const collapsedMap = state.ownerCollapsedShowIds || {};
  return !(collapsedMap && typeof collapsedMap === 'object' && collapsedMap[showId]);
}

/**
 * Làm sạch nhãn trạng thái (loại bỏ emoji và tiền tố thừa)
 */
function formatCleanStatusLabel(label) {
  return String(label || '')
    .replace(/^[^\p{L}\p{N}]+/gu, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2300}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/Chủ Show\s*(trả)?/gi, 'trả')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Kiểu màu cho nút trạng thái trong từng thẻ show
 */
function getColoredStatusBtnStyle(statusId, isActive) {
  if (!isActive) {
    return 'background-color: transparent; color: var(--text-muted); border-color: transparent; font-weight: 600;';
  }
  if (statusId === 'settled') {
    return 'background-color: var(--bg-surface); color: var(--ok); border-color: transparent; font-weight: 800;';
  }
  return 'background-color: var(--bg-surface); color: var(--accent); border-color: transparent; font-weight: 800;';
}

/**
 * SVG icon mắt cho nút Ẩn / Hiện tiền
 */
function getEyeIconSvg(isHidden) {
  if (isHidden) {
    return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;
  }
  return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

/**
 * Dựng thanh lọc Kiểu 1 (All-in-One Inline) cho tab Công nợ kèm CSS nhúng trực tiếp
 * để hoạt động ổn định 100% kể cả khi css/style.css bị cache:
 * - Desktop (>= 1024px), Tablet (>= 768px) và Điện thoại xoay ngang: 1 hàng duy nhất.
 * - Điện thoại dọc (< 768px): 2 hàng gọn gàng để không bóp nghẹt dải tháng.
 */
function renderDebtSingleRowBarHtml({ activeYear, visibleYears, nextYear, segItemsHtml, hide }) {
  const isAllActive = Boolean(state.ownerAllMonths);
  const activeMonth = Number(state.ownerMonth);

  const yearControlHtml = visibleYears.length > 2
    ? `
      <label
        title="Chọn năm"
        style="background-color: var(--hero-bg);"
        class="as-debt-k1-year relative h-[26px] px-2 rounded-[7px] text-[10.5px] font-extrabold text-white inline-flex items-center gap-1 cursor-pointer select-none shrink-0"
      >
        <span>${activeYear}</span>
        <span class="text-[8px] opacity-70">▾</span>
        <select
          aria-label="Chọn năm"
          onchange="appActions.setYear(Number(this.value))"
          class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
        >
          ${visibleYears.map(y => `<option value="${y}" ${y === activeYear ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
      </label>
    `
    : `
      <button
        type="button"
        onclick="appActions.setYear(${nextYear})"
        title="Bấm để đổi ${visibleYears.join(' / ')}"
        style="background-color: var(--hero-bg);"
        class="as-debt-k1-year h-[26px] px-2 rounded-[7px] text-[10.5px] font-extrabold text-white border-0 cursor-pointer inline-flex items-center gap-1 shrink-0 transition active:scale-[0.97]"
      >
        <span>${activeYear}</span>
        <span class="text-[8px] opacity-70">▾</span>
      </button>
    `;

  return `
    <style>
      .as-debt-header-shell {
        padding-left: max(10px, env(safe-area-inset-left, 0px));
        padding-right: max(10px, env(safe-area-inset-right, 0px));
      }
      @media (min-width: 640px) {
        .as-debt-header-shell {
          padding-left: max(12px, env(safe-area-inset-left, 0px));
          padding-right: max(12px, env(safe-area-inset-right, 0px));
        }
      }

      /* Mặc định (Mobile dọc < 768px): 2 hàng gọn */
      .as-debt-k1-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        width: 100%;
        min-width: 0;
      }
      .as-debt-k1-year {
        order: 1;
        flex: 0 0 auto;
        white-space: nowrap;
      }
      .as-debt-k1-months {
        order: 2;
        flex: 1 1 0%;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 2px;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        touch-action: pan-x;
      }
      .as-debt-k1-month-btn {
        flex: 0 0 auto;
        white-space: nowrap;
      }
      .as-debt-k1-divider {
        display: none;
        order: 3;
        flex: 0 0 auto;
        width: 1px;
        height: 16px;
      }
      .as-debt-k1-send {
        order: 3;
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
      }
      .as-debt-k1-send-label {
        display: inline;
      }
      .as-debt-k1-eye {
        order: 4;
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .as-debt-k1-seg {
        order: 5;
        flex: 0 0 100%;
        width: 100%;
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 2.5px;
        border-radius: 9px;
        background-color: var(--bg-subtle);
      }
      .as-debt-k1-seg .as-ios-seg-item {
        flex: 1 1 auto;
        min-width: 0;
        height: 24px;
        padding: 0 5px;
        border-radius: 7px;
        font-size: 10px;
        font-weight: 700;
        white-space: nowrap;
        border: 0;
        background: transparent;
        color: var(--text-secondary);
        cursor: pointer;
      }
      .as-debt-k1-seg .as-ios-seg-item.active {
        background-color: var(--bg-surface);
        color: var(--accent);
        font-weight: 800;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
      }

      /* Tablet & iPhone xoay ngang >= 768px: Gom trọn 1 hàng duy nhất */
      @media (min-width: 768px) {
        .as-debt-k1-bar {
          flex-wrap: nowrap;
          gap: 6px;
        }
        .as-debt-k1-divider {
          display: block;
          order: 3;
        }
        .as-debt-k1-seg {
          order: 4;
          flex: 0 0 auto;
          width: auto;
          padding: 2px;
        }
        .as-debt-k1-seg .as-ios-seg-item {
          flex: 0 0 auto;
          height: 22px;
          padding: 0 6.5px;
          font-size: 10px;
        }
        .as-debt-k1-send {
          order: 5;
          width: 28px;
          padding: 0;
        }
        .as-debt-k1-send-label {
          display: none;
        }
        .as-debt-k1-eye {
          order: 6;
        }
      }

      /* Desktop >= 1024px: Ẩn nút Gửi trên thanh lọc vì Sidebar trái đã có sẵn */
      @media (min-width: 1024px) {
        .as-debt-k1-bar {
          gap: 8px;
        }
        .as-debt-k1-seg .as-ios-seg-item {
          height: 24px;
          padding: 0 8px;
          font-size: 10.5px;
        }
        .as-debt-k1-send {
          display: none !important;
        }
      }

      /* Điện thoại cảm ứng xoay ngang (bao gồm máy nhỏ < 768px): Ép siêu gọn 1 hàng */
      body.as-phone-landscape .as-debt-header-shell {
        padding-top: 3px !important;
        padding-bottom: 3px !important;
      }
      body.as-phone-landscape .as-debt-k1-bar {
        flex-wrap: nowrap !important;
        gap: 5px !important;
      }
      body.as-phone-landscape .as-debt-k1-year {
        height: 24px !important;
        padding: 0 7px !important;
        font-size: 10px !important;
      }
      body.as-phone-landscape .as-debt-k1-months {
        gap: 1px !important;
      }
      body.as-phone-landscape .as-debt-k1-month-btn {
        height: 22px !important;
        padding: 0 5px !important;
        font-size: 10px !important;
      }
      body.as-phone-landscape .as-debt-k1-divider {
        display: block !important;
        order: 3 !important;
      }
      body.as-phone-landscape .as-debt-k1-seg {
        order: 4 !important;
        flex: 0 0 auto !important;
        width: auto !important;
        padding: 2px !important;
      }
      body.as-phone-landscape .as-debt-k1-seg .as-ios-seg-item {
        flex: 0 0 auto !important;
        height: 22px !important;
        padding: 0 5.5px !important;
        font-size: 9.5px !important;
      }
      body.as-phone-landscape .as-debt-k1-send {
        display: none !important;
      }
      body.as-phone-landscape .as-debt-k1-eye {
        order: 6 !important;
        width: 26px !important;
        height: 24px !important;
      }
    </style>

    <div style="background-color: var(--bg-surface); border-color: var(--border-subtle);" class="as-debt-header-shell border-b py-1.5 shrink-0">
      <div class="as-debt-k1-bar">
        ${yearControlHtml}

        <div class="as-debt-k1-months as-month-scroller-sync no-scrollbar">
          <button
            type="button"
            onclick="ownerActions.toggleAllMonths()"
            ${isAllActive ? 'data-month-active="1"' : ''}
            style="${isAllActive ? 'background: var(--accent-grad); color: #ffffff;' : 'background: transparent; color: var(--text-primary);'}"
            class="as-debt-k1-month-btn h-[24px] px-2 rounded-[6px] text-[10.5px] font-bold border-0 cursor-pointer transition"
          >Cả năm</button>
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => {
            const active = !isAllActive && activeMonth === m;
            return `
              <button
                type="button"
                onclick="ownerActions.setMonth(${m})"
                ${active ? 'data-month-active="1"' : ''}
                style="${active ? 'background: var(--accent-grad); color: #ffffff;' : 'background: transparent; color: var(--text-secondary);'}"
                class="as-debt-k1-month-btn h-[24px] px-1.5 rounded-[6px] text-[10.5px] font-bold border-0 cursor-pointer transition"
              >T${m}</button>
            `;
          }).join('')}
        </div>

        <span style="background-color: var(--border-default);" class="as-debt-k1-divider"></span>

        <div class="as-ios-seg-bar as-debt-k1-seg overflow-x-auto no-scrollbar">
          ${segItemsHtml}
        </div>

        <button
          type="button"
          onclick="ownerActions.openClientDebtBill()"
          title="Gửi công nợ"
          aria-label="Gửi công nợ"
          style="background: var(--accent-grad);"
          class="as-debt-k1-send as-debt-bar-send-btn h-[26px] px-2 rounded-[8px] text-white text-[10px] font-extrabold border-0 cursor-pointer transition active:scale-[0.97]"
        >
          ${DEBT_SVG.send}
          <span class="as-debt-k1-send-label">Gửi</span>
        </button>

        <button
          type="button"
          onclick="appActions.toggleHideMoneyMode()"
          title="${hide ? 'Hiện tiền' : 'Ẩn tiền'}"
          aria-label="${hide ? 'Hiện tiền' : 'Ẩn tiền'}"
          style="background-color: var(--bg-subtle); color: var(--text-primary);"
          class="as-debt-k1-eye as-debt-hide-btn w-7 h-[26px] rounded-[8px] border-0 cursor-pointer transition hover:opacity-85"
        >
          ${getEyeIconSvg(hide)}
        </button>
      </div>
    </div>
  `;
}

/**
 * Render toàn bộ giao diện tab Công nợ
 */
export function renderDebtTabHtml() {
  const uid = state.currentUserId;

  // Tự động cuộn tháng đang chọn vào tầm nhìn
  if (typeof window !== 'undefined' && window.asScrollActiveMonthIntoView) {
    window.asScrollActiveMonthIntoView();
  }

  const visibleYears = (Array.isArray(state.visibleYears) && state.visibleYears.length > 0
    ? state.visibleYears.map(Number).filter(n => !Number.isNaN(n))
    : [2026, 2027]);
  const activeYear = Number(state.selectedYear) || visibleYears[0] || new Date().getFullYear();
  const curYearIdx = visibleYears.indexOf(activeYear);
  const nextYear = visibleYears[(curYearIdx >= 0 ? curYearIdx + 1 : 0) % visibleYears.length];

  const getOwnerClientInfo = (sh) => {
    const rawPartner = String(sh?.partner || '').trim();
    if (rawPartner) {
      return { key: `client:${rawPartner.toLowerCase()}`, label: rawPartner, isUnnamedClient: false };
    }
    const cleanLoc = sh?.isHold ? cleanHoldTitle(sh.location) : String(sh?.location || '').trim();
    return { key: `client_show:${sh.id}`, label: cleanLoc || 'Khách lẻ', isUnnamedClient: true };
  };

  // Tính công nợ cộng dồn từ các tháng trước trong cùng năm
  const prevCarryByBoss = new Map();
  if (!state.ownerAllMonths && Number(state.ownerMonth) > 1) {
    (state.shows || []).forEach(sh => {
      if (!sh || sh.isCancelled || sh.isPersonalBusy || !sh.startDate) return;
      if (sh.ownerId !== uid && !(sh.memberIds || []).includes(uid)) return;
      const [y, m] = sh.startDate.split('-').map(Number);
      if (y !== activeYear || !(m < Number(state.ownerMonth))) return;
      if (!shouldCountShowMoney(sh)) return;

      const isOwner = sh.ownerId === uid;
      let key = '', carryName = '', carryBg = '#334155', isUnnamedClient = false;
      if (isOwner) {
        const ci = getOwnerClientInfo(sh);
        key = ci.key; carryName = ci.label; carryBg = ci.isUnnamedClient ? '#71717a' : '#0f766e'; isUnnamedClient = ci.isUnnamedClient;
      } else {
        const om = getMember(sh.ownerId);
        key = `boss:${sh.ownerId || 'unknown'}`; carryName = om.name; carryBg = om?.bg || '#334155';
      }

      let pending = 0, isUnsettled = false;
      if (isOwner) {
        const mObj = calculateOwnerShowMetrics(sh);
        if (mObj.rec.status !== 'settled' && mObj.remainingClientDebt > 0) {
          pending = mObj.remainingClientDebt; isUnsettled = true;
        }
      } else {
        const cm = calculateCrewShowMetrics(sh);
        if (!cm.isSettled && cm.pendingCtpDebt > 0) {
          pending = cm.pendingCtpDebt; isUnsettled = true;
        }
      }
      if (isUnsettled && pending > 0) {
        if (!prevCarryByBoss.has(key)) {
          prevCarryByBoss.set(key, { key, name: carryName, bg: carryBg, isOwner, isUnnamedClient, count: 0, amount: 0, months: new Set() });
        }
        const entry = prevCarryByBoss.get(key);
        entry.count++; entry.amount += pending; if (m) entry.months.add(m);
      }
    });
  }

  // Lấy toàn bộ show user tham gia (chủ show hoặc ekip) trong kỳ
  const allInvolved = (state.shows || []).filter(sh => {
    if (!sh || sh.isCancelled || sh.isPersonalBusy || !sh.startDate) return false;
    if (sh.ownerId !== uid && !(sh.memberIds || []).includes(uid)) return false;
    const [y, m] = sh.startDate.split('-').map(Number);
    if (y !== activeYear) return false;
    if (!state.ownerAllMonths && m !== state.ownerMonth) return false;
    return true;
  }).sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

  let ownerPriceSum = 0, ownerExpSum = 0, ownerProfitSum = 0, ownerUnpaidSum = 0;
  let crewBillSum = 0, crewExtraExpSum = 0, crewPocketSum = 0, crewUnpaidSum = 0;
  let settledNetSum = 0, settledClientPaidSum = 0, settledCrewPaidSum = 0, settledCount = 0;
  let unsettledClientDebtSum = 0, unsettledCrewDebtSum = 0, unsettledCount = 0;
  let cOwner = 0, cCrew = 0;

  allInvolved.forEach(sh => {
    const isOwner = sh.ownerId === uid;
    if (isOwner) cOwner++; else cCrew++;
    if (!shouldCountShowMoney(sh)) return;

    if (isOwner) {
      const m = calculateOwnerShowMetrics(sh);
      ownerPriceSum += m.clientPrice; ownerExpSum += m.totalExpense; ownerProfitSum += m.netProfit; ownerUnpaidSum += m.remainingClientDebt;
      if (m.rec.status === 'settled') { settledCount++; settledNetSum += m.netProfit; settledClientPaidSum += m.clientPrice; }
      else { unsettledCount++; unsettledClientDebtSum += m.remainingClientDebt; }
    } else {
      const cm = calculateCrewShowMetrics(sh);
      crewBillSum += cm.grossCtp; crewExtraExpSum += cm.extraBillSum; crewPocketSum += cm.netPocket; crewUnpaidSum += cm.pendingCtpDebt;
      if (cm.isSettled) { settledCount++; settledNetSum += cm.netPocket; settledCrewPaidSum += cm.grossCtp; }
      else { unsettledCount++; unsettledCrewDebtSum += cm.pendingCtpDebt; }
    }
  });

  const filterMode = state.ownerFilterStatus || 'all';
  const selectedBossKey = state.ownerBossFilterKey || 'all';
  const totalIncomeAll = ownerProfitSum + crewPocketSum;
  const totalUncollectedToWallet = unsettledClientDebtSum + unsettledCrewDebtSum;
  const hide = Boolean(state.hideMoneyMode);
  const fmtMoney = (n) => (hide ? '••••••đ' : `${Number(n || 0).toLocaleString('vi-VN')}đ`);
  const fmtCompact = (n) => (hide ? '••••đ' : formatCompactMoneyPlain(n));
  const isUnsettledTab = filterMode === 'unsettled';
  const fmtMonthsTag = (mSet) => (!mSet || !mSet.size) ? '' : Array.from(mSet).sort((a, b) => a - b).map(mo => `T${mo}`).join(', ');

  // Gom nhóm theo Chủ show / Khách hàng phục vụ sidebar Desktop
  const entityMap = new Map();
  const yearCarryByBoss = new Map();

  allInvolved.forEach(sh => {
    const isOwner = sh.ownerId === uid;
    const shMonth = Number(String(sh.startDate || '').split('-')[1]) || 0;
    let entityKey = '', entityName = '', entityBg = '#0f766e', isUnnamedClient = false;
    if (isOwner) {
      const ci = getOwnerClientInfo(sh);
      entityKey = ci.key; entityName = ci.label; entityBg = ci.isUnnamedClient ? '#71717a' : '#0f766e'; isUnnamedClient = ci.isUnnamedClient;
    } else {
      const om = getMember(sh.ownerId);
      entityKey = `boss:${sh.ownerId || 'unknown'}`; entityName = om.name; entityBg = om?.bg || '#334155';
    }
    if (!entityMap.has(entityKey)) {
      entityMap.set(entityKey, { key: entityKey, name: entityName, bg: entityBg, isOwner, isUnnamedClient, showCount: 0, settledCount: 0, billOrPrice: 0, pendingAmount: 0 });
    }
    const g = entityMap.get(entityKey);
    g.showCount++;
    if (!shouldCountShowMoney(sh)) return;

    let pendingForCarry = 0, isUnsettledForCarry = false;
    if (isOwner) {
      const m = calculateOwnerShowMetrics(sh);
      g.billOrPrice += m.clientPrice;
      if (m.rec.status === 'settled') g.settledCount++;
      else { g.pendingAmount += m.remainingClientDebt; if (m.remainingClientDebt > 0) { pendingForCarry = m.remainingClientDebt; isUnsettledForCarry = true; } }
    } else {
      const cm = calculateCrewShowMetrics(sh);
      g.billOrPrice += cm.grossCtp;
      if (cm.isSettled) g.settledCount++;
      else { g.pendingAmount += cm.pendingCtpDebt; if (cm.pendingCtpDebt > 0) { pendingForCarry = cm.pendingCtpDebt; isUnsettledForCarry = true; } }
    }
    if (isUnsettledForCarry && pendingForCarry > 0) {
      if (!yearCarryByBoss.has(entityKey)) {
        yearCarryByBoss.set(entityKey, { key: entityKey, name: entityName, bg: entityBg, isOwner, isUnnamedClient, count: 0, amount: 0, months: new Set() });
      }
      const cEntry = yearCarryByBoss.get(entityKey);
      cEntry.count++; cEntry.amount += pendingForCarry; if (shMonth) cEntry.months.add(shMonth);
    }
  });

  const entitySummaryList = Array.from(entityMap.values())
    .filter(g => isUnsettledTab ? g.pendingAmount > 0 : filterMode === 'role_owner' ? g.isOwner : filterMode === 'role_crew' ? !g.isOwner : filterMode === 'settled' ? g.settledCount > 0 : true)
    .sort((a, b) => b.pendingAmount - a.pendingAmount || b.showCount - a.showCount);

  const displayCarryList = (state.ownerAllMonths ? Array.from(yearCarryByBoss.values()) : Array.from(prevCarryByBoss.values()))
    .sort((a, b) => b.amount - a.amount || b.count - a.count);
  const displayCarryCount = displayCarryList.reduce((s, item) => s + item.count, 0);
  const displayCarryAmount = displayCarryList.reduce((s, item) => s + item.amount, 0);

  let statCards = [];
  if (filterMode === 'role_owner') {
    statCards = [
      { label: 'Doanh thu khách', val: fmtMoney(ownerPriceSum), dotColor: '', isHero: true, valColor: 'var(--secondary)' },
      { label: 'Tổng chi phí', val: fmtMoney(ownerExpSum), dotColor: 'var(--danger)', isHero: false, valColor: 'var(--danger)' },
      { label: 'Lãi ròng chủ show', val: `${ownerProfitSum >= 0 ? '+' : ''}${fmtMoney(ownerProfitSum)}`, dotColor: 'var(--accent)', isHero: false, valColor: 'var(--accent)' },
      { label: 'Khách còn nợ', val: fmtMoney(ownerUnpaidSum), dotColor: 'var(--warning)', isHero: false, valColor: 'var(--warning)' }
    ];
  } else if (filterMode === 'role_crew') {
    statCards = [
      { label: 'Tổng bill CTP', val: fmtMoney(crewBillSum), dotColor: '', isHero: true, valColor: 'var(--secondary)' },
      { label: 'Chi phí phát sinh', val: fmtMoney(crewExtraExpSum), dotColor: 'var(--text-muted)', isHero: false, valColor: 'var(--text-primary)' },
      { label: 'Thực nhận về', val: `${crewPocketSum >= 0 ? '+' : ''}${fmtMoney(crewPocketSum)}`, dotColor: 'var(--accent)', isHero: false, valColor: 'var(--accent)' },
      { label: 'CTP chưa nhận', val: fmtMoney(crewUnpaidSum), dotColor: 'var(--warning)', isHero: false, valColor: 'var(--warning)' }
    ];
  } else if (filterMode === 'settled') {
    statCards = [
      { label: 'Đã nhận (ròng)', val: `${settledNetSum >= 0 ? '+' : ''}${fmtMoney(settledNetSum)}`, dotColor: '', isHero: true, valColor: 'var(--ok)' },
      { label: 'Đã thu khách', val: fmtMoney(settledClientPaidSum), dotColor: 'var(--text-muted)', isHero: false, valColor: 'var(--text-primary)' },
      { label: 'Đã nhận CTP', val: fmtMoney(settledCrewPaidSum), dotColor: 'var(--ok)', isHero: false, valColor: 'var(--ok)' },
      { label: 'Show hoàn tất', val: `${settledCount} show`, dotColor: 'var(--ok)', isHero: false, valColor: 'var(--text-primary)' }
    ];
  } else if (filterMode === 'unsettled') {
    statCards = [
      { label: 'Tổng công nợ', val: fmtMoney(totalUncollectedToWallet), dotColor: '', isHero: true, valColor: 'var(--danger)' },
      { label: 'Nợ khách hàng', val: fmtMoney(unsettledClientDebtSum), dotColor: 'var(--warning)', isHero: false, valColor: 'var(--warning)' },
      { label: 'Nợ CTP', val: fmtMoney(unsettledCrewDebtSum), dotColor: 'var(--text-muted)', isHero: false, valColor: 'var(--text-primary)' },
      { label: 'Show chưa xong', val: `${unsettledCount} show`, dotColor: 'var(--danger)', isHero: false, valColor: 'var(--warning)' }
    ];
  } else {
    statCards = [
      { label: 'Tổng thu nhập', val: `${totalIncomeAll >= 0 ? '+' : ''}${fmtMoney(totalIncomeAll)}`, dotColor: '', isHero: true, valColor: 'var(--secondary)' },
      { label: 'Lãi nhận khách', val: `${ownerProfitSum >= 0 ? '+' : ''}${fmtMoney(ownerProfitSum)}`, dotColor: 'var(--text-muted)', isHero: false, valColor: 'var(--text-primary)' },
      { label: 'CTP đi làm', val: `${crewPocketSum >= 0 ? '+' : ''}${fmtMoney(crewPocketSum)}`, dotColor: 'var(--accent)', isHero: false, valColor: 'var(--accent)' },
      { label: 'Chưa thu về ví', val: fmtMoney(totalUncollectedToWallet), dotColor: 'var(--danger)', isHero: false, valColor: 'var(--danger)' }
    ];
  }

  // Lọc danh sách hiển thị theo chế độ lọc và chủ show/khách hàng
  const filtered = allInvolved.filter(sh => {
    const isOwner = sh.ownerId === uid;
    const bossKey = isOwner ? `self_owner:${uid}` : `boss:${sh.ownerId || 'unknown'}`;
    if (selectedBossKey !== 'all') {
      if (selectedBossKey.startsWith('client:') || selectedBossKey.startsWith('client_show:')) {
        if (!isOwner || getOwnerClientInfo(sh).key !== selectedBossKey) return false;
      } else if (bossKey !== selectedBossKey) return false;
    }
    const settled = isOwner ? calculateOwnerShowMetrics(sh).rec.status === 'settled' : calculateCrewShowMetrics(sh).isSettled;
    if (filterMode === 'role_owner') return isOwner;
    if (filterMode === 'role_crew') return !isOwner;
    if (filterMode === 'unsettled') return !settled;
    if (filterMode === 'settled') return settled;
    return true;
  });

  const taskKeys = ['quay', 'dung', 'chup', 'lamhinh', 'flycam', 'gimbal'];
  const taskLabels = { quay: 'Quay', dung: 'Dựng', chup: 'Chụp', lamhinh: 'Hình', flycam: 'Flycam', gimbal: 'Gimbal' };

  const segItemsHtml = [
    { id: 'all', label: `Tất cả (${allInvolved.length})` },
    { id: 'role_owner', label: `Chủ (${cOwner})` },
    { id: 'role_crew', label: `CTP (${cCrew})` },
    { id: 'unsettled', label: 'Chưa thu' },
    { id: 'settled', label: 'Đã xong' }
  ].map(f => `<button type="button" onclick="ownerActions.setFilterStatus('${f.id}')" class="as-ios-seg-item ${filterMode === f.id ? 'active' : ''}">${f.label}</button>`).join('');

  return `
    <div style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary);" class="flex-1 flex flex-col min-h-0 min-w-0 text-xs tabular-nums">
      ${renderDebtSingleRowBarHtml({ activeYear, visibleYears, nextYear, segItemsHtml, hide })}

      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside style="background-color: var(--bg-subtle);" class="hidden lg:flex flex-col gap-3 p-3.5 overflow-y-auto custom-scroll">
          <div class="as-humind-card p-3 rounded-[16px] space-y-2 text-[10.5px]">
            <div style="border-color: var(--border-subtle);" class="flex items-center justify-between pb-1.5 border-b">
              <span class="font-bold">Tổng quan kỳ này</span>
              <span style="background-color: var(--accent-soft); color: var(--accent);" class="px-1.5 py-0.5 rounded-[4px] font-bold text-[9.5px]">${allInvolved.length} show</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-2 py-1.5 rounded-[5px] border flex items-center justify-between"><span style="color: var(--text-secondary);">Chủ show</span><span class="font-bold">${cOwner}</span></div>
              <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-2 py-1.5 rounded-[5px] border flex items-center justify-between"><span style="color: var(--text-secondary);">Đi CTP</span><span class="font-bold" style="color: var(--accent);">${cCrew}</span></div>
              <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-2 py-1.5 rounded-[5px] border flex items-center justify-between"><span style="color: var(--text-secondary);">Chưa xong</span><span class="font-bold" style="color: var(--warning);">${unsettledCount}</span></div>
              <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-2 py-1.5 rounded-[5px] border flex items-center justify-between"><span style="color: var(--text-secondary);">Đã xong</span><span class="font-bold" style="color: var(--ok);">${settledCount}</span></div>
            </div>
          </div>

          <div class="as-humind-card p-3 rounded-[16px] space-y-2 text-[10.5px]">
            <div style="border-color: var(--border-subtle);" class="flex items-center justify-between gap-1.5 pb-1.5 border-b">
              <span class="font-bold truncate">Chủ show &amp; Khách hàng <span style="color: var(--text-muted);" class="font-semibold">(${state.ownerAllMonths ? 'Cả năm' : `T${state.ownerMonth}`})</span></span>
              ${selectedBossKey !== 'all' ? `<button type="button" onclick="ownerActions.setBossFilter('all')" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="px-1.5 py-0.5 rounded-[4px] font-bold text-[9.5px] shrink-0 cursor-pointer border-0">Xem tất cả</button>` : `<span style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="px-1.5 py-0.5 rounded-[4px] font-bold text-[9.5px] shrink-0">${entitySummaryList.length}</span>`}
            </div>
            <div class="space-y-1 max-h-64 overflow-y-auto custom-scroll pr-0.5">
              ${entitySummaryList.length === 0 ? `<div class="text-[10.5px] py-3 text-center" style="color: var(--text-muted);">Không có dữ liệu trong kỳ</div>` : entitySummaryList.map(g => {
                const isSelected = selectedBossKey === g.key;
                const safeKey = escapeHtml(String(g.key || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
                return `
                  <button type="button" onclick="ownerActions.setBossFilter('${safeKey}')" style="background-color: ${isSelected ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; border-color: ${isSelected ? 'var(--accent)' : 'var(--border-subtle)'};" class="w-full text-left px-2.5 py-2 rounded-[5px] border transition space-y-1 cursor-pointer">
                    <div class="flex items-center justify-between gap-2 text-[11px]">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <span style="background:${g.bg}" class="w-2 h-2 rounded-full shrink-0"></span>
                        <span class="font-bold truncate">${escapeHtml(g.name)}</span>
                        ${g.isOwner ? `<span style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-secondary);" class="px-1 py-[1px] rounded-[3px] border text-[8.5px] font-bold shrink-0">${g.isUnnamedClient ? 'Chưa KH' : 'KH'}</span>` : ''}
                      </div>
                      <span class="text-[9.5px] font-semibold shrink-0" style="color: var(--text-muted);">${g.showCount} show</span>
                    </div>
                    <div class="flex items-center justify-between gap-2 text-[10px]">
                      <span style="color: var(--text-secondary);">${g.isOwner ? 'Báo:' : 'Bill:'} <b style="color: var(--text-primary);">${fmtCompact(g.billOrPrice)}</b></span>
                      <span class="font-bold shrink-0" style="color: ${g.pendingAmount > 0 ? 'var(--danger)' : 'var(--ok)'};">${g.pendingAmount > 0 ? `Chờ ${fmtCompact(g.pendingAmount)}` : 'Đã xong'}</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="as-humind-card p-3 rounded-[16px] space-y-2 text-[10.5px]">
            <div style="border-color: var(--border-subtle);" class="flex items-center justify-between pb-1.5 border-b">
              <span class="font-bold">Công nợ cộng dồn</span>
              <span class="font-semibold text-[10px]" style="color: var(--text-muted);">${state.ownerAllMonths ? `Cả năm ${activeYear}` : `T1–T${Math.max(0, Number(state.ownerMonth) - 1)}`}</span>
            </div>
            ${displayCarryAmount <= 0 ? `
              <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle); color: var(--ok);" class="text-[10.5px] font-semibold py-2 px-2.5 rounded-[5px] border">Không có công nợ cộng dồn</div>
            ` : `
              <div class="space-y-1.5">
                <button type="button" onclick="ownerActions.openCarryDebtFilter('all')" style="background-color: var(--warning-soft); border-color: var(--warning-border);" class="w-full text-left p-2.5 rounded-[5px] border space-y-1 cursor-pointer">
                  <div class="flex items-center justify-between gap-2"><span class="font-bold">${state.ownerAllMonths ? `Tổng treo cả năm ${activeYear}` : 'Tổng treo tháng trước'}</span><span class="font-extrabold shrink-0" style="color: var(--danger);">${fmtMoney(displayCarryAmount)}</span></div>
                  <div class="flex items-center justify-between gap-2 text-[10px]"><span style="color: var(--warning);">${displayCarryCount} show chưa hoàn tất</span><span class="font-bold shrink-0" style="color: var(--accent);">Lọc tất cả →</span></div>
                </button>
                <div class="space-y-1 max-h-56 overflow-y-auto custom-scroll pr-0.5">
                  ${displayCarryList.map(c => {
                    const isCarrySelected = Boolean(state.ownerAllMonths && isUnsettledTab && selectedBossKey === c.key);
                    const safeCarryKey = escapeHtml(String(c.key || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
                    return `
                      <button type="button" onclick="ownerActions.openCarryDebtFilter('${safeCarryKey}')" style="background-color: ${isCarrySelected ? 'var(--warning-soft)' : 'var(--bg-subtle)'}; border-color: ${isCarrySelected ? 'var(--warning)' : 'var(--border-subtle)'};" class="w-full text-left px-2.5 py-1.5 rounded-[5px] border space-y-0.5 cursor-pointer">
                        <div class="flex items-center justify-between gap-2 text-[10.5px]">
                          <div class="flex items-center gap-1.5 min-w-0">
                            <span style="background:${c.bg || '#334155'}" class="w-2 h-2 rounded-full shrink-0"></span>
                            <span class="font-bold truncate">${escapeHtml(c.name)}</span>
                            <span style="color: var(--text-muted);" class="shrink-0">(${c.count})</span>
                          </div>
                          <span class="font-bold shrink-0" style="color: var(--danger);">${fmtCompact(c.amount)}</span>
                        </div>
                        ${fmtMonthsTag(c.months) ? `<div class="text-[9.5px] font-medium pl-3.5 truncate" style="color: var(--text-muted);">${escapeHtml(fmtMonthsTag(c.months))}</div>` : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `}
          </div>

          <button type="button" onclick="ownerActions.openClientDebtBill()" style="background: var(--accent-grad);" class="mt-auto w-full h-10 px-3 rounded-[12px] text-white font-extrabold text-[11px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer border-0 transition active:scale-[0.98]">
            ${DEBT_SVG.send}<span>GỬI CÔNG NỢ</span>
          </button>
        </aside>

        <div id="owner-debt-scroll-list" onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)" style="-webkit-overflow-scrolling: touch; background-color: var(--bg-canvas);" class="flex-1 min-h-0 overflow-y-auto custom-scroll px-2.5 sm:px-3.5 pb-4">
          <div class="as-debt-content-inner max-w-[1420px] mx-auto space-y-2">
            <div class="as-debt-sidebar-col">
              <div onclick="appActions.toggleHideMoneyMode()" style="background-color: var(--bg-canvas);" class="as-debt-stats-strip sm:sticky sm:top-0 z-20 grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 sm:-mx-3.5 sm:px-3.5 pt-2 pb-1.5 cursor-pointer">
                ${statCards.map(c => `
                  <div style="background: ${c.isHero ? 'var(--hero-bg)' : 'var(--bg-surface)'}; box-shadow: var(--shadow-card);" class="as-debt-stat-card rounded-[14px] px-2.5 sm:px-3 py-2 flex flex-col justify-between gap-0.5">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-[9.5px] font-semibold uppercase tracking-wide block truncate" style="color: ${c.isHero ? '#e4e4e7' : 'var(--text-secondary)'};">${c.label}</span>
                      ${c.dotColor ? `<span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${c.dotColor};"></span>` : ''}
                    </div>
                    <span class="as-debt-stat-val font-extrabold text-[13.5px] sm:text-[15px] leading-tight block truncate" style="color: ${c.isHero ? '#ffffff' : c.valColor};">${c.val}</span>
                  </div>
                `).join('')}
              </div>

              <div class="as-debt-side-actions hidden">
                <button type="button" onclick="ownerActions.openClientDebtBill()" style="background: var(--accent-grad);" class="w-full h-9 px-2.5 rounded-[11px] text-white font-extrabold text-[10.5px] tracking-wide inline-flex items-center justify-center gap-1.5 border-0 cursor-pointer active:scale-[0.98] transition">
                  ${DEBT_SVG.send}<span>Gửi công nợ</span>
                </button>
              </div>
            </div>

            <div class="as-debt-main-col min-w-0 space-y-2">
              ${filtered.length === 0 ? `
                <div class="as-humind-card text-center py-10 rounded-[16px] mx-auto max-w-sm space-y-2.5 p-4">
                  <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle); color: var(--text-muted);" class="w-10 h-10 mx-auto rounded-[5px] border flex items-center justify-center">${DEBT_SVG.empty}</div>
                  <div class="as-debt-empty-msg font-bold text-xs">Chưa có show nào trong danh mục lọc này (${unsettledCount} show chờ xử lý)</div>
                  <div class="flex items-center justify-center gap-1.5">
                    <button type="button" onclick="appActions.openAddModal()" style="background-color: var(--accent);" class="px-3.5 py-1.5 rounded-[5px] text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer border-0">${DEBT_SVG.bolt}<span>Nổ Show</span></button>
                    <button type="button" onclick="ctpActions.openAddCustomShowModal()" style="background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-primary);" class="px-3.5 py-1.5 rounded-[5px] border font-bold text-xs cursor-pointer">Note Show Ngoài</button>
                  </div>
                </div>
              ` : `
                <div class="as-debt-cards-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-2 items-stretch">
                  ${filtered.map((sh) => {
                    const isOwner = sh.ownerId === uid;
                    const expanded = isShowBodyExpanded(sh.id);
                    const days = Math.max(1, Number(getShowDays(sh) || 1));
                    const dateLabel = formatShowDateRange(sh, days);
                    const partnerText = getVisiblePartnerText(sh);
                    const isCounted = shouldCountShowMoney(sh);
                    const displayLocation = sh.isHold ? cleanHoldTitle(sh.location) : sh.location;
                    const isShowDirty = Boolean(state.ownerDirtyShows?.[sh.id] || state.ctpDirtyShows?.[sh.id]);

                    const cardBg = sh.isHold ? 'var(--warning-soft)' : 'var(--bg-surface)';
                    const isOwnerSettled = isOwner && calculateOwnerShowMetrics(sh).rec.status === 'settled';
                    const isCrewSettled = !isOwner && calculateCrewShowMetrics(sh).isSettled;
                    const isRowDone = isOwner ? isOwnerSettled : isCrewSettled;
                    const headBg = sh.isHold
                      ? 'var(--warning-soft)'
                      : isRowDone
                      ? 'var(--ok-soft)'
                      : 'var(--accent-soft)';
                    const headAccent = sh.isHold
                      ? 'var(--warning)'
                      : isRowDone
                      ? 'var(--ok)'
                      : 'var(--accent)';
                    const saveBarHtml = `
                      <div id="debt-save-show-bar-${escapeHtml(sh.id)}" style="background-color: var(--accent-soft);" class="${isShowDirty ? 'flex' : 'hidden'} items-center justify-between gap-2 px-3 py-1.5">
                        <span class="text-[9.5px] font-semibold truncate" style="color: var(--accent);">Có thay đổi chưa lưu</span>
                        <button type="button" onclick="ownerActions.saveShowFinanceNow('${escapeHtml(sh.id)}')" style="background: var(--accent-grad);" class="h-6 px-2.5 rounded-[7px] text-white font-bold text-[10px] inline-flex items-center gap-1 shrink-0 cursor-pointer border-0">${DEBT_SVG.save}<span>Lưu</span></button>
                      </div>
                    `;

                    if (isOwner) {
                      const m = calculateOwnerShowMetrics(sh);
                      const crewMembers = (sh.memberIds || []).filter(mid => mid !== sh.ownerId);
                      const missingClient = Math.max(0, m.clientPrice - m.depositPaid);
                      const ownerExpList = Array.isArray(m.rec.otherExpenses) ? m.rec.otherExpenses : [];
                      const crewPaidExtras = getCrewExtrasForOwnerShow(sh.id, sh.ownerId);
                      const allExpList = [...ownerExpList.map(ex => ({ ...ex, _source: 'owner' })), ...crewPaidExtras.map(ex => ({ ...ex, _source: 'crew_ctp' }))];
                      const otherExpSum = allExpList.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
                      const ownerHoldBarHtml = sh.isHold ? `
                        <div onclick="ctpActions.toggleHoldBilling('${sh.id}')" style="background-color: ${sh.countHoldForBilling ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; color: ${sh.countHoldForBilling ? 'var(--accent)' : 'var(--warning)'};" class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] cursor-pointer select-none">
                          <span class="text-[10px] font-bold truncate">${sh.countHoldForBilling ? 'Đang tính tiền lịch giữ' : 'Tính tiền lịch giữ (0đ)'}</span>
                          <span class="text-[9.5px] font-extrabold">${sh.countHoldForBilling ? 'ON' : 'OFF'}</span>
                        </div>
                      ` : '';

                      return `
                        <article id="debt-show-card-${escapeHtml(sh.id)}" style="background-color: ${cardBg}; box-shadow: var(--shadow-card);" class="rounded-[18px] overflow-hidden flex flex-col justify-between min-w-0">
                          <div onclick="ownerActions.toggleExpandShow('${sh.id}')" style="background-color: ${headBg};" class="px-3.5 py-3 space-y-1 cursor-pointer select-none">
                            <div class="flex items-center justify-between gap-1.5 min-w-0">
                              <div class="flex items-center gap-1.5 min-w-0 flex-1">
                                <span class="text-[10.5px] font-bold whitespace-nowrap shrink-0" style="color: ${headAccent};">${dateLabel} <span class="font-semibold opacity-75">(${days}n)</span></span>
                                <span class="opacity-40">·</span>
                                <h4 class="font-extrabold text-[13px] leading-snug truncate" style="color: var(--text-primary);">${escapeHtml(displayLocation)}</h4>
                              </div>
                              <span class="text-[12.5px] font-extrabold tracking-tight shrink-0" style="color: ${isCounted && m.netProfit !== 0 ? (m.netProfit > 0 ? 'var(--ok)' : 'var(--danger)') : 'var(--text-muted)'};">${isCounted ? `${m.netProfit >= 0 ? '+' : ''}${fmtMoney(m.netProfit)}` : '0đ'}</span>
                            </div>
                            <div class="flex items-center justify-between gap-2 text-[10px] min-w-0" style="color: var(--text-secondary);">
                              <div class="flex items-center gap-1.5 min-w-0 truncate">
                                <span class="px-2 py-[1px] rounded-full text-[9px] font-extrabold shrink-0" style="background-color: var(--bg-surface); color: ${headAccent};">Chủ show</span>
                                ${partnerText ? `<span class="truncate">Đối tác: <b style="color: var(--text-primary);">${escapeHtml(partnerText)}</b></span>` : ''}
                              </div>
                              <span class="shrink-0 inline-flex items-center">${expanded ? DEBT_SVG.chevUp : DEBT_SVG.chevDown}</span>
                            </div>
                          </div>

                          <div class="p-3 flex-1 flex flex-col justify-between gap-2.5">
                            <div class="space-y-2.5">
                              ${ownerHoldBarHtml}
                              ${expanded ? `
                                <div class="space-y-2.5">
                                  <div style="background-color: var(--bg-subtle);" class="as-debt-status-btns grid grid-cols-3 gap-1 p-1 rounded-[10px]">
                                    ${OWNER_STATUS_OPTIONS.map(s => `<button type="button" onclick="ownerActions.setStatus('${sh.id}', '${s.id}')" style="${getColoredStatusBtnStyle(s.id, m.rec.status === s.id)}" class="py-1.5 px-1 rounded-[7px] text-[9.5px] border-0 truncate cursor-pointer">${escapeHtml(formatCleanStatusLabel(s.label))}</button>`).join('')}
                                  </div>
                                  <div class="space-y-1">
                                    <div class="grid grid-cols-2 gap-1.5">
                                      <div style="background-color: var(--bg-subtle);" class="h-7 px-2.5 rounded-[9px] flex items-center justify-between gap-1 min-w-0">
                                        <span class="text-[9.5px] font-medium shrink-0" style="color: var(--text-muted);">Báo giá</span>
                                        <input type="tel" inputmode="numeric" value="${m.clientPrice ? m.clientPrice.toLocaleString('vi-VN') : ''}" onfocus="state.isTypingFinanceInput = true;" oninput="ownerActions.handleMoneyInput('${sh.id}', 'clientPrice', this)" onblur="ownerActions.finishMoneyInput('${sh.id}', 'clientPrice', this)" placeholder="0" style="color: var(--text-primary);" class="flex-1 min-w-0 bg-transparent font-bold text-right text-[10.5px] focus:outline-none border-0" />
                                      </div>
                                      <div style="background-color: var(--bg-subtle);" class="h-7 px-2.5 rounded-[9px] flex items-center justify-between gap-1 min-w-0">
                                        <span class="text-[9.5px] font-medium shrink-0" style="color: var(--text-muted);">Đã cọc</span>
                                        <input type="tel" inputmode="numeric" value="${m.depositPaid ? m.depositPaid.toLocaleString('vi-VN') : ''}" onfocus="state.isTypingFinanceInput = true;" oninput="ownerActions.handleMoneyInput('${sh.id}', 'depositPaid', this)" onblur="ownerActions.finishMoneyInput('${sh.id}', 'depositPaid', this)" placeholder="0" style="color: var(--accent);" class="flex-1 min-w-0 bg-transparent font-bold text-right text-[10.5px] focus:outline-none border-0" />
                                      </div>
                                    </div>
                                    ${m.rec.status !== 'settled' && missingClient > 0 ? `<div class="flex justify-end px-0.5"><span class="text-[9.5px] font-semibold" style="color: var(--danger);">Còn thiếu: ${missingClient.toLocaleString('vi-VN')}đ</span></div>` : ''}
                                  </div>

                                  <div class="space-y-1.5">
                                    <div class="flex items-center justify-between gap-2">
                                      <span class="text-[9.5px] font-semibold uppercase tracking-wide" style="color: var(--text-muted);">Chi CTP (${crewMembers.length})</span>
                                      ${crewMembers.length > 0 ? `<button type="button" onclick="ownerActions.toggleAllCrewRowsForShow('${sh.id}', '${crewMembers.join(',')}')" style="color: var(--text-muted);" class="text-[9.5px] font-medium hover:underline cursor-pointer bg-transparent border-0">${crewMembers.some(mid => !state.ownerExpandedCrewRows?.[`${sh.id}_${mid}`]) ? 'Mở tất cả' : 'Thu gọn'}</button>` : ''}
                                    </div>
                                    ${crewMembers.length === 0 ? `<div class="text-[10px] opacity-60" style="color: var(--text-muted);">Trống</div>` : `
                                      <div style="background-color: var(--bg-subtle);" class="divide-y divide-black/5 rounded-[10px] overflow-hidden">
                                        ${crewMembers.map(mid => {
                                          const mem = getMember(mid);
                                          const memCost = Number(m.rec.crewCosts?.[mid]) || 0;
                                          const memTasks = m.rec.crewTasks?.[mid] || {};
                                          const activeTaskSummary = taskKeys.filter(tk => memTasks[tk] !== undefined && memTasks[tk] !== null).map(tk => `${taskLabels[tk]} ${formatCompactMoneyPlain(memTasks[tk])}`).join(' • ');
                                          const roleHint = (sh.roles?.[mid] || []).join(', ');
                                          const isCrewOpen = Boolean(state.ownerExpandedCrewRows?.[`${sh.id}_${mid}`]);
                                          return `
                                            <div class="p-2.5 space-y-1.5">
                                              <div onclick="ownerActions.toggleCrewRowExpand('${sh.id}', '${mid}')" class="flex items-center justify-between gap-2 cursor-pointer">
                                                <div class="min-w-0">
                                                  <div class="font-bold text-[11px] truncate">${escapeHtml(mem.name)}${roleHint ? ` <span class="font-normal opacity-70">(${escapeHtml(roleHint)})</span>` : ''}</div>
                                                  ${activeTaskSummary ? `<div class="text-[9.5px] truncate" style="color: var(--accent);">${escapeHtml(activeTaskSummary)}</div>` : ''}
                                                </div>
                                                <div class="flex items-center gap-1 shrink-0">
                                                  <span class="font-semibold text-[10.5px]" style="color: ${memCost > 0 ? 'var(--text-primary)' : 'var(--text-muted)'};">${formatCompactMoneyPlain(memCost)}</span>
                                                  <span style="background-color: var(--bg-surface); color: var(--text-muted);" class="w-4 h-4 rounded-[4px] flex items-center justify-center">${isCrewOpen ? DEBT_SVG.chevUp : DEBT_SVG.edit}</span>
                                                </div>
                                              </div>
                                              ${isCrewOpen ? `
                                                <div class="grid grid-cols-3 gap-1 pt-0.5">
                                                  ${taskKeys.map(tk => {
                                                    const active = memTasks[tk] !== undefined && memTasks[tk] !== null;
                                                    const tVal = active ? memTasks[tk] : getDefaultRateForTask(tk, sh);
                                                    return `
                                                      <div style="background-color: ${active ? 'var(--accent-soft)' : 'var(--bg-surface)'};" class="h-6 rounded-[6px] border-0 px-1.5 flex items-center justify-between gap-1 min-w-0">
                                                        <button type="button" onclick="ownerActions.toggleOwnerCrewTask('${sh.id}', '${mid}', '${tk}')" style="color: ${active ? 'var(--accent)' : 'var(--text-secondary)'};" class="text-left text-[9.5px] truncate cursor-pointer border-0 bg-transparent ${active ? 'font-bold shrink-0' : 'font-medium w-full'}">${taskLabels[tk]}</button>
                                                        ${active ? `<input type="text" inputmode="decimal" value="${formatCompactMoneyPlain(tVal)}" onfocus="state.isTypingFinanceInput=true;this.value='${Number(tVal || 0) || ''}';this.select();" oninput="ownerActions.handleOwnerCrewTaskInput('${sh.id}', '${mid}', '${tk}', this)" onblur="ownerActions.finishOwnerCrewTaskInput('${sh.id}', '${mid}', '${tk}', this)" style="color: var(--text-primary);" class="flex-1 min-w-0 bg-transparent text-right font-bold text-[9.5px] focus:outline-none" />` : ''}
                                                      </div>
                                                    `;
                                                  }).join('')}
                                                </div>
                                              ` : ''}
                                            </div>
                                          `;
                                        }).join('')}
                                      </div>
                                    `}
                                  </div>

                                  <div class="pt-1.5 space-y-1.5">
                                    <div class="flex items-center justify-between gap-2">
                                      <div class="flex items-center gap-1.5 flex-wrap">
                                        <span class="text-[9.5px] font-semibold uppercase tracking-wide" style="color: var(--text-muted);">Phát sinh</span>
                                        ${allExpList.length > 0 ? `<span id="debt-show-other-sum-${sh.id}" class="font-bold text-[10px]" style="color: var(--danger);">${otherExpSum.toLocaleString('vi-VN')}đ</span>` : ''}
                                      </div>
                                      <button type="button" onclick="ownerActions.addOwnerExpense('${sh.id}')" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="px-2 py-0.5 rounded-[6px] border-0 text-[9.5px] font-semibold cursor-pointer">+ Thêm</button>
                                    </div>
                                    ${allExpList.length === 0 ? `<div class="text-[10px] opacity-60" style="color: var(--text-muted);">Trống</div>` : `
                                      <ul class="divide-y divide-black/5">
                                        ${allExpList.map((ex, exIdx) => {
                                          const isCrewCtpItem = ex._source === 'crew_ctp';
                                          const payerName = ex.payerId && ex.payerId !== sh.ownerId ? getMember(ex.payerId).name : '';
                                          const rowKey = `${sh.id}_${ex.id || exIdx}`;
                                          const isEditingRow = !isCrewCtpItem && state.ownerEditingExpenseKey === rowKey;
                                          if (isEditingRow) {
                                            return `
                                              <li class="py-1 flex items-center gap-1.5">
                                                <div style="background-color: var(--bg-subtle);" class="flex-1 min-w-0 flex items-center gap-1 p-1 rounded-[7px]">
                                                  <input id="debt-exp-name-${escapeHtml(rowKey)}" type="text" value="${escapeHtml(ex.name || '')}" oninput="ownerActions.saveOwnerExpenseField('${sh.id}', ${exIdx}, 'name', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ownerActions.finishEditOwnerExpense();}" placeholder="Khoản chi..." style="background-color: var(--bg-surface); color: var(--text-primary);" class="flex-1 min-w-0 h-6 px-2 border-0 rounded-[5px] text-[10.5px] font-semibold focus:outline-none" />
                                                  <input type="text" inputmode="decimal" value="${ex.amount ? Number(ex.amount) : ''}" oninput="ownerActions.saveOwnerExpenseField('${sh.id}', ${exIdx}, 'amount', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ownerActions.finishEditOwnerExpense();}" placeholder="Số tiền" style="background-color: var(--bg-surface); color: var(--danger);" class="w-16 shrink-0 h-6 px-1.5 border-0 rounded-[5px] text-[10.5px] font-bold text-right focus:outline-none" />
                                                </div>
                                                <button type="button" onclick="ownerActions.finishEditOwnerExpense()" style="color: var(--accent);" class="px-1 font-bold text-[11px] cursor-pointer bg-transparent border-0">Lưu</button>
                                                <button type="button" onclick="ownerActions.removeOwnerExpense('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="px-1 font-bold text-[11px] cursor-pointer bg-transparent border-0">✕</button>
                                              </li>
                                            `;
                                          }
                                          return `
                                            <li class="flex items-center justify-between gap-1.5 py-1">
                                              <div class="flex items-center gap-1 min-w-0 flex-1 text-[10.5px]">
                                                <span class="font-semibold truncate">${escapeHtml(ex.name || 'Khoản phát sinh')}</span>
                                                ${payerName ? `<span class="text-[9.5px] shrink-0" style="color: var(--text-muted);">(${escapeHtml(payerName)})</span>` : ''}
                                                <span style="color: var(--text-muted);">—</span>
                                                <span class="font-bold shrink-0" style="color: var(--accent);">${Number(ex.amount || 0).toLocaleString('vi-VN')}đ</span>
                                              </div>
                                              <div class="flex items-center gap-0.5 shrink-0">
                                                <button type="button" onclick="ownerActions.startEditOwnerExpense('${escapeHtml(rowKey)}', '${escapeHtml(sh.id)}', '${escapeHtml(ex.id || '')}')" style="color: var(--text-secondary);" class="px-1.5 py-0.5 rounded-[5px] text-[9.5px] font-semibold cursor-pointer bg-transparent border-0">Sửa</button>
                                                <button type="button" onclick="ownerActions.removeOwnerExpense('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="w-4 h-4 rounded-[4px] font-bold text-[9.5px] flex items-center justify-center cursor-pointer bg-transparent border-0">✕</button>
                                              </div>
                                            </li>
                                          `;
                                        }).join('')}
                                      </ul>
                                    `}
                                  </div>
                                </div>
                              ` : ''}
                            </div>
                            ${expanded ? `
                              <div class="pt-2 flex items-center justify-between text-[10.5px]">
                                <div><span class="text-[9.5px] block" style="color: var(--text-muted);">Tổng chi</span><span id="debt-show-total-exp-${sh.id}" class="font-semibold" style="color: var(--danger);">${m.totalExpense.toLocaleString('vi-VN')}đ</span></div>
                                <div class="text-right"><span class="text-[9.5px] block" style="color: var(--text-muted);">Lãi chủ show</span><span id="debt-show-net-profit-${sh.id}" class="text-[11px] font-bold" style="color: ${m.netProfit >= 0 ? 'var(--ok)' : 'var(--danger)'};">${m.netProfit >= 0 ? '+' : ''}${m.netProfit.toLocaleString('vi-VN')}đ</span></div>
                              </div>
                            ` : `<div class="flex items-center justify-between text-[10px]"><span style="color: var(--text-muted);">Đã thu gọn</span><button type="button" onclick="ownerActions.toggleExpandShow('${sh.id}')" style="color: var(--accent);" class="font-semibold hover:underline cursor-pointer bg-transparent border-0">Mở rộng</button></div>`}
                          </div>
                          ${saveBarHtml}
                        </article>
                      `;
                    }

                    const cm = calculateCrewShowMetrics(sh);
                    const owner = getMember(sh.ownerId);
                    const holdBillingBarHtml = sh.isHold ? `
                      <div onclick="ctpActions.toggleHoldBilling('${sh.id}')" style="background-color: ${sh.countHoldForBilling ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; color: ${sh.countHoldForBilling ? 'var(--accent)' : 'var(--warning)'};" class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] cursor-pointer select-none">
                        <span class="text-[10px] font-bold truncate">${sh.countHoldForBilling ? 'Đang tính tiền lịch giữ' : 'Tính tiền lịch giữ (0đ)'}</span>
                        <span class="text-[9.5px] font-extrabold">${sh.countHoldForBilling ? 'ON' : 'OFF'}</span>
                      </div>
                    ` : '';

                    return `
                      <article id="debt-show-card-${escapeHtml(sh.id)}" style="background-color: ${cardBg}; box-shadow: var(--shadow-card);" class="rounded-[18px] overflow-hidden flex flex-col justify-between min-w-0">
                        <div onclick="ownerActions.toggleExpandShow('${sh.id}')" style="background-color: ${headBg};" class="px-3.5 py-3 space-y-1 cursor-pointer select-none">
                          <div class="flex items-center justify-between gap-1.5 min-w-0">
                            <div class="flex items-center gap-1.5 min-w-0 flex-1">
                              <span class="text-[10.5px] font-bold whitespace-nowrap shrink-0" style="color: ${isRowDone ? 'var(--ok)' : 'var(--warning)'};">${dateLabel} <span class="font-semibold opacity-75">(${days}n)</span></span>
                              <span class="opacity-40">·</span>
                              <h4 class="font-extrabold text-[13px] leading-snug truncate">${escapeHtml(displayLocation)}</h4>
                            </div>
                            <span class="text-[12.5px] font-extrabold tracking-tight shrink-0" style="color: ${isCounted && cm.grossCtp > 0 ? 'var(--text-primary)' : 'var(--text-muted)'};">${isCounted ? fmtMoney(cm.grossCtp) : '0đ'}</span>
                          </div>
                          <div class="flex items-center justify-between gap-2 text-[10px] min-w-0" style="color: var(--text-secondary);">
                            <div class="flex items-center gap-1.5 min-w-0 truncate">
                              <span class="px-2 py-[1px] rounded-full text-[9px] font-extrabold shrink-0" style="background-color: var(--bg-surface); color: ${isRowDone ? 'var(--ok)' : 'var(--warning)'};">Đi CTP</span>
                              <span class="shrink-0">Sếp: <b style="color: var(--text-primary);">${escapeHtml(owner.name)}</b></span>
                              ${partnerText ? `<span>•</span><span class="truncate">Đối tác: <b style="color: var(--text-primary);">${escapeHtml(partnerText)}</b></span>` : ''}
                            </div>
                            <span class="shrink-0 inline-flex items-center">${expanded ? DEBT_SVG.chevUp : DEBT_SVG.chevDown}</span>
                          </div>
                        </div>

                        <div class="p-3 flex-1 flex flex-col justify-between gap-2.5">
                          <div class="space-y-2.5">
                            ${holdBillingBarHtml}
                            ${expanded ? `
                              <div class="space-y-2.5">
                                <div style="background-color: var(--bg-subtle);" class="as-debt-status-btns grid grid-cols-2 gap-1 p-1 rounded-[10px]">
                                  ${CREW_CTP_STATUS_OPTIONS.map(s => `<button type="button" onclick="ownerActions.setCrewCtpStatus('${sh.id}', '${s.id}')" style="${getColoredStatusBtnStyle(s.id, cm.meta.ctpStatus === s.id)}" class="py-1.5 px-1.5 rounded-[7px] text-[10px] border-0 truncate cursor-pointer">${escapeHtml(formatCleanStatusLabel(s.label))}</button>`).join('')}
                                </div>
                                <div class="grid grid-cols-3 gap-1.5">
                                  ${taskKeys.map(tk => {
                                    const curTasks = state.ctpItems?.[sh.id]?.tasks || {};
                                    const active = curTasks[tk] !== undefined && curTasks[tk] !== null;
                                    const tVal = active ? curTasks[tk] : getDefaultRateForTask(tk, sh);
                                    return `
                                      <div style="background-color: ${active ? 'var(--accent-soft)' : 'var(--bg-subtle)'};" class="h-7 rounded-[9px] border-0 px-2 flex items-center justify-between gap-1 min-w-0">
                                        <button type="button" onclick="ownerActions.toggleSyncedCtpTask('${sh.id}', '${tk}')" style="color: ${active ? 'var(--accent)' : 'var(--text-secondary)'};" class="text-left text-[10px] truncate cursor-pointer border-0 bg-transparent ${active ? 'font-extrabold shrink-0' : 'font-semibold w-full'}">${taskLabels[tk]}</button>
                                        ${active ? `<input type="text" inputmode="decimal" value="${formatCompactMoneyPlain(tVal)}" onfocus="state.isTypingFinanceInput=true;this.value='${Number(tVal || 0) || ''}';this.select();" oninput="ownerActions.handleSyncedCtpTaskInput('${sh.id}', '${tk}', this)" onblur="ownerActions.finishSyncedCtpTaskInput('${sh.id}', '${tk}', this)" style="color: var(--text-primary);" class="flex-1 min-w-0 bg-transparent text-right font-extrabold text-[10px] focus:outline-none" />` : ''}
                                      </div>
                                    `;
                                  }).join('')}
                                </div>
                              </div>
                            ` : ''}
                          </div>
                          ${expanded ? `
                            <div class="pt-2 flex items-center justify-between text-[10.5px]">
                              <div><span class="text-[9.5px] block" style="color: var(--text-muted);">Tổng bill</span><span class="font-semibold" style="color: ${cm.grossCtp > 0 ? 'var(--accent)' : 'var(--text-muted)'};">${cm.grossCtp.toLocaleString('vi-VN')}đ</span></div>
                              <div class="text-right"><span class="text-[9.5px] block" style="color: var(--text-muted);">Trạng thái</span><span class="text-[11px] font-bold" style="color: ${cm.isSettled ? 'var(--ok)' : 'var(--warning)'};">${cm.isSettled ? 'Hoàn tất ✓' : `Chờ ${cm.pendingCtpDebt.toLocaleString('vi-VN')}đ`}</span></div>
                            </div>
                          ` : `<div class="flex items-center justify-between text-[10px]"><span style="color: var(--text-muted);">Đã thu gọn</span><button type="button" onclick="ownerActions.toggleExpandShow('${sh.id}')" style="color: var(--accent);" class="font-semibold hover:underline cursor-pointer bg-transparent border-0">Mở rộng</button></div>`}
                        </div>
                        ${saveBarHtml}
                      </article>
                    `;
                  }).join('')}
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
