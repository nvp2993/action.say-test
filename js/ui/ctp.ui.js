import { state } from '../state/store.js';
import { escapeHtml, getShowDays, getMember, formatCompactMoneyPlain, buildVietQrUrl, getBankName } from '../utils/helpers.js';
import { getVisiblePartnerText } from '../services/show.service.js';
import { getCombinedCtpShows, getDefaultRateForTask, ensureOwnerFinRecord, getMemberExtrasForShow } from '../services/finance.service.js';
import { renderUnifiedDateBarHtml } from './header.ui.js';

const CTP_SVG = {
  briefcase: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
  receipt: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>`,
  save: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
  bolt: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
  plus: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`,
  camera: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  copy: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  empty: `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/></svg>`
};
import { state } from '../state/store.js';
import { escapeHtml, getShowDays, getMember, formatCompactMoneyPlain, buildVietQrUrl, getBankName } from '../utils/helpers.js';
import { getVisiblePartnerText } from '../services/show.service.js';
import { getCombinedCtpShows, getDefaultRateForTask, ensureOwnerFinRecord, getMemberExtrasForShow } from '../services/finance.service.js';
import { renderUnifiedDateBarHtml } from './header.ui.js';

const CTP_SVG = {
  briefcase: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
  receipt: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>`,
  save: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
  bolt: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
  plus: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`,
  camera: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  copy: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  empty: `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/></svg>`
};

