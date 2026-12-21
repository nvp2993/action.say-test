import { state } from '../state/store.js';
import { OWNER_STATUS_OPTIONS, CREW_CTP_STATUS_OPTIONS } from '../config/constants.js';
import { escapeHtml, getShowDays, getMember, formatCompactMoneyPlain } from '../utils/helpers.js';
import { getVisiblePartnerText } from '../services/show.service.js';
import { calculateOwnerShowMetrics, calculateCrewShowMetrics, getDefaultRateForTask, getMemberExtrasForShow, getCrewExtrasForOwnerShow } from '../services/finance.service.js';
import { renderUnifiedDateBarHtml } from './header.ui.js';

const DEBT_SVG = {
  wallet: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>`,
  send: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`,
  save: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
  empty: `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/></svg>`,
  bolt: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
  edit: `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
  chevUp: `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>`,
  chevDown: `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`
};

function shouldCountShowMoney(sh) {
  return !sh?.isHold || Boolean(sh?.countHoldForBilling);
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

function isShowBodyExpanded(showId) {
  const collapsedMap = state.ownerCollapsedShowIds || {};
  if (collapsedMap && typeof collapsedMap === 'object' && collapsedMap[showId]) {
    return false;
  }
  return true;
}

function formatCleanStatusLabel(label) {
  return String(label || '')
    .replace(/^[^\p{L}\p{N}]+/gu, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2300}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/Chủ Show\s*(trả)?/gi, 'trả')
    .replace(/\s+/g, ' ')
    .trim();
}

function getColoredStatusBtnClass(statusId, isActive) {
  const isSettled = statusId === 'settled';
  if (!isActive) {
    return 'bg-white hover:bg-[#f8f9fa] text-slate-600 border-[#e2e8f0] font-medium';
  }
  if (isSettled) {
    return 'bg-[#f0fdfa] text-[#0f766e] border-[#38cab3] font-bold';
  }
  return 'bg-[#fffbeb] text-[#b46905] border-[#f59e0b] font-bold';
}

function getEyeIconSvg(isHidden) {
  if (isHidden) {
    return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;
  }
  return `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

export function renderDebtTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid);

  const getOwnerClientInfo = (sh) => {
    const rawPartner = String(sh?.partner || '').trim();
    if (rawPartner) {
      return {
        key: `client:${rawPartner.toLowerCase()}`,
        label: rawPartner,
        isUnnamedClient: false
      };
    }
    const cleanLoc = sh?.isHold ? cleanHoldTitle(sh.location) : String(sh?.location || '').trim();
    return {
      key: `client_show:${sh.id}`,
      label: cleanLoc || 'Khách lẻ',
      isUnnamedClient: true
    };
  };

  const prevCarryByBoss = new Map();
  let prevCarryCount = 0;
  let prevCarryAmount = 0;

  if (!state.ownerAllMonths && Number(state.ownerMonth) > 1) {
    (state.shows || []).forEach(sh => {
      if (!sh || sh.isCancelled || sh.isPersonalBusy || !sh.startDate) return;
      if (sh.ownerId !== uid && !(sh.memberIds || []).includes(uid)) return;
      const [y, m] = sh.startDate.split('-').map(Number);
      if (y !== state.selectedYear || !(m < Number(state.ownerMonth))) return;
      if (!shouldCountShowMoney(sh)) return;

      const isOwner = sh.ownerId === uid;
      let key = '';
      let carryName = '';
      let carryBg = '#334155';
      let isUnnamedClient = false;

      if (isOwner) {
        const clientInfo = getOwnerClientInfo(sh);
        key = clientInfo.key;
        carryName = clientInfo.label;
        carryBg = clientInfo.isUnnamedClient ? '#94a3b8' : '#0f766e';
        isUnnamedClient = clientInfo.isUnnamedClient;
      } else {
        const ownerMem = getMember(sh.ownerId);
        key = `boss:${sh.ownerId || 'unknown'}`;
        carryName = ownerMem.name;
        carryBg = ownerMem?.bg || '#334155';
      }

      let pending = 0;
      let isUnsettled = false;
      if (isOwner) {
        const mObj = calculateOwnerShowMetrics(sh);
        if (mObj.rec.status !== 'settled' && mObj.remainingClientDebt > 0) {
          pending = mObj.remainingClientDebt;
          isUnsettled = true;
        }
      } else {
        const cm = calculateCrewShowMetrics(sh);
        if (!cm.isSettled && cm.pendingCtpDebt > 0) {
          pending = cm.pendingCtpDebt;
          isUnsettled = true;
        }
      }

      if (isUnsettled && pending > 0) {
        prevCarryCount++;
        prevCarryAmount += pending;
        if (!prevCarryByBoss.has(key)) {
          prevCarryByBoss.set(key, {
            key,
            name: carryName,
            bg: carryBg,
            isOwner,
            isUnnamedClient,
            count: 0,
            amount: 0,
            months: new Set()
          });
        }
        const entry = prevCarryByBoss.get(key);
        entry.count++;
        entry.amount += pending;
        if (m) entry.months.add(m);
      }
    });
  }

  const allInvolved = (state.shows || []).filter(sh => {
    if (!sh || sh.isCancelled || sh.isPersonalBusy || !sh.startDate) return false;
    if (sh.ownerId !== uid && !(sh.memberIds || []).includes(uid)) return false;
    const [y, m] = sh.startDate.split('-').map(Number);
    if (y !== state.selectedYear) return false;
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
    if (isOwner) cOwner++;
    else cCrew++;

    if (!shouldCountShowMoney(sh)) return;

    if (isOwner) {
      const m = calculateOwnerShowMetrics(sh);
      const isSettled = m.rec.status === 'settled';
      ownerPriceSum += m.clientPrice;
      ownerExpSum += m.totalExpense;
      ownerProfitSum += m.netProfit;
      ownerUnpaidSum += m.remainingClientDebt;

      if (isSettled) {
        settledCount++;
        settledNetSum += m.netProfit;
        settledClientPaidSum += m.clientPrice;
      } else {
        unsettledCount++;
        unsettledClientDebtSum += m.remainingClientDebt;
      }
    } else {
      const cm = calculateCrewShowMetrics(sh);
      const isSettled = cm.isSettled;
      crewBillSum += cm.grossCtp;
      crewExtraExpSum += cm.extraBillSum;
      crewPocketSum += cm.netPocket;
      crewUnpaidSum += cm.pendingCtpDebt;

      if (isSettled) {
        settledCount++;
        settledNetSum += cm.netPocket;
        settledCrewPaidSum += cm.grossCtp;
      } else {
        unsettledCount++;
        unsettledCrewDebtSum += cm.pendingCtpDebt;
      }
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
  const fmtMonthsTag = (mSet) => {
    if (!mSet || !mSet.size) return '';
    return Array.from(mSet).sort((a, b) => a - b).map(mo => `T${mo}`).join(', ');
  };

  // Khối 1: Gom theo Chủ show (show đi CTP) và theo Khách hàng (show mình làm chủ show)
  const entityMap = new Map();
  // Khối 2 (khi xem Cả năm): Gom nợ cộng dồn theo Chủ show để tra cứu giống lúc xem tháng
  const yearCarryByBoss = new Map();

  allInvolved.forEach(sh => {
    const isOwner = sh.ownerId === uid;
    const shMonth = Number(String(sh.startDate || '').split('-')[1]) || 0;

    let entityKey = '';
    let entityName = '';
    let entityBg = '#38cab3';
    let isUnnamedClient = false;

    if (isOwner) {
      const clientInfo = getOwnerClientInfo(sh);
      entityKey = clientInfo.key;
      entityName = clientInfo.label;
      entityBg = clientInfo.isUnnamedClient ? '#94a3b8' : '#0f766e';
      isUnnamedClient = clientInfo.isUnnamedClient;
    } else {
      const ownerMem = getMember(sh.ownerId);
      entityKey = `boss:${sh.ownerId || 'unknown'}`;
      entityName = ownerMem.name;
      entityBg = ownerMem?.bg || '#334155';
    }

    if (!entityMap.has(entityKey)) {
      entityMap.set(entityKey, {
        key: entityKey,
        name: entityName,
        bg: entityBg,
        isOwner,
        isUnnamedClient,
        showCount: 0,
        settledCount: 0,
        billOrPrice: 0,
        pendingAmount: 0
      });
    }

    const g = entityMap.get(entityKey);
    g.showCount++;
    if (!shouldCountShowMoney(sh)) return;

    let pendingForCarry = 0;
    let isUnsettledForCarry = false;

    if (isOwner) {
      const m = calculateOwnerShowMetrics(sh);
      g.billOrPrice += m.clientPrice;
      if (m.rec.status === 'settled') {
        g.settledCount++;
      } else {
        g.pendingAmount += m.remainingClientDebt;
        if (m.remainingClientDebt > 0) {
          pendingForCarry = m.remainingClientDebt;
          isUnsettledForCarry = true;
        }
      }
    } else {
      const cm = calculateCrewShowMetrics(sh);
      g.billOrPrice += cm.grossCtp;
      if (cm.isSettled) {
        g.settledCount++;
      } else {
        g.pendingAmount += cm.pendingCtpDebt;
        if (cm.pendingCtpDebt > 0) {
          pendingForCarry = cm.pendingCtpDebt;
          isUnsettledForCarry = true;
        }
      }
    }

    if (isUnsettledForCarry && pendingForCarry > 0) {
      if (!yearCarryByBoss.has(entityKey)) {
        yearCarryByBoss.set(entityKey, {
          key: entityKey,
          name: entityName,
          bg: entityBg,
          isOwner,
          isUnnamedClient,
          count: 0,
          amount: 0,
          months: new Set()
        });
      }
      const cEntry = yearCarryByBoss.get(entityKey);
      cEntry.count++;
      cEntry.amount += pendingForCarry;
      if (shMonth) cEntry.months.add(shMonth);
    }
  });

  const entitySummaryList = Array.from(entityMap.values())
    .filter(g => {
      if (isUnsettledTab) return g.pendingAmount > 0;
      if (filterMode === 'role_owner') return g.isOwner;
      if (filterMode === 'role_crew') return !g.isOwner;
      if (filterMode === 'settled') return g.settledCount > 0;
      return true;
    })
    .sort((a, b) => b.pendingAmount - a.pendingAmount || b.showCount - a.showCount);

  const prevCarryList = Array.from(prevCarryByBoss.values())
    .sort((a, b) => b.amount - a.amount || b.count - a.count);
  const yearCarryList = Array.from(yearCarryByBoss.values())
    .sort((a, b) => b.amount - a.amount || b.count - a.count);

  const displayCarryList = state.ownerAllMonths ? yearCarryList : prevCarryList;
  const displayCarryCount = displayCarryList.reduce((s, item) => s + item.count, 0);
  const displayCarryAmount = displayCarryList.reduce((s, item) => s + item.amount, 0);

  let statCards = [];
  if (filterMode === 'role_owner') {
    statCards = [
      { label: 'Doanh thu khách', val: fmtMoney(ownerPriceSum), dotCls: '', wrapCls: 'bg-[#181a20] border-[#181a20] text-white', labelCls: 'text-slate-400', valCls: 'text-[#fbbf24]' },
      { label: 'Tổng chi phí', val: fmtMoney(ownerExpSum), dotCls: 'bg-[#ef4444]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#dc2626]' },
      { label: 'Lãi ròng chủ show', val: `${ownerProfitSum >= 0 ? '+' : ''}${fmtMoney(ownerProfitSum)}`, dotCls: 'bg-[#10b981]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#0f766e]' },
      { label: 'Khách còn nợ', val: fmtMoney(ownerUnpaidSum), dotCls: 'bg-[#f59e0b]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#d97706]' }
    ];
  } else if (filterMode === 'role_crew') {
    statCards = [
      { label: 'Tổng bill CTP', val: fmtMoney(crewBillSum), dotCls: '', wrapCls: 'bg-[#181a20] border-[#181a20] text-white', labelCls: 'text-slate-400', valCls: 'text-[#fbbf24]' },
      { label: 'Chi phí phát sinh', val: fmtMoney(crewExtraExpSum), dotCls: 'bg-slate-400', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#181a20]' },
      { label: 'Thực nhận về', val: `${crewPocketSum >= 0 ? '+' : ''}${fmtMoney(crewPocketSum)}`, dotCls: 'bg-[#10b981]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#0f766e]' },
      { label: 'CTP chưa nhận', val: fmtMoney(crewUnpaidSum), dotCls: 'bg-[#f59e0b]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#d97706]' }
    ];
  } else if (filterMode === 'settled') {
    statCards = [
      { label: 'Đã nhận (ròng)', val: `${settledNetSum >= 0 ? '+' : ''}${fmtMoney(settledNetSum)}`, dotCls: '', wrapCls: 'bg-[#181a20] border-[#181a20] text-white', labelCls: 'text-slate-400', valCls: 'text-[#5eead4]' },
      { label: 'Đã thu khách', val: fmtMoney(settledClientPaidSum), dotCls: 'bg-slate-400', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#181a20]' },
      { label: 'Đã nhận CTP', val: fmtMoney(settledCrewPaidSum), dotCls: 'bg-[#10b981]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#0f766e]' },
      { label: 'Show hoàn tất', val: `${settledCount} show`, dotCls: 'bg-[#38cab3]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#181a20]' }
    ];
  } else if (filterMode === 'unsettled') {
    statCards = [
      { label: 'Tổng công nợ', val: fmtMoney(totalUncollectedToWallet), dotCls: '', wrapCls: 'bg-[#181a20] border-[#181a20] text-white', labelCls: 'text-slate-400', valCls: 'text-rose-400' },
      { label: 'Nợ khách hàng', val: fmtMoney(unsettledClientDebtSum), dotCls: 'bg-[#f59e0b]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#d97706]' },
      { label: 'Nợ CTP', val: fmtMoney(unsettledCrewDebtSum), dotCls: 'bg-slate-400', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#181a20]' },
      { label: 'Show chưa xong', val: `${unsettledCount} show`, dotCls: 'bg-[#ef4444]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#d97706]' }
    ];
  } else {
    statCards = [
      { label: 'Tổng thu nhập', val: `${totalIncomeAll >= 0 ? '+' : ''}${fmtMoney(totalIncomeAll)}`, dotCls: '', wrapCls: 'bg-[#181a20] border-[#181a20] text-white', labelCls: 'text-slate-400', valCls: 'text-[#fbbf24]' },
      { label: 'Lãi nhận khách', val: `${ownerProfitSum >= 0 ? '+' : ''}${fmtMoney(ownerProfitSum)}`, dotCls: 'bg-slate-400', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#181a20]' },
      { label: 'CTP đi làm', val: `${crewPocketSum >= 0 ? '+' : ''}${fmtMoney(crewPocketSum)}`, dotCls: 'bg-[#10b981]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#0f766e]' },
      { label: 'Chưa thu về ví', val: fmtMoney(totalUncollectedToWallet), dotCls: 'bg-[#ef4444]', wrapCls: 'bg-white border-[#dce2ea] text-[#181a20]', labelCls: 'text-slate-500', valCls: 'text-[#dc2626]' }
    ];
  }

  const filtered = allInvolved.filter(sh => {
    const isOwner = sh.ownerId === uid;
    const bossKey = isOwner ? `self_owner:${uid}` : `boss:${sh.ownerId || 'unknown'}`;
    if (selectedBossKey !== 'all') {
      if (selectedBossKey.startsWith('client:') || selectedBossKey.startsWith('client_show:')) {
        if (!isOwner || getOwnerClientInfo(sh).key !== selectedBossKey) return false;
      } else if (bossKey !== selectedBossKey) {
        return false;
      }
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
    { id: 'all', label: `ALL (${allInvolved.length})` },
    { id: 'role_owner', label: `Chủ (${cOwner})` },
    { id: 'role_crew', label: `CTP (${cCrew})` },
    { id: 'unsettled', label: 'Chưa thu' },
    { id: 'settled', label: 'Đã xong' }
  ].map(f => `<button type="button" onclick="ownerActions.setFilterStatus('${f.id}')" class="as-ios-seg-item ${filterMode === f.id ? 'active' : ''}">${f.label}</button>`).join('');

  return `
    <div style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;" class="flex-1 flex flex-col min-h-0 min-w-0 bg-[#f4f6f9] text-xs tabular-nums">
      <style>
        .as-debt-header-shell .as-debt-stat-card span,
        .as-debt-content-inner .as-debt-stat-card span {
          font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif !important;
          letter-spacing: 0 !important;
        }
        .as-debt-content-inner .as-debt-stat-card {
          border-radius: 6px !important;
        }
        .as-debt-top-send-btn {
          border-radius: 5px !important;
        }
      </style>

      <div class="as-debt-header-shell bg-white px-2.5 sm:px-3 py-1.5 sm:py-2 border-b border-[#dce2ea] shrink-0 space-y-1.5">
        <div class="as-debt-top-row flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0 text-[#181a20]">
            <span class="w-[3px] h-3.5 rounded-full bg-[#38cab3] shrink-0"></span>
            ${DEBT_SVG.wallet}
            <span class="as-debt-title font-bold text-xs uppercase tracking-tight truncate">CÔNG NỢ: ${escapeHtml(curMem.name)}</span>
          </div>
          <div class="as-ios-seg-bar as-debt-inline-seg hidden">${segItemsHtml}</div>
          <div class="as-debt-top-actions flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="ownerActions.openClientDebtBill()" style="border-radius: 5px !important;" class="as-debt-top-send-btn inline-flex items-center gap-1 h-6 px-2.5 bg-[#0f766e] hover:bg-[#115e59] text-white text-[10.5px] font-bold transition cursor-pointer">
              <span class="text-[#ccfbf1]">${DEBT_SVG.send}</span>
              <span>Gửi Phiếu Công Nợ</span>
            </button>
            <button type="button" onclick="appActions.toggleHideMoneyMode()" title="${hide ? 'Hiện tiền' : 'Ẩn tiền'}" aria-label="${hide ? 'Hiện tiền' : 'Ẩn tiền'}" style="border-radius: 5px !important;" class="as-debt-hide-btn as-hide-money-btn h-6 px-2 bg-[#f1f4f9] hover:bg-slate-200 border border-[#dce2ea] text-[10.5px] font-semibold text-[#181a20] transition inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer">
              ${getEyeIconSvg(hide)}
              <span class="as-hide-money-label hidden sm:inline">${hide ? 'Hiện tiền' : 'Ẩn tiền'}</span>
            </button>
          </div>
        </div>
        <div class="as-debt-subbar space-y-1.5">
          <div class="as-ios-seg-bar as-debt-portrait-seg">${segItemsHtml}</div>
          <div class="as-debt-datebar-wrap">
            ${renderUnifiedDateBarHtml('owner')}
          </div>
        </div>
      </div>

      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside class="hidden lg:flex flex-col gap-3 p-3.5 bg-[#f6f7f9] border-r border-[#dce2ea] overflow-y-auto custom-scroll">
          <div class="bg-white p-3 rounded-[6px] border border-[#dce2ea] space-y-2 text-[10.5px]">
            <div class="flex items-center justify-between pb-1.5 border-b border-[#eaedf1]">
              <span class="font-bold text-[#181a20]">Tổng quan kỳ này</span>
              <span class="px-1.5 py-0.5 rounded-[4px] bg-[#f0fdfa] border border-[#ccfbf1] text-[#0f766e] font-bold text-[9.5px]">${allInvolved.length} show</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <div class="px-2 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] flex items-center justify-between">
                <span class="text-slate-500">Chủ show</span>
                <span class="font-bold text-[#181a20]">${cOwner}</span>
              </div>
              <div class="px-2 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] flex items-center justify-between">
                <span class="text-slate-500">Đi CTP</span>
                <span class="font-bold text-[#0f766e]">${cCrew}</span>
              </div>
              <div class="px-2 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] flex items-center justify-between">
                <span class="text-slate-500">Chưa xong</span>
                <span class="font-bold text-[#d97706]">${unsettledCount}</span>
              </div>
              <div class="px-2 py-1.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] flex items-center justify-between">
                <span class="text-slate-500">Đã xong</span>
                <span class="font-bold text-[#0f766e]">${settledCount}</span>
              </div>
            </div>
          </div>

          <div class="bg-white p-3 rounded-[6px] border border-[#dce2ea] space-y-2 text-[10.5px]">
            <div class="flex items-center justify-between gap-1.5 pb-1.5 border-b border-[#eaedf1]">
              <span class="font-bold text-[#181a20] truncate">Chủ show &amp; Khách hàng <span class="font-semibold text-slate-400">(${state.ownerAllMonths ? 'Cả năm' : `T${state.ownerMonth}`})</span></span>
              ${selectedBossKey !== 'all' ? `
                <button type="button" onclick="ownerActions.setBossFilter('all')" class="px-1.5 py-0.5 rounded-[4px] bg-[#f1f5f9] hover:bg-slate-200 text-[#181a20] font-bold text-[9.5px] shrink-0 cursor-pointer transition">Xem tất cả</button>
              ` : `
                <span class="px-1.5 py-0.5 rounded-[4px] bg-[#f1f5f9] text-slate-600 font-bold text-[9.5px] shrink-0">${entitySummaryList.length}</span>
              `}
            </div>

            <div class="space-y-1 max-h-64 overflow-y-auto custom-scroll pr-0.5">
              ${entitySummaryList.length === 0 ? `
                <div class="text-[10.5px] text-slate-400 py-3 text-center">Không có dữ liệu trong kỳ</div>
              ` : entitySummaryList.map(g => {
                const isSelected = selectedBossKey === g.key;
                const safeKey = escapeHtml(String(g.key || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
                return `
                  <button
                    type="button"
                    onclick="ownerActions.setBossFilter('${safeKey}')"
                    class="w-full text-left px-2.5 py-2 rounded-[5px] border transition space-y-1 cursor-pointer ${
                      isSelected
                        ? 'bg-[#f0fdfa] border-[#38cab3]'
                        : 'bg-[#f8f9fa] hover:bg-slate-100 border-[#eaedf1]'
                    }"
                  >
                    <div class="flex items-center justify-between gap-2 text-[11px]">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <span style="background:${g.bg}" class="w-2 h-2 rounded-full shrink-0"></span>
                        <span class="font-bold text-[#181a20] truncate" title="${escapeHtml(g.name)}${g.isUnnamedClient ? ' (Chưa ghi khách hàng)' : ''}">${escapeHtml(g.name)}</span>
                        ${g.isOwner
                          ? (g.isUnnamedClient
                            ? `<span class="px-1 py-[1px] rounded-[3px] bg-[#f1f5f9] border border-[#dce2ea] text-slate-500 text-[8px] font-bold shrink-0">Chưa KH</span>`
                            : `<span class="px-1 py-[1px] rounded-[3px] bg-[#f0fdfa] border border-[#ccfbf1] text-[#0f766e] text-[8.5px] font-bold shrink-0">KH</span>`)
                          : ''}
                      </div>
                      <span class="text-[9.5px] font-semibold text-slate-500 shrink-0">${g.showCount} show</span>
                    </div>
                    <div class="flex items-center justify-between gap-2 text-[10px]">
                      <span class="text-slate-600">
                        ${g.isOwner ? 'Báo:' : 'Bill:'} <b class="text-[#181a20]">${fmtCompact(g.billOrPrice)}</b>
                      </span>
                      <span class="font-bold shrink-0 ${g.pendingAmount > 0 ? 'text-[#dc2626]' : 'text-[#0f766e]'}">
                        ${g.pendingAmount > 0 ? `Chờ ${fmtCompact(g.pendingAmount)}` : 'Đã xong'}
                      </span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="bg-white p-3 rounded-[6px] border border-[#dce2ea] space-y-2 text-[10.5px]">
            <div class="flex items-center justify-between pb-1.5 border-b border-[#eaedf1]">
              <span class="font-bold text-[#181a20]">Công nợ cộng dồn</span>
              <span class="font-semibold text-[10px] text-slate-400">${state.ownerAllMonths ? `Cả năm ${state.selectedYear}` : `T1–T${Math.max(0, Number(state.ownerMonth) - 1)}`}</span>
            </div>

            ${displayCarryAmount <= 0 ? `
              <div class="text-[10.5px] text-[#0f766e] font-semibold py-2 px-2.5 rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1]">
                ${state.ownerAllMonths ? `Không có công nợ treo trong năm ${state.selectedYear}` : 'Không có công nợ cộng dồn từ tháng trước'}
              </div>
            ` : `
              <div class="space-y-1.5">
                <button
                  type="button"
                  onclick="ownerActions.openCarryDebtFilter('all')"
                  class="w-full text-left p-2.5 rounded-[5px] bg-[#fffbeb] hover:bg-[#fef3c7] border border-[#fde68a] space-y-1 transition cursor-pointer"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-[#181a20]">${state.ownerAllMonths ? `Tổng treo cả năm ${state.selectedYear}` : 'Tổng treo tháng trước'}</span>
                    <span class="font-extrabold text-[#dc2626] shrink-0">${fmtMoney(displayCarryAmount)}</span>
                  </div>
                  <div class="flex items-center justify-between gap-2 text-[10px]">
                    <span class="text-[#b46905]">${displayCarryCount} show chưa hoàn tất</span>
                    <span class="font-bold text-[#0f766e] shrink-0">Lọc tất cả nợ →</span>
                  </div>
                </button>

                <div class="space-y-1 max-h-56 overflow-y-auto custom-scroll pr-0.5">
                  ${displayCarryList.map(c => {
                    const isCarrySelected = Boolean(state.ownerAllMonths && isUnsettledTab && selectedBossKey === c.key);
                    const monthsLabel = fmtMonthsTag(c.months);
                    const subMetaText = c.isUnnamedClient
                      ? (monthsLabel ? `${monthsLabel} • Chưa ghi khách hàng` : 'Chưa ghi khách hàng')
                      : monthsLabel;
                    const safeCarryKey = escapeHtml(String(c.key || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
                    return `
                      <button
                        type="button"
                        onclick="ownerActions.openCarryDebtFilter('${safeCarryKey}')"
                        class="w-full text-left px-2.5 py-1.5 rounded-[5px] border transition space-y-0.5 cursor-pointer ${
                          isCarrySelected
                            ? 'bg-[#fffbeb] border-[#f59e0b]'
                            : 'bg-[#f8f9fa] hover:bg-slate-100 border-[#eaedf1]'
                        }"
                      >
                        <div class="flex items-center justify-between gap-2 text-[10.5px]">
                          <div class="flex items-center gap-1.5 min-w-0">
                            <span style="background:${c.bg || '#334155'}" class="w-2 h-2 rounded-full shrink-0"></span>
                            <span class="font-bold text-[#181a20] truncate" title="${escapeHtml(c.name)}${c.isUnnamedClient ? ' (Chưa ghi khách hàng)' : ''}">${escapeHtml(c.name)}</span>
                            ${c.isOwner
                              ? (c.isUnnamedClient
                                ? `<span class="px-1 py-[1px] rounded-[3px] bg-[#f1f5f9] border border-[#dce2ea] text-slate-500 text-[8px] font-bold shrink-0">Chưa KH</span>`
                                : `<span class="px-1 py-[1px] rounded-[3px] bg-[#f0fdfa] border border-[#ccfbf1] text-[#0f766e] text-[8px] font-bold shrink-0">KH</span>`)
                              : ''}
                            <span class="text-slate-400 font-normal shrink-0">(${c.count})</span>
                          </div>
                          <span class="font-bold text-[#dc2626] shrink-0">${fmtCompact(c.amount)}</span>
                        </div>
                        ${subMetaText ? `<div class="text-[9.5px] font-medium text-slate-500 pl-3.5 truncate">${escapeHtml(subMetaText)}</div>` : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `}
          </div>

          <div class="mt-auto pt-1">
            <button type="button" onclick="ownerActions.openClientDebtBill()" style="border-radius: 5px !important;" class="w-full h-9 px-3 bg-[#0f766e] hover:bg-[#115e59] text-white font-bold text-[11px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs">
              <span class="text-[#ccfbf1]">${DEBT_SVG.send}</span><span>GỬI PHIẾU CÔNG NỢ</span>
            </button>
          </div>
        </aside>

        <div id="owner-debt-scroll-list" onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)" style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto custom-scroll px-2.5 sm:px-3.5 pb-4 bg-[#f4f6f9]">
          <div class="as-debt-content-inner max-w-[1420px] mx-auto space-y-2">
            <div class="as-debt-sidebar-col">
              <div onclick="appActions.toggleHideMoneyMode()" class="as-debt-stats-strip sm:sticky sm:top-0 z-20 grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 bg-[#f4f6f9] sm:-mx-3.5 sm:px-3.5 pt-2 pb-1.5 border-b border-[#e5e9f0] cursor-pointer">
                ${statCards.map(c => `
                  <div style="border-radius: 6px !important;" class="as-debt-stat-card px-2.5 sm:px-3 py-1.5 sm:py-2 border flex flex-col justify-between gap-0.5 transition ${c.wrapCls}">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-[9.5px] font-semibold uppercase tracking-wide block truncate ${c.labelCls}">${c.label}</span>
                      ${c.dotCls ? `<span class="w-1.5 h-1.5 rounded-full shrink-0 ${c.dotCls}"></span>` : ''}
                    </div>
                    <span class="as-debt-stat-val font-extrabold text-[13.5px] sm:text-[15px] leading-tight block ${c.valCls}">${c.val}</span>
                  </div>
                `).join('')}
              </div>

              <div class="as-debt-side-actions hidden">
                <button type="button" onclick="ownerActions.openClientDebtBill()" style="border-radius: 5px !important;" class="w-full h-8 px-2 bg-[#0f766e] hover:bg-[#115e59] text-white font-bold text-[10px] inline-flex items-center justify-center gap-1"><span class="text-[#ccfbf1]">${DEBT_SVG.send}</span><span>Gửi Công Nợ</span></button>
              </div>
            </div>

            <div class="as-debt-main-col min-w-0 space-y-2">
              ${filtered.length === 0 ? `
                <div class="text-center py-10 bg-white rounded-[6px] border border-[#dce2ea] mx-auto max-w-sm space-y-2.5 p-4">
                  <div class="w-10 h-10 mx-auto rounded-[5px] bg-[#f8f9fa] border border-[#eaedf1] text-slate-400 flex items-center justify-center">${DEBT_SVG.empty}</div>
                  <div class="as-debt-empty-msg text-[#181a20] font-bold text-xs">
                    Chưa có show nào trong danh mục lọc này (${unsettledCount} show chờ xử lý)
                  </div>
                  <div class="flex items-center justify-center gap-1.5">
                    <button type="button" onclick="appActions.openAddModal()" class="px-3.5 py-1.5 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer">${DEBT_SVG.bolt}<span>Nổ Show Lịch Chung</span></button>
                    <button type="button" onclick="ctpActions.openAddCustomShowModal()" class="px-3.5 py-1.5 rounded-[5px] bg-white text-[#181a20] border border-[#dce2ea] font-bold text-xs cursor-pointer">Note Show Ngoài</button>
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

                    const cardWrapCls = sh.isHold
                      ? 'bg-[#fffbeb] border border-[#f7b731] shadow-[0_1px_3px_rgba(245,158,11,0.12)]'
                      : isShowDirty
                      ? 'bg-white border border-[#38cab3] shadow-[0_2px_10px_-2px_rgba(56,202,179,0.28)]'
                      : 'bg-white border border-[#cbd5e1] hover:border-[#94a3b8] shadow-[0_1px_3px_rgba(15,23,42,0.06)]';

                    const headWrapCls = sh.isHold
                      ? 'bg-[#fef3c7] border-b border-[#f7b731]/50'
                      : 'bg-[#eef2f7] border-b border-[#d5dde7]';

                    const holdBillingBarHtml = sh.isHold ? `
                      <div onclick="event.stopPropagation(); ctpActions.toggleHoldBilling('${sh.id}')" class="flex items-center justify-between gap-2 px-2 py-1 rounded-[5px] border cursor-pointer transition select-none ${
                        sh.countHoldForBilling
                          ? 'bg-[#38cab3]/12 border-[#38cab3]/40 text-[#0f766e]'
                          : 'bg-white border-[#f7b731]/50 text-[#b46905] hover:bg-[#fef3c7]/50'
                      }">
                        <span class="text-[10px] font-bold truncate">
                          ${sh.countHoldForBilling ? 'Đang tính tiền lịch giữ' : 'Tính tiền lịch giữ (0đ)'}
                        </span>
                        <div class="w-7 h-3.5 rounded-full p-0.5 transition-colors shrink-0 ${sh.countHoldForBilling ? 'bg-[#38cab3]' : 'bg-slate-300'}">
                          <div class="w-2.5 h-2.5 rounded-full bg-white transition-transform ${sh.countHoldForBilling ? 'translate-x-3.5' : 'translate-x-0'}"></div>
                        </div>
                      </div>
                    ` : '';

                    const saveBarHtml = `
                      <div id="debt-save-show-bar-${escapeHtml(sh.id)}" class="${isShowDirty ? 'flex' : 'hidden'} items-center justify-between gap-2 px-2.5 py-1.5 bg-[#f0fdfa] border-t border-[#99f6e4]">
                        <span class="text-[9.5px] font-semibold text-[#0f766e] truncate">Có thay đổi chưa lưu</span>
                        <button
                          type="button"
                          onclick="ownerActions.saveShowFinanceNow('${escapeHtml(sh.id)}')"
                          class="h-6 px-2.5 rounded-[4px] bg-[#181a20] hover:bg-[#272b36] text-white font-bold text-[10px] inline-flex items-center gap-1 shrink-0 cursor-pointer transition"
                        ><span class="text-[#38cab3]">${DEBT_SVG.save}</span><span>Lưu</span></button>
                      </div>
                    `;

                    if (isOwner) {
                      const m = calculateOwnerShowMetrics(sh);
                      const crewMembers = (sh.memberIds || []).filter(mid => mid !== sh.ownerId);
                      const missingClient = Math.max(0, m.clientPrice - m.depositPaid);
                      const ownerExpList = Array.isArray(m.rec.otherExpenses) ? m.rec.otherExpenses : [];
                      const crewPaidExtras = getCrewExtrasForOwnerShow(sh.id, sh.ownerId);
                      const allExpList = [
                        ...ownerExpList.map(ex => ({ ...ex, _source: 'owner' })),
                        ...crewPaidExtras.map(ex => ({ ...ex, _source: 'crew_ctp' }))
                      ];
                      const otherExpSum = allExpList.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);

                      return `
                        <article id="debt-show-card-${escapeHtml(sh.id)}" class="${cardWrapCls} rounded-[6px] overflow-hidden flex flex-col justify-between min-w-0 transition-colors">
                          <div onclick="ownerActions.toggleExpandShow('${sh.id}')" class="px-2.5 py-2 ${headWrapCls} space-y-1 cursor-pointer select-none">
                            <div class="flex items-center justify-between gap-1.5 min-w-0">
                              <div class="flex items-center gap-1.5 min-w-0 flex-1">
                                <span class="text-[10.5px] font-bold text-[#0f766e] whitespace-nowrap shrink-0">${dateLabel} <span class="font-semibold text-slate-500">(${days}n)</span></span>
                                <span class="text-slate-300 shrink-0">-</span>
                                <h4 class="font-extrabold text-[#181a20] text-[11.5px] leading-snug truncate" title="${escapeHtml(displayLocation)}">
                                  ${escapeHtml(displayLocation)}
                                </h4>
                              </div>
                              <span class="text-[12px] font-extrabold tracking-tight shrink-0 ${isCounted ? 'text-[#0f766e]' : 'text-slate-400'}">${isCounted ? `${m.netProfit >= 0 ? '+' : ''}${fmtMoney(m.netProfit)}` : '0đ'}</span>
                            </div>

                            <div class="flex items-center justify-between gap-2 text-[10px] text-slate-500 min-w-0">
                              <div class="flex items-center gap-1.5 min-w-0 truncate">
                                <span class="font-bold text-[#181a20] shrink-0">Chủ show</span>
                                ${partnerText ? `<span class="text-slate-300 shrink-0">•</span><span class="truncate">Đối tác: <b class="text-slate-700 font-semibold">${escapeHtml(partnerText)}</b></span>` : ''}
                              </div>
                              <span class="text-slate-400 shrink-0 inline-flex items-center">${expanded ? DEBT_SVG.chevUp : DEBT_SVG.chevDown}</span>
                            </div>
                          </div>

                          <div class="p-2 flex-1 flex flex-col justify-between gap-2">
                            <div class="space-y-2">
                              ${holdBillingBarHtml}

                              ${expanded ? `
                                <div class="space-y-2">
                                  <div class="grid grid-cols-3 gap-1 p-0.5 rounded-[5px] bg-[#f8f9fa] border border-[#e2e8f0]">
                                    ${OWNER_STATUS_OPTIONS.map(s => `<button type="button" onclick="ownerActions.setStatus('${sh.id}', '${s.id}')" class="py-1 px-1 rounded-[4px] text-[9.5px] border truncate transition cursor-pointer ${getColoredStatusBtnClass(s.id, m.rec.status === s.id)}">${escapeHtml(formatCleanStatusLabel(s.label))}</button>`).join('')}
                                  </div>

                                  <div class="space-y-1">
                                    <div class="grid grid-cols-2 gap-1">
                                      <div class="h-7 px-2 bg-[#f8f9fa] border border-[#dce2ea] focus-within:border-[#38cab3] focus-within:bg-white rounded-[4px] flex items-center justify-between gap-1 min-w-0">
                                        <span class="text-[9.5px] font-bold text-slate-500 shrink-0">Báo giá</span>
                                        <input
                                          type="tel"
                                          inputmode="numeric"
                                          value="${m.clientPrice ? m.clientPrice.toLocaleString('vi-VN') : ''}"
                                          onfocus="state.isTypingFinanceInput = true;"
                                          oninput="ownerActions.handleMoneyInput('${sh.id}', 'clientPrice', this)"
                                          onblur="ownerActions.finishMoneyInput('${sh.id}', 'clientPrice', this)"
                                          placeholder="0"
                                          class="flex-1 min-w-0 bg-transparent font-bold text-[#181a20] text-right text-[10.5px] focus:outline-none"
                                        />
                                      </div>
                                      <div class="h-7 px-2 bg-[#f8f9fa] border border-[#dce2ea] focus-within:border-[#38cab3] focus-within:bg-white rounded-[4px] flex items-center justify-between gap-1 min-w-0">
                                        <span class="text-[9.5px] font-bold text-slate-500 shrink-0">Đã cọc</span>
                                        <input
                                          type="tel"
                                          inputmode="numeric"
                                          value="${m.depositPaid ? m.depositPaid.toLocaleString('vi-VN') : ''}"
                                          onfocus="state.isTypingFinanceInput = true;"
                                          oninput="ownerActions.handleMoneyInput('${sh.id}', 'depositPaid', this)"
                                          onblur="ownerActions.finishMoneyInput('${sh.id}', 'depositPaid', this)"
                                          placeholder="0"
                                          class="flex-1 min-w-0 bg-transparent font-bold text-[#0f766e] text-right text-[10.5px] focus:outline-none"
                                        />
                                      </div>
                                    </div>
                                    ${m.rec.status !== 'settled' && missingClient > 0 ? `
                                      <div class="flex justify-end px-0.5">
                                        <span class="text-[9.5px] font-bold text-[#dc2626]">Còn thiếu: ${missingClient.toLocaleString('vi-VN')}đ</span>
                                      </div>
                                    ` : ''}
                                  </div>

                                  <div class="space-y-1">
                                    <div class="flex items-center justify-between gap-2">
                                      <span class="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wide">Dự kiến chi CTP (${crewMembers.length})</span>
                                      ${crewMembers.length > 0 ? `
                                        <button
                                          type="button"
                                          onclick="ownerActions.toggleAllCrewRowsForShow('${sh.id}', '${crewMembers.join(',')}')"
                                          class="text-[9.5px] font-bold text-[#0f766e] hover:underline cursor-pointer"
                                        >
                                          ${crewMembers.some(mid => !state.ownerExpandedCrewRows?.[`${sh.id}_${mid}`]) ? 'Mở tất cả' : 'Thu gọn'}
                                        </button>
                                      ` : ''}
                                    </div>

                                    ${crewMembers.length === 0 ? `
                                      <div class="text-[10px] text-slate-400">Không có nhân sự CTP đi cùng</div>
                                    ` : `
                                      <div class="divide-y divide-[#eaedf1] rounded-[5px] bg-[#f8f9fa] border border-[#e2e8f0] overflow-hidden">
                                        ${crewMembers.map(mid => {
                                          const mem = getMember(mid);
                                          const memCost = Number(m.rec.crewCosts?.[mid]) || 0;
                                          const memTasks = m.rec.crewTasks?.[mid] || {};
                                          const activeTaskSummary = taskKeys
                                            .filter(tk => memTasks[tk] !== undefined && memTasks[tk] !== null)
                                            .map(tk => `${taskLabels[tk]} ${formatCompactMoneyPlain(memTasks[tk])}`)
                                            .join(' • ');
                                          const roleHint = (sh.roles?.[mid] || []).join(', ');
                                          const isCrewOpen = Boolean(state.ownerExpandedCrewRows?.[`${sh.id}_${mid}`]);

                                          return `
                                            <div class="px-2 py-1.5 space-y-1.5">
                                              <div
                                                onclick="ownerActions.toggleCrewRowExpand('${sh.id}', '${mid}')"
                                                class="flex items-center justify-between gap-1.5 cursor-pointer select-none"
                                              >
                                                <div class="min-w-0 flex-1 flex items-center gap-1.5">
                                                  <span class="font-bold text-[#181a20] text-[10.5px] shrink-0">${escapeHtml(mem.name)}</span>
                                                  <span class="text-[9.5px] truncate ${activeTaskSummary ? 'text-[#0f766e] font-semibold' : 'text-slate-400'}">
                                                    ${activeTaskSummary ? escapeHtml(activeTaskSummary) : (roleHint ? `(${escapeHtml(roleHint)})` : 'Chưa chọn')}
                                                  </span>
                                                </div>
                                                <div class="flex items-center gap-1 shrink-0">
                                                  <span class="font-bold text-[10.5px] ${memCost > 0 ? 'text-[#181a20]' : 'text-slate-400'}">${formatCompactMoneyPlain(memCost)}</span>
                                                  <span class="w-4 h-4 rounded-[4px] bg-white border border-[#dce2ea] text-slate-500 flex items-center justify-center">
                                                    ${isCrewOpen ? DEBT_SVG.chevUp : DEBT_SVG.edit}
                                                  </span>
                                                </div>
                                              </div>

                                              ${isCrewOpen ? `
                                                <div class="grid grid-cols-3 gap-1 pt-0.5">
                                                  ${taskKeys.map(tk => {
                                                    const active = memTasks[tk] !== undefined && memTasks[tk] !== null;
                                                    const tVal = active ? memTasks[tk] : getDefaultRateForTask(tk, sh);
                                                    return `
                                                      <div class="h-6 rounded-[4px] border px-1.5 flex items-center justify-between gap-1 transition min-w-0 ${
                                                        active
                                                          ? 'bg-[#f0fdfa] border-[#38cab3] text-[#181a20]'
                                                          : 'bg-white hover:bg-slate-100 border-[#e2e8f0] text-slate-600'
                                                      }">
                                                        <button type="button" onclick="ownerActions.toggleOwnerCrewTask('${sh.id}', '${mid}', '${tk}')" class="text-left text-[9.5px] truncate cursor-pointer ${active ? 'text-[#0f766e] font-bold shrink-0' : 'text-slate-600 font-medium w-full'}">
                                                          ${taskLabels[tk]}
                                                        </button>
                                                        ${active ? `
                                                          <input
                                                            type="text"
                                                            inputmode="decimal"
                                                            value="${formatCompactMoneyPlain(tVal)}"
                                                            onfocus="state.isTypingFinanceInput=true;this.value='${Number(tVal || 0) || ''}';this.select();"
                                                            oninput="ownerActions.handleOwnerCrewTaskInput('${sh.id}', '${mid}', '${tk}', this)"
                                                            onblur="ownerActions.finishOwnerCrewTaskInput('${sh.id}', '${mid}', '${tk}', this)"
                                                            class="flex-1 min-w-0 bg-transparent text-right font-bold text-[9.5px] text-[#181a20] focus:outline-none"
                                                          />
                                                        ` : ''}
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

                                  <div class="pt-1.5 border-t ${sh.isHold ? 'border-[#f7b731]/40' : 'border-[#eaedf1]'} space-y-1">
                                    <div class="flex items-center justify-between gap-2">
                                      <div class="flex items-center gap-1.5 flex-wrap">
                                        <span class="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wide">Phát sinh</span>
                                        ${allExpList.length > 0 ? `
                                          <span id="debt-show-other-sum-${sh.id}" class="font-bold text-[10px] text-[#dc2626]">
                                            ${otherExpSum.toLocaleString('vi-VN')}đ
                                          </span>
                                        ` : ''}
                                      </div>
                                      <button type="button" onclick="ownerActions.addOwnerExpense('${sh.id}')" class="px-1.5 py-0.5 rounded-[4px] bg-[#f1f4f9] hover:bg-slate-200 border border-[#dce2ea] text-[#181a20] text-[9.5px] font-semibold transition cursor-pointer">+ Thêm</button>
                                    </div>

                                    ${allExpList.length === 0 ? `
                                      <div class="text-[10px] text-slate-400">Không có phát sinh</div>
                                    ` : `
                                      <ul class="divide-y divide-[#eaedf1]">
                                        ${allExpList.map((ex, exIdx) => {
                                          const isCrewCtpItem = ex._source === 'crew_ctp';
                                          const payerName = ex.payerId && ex.payerId !== sh.ownerId ? getMember(ex.payerId).name : '';
                                          const rowKey = `${sh.id}_${ex.id || exIdx}`;
                                          const isEditingRow = !isCrewCtpItem && state.ownerEditingExpenseKey === rowKey;
                                          if (isEditingRow) {
                                            return `
                                              <li class="py-1 flex items-center gap-1.5">
                                                <div class="flex-1 min-w-0 flex items-center gap-1 p-1 rounded-[5px] bg-[#f8f9fa] border border-[#dce2ea]">
                                                  <input
                                                    id="debt-exp-name-${escapeHtml(rowKey)}"
                                                    type="text"
                                                    value="${escapeHtml(ex.name || '')}"
                                                    oninput="ownerActions.saveOwnerExpenseField('${sh.id}', ${exIdx}, 'name', this, '${escapeHtml(ex.id || '')}')"
                                                    onkeydown="if(event.key==='Enter'){event.preventDefault();ownerActions.finishEditOwnerExpense();}"
                                                    placeholder="Khoản chi..."
                                                    class="flex-1 min-w-0 h-6 px-2 bg-white border border-[#dce2ea] rounded-[4px] text-[10.5px] font-semibold text-[#181a20] focus:outline-none focus:border-[#38cab3]"
                                                  />
                                                  <input
                                                    type="text"
                                                    inputmode="decimal"
                                                    value="${ex.amount ? Number(ex.amount) : ''}"
                                                    oninput="ownerActions.saveOwnerExpenseField('${sh.id}', ${exIdx}, 'amount', this, '${escapeHtml(ex.id || '')}')"
                                                    onkeydown="if(event.key==='Enter'){event.preventDefault();ownerActions.finishEditOwnerExpense();}"
                                                    placeholder="Số tiền"
                                                    class="w-16 shrink-0 h-6 px-1.5 bg-white border border-[#dce2ea] rounded-[4px] text-[10.5px] font-bold text-[#dc2626] text-right focus:outline-none focus:border-[#38cab3]"
                                                  />
                                                </div>
                                                <button
                                                  type="button"
                                                  onclick="ownerActions.finishEditOwnerExpense()"
                                                  title="Xong"
                                                  class="px-1 text-[#0f766e] hover:text-emerald-800 font-bold text-[11px] shrink-0 transition cursor-pointer"
                                                >Lưu</button>
                                                <button
                                                  type="button"
                                                  onclick="ownerActions.removeOwnerExpense('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')"
                                                  title="Xóa khoản chi"
                                                  class="px-1 text-slate-400 hover:text-[#dc2626] font-bold text-[11px] shrink-0 transition cursor-pointer"
                                                >✕</button>
                                              </li>
                                            `;
                                          }

                                          return `
                                            <li class="flex items-center justify-between gap-1.5 py-0.5">
                                              <div class="flex items-center gap-1 min-w-0 flex-1 text-[10.5px]">
                                                <span class="font-semibold text-[#181a20] truncate">${escapeHtml(ex.name || 'Khoản phát sinh')}</span>
                                                ${payerName ? `<span class="text-[9.5px] text-slate-500 shrink-0">(${escapeHtml(payerName)})</span>` : ''}
                                                <span class="text-slate-300 shrink-0">—</span>
                                                <span class="font-bold text-[#dc2626] shrink-0">${Number(ex.amount || 0).toLocaleString('vi-VN')}đ</span>
                                              </div>
                                              ${isCrewCtpItem ? `
                                                <span class="px-1.5 py-0.5 rounded-[4px] bg-[#f0fdfa] border border-[#ccfbf1] text-[#0f766e] text-[9px] font-bold shrink-0">Ứng CTP</span>
                                              ` : `
                                                <div class="flex items-center gap-0.5 shrink-0">
                                                  <button
                                                    type="button"
                                                    onclick="ownerActions.startEditOwnerExpense('${escapeHtml(rowKey)}', '${sh.id}', '${escapeHtml(ex.id || '')}')"
                                                    class="px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-semibold text-slate-500 hover:text-[#181a20] hover:bg-slate-100 transition cursor-pointer"
                                                  >Sửa</button>
                                                  <button
                                                    type="button"
                                                    onclick="ownerActions.removeOwnerExpense('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')"
                                                    title="Xóa khoản chi"
                                                    class="w-4 h-4 rounded-[4px] text-slate-400 hover:text-[#dc2626] hover:bg-rose-50 font-bold text-[9.5px] flex items-center justify-center transition cursor-pointer"
                                                  >✕</button>
                                                </div>
                                              `}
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
                              <div class="pt-1.5 border-t ${sh.isHold ? 'border-[#f7b731]/40' : 'border-[#eaedf1]'} flex items-center justify-between text-[10.5px]">
                                <div>
                                  <span class="text-[9.5px] font-semibold text-slate-400 block">Tổng chi</span>
                                  <span id="debt-show-total-exp-${sh.id}" class="font-bold text-[#dc2626]">${m.totalExpense.toLocaleString('vi-VN')}đ</span>
                                </div>
                                <div class="text-right">
                                  <span class="text-[9.5px] font-semibold text-slate-400 block">Lãi chủ show</span>
                                  <span id="debt-show-net-profit-${sh.id}" class="text-[12px] font-extrabold text-[#0f766e]">${m.netProfit >= 0 ? '+' : ''}${m.netProfit.toLocaleString('vi-VN')}đ</span>
                                </div>
                              </div>
                            ` : `
                              <div class="flex items-center justify-between text-[10px]">
                                <span class="text-slate-400">Đã thu gọn</span>
                                <button type="button" onclick="ownerActions.toggleExpandShow('${sh.id}')" class="font-bold text-[#0f766e] hover:underline cursor-pointer">Mở rộng</button>
                              </div>
                            `}
                          </div>

                          ${saveBarHtml}
                        </article>
                      `;
                    } else {
                      const cm = calculateCrewShowMetrics(sh);
                      const owner = getMember(sh.ownerId);
                      const linkedTasks = state.ctpItems?.[sh.id]?.tasks || {};
                      const myExtras = getMemberExtrasForShow(sh.id, uid);
                      const myExtrasSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);

                      return `
                        <article id="debt-show-card-${escapeHtml(sh.id)}" class="${cardWrapCls} rounded-[6px] overflow-hidden flex flex-col justify-between min-w-0 transition-colors">
                          <div onclick="ownerActions.toggleExpandShow('${sh.id}')" class="px-2.5 py-2 ${headWrapCls} space-y-1 cursor-pointer select-none">
                            <div class="flex items-center justify-between gap-1.5 min-w-0">
                              <div class="flex items-center gap-1.5 min-w-0 flex-1">
                                <span class="text-[10.5px] font-bold text-[#0f766e] whitespace-nowrap shrink-0">${dateLabel} <span class="font-semibold text-slate-500">(${days}n)</span></span>
                                <span class="text-slate-300 shrink-0">-</span>
                                <h4 class="font-extrabold text-[#181a20] text-[11.5px] leading-snug truncate" title="${escapeHtml(displayLocation)}">
                                  ${escapeHtml(displayLocation)}
                                </h4>
                              </div>
                              <span class="text-[12px] font-extrabold tracking-tight shrink-0 ${isCounted ? 'text-[#181a20]' : 'text-slate-400'}">${isCounted ? fmtMoney(cm.grossCtp) : '0đ'}</span>
                            </div>

                            <div class="flex items-center justify-between gap-2 text-[10px] text-slate-500 min-w-0">
                              <div class="flex items-center gap-1.5 min-w-0 truncate">
                                <span class="shrink-0">Sếp: <b class="text-[#181a20] font-semibold">${escapeHtml(owner.name)}</b></span>
                                ${partnerText ? `<span class="text-slate-300 shrink-0">•</span><span class="truncate">Đối tác: <b class="text-slate-700 font-semibold">${escapeHtml(partnerText)}</b></span>` : ''}
                              </div>
                              <span class="text-slate-400 shrink-0 inline-flex items-center">${expanded ? DEBT_SVG.chevUp : DEBT_SVG.chevDown}</span>
                            </div>
                          </div>

                          <div class="p-2 flex-1 flex flex-col justify-between gap-2">
                            <div class="space-y-2">
                              ${holdBillingBarHtml}

                              ${expanded ? `
                                <div class="space-y-2">
                                  <div class="as-debt-status-btns grid grid-cols-2 gap-1 p-0.5 rounded-[5px] bg-[#f8f9fa] border border-[#e2e8f0]">
                                    ${CREW_CTP_STATUS_OPTIONS.map(s => `<button type="button" onclick="ownerActions.setCrewCtpStatus('${sh.id}', '${s.id}')" class="py-1 px-1.5 rounded-[4px] text-[10px] border truncate transition cursor-pointer ${getColoredStatusBtnClass(s.id, cm.meta.ctpStatus === s.id)}">${escapeHtml(formatCleanStatusLabel(s.label))}</button>`).join('')}
                                  </div>

                                  <div class="space-y-1">
                                    <div class="flex items-center justify-between gap-2">
                                      <span class="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wide">Nhiệm vụ CTP</span>
                                      <span class="font-bold text-[10px] text-slate-600">${cm.taskSum.toLocaleString('vi-VN')}đ</span>
                                    </div>
                                    <div class="grid grid-cols-3 gap-1">
                                      ${taskKeys.map(tk => {
                                        const active = linkedTasks[tk] !== undefined && linkedTasks[tk] !== null;
                                        const tVal = active ? linkedTasks[tk] : getDefaultRateForTask(tk, sh);
                                        return `
                                          <div class="h-6 rounded-[4px] border px-1.5 flex items-center justify-between gap-1 transition min-w-0 ${
                                            active
                                              ? 'bg-[#f0fdfa] border-[#38cab3] text-[#181a20]'
                                              : 'bg-[#f8f9fa] hover:bg-slate-100 border-[#e2e8f0] text-slate-600'
                                          }">
                                            <button type="button" onclick="ownerActions.toggleSyncedCtpTask('${sh.id}', '${tk}')" class="text-left text-[10px] truncate cursor-pointer ${active ? 'text-[#0f766e] font-bold shrink-0' : 'text-slate-600 font-medium w-full'}">
                                              ${taskLabels[tk]}
                                            </button>
                                            ${active ? `
                                              <input
                                                type="text"
                                                inputmode="decimal"
                                                value="${formatCompactMoneyPlain(tVal)}"
                                                onfocus="state.isTypingFinanceInput=true;this.value='${Number(tVal || 0) || ''}';this.select();"
                                                oninput="ownerActions.handleSyncedCtpTaskInput('${sh.id}', '${tk}', this)"
                                                onblur="ownerActions.finishSyncedCtpTaskInput('${sh.id}', '${tk}', this)"
                                                class="flex-1 min-w-0 bg-transparent text-right font-bold text-[10px] text-[#181a20] focus:outline-none"
                                              />
                                            ` : ''}
                                          </div>
                                        `;
                                      }).join('')}
                                    </div>
                                  </div>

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

                                    ${myExtras.length === 0 ? `
                                      <div class="text-[10px] text-slate-400">Không có phát sinh</div>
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
                                              <div class="flex items-center gap-1 min-w-0 flex-1 text-[10.5px]">
                                                <span class="font-semibold text-[#181a20] truncate">${escapeHtml(ex.name || 'Khoản phát sinh')}</span>
                                                <span class="text-slate-300 shrink-0">—</span>
                                                <span class="font-bold text-[#0f766e] shrink-0">${Number(ex.amount || 0).toLocaleString('vi-VN')}đ</span>
                                              </div>
                                              <div class="flex items-center gap-0.5 shrink-0">
                                                <button
                                                  type="button"
                                                  onclick="ctpActions.startEditExtra('${escapeHtml(rowKey)}', '${sh.id}', '${escapeHtml(ex.id || '')}')"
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

                            ${expanded ? `
                              <div class="pt-1.5 border-t ${sh.isHold ? 'border-[#f7b731]/40' : 'border-[#eaedf1]'} flex items-center justify-between text-[10.5px]">
                                <div>
                                  <span class="text-[9.5px] font-semibold text-slate-400 block">CTP + PS</span>
                                  <span class="font-bold text-[#181a20]">${cm.taskSum.toLocaleString('vi-VN')}đ + ${cm.extraBillSum.toLocaleString('vi-VN')}đ</span>
                                </div>
                                <div class="text-right">
                                  <span class="text-[9.5px] font-semibold text-slate-400 block">Tổng bill</span>
                                  <span class="text-[12px] font-extrabold text-[#0f766e]">${cm.grossCtp.toLocaleString('vi-VN')}đ</span>
                                </div>
                              </div>
                            ` : `
                              <div class="flex items-center justify-between text-[10px]">
                                <span class="text-slate-400">Đã thu gọn</span>
                                <button type="button" onclick="ownerActions.toggleExpandShow('${sh.id}')" class="font-bold text-[#0f766e] hover:underline cursor-pointer">Mở rộng</button>
                              </div>
                            `}
                          </div>

                          ${saveBarHtml}
                        </article>
                      `;
                    }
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
