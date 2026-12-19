import { state } from '../state/store.js';
import { escapeHtml, getMember, getShowDays, buildVietQrUrl, getBankName, formatCompactMoneyPlain } from '../utils/helpers.js';
import { getVisiblePartnerText } from '../services/show.service.js';
import { getCombinedCtpShows, getDefaultRateForTask, getMemberExtrasForShow, ensureOwnerFinRecord } from '../services/finance.service.js';
import { renderUnifiedDateBarHtml } from './header.ui.js';

const CTP_SVG = {
  briefcase: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
  bolt: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
  save: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
  receipt: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>`,
  empty: `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/></svg>`,
  qr: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/></svg>`,
  camera: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`
};

function shouldCountShowMoney(sh) {
  return !sh?.isHold || Boolean(sh?.countHoldForBilling);
}

function getShowTaskSum(item) {
  return Object.entries(item?.tasks || {}).reduce(
    (s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s,
    0
  );
}

function getShowRawTotal(sh, item, myExtras) {
  const activeTaskSum = getShowTaskSum(item);
  const extraSum = (myExtras || []).reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
  return activeTaskSum + extraSum;
}

function cleanHoldTitle(loc) {
  return String(loc || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim();
}

function parseDateParts(rawDate) {
  if (!rawDate) return null;
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return {
      day: rawDate.getDate(),
      month: rawDate.getMonth() + 1,
      year: rawDate.getFullYear()
    };
  }
  const str = String(rawDate).trim();
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3])
    };
  }
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?/);
  if (dmyMatch) {
    return {
      day: Number(dmyMatch[1]),
      month: Number(dmyMatch[2]),
      year: dmyMatch[3] ? Number(dmyMatch[3]) : Number(state.selectedYear || new Date().getFullYear())
    };
  }
  const dt = new Date(str);
  if (!Number.isNaN(dt.getTime())) {
    return {
      day: dt.getDate(),
      month: dt.getMonth() + 1,
      year: dt.getFullYear()
    };
  }
  return null;
}

function formatShowDateRange(sh, days) {
  const start = parseDateParts(sh?.startDate);
  if (!start) return '';

  const totalDays = Math.max(1, Number(days || getShowDays(sh) || 1));
  let end = parseDateParts(sh?.endDate);

  if (!end) {
    const startObj = new Date(start.year, start.month - 1, start.day);
    startObj.setDate(startObj.getDate() + totalDays - 1);
    end = {
      day: startObj.getDate(),
      month: startObj.getMonth() + 1,
      year: startObj.getFullYear()
    };
  }

  const sameDay =
    totalDays <= 1 ||
    (start.day === end.day && start.month === end.month && start.year === end.year);

  if (sameDay) {
    return `${start.day}/${start.month}`;
  }

  if (start.month === end.month && start.year === end.year) {
    return `${start.day}-${end.day}/${start.month}`;
  }

  return `${start.day}/${start.month}-${end.day}/${end.month}`;
}

function getEyeIconSvg(isHidden) {
  if (isHidden) {
    return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;
  }
  return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

export function renderCtpTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid);
  const filteredShows = getCombinedCtpShows();
  const hasDirty = Boolean(state.hasDirtyFinanceChanges);

  let grandTotal = 0;
  let totalExtraCost = 0;
  let unpaidCtpSum = 0;
  let settledCtpSum = 0;
  let missingTaskShows = [];
  let holdShowsCount = 0;
  const ownerSummaryMap = new Map();

  filteredShows.forEach(sh => {
    if (sh.isHold) holdShowsCount++;
    const it = state.ctpItems[sh.id] || { tasks: {}, extras: [] };
    const myExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
    const activeTasksCount = Object.values(it.tasks || {}).filter(v => v !== null && v !== undefined).length;
    if (shouldCountShowMoney(sh) && activeTasksCount === 0 && myExtras.length === 0) {
      missingTaskShows.push(sh);
    }

    if (!shouldCountShowMoney(sh)) return;
    const extraSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
    const rawTotal = getShowTaskSum(it) + extraSum;
    grandTotal += rawTotal;
    totalExtraCost += extraSum;

    const ownerKey = sh.ownerId || 'unknown';
    const ownerObj = getMember(ownerKey);
    if (!ownerSummaryMap.has(ownerKey)) {
      ownerSummaryMap.set(ownerKey, {
        id: ownerKey,
        name: ownerObj?.name || 'Khác',
        bg: ownerObj?.bg || '#334155',
        text: ownerObj?.text || '#ffffff',
        count: 0,
        total: 0
      });
    }
    const ownerEntry = ownerSummaryMap.get(ownerKey);
    ownerEntry.count += 1;
    ownerEntry.total += rawTotal;

    const rec = ensureOwnerFinRecord(sh);
    const isSettled = rec?.crewMemberMeta?.[uid]?.ctpStatus === 'settled';
    if (isSettled) settledCtpSum += rawTotal;
    else unpaidCtpSum += rawTotal;
  });

  const ownerBreakdownList = Array.from(ownerSummaryMap.values()).sort(
    (a, b) => b.total - a.total || b.count - a.count
  );

  const hide = Boolean(state.hideMoneyMode);
  const fmtMoney = (n) => (hide ? '••••••đ' : `${Number(n || 0).toLocaleString('vi-VN')}đ`);

  const ctpStatCards = [
    {
      id: 'ctp-grand-total-display',
      label: 'Tổng bill CTP',
      val: fmtMoney(grandTotal),
      dotCls: '',
      wrapCls: 'bg-[#181a20] border-[#181a20] text-white',
      labelCls: 'text-slate-400',
      valCls: 'text-[#fbbf24]'
    },
    {
      id: 'ctp-extra-total-display',
      label: 'Chi phí phát sinh',
      val: fmtMoney(totalExtraCost),
      dotCls: 'bg-slate-400',
      wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]',
      labelCls: 'text-slate-500',
      valCls: 'text-[#181a20]'
    },
    {
      id: 'ctp-unpaid-total-display',
      label: 'CTP chưa nhận',
      val: fmtMoney(unpaidCtpSum),
      dotCls: 'bg-[#f59e0b]',
      wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]',
      labelCls: 'text-slate-500',
      valCls: 'text-[#d97706]'
    },
    {
      id: 'ctp-settled-total-display',
      label: 'CTP đã nhận',
      val: fmtMoney(settledCtpSum),
      dotCls: 'bg-[#10b981]',
      wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]',
      labelCls: 'text-slate-500',
      valCls: 'text-[#0f766e]'
    }
  ];

  const firstMissingId = missingTaskShows[0]?.id || '';
  const jumpToFirstMissingJs = firstMissingId
    ? `const c=document.getElementById('ctp-shows-scroll-list');const t=document.getElementById('ctp-show-card-${escapeHtml(firstMissingId)}');if(c&&t){c.scrollTo({top:Math.max(0,t.offsetTop-c.offsetTop-84),behavior:'smooth'});}`
    : '';

  return `
    <div style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;" class="flex-1 flex flex-col min-h-0 min-w-0 bg-[#f4f6f9] text-xs tabular-nums">
      <style>
        .as-ctp-header-shell .as-stat-card span,
        .as-ctp-content-inner .as-stat-card span {
          font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif !important;
          letter-spacing: 0 !important;
        }
        .as-ctp-content-inner .as-stat-card {
          border-radius: 6px !important;
        }
        .as-ctp-lum-btn,
        .as-ctp-lum-save-btn {
          border-radius: 5px !important;
        }
      </style>

      <div class="as-ctp-header-shell bg-white px-2.5 sm:px-3 py-1.5 sm:py-2 border-b border-[#dce2ea] shrink-0 space-y-1.5">
        <div class="as-ctp-top-bar flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0 shrink-0 text-[#181a20]">
            <span class="w-[3px] h-3.5 rounded-full bg-[#38cab3] shrink-0"></span>
            ${CTP_SVG.briefcase}
            <span class="as-ctp-title font-bold text-xs uppercase tracking-tight truncate">CTP (${escapeHtml(curMem.name)})</span>
          </div>

          <div class="as-ctp-inline-controls flex items-center gap-1.5 flex-1 min-w-0 justify-end">
            <div class="as-ctp-inline-datebar hidden min-w-0 flex-1">
              ${renderUnifiedDateBarHtml('ctp')}
            </div>

            <div class="as-ctp-inline-boss flex lg:hidden items-center shrink-0">
              <select onchange="ctpActions.setOwner(this.value)" class="h-6 px-2 bg-white hover:bg-[#f8f9fa] text-[#181a20] border border-[#dce2ea] rounded-[5px] text-[10.5px] font-semibold focus:outline-none focus:border-[#38cab3] transition">
                <option value="all">Tất cả Chủ show</option>
                ${state.members.filter(m => m.id !== uid).map(m => `<option value="${m.id}" ${state.ctpOwnerId === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
              </select>
            </div>

            <button type="button" onclick="appActions.toggleHideMoneyMode()" title="${hide ? 'Hiện tiền' : 'Ẩn tiền'}" aria-label="${hide ? 'Hiện tiền' : 'Ẩn tiền'}" style="border-radius: 5px !important;" class="as-hide-money-btn h-6 px-2 bg-[#f1f4f9] hover:bg-slate-200 border border-[#dce2ea] text-[10.5px] font-semibold text-[#181a20] transition inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer">
              ${getEyeIconSvg(hide)}
              <span class="as-hide-money-label hidden sm:inline">${hide ? 'Hiện tiền' : 'Ẩn tiền'}</span>
            </button>
            <span class="as-ctp-year-label hidden sm:inline text-[10.5px] font-semibold text-slate-400 shrink-0">Năm ${state.selectedYear}</span>
          </div>
        </div>

        <div class="as-ctp-portrait-subbar">
          ${renderUnifiedDateBarHtml('ctp')}
        </div>
      </div>

      <div class="as-ctp-body-grid flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside class="hidden lg:flex flex-col gap-3 p-3.5 bg-[#f6f7f9] border-r border-[#dce2ea] overflow-y-auto custom-scroll">
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <label class="text-[10.5px] font-bold text-[#181a20]">Chủ show</label>
              <span class="text-[10px] font-semibold text-slate-500">${filteredShows.length} show</span>
            </div>
            <select onchange="ctpActions.setOwner(this.value)" class="w-full h-8 px-2.5 bg-white border border-[#dce2ea] rounded-[5px] text-[11px] font-semibold text-[#181a20] focus:outline-none focus:border-[#181a20]">
              <option value="all">Tất cả Chủ show</option>
              ${state.members.filter(m => m.id !== uid).map(m => `<option value="${m.id}" ${state.ctpOwnerId === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
            </select>
          </div>

          <div class="pt-2.5 border-t border-[#e5e7eb] space-y-1.5">
            <div class="text-[10.5px] font-bold text-[#181a20]">Thao tác nhanh</div>
            <button type="button" onclick="ctpActions.openAddCustomShowModal()" class="w-full h-8 px-2.5 rounded-[5px] border border-dashed border-[#94a3b8] hover:border-[#181a20] bg-white text-[#181a20] font-semibold text-[11px] text-left transition cursor-pointer">
              + Tự note thêm show ngoài lịch
            </button>
            ${filteredShows.length > 0 ? `
              <button type="button" onclick="ctpActions.autoFillFromRoles()" class="w-full h-8 px-2.5 rounded-[5px] bg-[#fffbeb] hover:bg-[#fef3c7] text-[#b46905] border border-[#fde68a] font-semibold text-[11px] inline-flex items-center gap-1.5 transition cursor-pointer">
                ${CTP_SVG.bolt}<span>Tự điền theo vai trò đã gắn</span>
              </button>
            ` : ''}
          </div>

          <div class="mt-auto p-3 rounded-[6px] bg-white border border-[#dce2ea] space-y-2 text-[10.5px]">
            <div class="flex items-center justify-between pb-1.5 border-b border-[#eaedf1]">
              <span class="font-bold text-[#181a20]">Bill theo Chủ show</span>
              ${state.ctpOwnerId !== 'all' ? `
                <button type="button" onclick="ctpActions.setOwner('all')" class="px-1.5 py-0.5 rounded-[4px] bg-[#f1f5f9] hover:bg-slate-200 text-[#181a20] font-bold text-[9.5px] cursor-pointer transition">Xem tất cả</button>
              ` : `
                <span class="px-1.5 py-0.5 rounded-[4px] bg-[#f0fdfa] border border-[#ccfbf1] text-[#0f766e] font-bold text-[9.5px]">${ownerBreakdownList.length} sếp</span>
              `}
            </div>

            ${ownerBreakdownList.length === 0 ? `
              <div class="py-2 text-center text-[10.5px] text-slate-400">Chưa có bill trong tháng</div>
            ` : `
              <div class="space-y-1 max-h-44 overflow-y-auto custom-scroll pr-0.5">
                ${ownerBreakdownList.map(ow => {
                  const isPickedOwner = state.ctpOwnerId === ow.id;
                  return `
                    <button
                      type="button"
                      onclick="ctpActions.setOwner('${isPickedOwner ? 'all' : escapeHtml(ow.id)}')"
                      class="w-full px-2 py-1.5 rounded-[5px] border flex items-center justify-between gap-2 text-left cursor-pointer transition ${
                        isPickedOwner
                          ? 'bg-[#f0fdfa] border-[#38cab3]'
                          : 'bg-[#f8f9fa] hover:bg-slate-100 border-[#eaedf1]'
                      }"
                    >
                      <div class="flex items-center gap-1.5 min-w-0">
                        <span style="background:${ow.bg}" class="w-2 h-2 rounded-full shrink-0"></span>
                        <span class="font-bold text-[#181a20] truncate">${escapeHtml(ow.name)}</span>
                        <span class="text-[9.5px] text-slate-400 shrink-0">(${ow.count})</span>
                      </div>
                      <span class="font-extrabold text-[#0f766e] shrink-0">${fmtMoney(ow.total)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            `}

            <div class="pt-1.5 border-t border-[#eaedf1] space-y-1">
              <div class="flex items-center justify-between text-slate-600">
                <span>Chưa nhập nhiệm vụ</span>
                ${missingTaskShows.length > 0 ? `
                  <button type="button" onclick="${jumpToFirstMissingJs}" class="px-1.5 py-0.5 rounded-[4px] bg-[#fff1f2] border border-[#fda4af] text-[#be123c] font-bold text-[9.5px] cursor-pointer">
                    ${missingTaskShows.length} show →
                  </button>
                ` : `<span class="font-bold text-[#0f766e]">Đủ 100%</span>`}
              </div>
              <div class="flex items-center justify-between text-slate-600">
                <span>Lịch giữ chỗ</span>
                <span class="font-semibold text-[#b46905]">${holdShowsCount} show</span>
              </div>
            </div>
          </div>

          <div class="space-y-1.5">
            <button type="button" onclick="ctpActions.generateBill()" style="border-radius: 5px !important;" class="w-full h-9 px-3 bg-[#0f766e] hover:bg-[#115e59] text-white font-bold text-[11.5px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs">
              <span class="text-[#ccfbf1]">${CTP_SVG.receipt}</span><span>LỤM CTP</span>
            </button>
          </div>
        </aside>

        <div id="ctp-shows-scroll-list" onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)" style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto custom-scroll px-2.5 sm:px-3.5 pb-4 bg-[#f4f6f9]">
          <div class="as-ctp-content-inner max-w-[1420px] mx-auto space-y-2">
            <div class="as-landscape-sidebar-col">
              <div onclick="appActions.toggleHideMoneyMode()" class="as-landscape-strip sm:sticky sm:top-0 z-20 grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 bg-[#f4f6f9] sm:-mx-3.5 sm:px-3.5 pt-2 pb-1.5 border-b border-[#e5e9f0] cursor-pointer">
                ${ctpStatCards.map(c => `
                  <div style="border-radius: 6px !important;" class="as-stat-card px-2.5 sm:px-3 py-1.5 sm:py-2 border flex flex-col justify-between gap-0.5 transition ${c.wrapCls}">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-[9.5px] font-semibold uppercase tracking-wide block truncate ${c.labelCls}">${c.label}</span>
                      ${c.dotCls ? `<span class="w-1.5 h-1.5 rounded-full shrink-0 ${c.dotCls}"></span>` : ''}
                    </div>
                    <span id="${c.id}" class="font-extrabold text-[13.5px] sm:text-[15px] leading-tight block ${c.valCls}">${c.val}</span>
                  </div>
                `).join('')}
              </div>

              <div class="as-landscape-side-actions hidden">
                <button type="button" onclick="ctpActions.generateBill()" style="border-radius: 5px !important;" class="w-full h-8 px-2 bg-[#0f766e] hover:bg-[#115e59] text-white font-bold text-[10.5px] uppercase inline-flex items-center justify-center gap-1"><span class="text-[#ccfbf1]">${CTP_SVG.receipt}</span><span>LỤM CTP</span></button>
              </div>
            </div>

            <div class="as-ctp-main-col min-w-0 space-y-2">
              ${filteredShows.length === 0 ? `
                <div class="text-center py-10 bg-white rounded-[6px] border border-[#dce2ea] mx-auto max-w-sm space-y-2.5 p-4">
                  <div class="w-10 h-10 mx-auto rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] text-slate-400 flex items-center justify-center">${CTP_SVG.empty}</div>
                  <div class="text-[#181a20] font-bold text-xs">Chưa có show nào trong tháng T${state.ctpMonth}</div>
                  <button type="button" onclick="ctpActions.openAddCustomShowModal()" class="px-3.5 py-1.5 bg-[#38cab3] hover:bg-[#2eb8a2] text-white rounded-[5px] text-xs font-semibold transition cursor-pointer">Tự note thêm show ngoài</button>
                </div>
              ` : `
                <div class="as-ctp-cards-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-2 items-stretch">
                  ${filteredShows.map((sh) => {
                    const item = state.ctpItems[sh.id] || { tasks: {}, extras: [] };
                    const myExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
                    const days = Math.max(1, Number(getShowDays(sh) || 1));
                    const dateLabel = formatShowDateRange(sh, days);
                    const owner = getMember(sh.ownerId);
                    const rawTotal = getShowRawTotal(sh, item, myExtras);
                    const isCounted = shouldCountShowMoney(sh);
                    const subTotal = isCounted ? rawTotal : 0;
                    const partnerText = getVisiblePartnerText(sh);
                    const displayLocation = sh.isHold ? cleanHoldTitle(sh.location) : sh.location;
                    const isCustomShow = Boolean(sh.isCustomCtp) || (state.ctpCustomShows || []).some(cs => cs && cs.id === sh.id);
                    const myExtrasSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
                    const isShowDirty = Boolean(state.ctpDirtyShows?.[sh.id]);

                    const taskList = ['quay', 'dung', 'chup', 'lamhinh', 'flycam', 'gimbal'].map(k => ({
                      key: k,
                      label: { quay: 'Quay', dung: 'Dựng', chup: 'Chụp', lamhinh: 'Hình', flycam: 'Flycam', gimbal: 'Gimbal' }[k],
                      def: getDefaultRateForTask(k, sh)
                    }));
                    const hasEditingRow = myExtras.some((ex, exIdx) => state.ctpEditingExtraKey === `${sh.id}_${ex.id || exIdx}`);

                    const cardWrapCls = sh.isHold
                      ? 'bg-[#fffbeb] border border-[#f7b731] shadow-[0_1px_3px_rgba(245,158,11,0.12)]'
                      : isShowDirty
                      ? 'bg-white border border-[#38cab3] shadow-[0_2px_10px_-2px_rgba(56,202,179,0.28)]'
                      : 'bg-white border border-[#cbd5e1] hover:border-[#94a3b8] shadow-[0_1px_3px_rgba(15,23,42,0.06)]';

                    const headWrapCls = sh.isHold
                      ? 'bg-[#fef3c7] border-b border-[#f7b731]/50'
                      : 'bg-[#eef2f7] border-b border-[#d5dde7]';

                    return `
                      <article id="ctp-show-card-${escapeHtml(sh.id)}" class="${cardWrapCls} rounded-[6px] overflow-hidden flex flex-col justify-between min-w-0 transition-colors">
                        <div class="px-2.5 py-2 ${headWrapCls} space-y-1">
                          <div class="flex items-center justify-between gap-1.5 min-w-0">
                            <div class="flex items-center gap-1.5 min-w-0 flex-1">
                              <span class="text-[10.5px] font-bold text-[#0f766e] whitespace-nowrap shrink-0">${dateLabel} <span class="font-semibold text-slate-500">(${days}n)</span></span>
                              <span class="text-slate-300 shrink-0">-</span>
                              <h4 class="font-extrabold text-[#181a20] text-[11.5px] leading-snug truncate" title="${escapeHtml(displayLocation)}">
                                ${escapeHtml(displayLocation)}
                              </h4>
                              ${isCustomShow ? `<span class="px-1 py-[1px] rounded-[4px] bg-[#f7b731]/25 text-[#b46905] border border-[#f7b731]/50 text-[8.5px] font-bold uppercase shrink-0">Ngoài</span><button type="button" onclick="ctpActions.removeCustomShow('${escapeHtml(sh.id)}')" title="Xóa show ngoài lịch" class="w-4 h-4 rounded-[4px] bg-[#fff5f5] hover:bg-rose-100 text-[#dc2626] font-bold text-[9.5px] flex items-center justify-center shrink-0 transition cursor-pointer">✕</button>` : ''}
                            </div>
                            <span id="ctp-show-total-${sh.id}" class="text-[12px] font-extrabold tracking-tight shrink-0 ${isCounted ? 'text-[#181a20]' : 'text-slate-400'}">${subTotal.toLocaleString('vi-VN')}đ</span>
                          </div>

                          <div class="flex items-center justify-between gap-2 text-[10px] text-slate-500 min-w-0">
                            <div class="flex items-center gap-1.5 min-w-0 truncate">
                              <span class="shrink-0">Sếp: <b class="text-[#181a20] font-semibold">${escapeHtml(owner.name)}</b></span>
                              ${partnerText ? `<span class="text-slate-300 shrink-0">•</span><span class="truncate">Đối tác: <b class="text-slate-700 font-semibold">${escapeHtml(partnerText)}</b></span>` : ''}
                            </div>
                            ${sh.isHold && !sh.countHoldForBilling ? `<span class="text-[9px] font-bold text-[#b46905] shrink-0">Tạm giữ</span>` : ''}
                          </div>
                        </div>

                        <div class="p-2 flex-1 flex flex-col justify-between gap-2">
                          <div class="space-y-1.5">
                            ${sh.isHold ? `
                              <div onclick="ctpActions.toggleHoldBilling('${sh.id}')" class="flex items-center justify-between gap-2 px-2 py-1 rounded-[5px] border cursor-pointer transition select-none ${
                                sh.countHoldForBilling
                                  ? 'bg-[#38cab3]/12 border-[#38cab3]/40 text-[#1d8f7d]'
                                  : 'bg-white border-[#f7b731]/50 text-[#b46905] hover:bg-[#fef3c7]/50'
                              }">
                                <span class="text-[10px] font-bold truncate">
                                  ${sh.countHoldForBilling ? 'Đang tính tiền lịch giữ' : 'Tính tiền lịch giữ (0đ)'}
                                </span>
                                <div class="w-7 h-3.5 rounded-full p-0.5 transition-colors shrink-0 ${sh.countHoldForBilling ? 'bg-[#38cab3]' : 'bg-slate-300'}">
                                  <div class="w-2.5 h-2.5 rounded-full bg-white transition-transform ${sh.countHoldForBilling ? 'translate-x-3.5' : 'translate-x-0'}"></div>
                                </div>
                              </div>
                            ` : ''}

                            ${isCounted ? `
                              <div class="space-y-1">
                                <div class="flex items-center justify-between">
                                  <span class="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wide">Nhiệm vụ</span>
                                  <span class="font-bold text-[10px] text-slate-600">${getShowTaskSum(item).toLocaleString('vi-VN')}đ</span>
                                </div>
                                <div class="grid grid-cols-3 gap-1">
                                  ${taskList.map(t => {
                                    const checked = item.tasks?.[t.key] !== undefined && item.tasks?.[t.key] !== null;
                                    const val = checked ? item.tasks[t.key] : t.def;
                                    return `
                                      <div class="h-6 rounded-[4px] border px-1.5 flex items-center justify-between gap-1 transition min-w-0 ${
                                        checked
                                          ? 'bg-[#f0fdfa] border-[#38cab3] text-[#181a20]'
                                          : 'bg-[#f8f9fa] hover:bg-slate-100 border-[#e2e8f0] text-slate-600'
                                      }">
                                        <button
                                          type="button"
                                          onclick="ctpActions.toggleTask('${sh.id}', '${t.key}')"
                                          class="text-left text-[10px] truncate cursor-pointer ${checked ? 'text-[#0f766e] font-bold shrink-0' : 'text-slate-600 font-medium w-full'}"
                                        >${t.label}</button>
                                        ${checked ? `
                                          <input
                                            type="text"
                                            inputmode="decimal"
                                            value="${formatCompactMoneyPlain(val)}"
                                            onfocus="state.isTypingFinanceInput=true;this.value='${Number(val || 0) || ''}';this.select();"
                                            oninput="ctpActions.handleTaskPriceInput('${sh.id}', '${t.key}', this)"
                                            onblur="ctpActions.finishTaskPriceInput('${sh.id}', '${t.key}', this)"
                                            class="flex-1 min-w-0 bg-transparent text-right font-bold text-[10px] text-[#181a20] focus:outline-none"
                                          />
                                        ` : ''}
                                      </div>
                                    `;
                                  }).join('')}
                                </div>
                              </div>
                            ` : ''}
                          </div>

                          ${isCounted ? `
                            <div class="pt-1.5 border-t ${sh.isHold ? 'border-[#f7b731]/40' : 'border-[#eaedf1]'} space-y-1">
                              <div class="flex items-center justify-between gap-2">
                                <div class="flex items-center gap-1.5 min-w-0">
                                  <span class="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wide shrink-0">Phát sinh</span>
                                  ${myExtras.length > 0 ? `
                                    <span id="ctp-show-extra-sum-${sh.id}" class="font-bold text-[10px] text-[#0f766e] shrink-0">
                                      ${myExtrasSum.toLocaleString('vi-VN')}đ
                                    </span>
                                  ` : ''}
                                </div>
                                <button type="button" onclick="ctpActions.addExtraItem('${sh.id}')" class="px-1.5 py-0.5 rounded-[4px] bg-[#f1f4f9] hover:bg-slate-200 border border-[#dce2ea] text-[#181a20] text-[9.5px] font-semibold transition shrink-0 cursor-pointer">+ Thêm</button>
                              </div>

                              <div class="${hasEditingRow ? 'max-h-44' : myExtras.length === 0 ? 'h-4' : 'max-h-[78px]'} overflow-y-auto custom-scroll pr-0.5">
                                ${myExtras.length === 0 ? `
                                  <div class="h-full flex items-center text-[10px] text-slate-400">Không có phát sinh</div>
                                ` : `
                                  <ul class="divide-y divide-[#eaedf1]">
                                    ${myExtras.map((ex, exIdx) => {
                                      const rowKey = `${sh.id}_${ex.id || exIdx}`;
                                      const isEditingRow = state.ctpEditingExtraKey === rowKey;
                                      if (isEditingRow) {
                                        return `
                                          <li class="py-1 flex items-center gap-1.5">
                                            <div class="flex-1 min-w-0 flex items-center gap-1 p-1 rounded-[5px] bg-[#f8f9fa] border border-[#dce2ea]">
                                              <input
                                                id="ctp-extra-name-${escapeHtml(rowKey)}"
                                                type="text"
                                                value="${escapeHtml(ex.name || '')}"
                                                oninput="ctpActions.saveExtraField('${sh.id}', ${exIdx}, 'name', this, '${escapeHtml(ex.id || '')}')"
                                                onkeydown="if(event.key==='Enter'){event.preventDefault();ctpActions.finishEditExtra();}"
                                                placeholder="Khoản chi..."
                                                class="flex-1 min-w-0 h-6 px-2 bg-white border border-[#dce2ea] rounded-[4px] text-[10.5px] font-semibold text-[#181a20] focus:outline-none focus:border-[#38cab3]"
                                              />
                                              <input
                                                type="text"
                                                inputmode="decimal"
                                                value="${ex.amount ? Number(ex.amount) : ''}"
                                                oninput="ctpActions.saveExtraField('${sh.id}', ${exIdx}, 'amount', this, '${escapeHtml(ex.id || '')}')"
                                                onkeydown="if(event.key==='Enter'){event.preventDefault();ctpActions.finishEditExtra();}"
                                                placeholder="Số tiền"
                                                class="w-16 shrink-0 h-6 px-1.5 bg-white border border-[#dce2ea] rounded-[4px] text-[10.5px] font-bold text-[#0f766e] text-right focus:outline-none focus:border-[#38cab3]"
                                              />
                                            </div>
                                            <button
                                              type="button"
                                              onclick="ctpActions.finishEditExtra()"
                                              title="Xong"
                                              class="px-1 text-[#0f766e] hover:text-emerald-800 font-bold text-[11px] shrink-0 transition cursor-pointer"
                                            >Lưu</button>
                                            <button
                                              type="button"
                                              onclick="ctpActions.removeExtraItem('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')"
                                              title="Xóa khoản chi"
                                              class="px-1 text-slate-400 hover:text-[#dc2626] font-bold text-[11px] shrink-0 transition cursor-pointer"
                                            >✕</button>
                                          </li>
                                        `;
                                      }

                                      return `
                                        <li class="flex items-center justify-between gap-1.5 py-0.5">
                                          <div class="flex items-center gap-1.5 min-w-0 flex-1 text-[10.5px]">
                                            <span class="font-semibold text-[#181a20] truncate">${escapeHtml(ex.name || 'Khoản phát sinh')}</span>
                                            <span class="text-slate-300 shrink-0">—</span>
                                            <span class="font-bold text-[#0f766e] shrink-0">${Number(ex.amount || 0).toLocaleString('vi-VN')}đ</span>
                                          </div>
                                          <div class="flex items-center gap-0.5 shrink-0">
                                            <button
                                              type="button"
                                              onclick="ctpActions.startEditExtra('${escapeHtml(rowKey)}')"
                                              class="px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-semibold text-slate-500 hover:text-[#181a20] hover:bg-slate-100 transition cursor-pointer"
                                            >Sửa</button>
                                            <button
                                              type="button"
                                              onclick="ctpActions.removeExtraItem('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')"
                                              title="Xóa khoản chi"
                                              class="w-4 h-4 rounded-[4px] text-slate-400 hover:text-[#dc2626] hover:bg-rose-50 font-bold text-[9.5px] flex items-center justify-center transition cursor-pointer"
                                            >✕</button>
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

                        <div id="ctp-save-show-bar-${escapeHtml(sh.id)}" class="${isShowDirty ? 'flex' : 'hidden'} items-center justify-between gap-2 px-2.5 py-1.5 bg-[#f0fdfa] border-t border-[#99f6e4]">
                          <span class="text-[9.5px] font-semibold text-[#0f766e] truncate">Có thay đổi chưa lưu</span>
                          <button
                            type="button"
                            onclick="ctpActions.saveShowCtp('${escapeHtml(sh.id)}')"
                            class="h-6 px-2.5 rounded-[4px] bg-[#181a20] hover:bg-[#272b36] text-white font-bold text-[10px] inline-flex items-center gap-1 shrink-0 cursor-pointer transition"
                          ><span class="text-[#38cab3]">${CTP_SVG.save}</span><span>Lưu</span></button>
                        </div>
                      </article>
                    `;
                  }).join('')}
                </div>
              `}

              ${filteredShows.length > 0 ? `
                <div class="lg:hidden space-y-1.5 pb-2">
                  <button type="button" onclick="ctpActions.autoFillFromRoles()" class="as-ctp-autofill-btn w-full py-2 px-3 rounded-[5px] bg-[#181a20] hover:bg-slate-800 text-[#fbbf24] font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer">
                    ${CTP_SVG.bolt}
                    <span>Tự điền nhanh CTP theo vai trò đã gắn</span>
                  </button>
                  <button type="button" onclick="ctpActions.openAddCustomShowModal()" class="as-ctp-custom-note-btn w-full py-2 px-3 rounded-[5px] bg-white hover:bg-[#f8f9fa] text-[#181a20] border border-dashed border-[#cbd5e1] font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer">
                    <span>+ Tự note thêm Show ngoài lịch</span>
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      </div>

      <div class="as-ctp-bottom-bar lg:hidden px-3 py-1.5 bg-white border-t border-[#dce2ea] shrink-0 flex items-center gap-2">
        <button type="button" onclick="ctpActions.generateBill()" style="border-radius: 5px !important;" class="as-ctp-lum-btn flex-1 h-8 bg-[#0f766e] hover:bg-[#115e59] text-white font-bold px-3 text-[11px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition cursor-pointer"><span class="text-[#ccfbf1]">${CTP_SVG.receipt}</span><span>LỤM CTP</span></button>
      </div>
    </div>
  `;
}

export function renderCtpBillModalHtml() {
  const bm = state.ctpBillModal;
  if (!bm) return '';
  const prof = state.memberProfiles?.[state.currentUserId] || {};
  const memberNickname = (bm.memberName || prof.fullName || '').trim();
  const bankHolderName = (prof.fullName || bm.memberName || '').trim().toUpperCase();
  const qrUrl = prof.bankAcc ? buildVietQrUrl(prof.bankBin, prof.bankAcc) : '';

  const renderFullLines = (fullArr, compactArr) => {
    const rawList = Array.isArray(fullArr) && fullArr.length > 0
      ? fullArr
      : (Array.isArray(compactArr) ? compactArr : []);
    const items = rawList
      .flatMap(x => String(x || '').split(/\n+|,\s*(?=-\s*)/))
      .map(s => s.trim())
      .filter(Boolean);
    if (!items.length) return '<span class="text-slate-400">-</span>';
    return `<div class="space-y-0.5 leading-snug whitespace-nowrap">${items.map(line => `<div>${escapeHtml(line)}</div>`).join('')}</div>`;
  };

  return `
    <div onclick="ctpActions.closeBillModal()" style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;" class="as-backdrop-anim fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4 tabular-nums">
      <div onclick="event.stopPropagation()" id="ctp-bill-capture-area" class="as-sheet-slide-up bg-white w-full max-w-2xl rounded-[8px] sm:rounded-[6px] border border-[#dce2ea] text-[11.5px] text-[#22252f] shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden">
        <div class="as-bill-modal-head flex items-center justify-between gap-2.5 px-4 py-2.5 bg-[#f4f6f9] border-b border-[#dce2ea] shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-[3.5px] h-7 rounded-[2px] bg-[#38cab3] shrink-0"></span>
            <div class="min-w-0">
              <h3 class="font-bold text-[13px] sm:text-[13.5px] text-[#181a20] leading-tight truncate">Bảng CTP Tháng ${bm.month}/${state.selectedYear}</h3>
              <p class="text-[10.5px] font-medium text-slate-500 mt-0.5 truncate">Nhân sự: <b class="text-[#181a20]">${escapeHtml(memberNickname)}</b> • Sếp: <b class="text-[#0f766e]">${escapeHtml(bm.ownerTitle)}</b></p>
            </div>
          </div>
          <button type="button" data-html2canvas-ignore="true" onclick="ctpActions.closeBillModal()" aria-label="Đóng" style="border-radius: 5px !important;" class="w-7 h-7 bg-white hover:bg-slate-100 border border-[#dce2ea] text-[#181a20] inline-flex items-center justify-center shrink-0 cursor-pointer transition">${CTP_SVG.close}</button>
        </div>

        <div class="as-bill-modal-body flex-1 min-h-0 flex flex-col p-3.5 sm:p-4 gap-3 overflow-hidden bg-white">
          <div class="as-bill-left-col flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            <div style="-webkit-overflow-scrolling: touch;" class="as-bill-table-wrap flex-1 min-h-0 overflow-auto custom-scroll border border-[#dce2ea] rounded-[5px]">
              <table class="ctp-bill-capture-table w-full min-w-[540px] border-collapse text-[10.5px]">
                <thead class="sticky top-0 bg-[#f1f4f9] text-[#22252f] font-bold border-b border-[#dce2ea]">
                  <tr>
                    <th class="py-1.5 px-2 text-center whitespace-nowrap">STT</th>
                    <th class="py-1.5 px-2 text-center whitespace-nowrap">Ngày</th>
                    <th class="py-1.5 px-2 text-left whitespace-nowrap">Show</th>
                    <th class="py-1.5 px-2 text-left whitespace-nowrap">Nhiệm vụ</th>
                    <th class="py-1.5 px-2 text-left whitespace-nowrap">Phát sinh</th>
                    <th class="py-1.5 px-2 text-right whitespace-nowrap">Tổng</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#eaedf1] bg-white">
                  ${bm.rows.map(r => `
                    <tr>
                      <td class="py-1.5 px-2 text-center align-top whitespace-nowrap text-slate-400 font-semibold">${r.stt}</td>
                      <td class="py-1.5 px-2 text-center font-semibold text-[#181a20] align-top whitespace-nowrap">${escapeHtml(r.dateLabel)}</td>
                      <td class="py-1.5 px-2 font-bold text-[#181a20] align-top">${escapeHtml(r.location)}</td>
                      <td class="py-1.5 px-2 text-slate-700 align-top">${renderFullLines(r.taskBullets, r.taskBulletsCompact)}</td>
                      <td class="py-1.5 px-2 text-slate-600 align-top">${renderFullLines(r.extraBullets, r.extraBulletsCompact)}</td>
                      <td class="py-1.5 px-2 text-right font-bold text-[#0f766e] align-top whitespace-nowrap">${Number(r.showSum || 0).toLocaleString('vi-VN')}đ</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div class="px-3 py-2 rounded-[5px] bg-[#f8f9fa] border border-[#dce2ea] flex items-center justify-between gap-2 text-[11.5px] font-bold shrink-0">
              <span class="text-slate-500">Tổng cộng (${bm.rows.length} show)</span>
              <span class="text-[#0f766e] text-[13px] font-extrabold">${Number(bm.total || 0).toLocaleString('vi-VN')}đ</span>
            </div>
          </div>

          <div class="as-bill-right-col flex flex-col gap-2.5 shrink-0">
            ${qrUrl ? `
              <div class="as-bill-qr-box flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-[6px] bg-[#f8f9fa] border border-[#dce2ea] shrink-0">
                <div class="text-[10.5px] sm:text-[11px] space-y-0.5 min-w-0">
                  <div class="font-bold text-[#181a20] uppercase whitespace-nowrap inline-flex items-center gap-1.5">${CTP_SVG.qr}<span>Quét mã VietQR</span></div>
                  <div class="truncate text-slate-600">Ngân hàng: <b class="text-[#181a20]">${escapeHtml(getBankName(prof.bankBin))}</b></div>
                  <div class="truncate text-slate-600">Chủ TK: <b class="uppercase text-[#181a20]">${escapeHtml(bankHolderName)}</b></div>
                  <div class="truncate text-slate-600">Số TK: <b class="text-[#0f766e]">${escapeHtml(prof.bankAcc)}</b></div>
                </div>
                <img src="${qrUrl}" alt="VietQR" class="vietqr-img-el w-20 h-20 sm:w-24 sm:h-24 object-contain bg-white p-1 rounded-[5px] border border-[#dce2ea] shrink-0" />
              </div>
            ` : ''}

            <div data-html2canvas-ignore="true" style="padding-bottom: max(4px, env(safe-area-inset-bottom));" class="as-bill-actions-grid pt-2 border-t border-[#eaedf1] grid grid-cols-2 sm:grid-cols-4 gap-1.5 shrink-0">
              <button type="button" onclick="ctpActions.captureBillImage()" class="h-8 bg-[#f7b731] hover:bg-[#e5a620] text-[#181a20] font-bold rounded-[5px] text-[11px] inline-flex items-center justify-center gap-1 transition cursor-pointer">${CTP_SVG.camera}<span>Chụp Ảnh</span></button>
              <button type="button" onclick="ctpActions.copyBillText()" class="h-8 bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-bold rounded-[5px] text-[11px] transition cursor-pointer">Copy Zalo</button>
              <button type="button" onclick="ctpActions.copyExcelTable()" class="h-8 bg-[#181a20] hover:bg-slate-800 text-white font-bold rounded-[5px] text-[11px] transition cursor-pointer">Copy Bảng</button>
              <button type="button" onclick="ctpActions.exportBillExcelFile()" class="h-8 bg-white hover:bg-slate-100 text-[#181a20] border border-[#dce2ea] font-bold rounded-[5px] text-[11px] transition cursor-pointer">Tải .XLSX</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

if (typeof window !== 'undefined' && !window.__asLandscapeScrollBound) {
  window.__asLandscapeScrollBound = true;
  const lastScrollTopMap = new WeakMap();

  function isPhoneViewport() {
    return window.innerWidth <= 1024 && Math.min(window.innerWidth, window.innerHeight) <= 600;
  }

  function setNavHidden(hide) {
    const nextState = isPhoneViewport() && Boolean(hide);
    document.querySelectorAll('nav').forEach(nav => {
      nav.classList.toggle('as-nav-hidden', nextState);
      nav.classList.toggle('as-nav-hidden-landscape', nextState);
    });
  }

  window.asHandleLandscapeScroll = function (el) {
    if (!isPhoneViewport()) {
      setNavHidden(false);
      return;
    }
    if (!el || typeof el.scrollTop !== 'number') return;

    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 12) {
      setNavHidden(false);
      return;
    }

    const st = Math.max(0, Math.min(el.scrollTop, maxScroll));
    const prev = lastScrollTopMap.get(el) ?? st;
    const delta = st - prev;
    lastScrollTopMap.set(el, st);

    if (st <= 10) {
      setNavHidden(false);
    } else if (delta > 6) {
      setNavHidden(true);
    } else if (delta < -6) {
      setNavHidden(false);
    }
  };

  document.addEventListener('scroll', (e) => {
    const target = e.target;
    if (
      target &&
      target !== document &&
      typeof target.scrollTop === 'number' &&
      target.scrollHeight > target.clientHeight + 20 &&
      !target.closest?.('.fixed.inset-0')
    ) {
      window.asHandleLandscapeScroll(target);
    }
  }, { capture: true, passive: true });

  window.addEventListener('resize', () => {
    if (!isPhoneViewport()) setNavHidden(false);
  }, { passive: true });
}