function getEyeIconSvg(isHidden) {
  if (isHidden) {
    return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;
  }
  return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

function cleanHoldTitle(loc) {
  return String(loc || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim();
}

function formatShowDateRange(sh, days) {
  const parseIso = (raw) => {
    const m = String(raw || '').trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  };
  const start = parseIso(sh?.startDate);
  if (!start) return '';
  const totalDays = Math.max(1, Number(days || getShowDays(sh) || 1));
  let end = parseIso(sh?.endDate);
  if (!end) {
    const dt = new Date(start.y, start.m - 1, start.d + totalDays - 1);
    end = { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
  }
  if (totalDays <= 1 || (start.d === end.d && start.m === end.m && start.y === end.y)) {
    return `${start.d}/${start.m}`;
  }
  if (start.m === end.m && start.y === end.y) {
    return `${start.d}-${end.d}/${start.m}`;
  }
  return `${start.d}/${start.m}-${end.d}/${end.month || end.m}`;
}

export function renderCtpTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid);
  const shows = getCombinedCtpShows();
  const hide = Boolean(state.hideMoneyMode);
  const fmtMoney = (n) => (hide ? '••••••đ' : `${Number(n || 0).toLocaleString('vi-VN')}đ`);

  const taskKeys = ['quay', 'dung', 'chup', 'lamhinh', 'flycam', 'gimbal'];
  const taskLabels = { quay: 'Quay', dung: 'Dựng', chup: 'Chụp', lamhinh: 'Hình', flycam: 'Flycam', gimbal: 'Gimbal' };

  // Tính tổng toàn kỳ & gom theo Chủ show cho bộ lọc
  const ownerSet = new Map();
  let grandTotal = 0;
  let totalExtra = 0;
  let unpaidTotal = 0;
  let settledTotal = 0;
  let settledCount = 0;

  shows.forEach(sh => {
    if (sh.ownerId) {
      const om = getMember(sh.ownerId);
      if (!ownerSet.has(sh.ownerId)) ownerSet.set(sh.ownerId, om.name);
    }
    if (sh?.isHold && !sh?.countHoldForBilling) return;
    const it = state.ctpItems?.[sh.id] || { tasks: {}, extras: [] };
    const myExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
    const taskSum = Object.entries(it.tasks || {}).reduce((s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
    const extraSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
    const rowSum = taskSum + extraSum;
    grandTotal += rowSum;
    totalExtra += extraSum;

    const isSettled = ensureOwnerFinRecord(sh)?.crewMemberMeta?.[uid]?.ctpStatus === 'settled';
    if (isSettled) {
      settledTotal += rowSum;
      settledCount++;
    } else {
      unpaidTotal += rowSum;
    }
  });

  const ownerOptions = Array.from(new Set([
    ...(state.members || []).map(m => m.id),
    ...ownerSet.keys()
  ])).map(id => getMember(id));

  return `
    <div style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary);" class="flex-1 flex flex-col min-h-0 min-w-0 text-xs tabular-nums">
      <!-- Header nhỏ của tab CTP -->
      <div style="background-color: var(--bg-surface);" class="as-ctp-header-shell px-2.5 sm:px-3 py-1.5 sm:py-2 shrink-0 space-y-1.5">
        <div class="as-ctp-top-bar flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0 shrink-0">
            <span class="w-[3px] h-3.5 rounded-full shrink-0" style="background: var(--accent-grad);"></span>
            ${CTP_SVG.briefcase}
            <span class="as-ctp-title font-bold text-xs uppercase tracking-tight truncate">CTP (${escapeHtml(curMem.name)})</span>
          </div>

          <div class="as-ctp-inline-controls flex items-center gap-1.5 min-w-0 justify-end">
            <select
              onchange="ctpActions.setOwner(this.value)"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="h-6 px-2 rounded-[8px] border-0 text-[10.5px] font-bold focus:outline-none max-w-[138px] cursor-pointer"
            >
              <option value="all" ${state.ctpOwnerId === 'all' ? 'selected' : ''}>Tất cả Chủ show</option>
              ${ownerOptions.map(om => `<option value="${escapeHtml(om.id)}" ${state.ctpOwnerId === om.id ? 'selected' : ''}>Sếp ${escapeHtml(om.name)}</option>`).join('')}
            </select>

            <button
              type="button"
              onclick="appActions.toggleHideMoneyMode()"
              title="${hide ? 'Hiện tiền' : 'Ẩn tiền'}"
              aria-label="${hide ? 'Hiện tiền' : 'Ẩn tiền'}"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="as-hide-money-btn h-6 px-2 rounded-[8px] text-[10.5px] font-semibold transition inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer border-0"
            >
              ${getEyeIconSvg(hide)}
              <span class="as-hide-money-label hidden sm:inline">${hide ? 'Hiện tiền' : 'Ẩn tiền'}</span>
            </button>
          </div>
        </div>

        <div>${renderUnifiedDateBarHtml('ctp')}</div>
      </div>

      <!-- Thân 2 cột Desktop / 1 cột Mobile -->
      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]">
        <!-- Sidebar Desktop -->
        <aside style="background-color: var(--bg-subtle);" class="hidden lg:flex flex-col gap-3 p-3.5 overflow-y-auto custom-scroll">
          <div class="as-humind-card p-3.5 rounded-[16px] space-y-2.5">
            <div style="border-color: var(--border-subtle);" class="flex items-center justify-between pb-2 border-b">
              <span class="font-bold text-[11px]">Tổng hợp Tháng ${state.ctpMonth}/${state.selectedYear}</span>
              <span style="background-color: var(--accent-soft); color: var(--accent);" class="px-2 py-0.5 rounded-full font-bold text-[9.5px]">${shows.length} show</span>
            </div>
            <div class="space-y-1.5 text-[11px]">
              <div class="flex items-center justify-between"><span style="color: var(--text-secondary);">Tổng bill CTP</span><span class="font-extrabold">${fmtMoney(grandTotal)}</span></div>
              <div class="flex items-center justify-between"><span style="color: var(--text-secondary);">Phát sinh</span><span class="font-bold">${fmtMoney(totalExtra)}</span></div>
              <div class="flex items-center justify-between"><span style="color: var(--text-secondary);">Chưa nhận</span><span class="font-extrabold" style="color: var(--warning);">${fmtMoney(unpaidTotal)}</span></div>
              <div class="flex items-center justify-between"><span style="color: var(--text-secondary);">Đã nhận (${settledCount})</span><span class="font-extrabold" style="color: var(--ok);">${fmtMoney(settledTotal)}</span></div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="ctpActions.autoFillFromRoles()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-9 px-2.5 rounded-[11px] font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer border-0 shadow-xs">
              ${CTP_SVG.bolt}<span>Tự điền vai</span>
            </button>
            <button type="button" onclick="ctpActions.openAddCustomShowModal()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-9 px-2.5 rounded-[11px] font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer border-0 shadow-xs">
              ${CTP_SVG.plus}<span>Show ngoài</span>
            </button>
          </div>

          <button
            type="button"
            onclick="ctpActions.generateBill()"
            style="background: var(--accent-grad);"
            class="mt-auto w-full h-11 px-3 rounded-[13px] text-white font-extrabold text-[12px] uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer border-0"
          >
            ${CTP_SVG.receipt}<span>LỤM CTP</span>
          </button>
        </aside>

        <!-- Danh sách thẻ show CTP -->
        <div
          id="ctp-shows-scroll-list"
          style="-webkit-overflow-scrolling: touch; background-color: var(--bg-canvas);"
          class="flex-1 min-h-0 overflow-y-auto custom-scroll px-2.5 sm:px-3.5"
        >
          <div class="max-w-[1380px] mx-auto space-y-2.5 pt-2">
            <!-- 4 ô thống kê -->
            <div onclick="appActions.toggleHideMoneyMode()" class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 cursor-pointer">
              <div style="background: var(--hero-bg); box-shadow: var(--shadow-card);" class="px-3 py-2 rounded-[14px] flex flex-col justify-between gap-0.5">
                <span class="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-300 truncate">Tổng bill CTP</span>
                <span id="ctp-grand-total-display" class="font-extrabold text-[14px] sm:text-[15px] text-white truncate">${fmtMoney(grandTotal)}</span>
              </div>
              <div style="background: var(--bg-surface); box-shadow: var(--shadow-card);" class="px-3 py-2 rounded-[14px] flex flex-col justify-between gap-0.5">
                <span class="text-[9.5px] font-semibold uppercase tracking-wide truncate" style="color: var(--text-secondary);">Chi phí phát sinh</span>
                <span id="ctp-extra-total-display" class="font-extrabold text-[14px] sm:text-[15px] truncate" style="color: var(--text-primary);">${fmtMoney(totalExtra)}</span>
              </div>
              <div style="background: var(--bg-surface); box-shadow: var(--shadow-card);" class="px-3 py-2 rounded-[14px] flex flex-col justify-between gap-0.5">
                <span class="text-[9.5px] font-semibold uppercase tracking-wide truncate" style="color: var(--text-secondary);">CTP chưa nhận</span>
                <span id="ctp-unpaid-total-display" class="font-extrabold text-[14px] sm:text-[15px] truncate" style="color: var(--warning);">${fmtMoney(unpaidTotal)}</span>
              </div>
              <div style="background: var(--bg-surface); box-shadow: var(--shadow-card);" class="px-3 py-2 rounded-[14px] flex flex-col justify-between gap-0.5">
                <span class="text-[9.5px] font-semibold uppercase tracking-wide truncate" style="color: var(--text-secondary);">CTP đã nhận</span>
                <span id="ctp-settled-total-display" class="font-extrabold text-[14px] sm:text-[15px] truncate" style="color: var(--ok);">${fmtMoney(settledTotal)}</span>
              </div>
            </div>

            <!-- Thanh thao tác nhanh Mobile -->
            <div class="flex lg:hidden items-center justify-between gap-2">
              <button type="button" onclick="ctpActions.autoFillFromRoles()" style="background-color: var(--bg-surface); color: var(--text-primary); box-shadow: var(--shadow-card);" class="flex-1 h-8 px-2.5 rounded-[10px] font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer border-0">
                ${CTP_SVG.bolt}<span>Tự điền vai trò</span>
              </button>
              <button type="button" onclick="ctpActions.openAddCustomShowModal()" style="background-color: var(--bg-surface); color: var(--text-primary); box-shadow: var(--shadow-card);" class="flex-1 h-8 px-2.5 rounded-[10px] font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer border-0">
                ${CTP_SVG.plus}<span>Note Show Ngoài</span>
              </button>
            </div>

            ${shows.length === 0 ? `
              <div class="as-humind-card text-center py-10 rounded-[18px] mx-auto max-w-sm space-y-2.5 p-4">
                <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="w-10 h-10 mx-auto rounded-[10px] flex items-center justify-center">${CTP_SVG.empty}</div>
                <div class="font-bold text-xs">Tháng ${state.ctpMonth}/${state.selectedYear} chưa có show CTP nào</div>
                <button type="button" onclick="ctpActions.openAddCustomShowModal()" style="background: var(--accent-grad);" class="h-8 px-4 rounded-[10px] text-white font-bold text-[11px] border-0 cursor-pointer">+ Note Show Ngoài</button>
              </div>
            ` : `
              <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 items-stretch">
                ${shows.map(sh => {
                  const days = Math.max(1, Number(getShowDays(sh) || 1));
                  const dateLabel = formatShowDateRange(sh, days);
                  const owner = getMember(sh.ownerId);
                  const partnerText = getVisiblePartnerText(sh);
                  const displayLocation = sh.isHold ? cleanHoldTitle(sh.location) : sh.location;
                  const it = state.ctpItems?.[sh.id] || { tasks: {}, extras: [] };
                  const curTasks = it.tasks || {};
                  const myExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
                  const taskSum = Object.entries(curTasks).reduce((s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
                  const extraSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
                  const showTotal = (sh.isHold && !sh.countHoldForBilling) ? 0 : (taskSum + extraSum);

                  const isSettled = ensureOwnerFinRecord(sh)?.crewMemberMeta?.[uid]?.ctpStatus === 'settled';
                  const isDirty = Boolean(state.ctpDirtyShows?.[sh.id]);
                  const headBg = sh.isHold
                    ? 'var(--warning-soft)'
                    : isSettled
                      ? 'var(--ok-soft)'
                      : 'var(--accent-soft)';
                  const headAccent = sh.isHold ? 'var(--warning)' : isSettled ? 'var(--ok)' : 'var(--accent)';

                  return `
                    <article style="background-color: var(--bg-surface); box-shadow: var(--shadow-card);" class="rounded-[18px] overflow-hidden flex flex-col justify-between min-w-0">
                      <!-- Header thẻ show: chỉ hiển thị 1 tổng tiền duy nhất góc phải -->
                      <div style="background-color: ${headBg};" class="px-3.5 py-2.5 flex items-start justify-between gap-2">
                        <div class="min-w-0 flex-1 space-y-0.5">
                          <div class="flex items-center gap-1.5 text-[10.5px] font-bold flex-wrap">
                            <span style="color: ${headAccent};">${escapeHtml(dateLabel)} (${days}n)</span>
                            <span class="opacity-40">·</span>
                            <span style="color: var(--text-secondary);">Sếp ${escapeHtml(owner.name)}</span>
                            ${partnerText ? `<span class="opacity-40">·</span><span class="truncate" style="color: var(--text-secondary);">${escapeHtml(partnerText)}</span>` : ''}
                          </div>
                          <h4 class="font-extrabold text-[14px] leading-snug truncate" style="color: var(--text-primary);">${escapeHtml(displayLocation)}</h4>
                        </div>
                        <div class="flex flex-col items-end gap-1 shrink-0">
                          <span id="ctp-show-total-${escapeHtml(sh.id)}" class="font-extrabold text-[13.5px] tracking-tight" style="color: ${showTotal > 0 ? headAccent : 'var(--text-muted)'};">${fmtMoney(showTotal)}</span>
                          <div class="flex items-center gap-1">
                            <span style="background-color: var(--bg-surface); color: ${isSettled ? 'var(--ok)' : 'var(--text-secondary)'};" class="px-2 py-[1px] rounded-full text-[9.5px] font-extrabold">${isSettled ? 'Đã nhận' : 'Chờ trả'}</span>
                            ${sh.isCustomCtp ? `<button type="button" onclick="ctpActions.removeCustomShow('${escapeHtml(sh.id)}')" style="background-color: var(--danger-soft); color: var(--danger);" class="px-1.5 py-[1px] rounded-full text-[9px] font-bold border-0 cursor-pointer">Xóa</button>` : ''}
                          </div>
                        </div>
                      </div>

                      <!-- Nội dung nhiệm vụ & phát sinh -->
                      <div class="p-3 space-y-2.5 flex-1">
                        ${sh.isHold ? `
                          <div onclick="ctpActions.toggleHoldBilling('${escapeHtml(sh.id)}')" style="background-color: ${sh.countHoldForBilling ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; color: ${sh.countHoldForBilling ? 'var(--accent)' : 'var(--warning)'};" class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] cursor-pointer select-none">
                            <span class="text-[10px] font-bold truncate">${sh.countHoldForBilling ? 'Đang tính tiền lịch giữ' : 'Tính tiền lịch giữ (0đ)'}</span>
                            <span class="text-[9.5px] font-extrabold">${sh.countHoldForBilling ? 'ON' : 'OFF'}</span>
                          </div>
                        ` : ''}

                        <div class="space-y-1.5">
                          <span class="text-[9.5px] font-bold uppercase tracking-wider block" style="color: var(--text-muted);">Nhiệm vụ</span>
                          <div class="grid grid-cols-3 gap-1.5">
                            ${taskKeys.map(tk => {
                              const active = curTasks[tk] !== undefined && curTasks[tk] !== null;
                              const tVal = active ? curTasks[tk] : getDefaultRateForTask(tk, sh);
                              return `
                                <div style="background-color: ${active ? 'var(--accent-soft)' : 'var(--bg-subtle)'};" class="h-8 rounded-[9px] px-2 flex items-center justify-between gap-1 min-w-0">
                                  <button type="button" onclick="ctpActions.toggleTask('${escapeHtml(sh.id)}', '${tk}')" style="color: ${active ? 'var(--accent)' : 'var(--text-secondary)'};" class="text-left text-[10.5px] truncate cursor-pointer border-0 bg-transparent p-0 ${active ? 'font-extrabold shrink-0' : 'font-semibold w-full'}">${taskLabels[tk]}</button>
                                  ${active ? `<input type="text" inputmode="decimal" value="${formatCompactMoneyPlain(tVal)}" onfocus="state.isTypingFinanceInput=true;this.value='${Number(tVal || 0) || ''}';this.select();" oninput="ctpActions.handleTaskPriceInput('${escapeHtml(sh.id)}', '${tk}', this)" onblur="ctpActions.finishTaskPriceInput('${escapeHtml(sh.id)}', '${tk}', this)" style="color: var(--text-primary);" class="flex-1 min-w-0 bg-transparent text-right font-extrabold text-[10.5px] focus:outline-none border-0" />` : ''}
                                </div>
                              `;
                            }).join('')}
                          </div>
                        </div>

                        <div class="space-y-1.5 pt-0.5">
                          <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5">
                              <span class="text-[9.5px] font-bold uppercase tracking-wider" style="color: var(--text-muted);">Phát sinh</span>
                              ${myExtras.length > 0 ? `<span id="ctp-show-extra-sum-${escapeHtml(sh.id)}" class="text-[10px] font-extrabold" style="color: var(--accent);">${extraSum.toLocaleString('vi-VN')}đ</span>` : ''}
                            </div>
                            <button type="button" onclick="ctpActions.addExtraItem('${escapeHtml(sh.id)}')" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-6 px-2 rounded-[7px] border-0 text-[10px] font-bold cursor-pointer">+ Thêm</button>
                          </div>

                          ${myExtras.length === 0 ? `
                            <div class="text-[10.5px]" style="color: var(--text-muted);">Không có phát sinh</div>
                          ` : `
                            <ul class="space-y-1">
                              ${myExtras.map((ex, idx) => {
                                const rowKey = `${sh.id}_${ex.id || idx}`;
                                const isEditing = state.ctpEditingExtraKey === rowKey;
                                if (isEditing) {
                                  return `
                                    <li class="flex items-center gap-1">
                                      <div style="background-color: var(--bg-subtle);" class="flex-1 min-w-0 flex items-center gap-1 p-1 rounded-[8px]">
                                        <input id="ctp-extra-name-${escapeHtml(rowKey)}" type="text" value="${escapeHtml(ex.name || '')}" oninput="ctpActions.saveExtraField('${escapeHtml(sh.id)}', ${idx}, 'name', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ctpActions.finishEditExtra();}" placeholder="Khoản chi..." style="background-color: var(--bg-surface); color: var(--text-primary);" class="flex-1 min-w-0 h-6 px-2 rounded-[6px] border-0 text-[10.5px] font-semibold focus:outline-none" />
                                        <input type="text" inputmode="decimal" value="${ex.amount ? Number(ex.amount) : ''}" oninput="ctpActions.saveExtraField('${escapeHtml(sh.id)}', ${idx}, 'amount', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ctpActions.finishEditExtra();}" placeholder="100k" style="background-color: var(--bg-surface); color: var(--accent);" class="w-16 shrink-0 h-6 px-1.5 rounded-[6px] border-0 text-[10.5px] font-extrabold text-right focus:outline-none" />
                                      </div>
                                      <button type="button" onclick="ctpActions.finishEditExtra()" style="color: var(--accent);" class="px-1.5 font-extrabold text-[10.5px] bg-transparent border-0 cursor-pointer">Lưu</button>
                                      <button type="button" onclick="ctpActions.removeExtraItem('${escapeHtml(sh.id)}', ${idx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="px-1 font-bold text-[10.5px] bg-transparent border-0 cursor-pointer">✕</button>
                                    </li>
                                  `;
                                }
                                return `
                                  <li class="flex items-center justify-between gap-2 py-0.5 text-[11px]">
                                    <div class="min-w-0 flex items-center gap-1.5 flex-1">
                                      <span class="font-semibold truncate">${escapeHtml(ex.name || 'Phát sinh')}</span>
                                      <span style="color: var(--text-muted);">—</span>
                                      <span class="font-extrabold shrink-0" style="color: var(--accent);">${Number(ex.amount || 0).toLocaleString('vi-VN')}đ</span>
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">
                                      <button type="button" onclick="ctpActions.startEditExtra('${escapeHtml(rowKey)}', '${escapeHtml(sh.id)}', '${escapeHtml(ex.id || '')}')" style="color: var(--text-secondary);" class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-transparent border-0 cursor-pointer">Sửa</button>
                                      <button type="button" onclick="ctpActions.removeExtraItem('${escapeHtml(sh.id)}', ${idx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="px-1 text-[10px] font-bold bg-transparent border-0 cursor-pointer">✕</button>
                                    </div>
                                  </li>
                                `;
                              }).join('')}
                            </ul>
                          `}
                        </div>
                      </div>

                      <!-- Thanh lưu riêng cho thẻ khi có thay đổi -->
                      <div id="ctp-save-show-bar-${escapeHtml(sh.id)}" style="background-color: var(--accent-soft);" class="${isDirty ? 'flex' : 'hidden'} items-center justify-between gap-2 px-3.5 py-2">
                        <span class="text-[10px] font-bold truncate" style="color: var(--accent);">Có thay đổi chưa lưu</span>
                        <button type="button" onclick="ctpActions.saveShowCtp('${escapeHtml(sh.id)}')" style="background: var(--accent-grad);" class="h-6 px-3 rounded-[8px] text-white font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer border-0 shrink-0">${CTP_SVG.save}<span>Lưu</span></button>
                      </div>
                    </article>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        </div>
      </div>

      <!-- Nút LỤM CTP ở dưới đáy trên Mobile (nằm trên Bottom Nav, tự hạ êm khi cuộn xuống) -->
      <div class="as-ctp-lum-dock lg:hidden pointer-events-none">
        <button
          type="button"
          onclick="ctpActions.generateBill()"
          style="background: var(--accent-grad); box-shadow: 0 12px 26px -10px rgba(234, 88, 12, 0.65);"
          class="pointer-events-auto w-full h-11 rounded-[14px] text-white font-extrabold text-[12px] uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer border-0 active:scale-[0.98] transition"
        >
          ${CTP_SVG.receipt}
          <span>LỤM CTP</span>
        </button>
      </div>
    </div>
  `;
}

export function renderCtpBillModalHtml() {
  const bm = state.ctpBillModal;
  if (!bm) return '';

  const uid = state.currentUserId;
  const prof = state.memberProfiles?.[uid] || {};
  const bankHolderName = (state.officialLegalNames?.[uid] || prof.fullName || bm.memberName || '').trim().toUpperCase();
  const qrUrl = prof.bankAcc ? buildVietQrUrl(prof.bankBin, prof.bankAcc) : '';
  const fmt = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;

  // Chuẩn hóa danh sách dòng + xác định trạng thái Đã nhận / Chờ trả cho 3 ô tổng
  const combinedShows = getCombinedCtpShows();
  const showById = new Map((combinedShows || []).map(s => [s.id, s]));
  const rawRows = Array.isArray(bm.rows) ? bm.rows : [];

  const enrichedRows = rawRows.map((r, idx) => {
    const sh = r.showId ? showById.get(r.showId) : null;
    const isSettled = typeof r.isSettled === 'boolean'
      ? r.isSettled
      : Boolean(sh && ensureOwnerFinRecord(sh)?.crewMemberMeta?.[uid]?.ctpStatus === 'settled');
    const lines = [
      ...(Array.isArray(r.taskBulletsCompact) ? r.taskBulletsCompact : []),
      ...(Array.isArray(r.extraBulletsCompact) ? r.extraBulletsCompact : [])
    ].filter(Boolean);
    const mobileInlineDetails = lines
      .map(line => String(line).replace(/^\s*[-•]\s*/, '').trim())
      .filter(Boolean)
      .join(' • ');

    return {
      ...r,
      stt: r.stt ?? (idx + 1),
      showSum: Number(r.showSum) || 0,
      isSettled,
      lines,
      mobileInlineDetails
    };
  });

  const totalBill = enrichedRows.length > 0
    ? enrichedRows.reduce((s, r) => s + r.showSum, 0)
    : (Number(bm.total) || 0);
  const settledSum = enrichedRows.filter(r => r.isSettled).reduce((s, r) => s + r.showSum, 0);
  const unpaidSum = Math.max(0, totalBill - settledSum);

  return `
    <div
      onclick="ctpActions.closeBillModal()"
      style="font-family: var(--app-font);"
      class="as-backdrop-anim fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 tabular-nums"
    >
      <div
        onclick="event.stopPropagation()"
        id="ctp-bill-capture-area"
        style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.55);"
        class="as-sheet-slide-up w-full max-w-2xl rounded-t-[26px] sm:rounded-[22px] flex flex-col max-h-[90dvh] overflow-hidden text-[11.5px]"
      >
        <!-- Header -->
        <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="flex items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 border-b shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span style="background: var(--accent-grad);" class="px-2.5 py-1 rounded-full text-[9.5px] font-extrabold text-white uppercase shrink-0">BILL CTP</span>
            <div class="min-w-0">
              <h3 class="font-extrabold text-[14px] leading-tight truncate">Bảng CTP Tháng ${bm.month}/${state.selectedYear}</h3>
              <p style="color: var(--text-secondary);" class="text-[10.5px] font-medium mt-0.5 truncate">
                ${escapeHtml(bm.memberName)} • Chủ show: <b style="color: var(--text-primary);">${escapeHtml(bm.ownerTitle)}</b>
              </p>
            </div>
          </div>
          <button
            type="button"
            onclick="ctpActions.closeBillModal()"
            aria-label="Đóng"
            style="background-color: var(--bg-surface); color: var(--text-secondary);"
            class="w-8 h-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer transition"
          >${CTP_SVG.close}</button>
        </div>

        <!-- Body: Danh sách (Mobile thẻ / Desktop bảng mỗi nhiệm vụ 1 dòng) → 3 ô tổng → Mã VietQR -->
        <div style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-4 sm:p-5 space-y-3">
          ${enrichedRows.length === 0 ? `
            <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="py-8 text-center rounded-[14px] text-[12px]">
              Chưa có show CTP nào trong kỳ này.
            </div>
          ` : `
            <!-- MOBILE (< 640px): Dạng thẻ gọn 100% vừa màn hình, không cắt cột -->
            <div class="sm:hidden space-y-1.5">
              ${enrichedRows.map(r => `
                <div style="background-color: var(--bg-subtle);" class="px-3 py-2.5 rounded-[13px] space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-[5px] shrink-0" style="background-color: var(--bg-surface); color: var(--text-muted);">#${r.stt}</span>
                      <span class="text-[11px] font-bold shrink-0" style="color: var(--accent);">${escapeHtml(r.dateLabel)}</span>
                      <span class="text-[12px] font-extrabold truncate" style="color: var(--text-primary);">${escapeHtml(r.location)}</span>
                    </div>
                    <span class="text-[12.5px] font-extrabold shrink-0" style="color: ${r.showSum > 0 ? (r.isSettled ? 'var(--ok)' : 'var(--accent)') : 'var(--text-muted)'};">
                      ${fmt(r.showSum)}
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-2 text-[10.5px]">
                    <span class="truncate" style="color: var(--text-secondary);">${escapeHtml(r.mobileInlineDetails || 'Chưa nhập nhiệm vụ')}</span>
                    ${r.isSettled ? `<span class="px-1.5 py-[1px] rounded-full text-[9px] font-extrabold shrink-0" style="background-color: var(--ok-soft); color: var(--ok);">Đã nhận</span>` : ''}
                  </div>
                </div>
              `).join('')}
            </div>

            <!-- DESKTOP (>= 640px): Dạng bảng thoáng sắc nét — mỗi nhiệm vụ 1 dòng như cũ -->
            <div style="background-color: var(--bg-subtle);" class="hidden sm:block rounded-[14px] overflow-hidden">
              <table class="w-full border-collapse text-[11.5px]">
                <thead style="color: var(--text-muted); border-bottom: 1px solid var(--border-subtle);" class="font-bold">
                  <tr>
                    <th class="py-2.5 px-3 text-center w-10">STT</th>
                    <th class="py-2.5 px-2.5 text-center w-24">Ngày</th>
                    <th class="py-2.5 px-3 text-left">Show</th>
                    <th class="py-2.5 px-3 text-left">Chi tiết</th>
                    <th class="py-2.5 px-3.5 text-right w-28">Tổng</th>
                  </tr>
                </thead>
                <tbody style="background-color: var(--bg-surface);">
                  ${enrichedRows.map(r => `
                    <tr style="border-top: 1px solid var(--border-subtle);">
                      <td class="py-2 px-3 text-center font-semibold align-top" style="color: var(--text-muted);">${r.stt}</td>
                      <td class="py-2 px-2.5 text-center font-bold whitespace-nowrap align-top">${escapeHtml(r.dateLabel)}</td>
                      <td class="py-2 px-3 font-bold align-top">${escapeHtml(r.location)}</td>
                      <td class="py-2 px-3 text-[11px] leading-snug align-top space-y-0.5" style="color: var(--text-secondary);">
                        ${r.lines.length > 0
                          ? r.lines.map(line => `<div>${escapeHtml(line)}</div>`).join('')
                          : `<div style="color: var(--text-muted);">-</div>`
                        }
                      </td>
                      <td class="py-2 px-3.5 text-right font-extrabold whitespace-nowrap align-top" style="color: ${r.showSum > 0 ? (r.isSettled ? 'var(--ok)' : 'var(--accent)') : 'var(--text-muted)'};">${fmt(r.showSum)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}

          <!-- 3 ô tổng nằm dưới danh sách, ngay phía trên mã VietQR -->
          <div class="grid grid-cols-3 gap-2">
            <div style="background-color: var(--bg-subtle);" class="px-2.5 py-2 rounded-[12px]">
              <div class="text-[9.5px] font-bold uppercase" style="color: var(--text-muted);">Tổng bill</div>
              <div class="text-[12.5px] sm:text-[13.5px] font-extrabold mt-0.5 truncate" style="color: var(--accent);">${fmt(totalBill)}</div>
            </div>
            <div style="background-color: var(--ok-soft);" class="px-2.5 py-2 rounded-[12px]">
              <div class="text-[9.5px] font-bold uppercase" style="color: var(--ok);">Đã nhận</div>
              <div class="text-[12.5px] sm:text-[13.5px] font-extrabold mt-0.5 truncate" style="color: var(--ok);">${fmt(settledSum)}</div>
            </div>
            <div style="background-color: var(--warning-soft);" class="px-2.5 py-2 rounded-[12px]">
              <div class="text-[9.5px] font-bold uppercase" style="color: var(--warning);">Chờ trả</div>
              <div class="text-[12.5px] sm:text-[13.5px] font-extrabold mt-0.5 truncate" style="color: var(--warning);">${fmt(unpaidSum)}</div>
            </div>
          </div>

          ${qrUrl ? `
            <div style="background-color: var(--bg-subtle);" class="flex items-center justify-between gap-3 p-3 rounded-[16px]">
              <div class="text-[11px] space-y-0.5 min-w-0">
                <div class="font-extrabold uppercase tracking-wide text-[10px]" style="color: var(--text-muted);">Chuyển khoản VietQR</div>
                <div style="color: var(--text-secondary);" class="truncate">Ngân hàng: <b style="color: var(--text-primary);">${escapeHtml(getBankName(prof.bankBin))}</b></div>
                <div style="color: var(--text-secondary);" class="truncate">Chủ TK: <b class="uppercase" style="color: var(--text-primary);">${escapeHtml(bankHolderName)}</b></div>
                <div style="color: var(--text-secondary);" class="truncate">Số TK: <b style="color: var(--accent);">${escapeHtml(prof.bankAcc)}</b></div>
              </div>
              <img src="${qrUrl}" alt="VietQR" class="vietqr-img-el w-20 h-20 sm:w-24 sm:h-24 object-contain bg-white p-1.5 rounded-[12px] shrink-0" />
            </div>
          ` : ''}
        </div>

        <!-- Footer hành động -->
        <div style="padding-bottom: max(12px, env(safe-area-inset-bottom)); background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-4 sm:px-5 pt-3 border-t grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
          <button type="button" onclick="ctpActions.captureBillImage()" style="background: var(--accent-grad);" class="h-10 rounded-[12px] border-0 text-white font-extrabold text-[11.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer">${CTP_SVG.camera}<span>Xuất Ảnh</span></button>
          <button type="button" onclick="ctpActions.copyBillText()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 rounded-[12px] border-0 font-bold text-[11.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer">${CTP_SVG.copy}<span>Copy Zalo</span></button>
          <button type="button" onclick="ctpActions.copyExcelTable()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 rounded-[12px] border-0 font-bold text-[11.5px] cursor-pointer">Copy Bảng</button>
          <button type="button" onclick="ctpActions.exportBillExcelFile()" style="background-color: var(--ok-soft); color: var(--ok);" class="h-10 rounded-[12px] border-0 font-extrabold text-[11.5px] cursor-pointer">Tải Excel</button>
        </div>
      </div>
    </div>
  `;
}
function getEyeIconSvg(isHidden) {
  if (isHidden) {
    return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;
  }
  return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

function cleanHoldTitle(loc) {
  return String(loc || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim();
}

function formatShowDateRange(sh, days) {
  const parseIso = (raw) => {
    const m = String(raw || '').trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  };
  const start = parseIso(sh?.startDate);
  if (!start) return '';
  const totalDays = Math.max(1, Number(days || getShowDays(sh) || 1));
  let end = parseIso(sh?.endDate);
  if (!end) {
    const dt = new Date(start.y, start.m - 1, start.d + totalDays - 1);
    end = { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
  }
  if (totalDays <= 1 || (start.d === end.d && start.m === end.m && start.y === end.y)) {
    return `${start.d}/${start.m}`;
  }
  if (start.m === end.m && start.y === end.y) {
    return `${start.d}-${end.d}/${start.m}`;
  }
  return `${start.d}/${start.m}-${end.d}/${end.m}`;
}

export function renderCtpTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid);
  const shows = getCombinedCtpShows();
  const hide = Boolean(state.hideMoneyMode);
  const fmtMoney = (n) => (hide ? '••••••đ' : `${Number(n || 0).toLocaleString('vi-VN')}đ`);

  const taskKeys = ['quay', 'dung', 'chup', 'lamhinh', 'flycam', 'gimbal'];
  const taskLabels = { quay: 'Quay', dung: 'Dựng', chup: 'Chụp', lamhinh: 'Hình', flycam: 'Flycam', gimbal: 'Gimbal' };

  // Tính tổng toàn kỳ & gom theo Chủ show cho bộ lọc
  const ownerSet = new Map();
  let grandTotal = 0;
  let totalExtra = 0;
  let unpaidTotal = 0;
  let settledTotal = 0;
  let settledCount = 0;

  shows.forEach(sh => {
    if (sh.ownerId) {
      const om = getMember(sh.ownerId);
      if (!ownerSet.has(sh.ownerId)) ownerSet.set(sh.ownerId, om.name);
    }
    if (sh?.isHold && !sh?.countHoldForBilling) return;
    const it = state.ctpItems?.[sh.id] || { tasks: {}, extras: [] };
    const myExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
    const taskSum = Object.entries(it.tasks || {}).reduce((s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
    const extraSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
    const rowSum = taskSum + extraSum;
    grandTotal += rowSum;
    totalExtra += extraSum;

    const isSettled = ensureOwnerFinRecord(sh)?.crewMemberMeta?.[uid]?.ctpStatus === 'settled';
    if (isSettled) {
      settledTotal += rowSum;
      settledCount++;
    } else {
      unpaidTotal += rowSum;
    }
  });

  const ownerOptions = Array.from(new Set([
    ...(state.members || []).map(m => m.id),
    ...ownerSet.keys()
  ])).map(id => getMember(id));

  return `
    <div style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary);" class="flex-1 flex flex-col min-h-0 min-w-0 text-xs tabular-nums">
      <!-- Header nhỏ của tab CTP -->
      <div style="background-color: var(--bg-surface);" class="as-ctp-header-shell px-2.5 sm:px-3 py-1.5 sm:py-2 shrink-0 space-y-1.5">
        <div class="as-ctp-top-bar flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0 shrink-0">
            <span class="w-[3px] h-3.5 rounded-full shrink-0" style="background: var(--accent-grad);"></span>
            ${CTP_SVG.briefcase}
            <span class="as-ctp-title font-bold text-xs uppercase tracking-tight truncate">CTP (${escapeHtml(curMem.name)})</span>
          </div>

          <div class="as-ctp-inline-controls flex items-center gap-1.5 min-w-0 justify-end">
            <select
              onchange="ctpActions.setOwner(this.value)"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="h-6 px-2 rounded-[8px] border-0 text-[10.5px] font-bold focus:outline-none max-w-[138px] cursor-pointer"
            >
              <option value="all" ${state.ctpOwnerId === 'all' ? 'selected' : ''}>Tất cả Chủ show</option>
              ${ownerOptions.map(om => `<option value="${escapeHtml(om.id)}" ${state.ctpOwnerId === om.id ? 'selected' : ''}>Sếp ${escapeHtml(om.name)}</option>`).join('')}
            </select>

            <button
              type="button"
              onclick="appActions.toggleHideMoneyMode()"
              title="${hide ? 'Hiện tiền' : 'Ẩn tiền'}"
              aria-label="${hide ? 'Hiện tiền' : 'Ẩn tiền'}"
              style="background-color: var(--bg-subtle); color: var(--text-primary);"
              class="as-hide-money-btn h-6 px-2 rounded-[8px] text-[10.5px] font-semibold transition inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer border-0"
            >
              ${getEyeIconSvg(hide)}
              <span class="as-hide-money-label hidden sm:inline">${hide ? 'Hiện tiền' : 'Ẩn tiền'}</span>
            </button>
          </div>
        </div>

        <div>${renderUnifiedDateBarHtml('ctp')}</div>
      </div>

      <!-- Thân 2 cột Desktop / 1 cột Mobile -->
      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]">
        <!-- Sidebar Desktop -->
        <aside style="background-color: var(--bg-subtle);" class="hidden lg:flex flex-col gap-3 p-3.5 overflow-y-auto custom-scroll">
          <div class="as-humind-card p-3.5 rounded-[16px] space-y-2.5">
            <div style="border-color: var(--border-subtle);" class="flex items-center justify-between pb-2 border-b">
              <span class="font-bold text-[11px]">Tổng hợp Tháng ${state.ctpMonth}/${state.selectedYear}</span>
              <span style="background-color: var(--accent-soft); color: var(--accent);" class="px-2 py-0.5 rounded-full font-bold text-[9.5px]">${shows.length} show</span>
            </div>
            <div class="space-y-1.5 text-[11px]">
              <div class="flex items-center justify-between"><span style="color: var(--text-secondary);">Tổng bill CTP</span><span class="font-extrabold">${fmtMoney(grandTotal)}</span></div>
              <div class="flex items-center justify-between"><span style="color: var(--text-secondary);">Phát sinh</span><span class="font-bold">${fmtMoney(totalExtra)}</span></div>
              <div class="flex items-center justify-between"><span style="color: var(--text-secondary);">Chưa nhận</span><span class="font-extrabold" style="color: var(--warning);">${fmtMoney(unpaidTotal)}</span></div>
              <div class="flex items-center justify-between"><span style="color: var(--text-secondary);">Đã nhận (${settledCount})</span><span class="font-extrabold" style="color: var(--ok);">${fmtMoney(settledTotal)}</span></div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="ctpActions.autoFillFromRoles()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-9 px-2.5 rounded-[11px] font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer border-0 shadow-xs">
              ${CTP_SVG.bolt}<span>Tự điền vai</span>
            </button>
            <button type="button" onclick="ctpActions.openAddCustomShowModal()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-9 px-2.5 rounded-[11px] font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer border-0 shadow-xs">
              ${CTP_SVG.plus}<span>Show ngoài</span>
            </button>
          </div>

          <button
            type="button"
            onclick="ctpActions.generateBill()"
            style="background: var(--accent-grad);"
            class="mt-auto w-full h-11 px-3 rounded-[13px] text-white font-extrabold text-[12px] uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer border-0"
          >
            ${CTP_SVG.receipt}<span>LỤM CTP</span>
          </button>
        </aside>

        <!-- Danh sách thẻ show CTP -->
        <div
          id="ctp-shows-scroll-list"
          style="-webkit-overflow-scrolling: touch; background-color: var(--bg-canvas);"
          class="flex-1 min-h-0 overflow-y-auto custom-scroll px-2.5 sm:px-3.5"
        >
          <div class="max-w-[1380px] mx-auto space-y-2.5 pt-2">
            <!-- 4 ô thống kê -->
            <div onclick="appActions.toggleHideMoneyMode()" class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 cursor-pointer">
              <div style="background: var(--hero-bg); box-shadow: var(--shadow-card);" class="px-3 py-2 rounded-[14px] flex flex-col justify-between gap-0.5">
                <span class="text-[9.5px] font-semibold uppercase tracking-wide text-zinc-300 truncate">Tổng bill CTP</span>
                <span id="ctp-grand-total-display" class="font-extrabold text-[14px] sm:text-[15px] text-white truncate">${fmtMoney(grandTotal)}</span>
              </div>
              <div style="background: var(--bg-surface); box-shadow: var(--shadow-card);" class="px-3 py-2 rounded-[14px] flex flex-col justify-between gap-0.5">
                <span class="text-[9.5px] font-semibold uppercase tracking-wide truncate" style="color: var(--text-secondary);">Chi phí phát sinh</span>
                <span id="ctp-extra-total-display" class="font-extrabold text-[14px] sm:text-[15px] truncate" style="color: var(--text-primary);">${fmtMoney(totalExtra)}</span>
              </div>
              <div style="background: var(--bg-surface); box-shadow: var(--shadow-card);" class="px-3 py-2 rounded-[14px] flex flex-col justify-between gap-0.5">
                <span class="text-[9.5px] font-semibold uppercase tracking-wide truncate" style="color: var(--text-secondary);">CTP chưa nhận</span>
                <span id="ctp-unpaid-total-display" class="font-extrabold text-[14px] sm:text-[15px] truncate" style="color: var(--warning);">${fmtMoney(unpaidTotal)}</span>
              </div>
              <div style="background: var(--bg-surface); box-shadow: var(--shadow-card);" class="px-3 py-2 rounded-[14px] flex flex-col justify-between gap-0.5">
                <span class="text-[9.5px] font-semibold uppercase tracking-wide truncate" style="color: var(--text-secondary);">CTP đã nhận</span>
                <span id="ctp-settled-total-display" class="font-extrabold text-[14px] sm:text-[15px] truncate" style="color: var(--ok);">${fmtMoney(settledTotal)}</span>
              </div>
            </div>

            <!-- Thanh thao tác nhanh Mobile -->
            <div class="flex lg:hidden items-center justify-between gap-2">
              <button type="button" onclick="ctpActions.autoFillFromRoles()" style="background-color: var(--bg-surface); color: var(--text-primary); box-shadow: var(--shadow-card);" class="flex-1 h-8 px-2.5 rounded-[10px] font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer border-0">
                ${CTP_SVG.bolt}<span>Tự điền vai trò</span>
              </button>
              <button type="button" onclick="ctpActions.openAddCustomShowModal()" style="background-color: var(--bg-surface); color: var(--text-primary); box-shadow: var(--shadow-card);" class="flex-1 h-8 px-2.5 rounded-[10px] font-bold text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer border-0">
                ${CTP_SVG.plus}<span>Note Show Ngoài</span>
              </button>
            </div>

            ${shows.length === 0 ? `
              <div class="as-humind-card text-center py-10 rounded-[18px] mx-auto max-w-sm space-y-2.5 p-4">
                <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="w-10 h-10 mx-auto rounded-[10px] flex items-center justify-center">${CTP_SVG.empty}</div>
                <div class="font-bold text-xs">Tháng ${state.ctpMonth}/${state.selectedYear} chưa có show CTP nào</div>
                <button type="button" onclick="ctpActions.openAddCustomShowModal()" style="background: var(--accent-grad);" class="h-8 px-4 rounded-[10px] text-white font-bold text-[11px] border-0 cursor-pointer">+ Note Show Ngoài</button>
              </div>
            ` : `
              <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 items-stretch">
                ${shows.map(sh => {
                  const days = Math.max(1, Number(getShowDays(sh) || 1));
                  const dateLabel = formatShowDateRange(sh, days);
                  const owner = getMember(sh.ownerId);
                  const partnerText = getVisiblePartnerText(sh);
                  const displayLocation = sh.isHold ? cleanHoldTitle(sh.location) : sh.location;
                  const it = state.ctpItems?.[sh.id] || { tasks: {}, extras: [] };
                  const curTasks = it.tasks || {};
                  const myExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
                  const taskSum = Object.entries(curTasks).reduce((s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
                  const extraSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
                  const showTotal = (sh.isHold && !sh.countHoldForBilling) ? 0 : (taskSum + extraSum);

                  const isSettled = ensureOwnerFinRecord(sh)?.crewMemberMeta?.[uid]?.ctpStatus === 'settled';
                  const isDirty = Boolean(state.ctpDirtyShows?.[sh.id]);
                  const headBg = sh.isHold
                    ? 'var(--warning-soft)'
                    : isSettled
                      ? 'var(--ok-soft)'
                      : 'var(--accent-soft)';
                  const headAccent = sh.isHold ? 'var(--warning)' : isSettled ? 'var(--ok)' : 'var(--accent)';

                  return `
                    <article style="background-color: var(--bg-surface); box-shadow: var(--shadow-card);" class="rounded-[18px] overflow-hidden flex flex-col justify-between min-w-0">
                      <!-- Header thẻ show: chỉ hiển thị 1 tổng tiền duy nhất góc phải -->
                      <div style="background-color: ${headBg};" class="px-3.5 py-2.5 flex items-start justify-between gap-2">
                        <div class="min-w-0 flex-1 space-y-0.5">
                          <div class="flex items-center gap-1.5 text-[10.5px] font-bold flex-wrap">
                            <span style="color: ${headAccent};">${escapeHtml(dateLabel)} (${days}n)</span>
                            <span class="opacity-40">·</span>
                            <span style="color: var(--text-secondary);">Sếp ${escapeHtml(owner.name)}</span>
                            ${partnerText ? `<span class="opacity-40">·</span><span class="truncate" style="color: var(--text-secondary);">${escapeHtml(partnerText)}</span>` : ''}
                          </div>
                          <h4 class="font-extrabold text-[14px] leading-snug truncate" style="color: var(--text-primary);">${escapeHtml(displayLocation)}</h4>
                        </div>
                        <div class="flex flex-col items-end gap-1 shrink-0">
                          <span id="ctp-show-total-${escapeHtml(sh.id)}" class="font-extrabold text-[13.5px] tracking-tight" style="color: ${showTotal > 0 ? headAccent : 'var(--text-muted)'};">${fmtMoney(showTotal)}</span>
                          <div class="flex items-center gap-1">
                            <span style="background-color: var(--bg-surface); color: ${isSettled ? 'var(--ok)' : 'var(--text-secondary)'};" class="px-2 py-[1px] rounded-full text-[9.5px] font-extrabold">${isSettled ? 'Đã nhận' : 'Chờ trả'}</span>
                            ${sh.isCustomCtp ? `<button type="button" onclick="ctpActions.removeCustomShow('${escapeHtml(sh.id)}')" style="background-color: var(--danger-soft); color: var(--danger);" class="px-1.5 py-[1px] rounded-full text-[9px] font-bold border-0 cursor-pointer">Xóa</button>` : ''}
                          </div>
                        </div>
                      </div>

                      <!-- Nội dung nhiệm vụ & phát sinh -->
                      <div class="p-3 space-y-2.5 flex-1">
                        ${sh.isHold ? `
                          <div onclick="ctpActions.toggleHoldBilling('${escapeHtml(sh.id)}')" style="background-color: ${sh.countHoldForBilling ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; color: ${sh.countHoldForBilling ? 'var(--accent)' : 'var(--warning)'};" class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] cursor-pointer select-none">
                            <span class="text-[10px] font-bold truncate">${sh.countHoldForBilling ? 'Đang tính tiền lịch giữ' : 'Tính tiền lịch giữ (0đ)'}</span>
                            <span class="text-[9.5px] font-extrabold">${sh.countHoldForBilling ? 'ON' : 'OFF'}</span>
                          </div>
                        ` : ''}

                        <div class="space-y-1.5">
                          <span class="text-[9.5px] font-bold uppercase tracking-wider block" style="color: var(--text-muted);">Nhiệm vụ</span>
                          <div class="grid grid-cols-3 gap-1.5">
                            ${taskKeys.map(tk => {
                              const active = curTasks[tk] !== undefined && curTasks[tk] !== null;
                              const tVal = active ? curTasks[tk] : getDefaultRateForTask(tk, sh);
                              return `
                                <div style="background-color: ${active ? 'var(--accent-soft)' : 'var(--bg-subtle)'};" class="h-8 rounded-[9px] px-2 flex items-center justify-between gap-1 min-w-0">
                                  <button type="button" onclick="ctpActions.toggleTask('${escapeHtml(sh.id)}', '${tk}')" style="color: ${active ? 'var(--accent)' : 'var(--text-secondary)'};" class="text-left text-[10.5px] truncate cursor-pointer border-0 bg-transparent p-0 ${active ? 'font-extrabold shrink-0' : 'font-semibold w-full'}">${taskLabels[tk]}</button>
                                  ${active ? `<input type="text" inputmode="decimal" value="${formatCompactMoneyPlain(tVal)}" onfocus="state.isTypingFinanceInput=true;this.value='${Number(tVal || 0) || ''}';this.select();" oninput="ctpActions.handleTaskPriceInput('${escapeHtml(sh.id)}', '${tk}', this)" onblur="ctpActions.finishTaskPriceInput('${escapeHtml(sh.id)}', '${tk}', this)" style="color: var(--text-primary);" class="flex-1 min-w-0 bg-transparent text-right font-extrabold text-[10.5px] focus:outline-none border-0" />` : ''}
                                </div>
                              `;
                            }).join('')}
                          </div>
                        </div>

                        <div class="space-y-1.5 pt-0.5">
                          <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5">
                              <span class="text-[9.5px] font-bold uppercase tracking-wider" style="color: var(--text-muted);">Phát sinh</span>
                              ${myExtras.length > 0 ? `<span id="ctp-show-extra-sum-${escapeHtml(sh.id)}" class="text-[10px] font-extrabold" style="color: var(--accent);">${extraSum.toLocaleString('vi-VN')}đ</span>` : ''}
                            </div>
                            <button type="button" onclick="ctpActions.addExtraItem('${escapeHtml(sh.id)}')" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="h-6 px-2 rounded-[7px] border-0 text-[10px] font-bold cursor-pointer">+ Thêm</button>
                          </div>

                          ${myExtras.length === 0 ? `
                            <div class="text-[10.5px]" style="color: var(--text-muted);">Không có phát sinh</div>
                          ` : `
                            <ul class="space-y-1">
                              ${myExtras.map((ex, idx) => {
                                const rowKey = `${sh.id}_${ex.id || idx}`;
                                const isEditing = state.ctpEditingExtraKey === rowKey;
                                if (isEditing) {
                                  return `
                                    <li class="flex items-center gap-1">
                                      <div style="background-color: var(--bg-subtle);" class="flex-1 min-w-0 flex items-center gap-1 p-1 rounded-[8px]">
                                        <input id="ctp-extra-name-${escapeHtml(rowKey)}" type="text" value="${escapeHtml(ex.name || '')}" oninput="ctpActions.saveExtraField('${escapeHtml(sh.id)}', ${idx}, 'name', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ctpActions.finishEditExtra();}" placeholder="Khoản chi..." style="background-color: var(--bg-surface); color: var(--text-primary);" class="flex-1 min-w-0 h-6 px-2 rounded-[6px] border-0 text-[10.5px] font-semibold focus:outline-none" />
                                        <input type="text" inputmode="decimal" value="${ex.amount ? Number(ex.amount) : ''}" oninput="ctpActions.saveExtraField('${escapeHtml(sh.id)}', ${idx}, 'amount', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ctpActions.finishEditExtra();}" placeholder="100k" style="background-color: var(--bg-surface); color: var(--accent);" class="w-16 shrink-0 h-6 px-1.5 rounded-[6px] border-0 text-[10.5px] font-extrabold text-right focus:outline-none" />
                                      </div>
                                      <button type="button" onclick="ctpActions.finishEditExtra()" style="color: var(--accent);" class="px-1.5 font-extrabold text-[10.5px] bg-transparent border-0 cursor-pointer">Lưu</button>
                                      <button type="button" onclick="ctpActions.removeExtraItem('${escapeHtml(sh.id)}', ${idx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="px-1 font-bold text-[10.5px] bg-transparent border-0 cursor-pointer">✕</button>
                                    </li>
                                  `;
                                }
                                return `
                                  <li class="flex items-center justify-between gap-2 py-0.5 text-[11px]">
                                    <div class="min-w-0 flex items-center gap-1.5 flex-1">
                                      <span class="font-semibold truncate">${escapeHtml(ex.name || 'Phát sinh')}</span>
                                      <span style="color: var(--text-muted);">—</span>
                                      <span class="font-extrabold shrink-0" style="color: var(--accent);">${Number(ex.amount || 0).toLocaleString('vi-VN')}đ</span>
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">
                                      <button type="button" onclick="ctpActions.startEditExtra('${escapeHtml(rowKey)}', '${escapeHtml(sh.id)}', '${escapeHtml(ex.id || '')}')" style="color: var(--text-secondary);" class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-transparent border-0 cursor-pointer">Sửa</button>
                                      <button type="button" onclick="ctpActions.removeExtraItem('${escapeHtml(sh.id)}', ${idx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="px-1 text-[10px] font-bold bg-transparent border-0 cursor-pointer">✕</button>
                                    </div>
                                  </li>
                                `;
                              }).join('')}
                            </ul>
                          `}
                        </div>
                      </div>

                      <!-- Thanh lưu riêng cho thẻ khi có thay đổi -->
                      <div id="ctp-save-show-bar-${escapeHtml(sh.id)}" style="background-color: var(--accent-soft);" class="${isDirty ? 'flex' : 'hidden'} items-center justify-between gap-2 px-3.5 py-2">
                        <span class="text-[10px] font-bold truncate" style="color: var(--accent);">Có thay đổi chưa lưu</span>
                        <button type="button" onclick="ctpActions.saveShowCtp('${escapeHtml(sh.id)}')" style="background: var(--accent-grad);" class="h-6 px-3 rounded-[8px] text-white font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer border-0 shrink-0">${CTP_SVG.save}<span>Lưu</span></button>
                      </div>
                    </article>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        </div>
      </div>

      <!-- Nút LỤM CTP ở dưới đáy trên Mobile (nằm trên Bottom Nav, tự hạ êm khi cuộn xuống) -->
      <div class="as-ctp-lum-dock lg:hidden pointer-events-none">
        <button
          type="button"
          onclick="ctpActions.generateBill()"
          style="background: var(--accent-grad); box-shadow: 0 12px 26px -10px rgba(234, 88, 12, 0.65);"
          class="pointer-events-auto w-full h-11 rounded-[14px] text-white font-extrabold text-[12px] uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer border-0 active:scale-[0.98] transition"
        >
          ${CTP_SVG.receipt}
          <span>LỤM CTP</span>
        </button>
      </div>
    </div>
  `;
}

export function renderCtpBillModalHtml() {
  const bm = state.ctpBillModal;
  if (!bm) return '';

  const uid = state.currentUserId;
  const prof = state.memberProfiles?.[uid] || {};
  const bankHolderName = (state.officialLegalNames?.[uid] || prof.fullName || bm.memberName || '').trim().toUpperCase();
  const qrUrl = prof.bankAcc ? buildVietQrUrl(prof.bankBin, prof.bankAcc) : '';

  return `
    <div
      onclick="ctpActions.closeBillModal()"
      style="font-family: var(--app-font);"
      class="as-backdrop-anim fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 tabular-nums"
    >
      <div
        onclick="event.stopPropagation()"
        style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.55);"
        class="as-sheet-slide-up w-full max-w-2xl rounded-t-[26px] sm:rounded-[22px] flex flex-col max-h-[90dvh] overflow-hidden text-[11.5px]"
      >
        <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="flex items-center justify-between gap-2.5 px-5 py-3.5 border-b shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span style="background: var(--accent-grad);" class="px-2.5 py-1 rounded-full text-[9.5px] font-extrabold text-white uppercase shrink-0">BILL CTP</span>
            <div class="min-w-0">
              <h3 class="font-extrabold text-[14px] leading-tight truncate">Bảng CTP Tháng ${bm.month}/${state.selectedYear}</h3>
              <p style="color: var(--text-secondary);" class="text-[10.5px] font-medium mt-0.5 truncate">
                ${escapeHtml(bm.memberName)} • Chủ show: <b style="color: var(--text-primary);">${escapeHtml(bm.ownerTitle)}</b>
              </p>
            </div>
          </div>
          <button
            type="button"
            onclick="ctpActions.closeBillModal()"
            aria-label="Đóng"
            style="background-color: var(--bg-surface); color: var(--text-secondary);"
            class="w-8 h-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >${CTP_SVG.close}</button>
        </div>

        <div class="flex-1 min-h-0 flex flex-col p-4 sm:p-5 gap-3 overflow-y-auto custom-scroll">
          <div style="background-color: var(--bg-subtle);" class="rounded-[14px] overflow-x-auto">
            <table class="w-full min-w-[480px] border-collapse text-[11px]">
              <thead style="color: var(--text-muted); border-color: var(--border-subtle);" class="border-b font-bold">
                <tr>
                  <th class="py-2 px-2.5 text-center w-9">STT</th>
                  <th class="py-2 px-2 text-center w-20">Ngày</th>
                  <th class="py-2 px-2.5 text-left">Show</th>
                  <th class="py-2 px-2.5 text-left">Chi tiết</th>
                  <th class="py-2 px-3 text-right w-24">Tổng</th>
                </tr>
              </thead>
              <tbody style="background-color: var(--bg-surface);">
                ${(bm.rows || []).length === 0 ? `
                  <tr><td colspan="5" class="py-6 text-center" style="color: var(--text-muted);">Chưa có show CTP nào.</td></tr>
                ` : (bm.rows || []).map(r => `
                  <tr style="border-top: 1px solid var(--border-subtle);">
                    <td class="py-2 px-2.5 text-center font-semibold" style="color: var(--text-muted);">${r.stt}</td>
                    <td class="py-2 px-2 text-center font-bold whitespace-nowrap">${escapeHtml(r.dateLabel)}</td>
                    <td class="py-2 px-2.5 font-bold">${escapeHtml(r.location)}</td>
                    <td class="py-2 px-2.5 text-[10.5px] leading-snug" style="color: var(--text-secondary);">
                      ${[...(r.taskBulletsCompact || []), ...(r.extraBulletsCompact || [])].map(line => `<div>${escapeHtml(line)}</div>`).join('') || '-'}
                    </td>
                    <td class="py-2 px-3 text-right font-extrabold whitespace-nowrap" style="color: var(--accent);">${Number(r.showSum || 0).toLocaleString('vi-VN')}đ</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>

          <div style="background-color: var(--bg-subtle);" class="px-4 py-3 rounded-[14px] flex items-center justify-between gap-2">
            <span class="font-bold text-[12px]" style="color: var(--text-secondary);">TỔNG THANH TOÁN (${(bm.rows || []).length} show)</span>
            <span class="font-extrabold text-[17px]" style="color: var(--accent);">${Number(bm.total || 0).toLocaleString('vi-VN')}đ</span>
          </div>

          ${qrUrl ? `
            <div style="background-color: var(--bg-subtle);" class="flex items-center justify-between gap-3 p-3 rounded-[16px]">
              <div class="text-[11px] space-y-0.5 min-w-0">
                <div class="font-extrabold uppercase">Chuyển khoản VietQR</div>
                <div style="color: var(--text-secondary);" class="truncate">Ngân hàng: <b style="color: var(--text-primary);">${escapeHtml(getBankName(prof.bankBin))}</b></div>
                <div style="color: var(--text-secondary);" class="truncate">Chủ TK: <b class="uppercase" style="color: var(--text-primary);">${escapeHtml(bankHolderName)}</b></div>
                <div style="color: var(--text-secondary);" class="truncate">Số TK: <b style="color: var(--accent);">${escapeHtml(prof.bankAcc)}</b></div>
              </div>
              <img src="${qrUrl}" alt="VietQR" class="w-20 h-20 sm:w-24 sm:h-24 object-contain bg-white p-1.5 rounded-[12px] shrink-0" />
            </div>
          ` : ''}
        </div>

        <div style="padding-bottom: max(12px, env(safe-area-inset-bottom)); background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-4 sm:px-5 pt-3 border-t grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
          <button type="button" onclick="ctpActions.captureBillImage()" style="background: var(--accent-grad);" class="h-10 rounded-[12px] border-0 text-white font-extrabold text-[11.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer">${CTP_SVG.camera}<span>Xuất Ảnh</span></button>
          <button type="button" onclick="ctpActions.copyBillText()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 rounded-[12px] border-0 font-bold text-[11.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer">${CTP_SVG.copy}<span>Copy Zalo</span></button>
          <button type="button" onclick="ctpActions.copyExcelTable()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 rounded-[12px] border-0 font-bold text-[11.5px] cursor-pointer">Copy Bảng</button>
          <button type="button" onclick="ctpActions.exportBillExcelFile()" style="background-color: var(--ok-soft); color: var(--ok);" class="h-10 rounded-[12px] border-0 font-extrabold text-[11.5px] cursor-pointer">Tải Excel</button>
        </div>
      </div>
    </div>
  `;
}
