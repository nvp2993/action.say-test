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

function isShowBodyExpanded(showId) {
  const collapsedMap = state.ownerCollapsedShowIds || {};
  return !(collapsedMap && typeof collapsedMap === 'object' && collapsedMap[showId]);
}

function formatCleanStatusLabel(label) {
  return String(label || '')
    .replace(/^[^\p{L}\p{N}]+/gu, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2300}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/Chủ Show\s*(trả)?/gi, 'trả')
    .replace(/\s+/g, ' ')
    .trim();
}

function getColoredStatusBtnStyle(statusId, isActive) {
  if (!isActive) {
    return 'background-color: var(--bg-subtle); color: var(--text-muted); border-color: transparent; font-weight: 500;';
  }
  if (statusId === 'settled') {
    return 'background-color: rgba(16, 185, 129, 0.14); color: #10b981; border-color: transparent; font-weight: 700;';
  }
  return 'background-color: var(--accent-soft); color: var(--accent); border-color: transparent; font-weight: 700;';
}
  if (statusId === 'settled') {
    return 'background-color: var(--accent-soft); color: var(--accent); border-color: var(--accent); font-weight: 700;';
  }
  return 'background-color: var(--warning-soft); color: var(--warning); border-color: var(--warning-border); font-weight: 700;';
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
      return { key: `client:${rawPartner.toLowerCase()}`, label: rawPartner, isUnnamedClient: false };
    }
    const cleanLoc = sh?.isHold ? cleanHoldTitle(sh.location) : String(sh?.location || '').trim();
    return { key: `client_show:${sh.id}`, label: cleanLoc || 'Khách lẻ', isUnnamedClient: true };
  };

  const prevCarryByBoss = new Map();
  if (!state.ownerAllMonths && Number(state.ownerMonth) > 1) {
    (state.shows || []).forEach(sh => {
      if (!sh || sh.isCancelled || sh.isPersonalBusy || !sh.startDate) return;
      if (sh.ownerId !== uid && !(sh.memberIds || []).includes(uid)) return;
      const [y, m] = sh.startDate.split('-').map(Number);
      if (y !== state.selectedYear || !(m < Number(state.ownerMonth))) return;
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
      { label: 'Đã nhận (ròng)', val: `${settledNetSum >= 0 ? '+' : ''}${fmtMoney(settledNetSum)}`, dotColor: '', isHero: true, valColor: 'var(--accent)' },
      { label: 'Đã thu khách', val: fmtMoney(settledClientPaidSum), dotColor: 'var(--text-muted)', isHero: false, valColor: 'var(--text-primary)' },
      { label: 'Đã nhận CTP', val: fmtMoney(settledCrewPaidSum), dotColor: 'var(--accent)', isHero: false, valColor: 'var(--accent)' },
      { label: 'Show hoàn tất', val: `${settledCount} show`, dotColor: 'var(--accent)', isHero: false, valColor: 'var(--text-primary)' }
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
    { id: 'all', label: `ALL (${allInvolved.length})` },
    { id: 'role_owner', label: `Chủ (${cOwner})` },
    { id: 'role_crew', label: `CTP (${cCrew})` },
    { id: 'unsettled', label: 'Chưa thu' },
    { id: 'settled', label: 'Đã xong' }
  ].map(f => `<button type="button" onclick="ownerActions.setFilterStatus('${f.id}')" class="as-ios-seg-item ${filterMode === f.id ? 'active' : ''}">${f.label}</button>`).join('');

  return `
    <div style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary);" class="as-tab-slide-right flex-1 flex flex-col min-h-0 min-w-0 text-xs tabular-nums">
      <div style="background-color: var(--bg-surface);" class="as-debt-header-shell px-2.5 sm:px-3 py-1.5 sm:py-2 shrink-0 space-y-1.5">
        <div class="as-debt-top-row flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="w-[3px] h-3.5 rounded-full shrink-0" style="background: var(--accent-grad);"></span>
            ${DEBT_SVG.wallet}
            <span class="as-debt-title font-bold text-xs uppercase tracking-tight truncate">CÔNG NỢ: ${escapeHtml(curMem.name)}</span>
          </div>
          <div class="as-ios-seg-bar as-debt-inline-seg hidden">${segItemsHtml}</div>
          <div class="as-debt-top-actions flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="ownerActions.openClientDebtBill()" style="background: var(--accent-grad);" class="as-debt-top-send-btn inline-flex items-center gap-1 h-6 px-2.5 rounded-[8px] text-white text-[10.5px] font-bold transition cursor-pointer border-0">
              ${DEBT_SVG.send}<span>Gửi Phiếu Công Nợ</span>
            </button>
            <button type="button" onclick="appActions.toggleHideMoneyMode()" title="${hide ? 'Hiện tiền' : 'Ẩn tiền'}" aria-label="${hide ? 'Hiện tiền' : 'Ẩn tiền'}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="as-debt-hide-btn as-hide-money-btn h-6 px-2 rounded-[8px] text-[10.5px] font-semibold transition inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer border-0">
              ${getEyeIconSvg(hide)}
              <span class="as-hide-money-label hidden sm:inline">${hide ? 'Hiện tiền' : 'Ẩn tiền'}</span>
            </button>
          </div>
        </div>
        <div class="as-debt-subbar space-y-1.5">
          <div class="as-ios-seg-bar as-debt-portrait-seg">${segItemsHtml}</div>
          <div class="as-debt-datebar-wrap">${renderUnifiedDateBarHtml('owner')}</div>
        </div>
      </div>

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
              <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-2 py-1.5 rounded-[5px] border flex items-center justify-between"><span style="color: var(--text-secondary);">Đã xong</span><span class="font-bold" style="color: var(--accent);">${settledCount}</span></div>
            </div>
          </div>

          <div class="as-humind-card p-3 rounded-[16px] space-y-2 text-[10.5px]">
            <div style="border-color: var(--border-subtle);" class="flex items-center justify-between gap-1.5 pb-1.5 border-b">
              <span class="font-bold truncate">Chủ show &amp; Khách hàng <span style="color: var(--text-muted);" class="font-semibold">(${state.ownerAllMonths ? 'Cả năm' : `T${state.ownerMonth}`})</span></span>
              ${selectedBossKey !== 'all' ? `<button type="button" onclick="ownerActions.setBossFilter('all')" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="px-1.5 py-0.5 rounded-[4px] font-bold text-[9.5px] shrink-0 cursor-pointer">Xem tất cả</button>` : `<span style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="px-1.5 py-0.5 rounded-[4px] font-bold text-[9.5px] shrink-0">${entitySummaryList.length}</span>`}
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
                      <span class="font-bold shrink-0" style="color: ${g.pendingAmount > 0 ? 'var(--danger)' : 'var(--accent)'};">${g.pendingAmount > 0 ? `Chờ ${fmtCompact(g.pendingAmount)}` : 'Đã xong'}</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="as-humind-card p-3 rounded-[16px] space-y-2 text-[10.5px]">
            <div style="border-color: var(--border-subtle);" class="flex items-center justify-between pb-1.5 border-b">
              <span class="font-bold">Công nợ cộng dồn</span>
              <span class="font-semibold text-[10px]" style="color: var(--text-muted);">${state.ownerAllMonths ? `Cả năm ${state.selectedYear}` : `T1–T${Math.max(0, Number(state.ownerMonth) - 1)}`}</span>
            </div>
            ${displayCarryAmount <= 0 ? `
              <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle); color: var(--accent);" class="text-[10.5px] font-semibold py-2 px-2.5 rounded-[5px] border">Không có công nợ cộng dồn</div>
            ` : `
              <div class="space-y-1.5">
                <button type="button" onclick="ownerActions.openCarryDebtFilter('all')" style="background-color: var(--warning-soft); border-color: var(--warning-border);" class="w-full text-left p-2.5 rounded-[5px] border space-y-1 cursor-pointer">
                  <div class="flex items-center justify-between gap-2"><span class="font-bold">${state.ownerAllMonths ? `Tổng treo cả năm ${state.selectedYear}` : 'Tổng treo tháng trước'}</span><span class="font-extrabold shrink-0" style="color: var(--danger);">${fmtMoney(displayCarryAmount)}</span></div>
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

          <button type="button" onclick="ownerActions.openClientDebtBill()" style="background: var(--accent-grad);" class="mt-auto w-full h-9 px-3 rounded-[12px] text-white font-bold text-[11px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer border-0">
            ${DEBT_SVG.send}<span>GỬI PHIẾU CÔNG NỢ</span>
          </button>
        </aside>

        <div id="owner-debt-scroll-list" onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)" style="-webkit-overflow-scrolling: touch; background-color: var(--bg-canvas);" class="flex-1 min-h-0 overflow-y-auto custom-scroll px-2.5 sm:px-3.5 pb-4">
          <div class="as-debt-content-inner max-w-[1420px] mx-auto space-y-2">
            <div class="as-debt-sidebar-col">
              <div onclick="appActions.toggleHideMoneyMode()" style="background-color: var(--bg-canvas);" class="as-debt-stats-strip sm:sticky sm:top-0 z-20 grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 sm:-mx-3.5 sm:px-3.5 pt-2 pb-1.5 cursor-pointer">
                ${statCards.map(c => `
                  <div style="background: ${c.isHero ? 'var(--hero-bg)' : 'var(--bg-surface)'}; border-radius: 14px !important; box-shadow: var(--shadow-card);" class="as-debt-stat-card px-2.5 sm:px-3 py-2 flex flex-col justify-between gap-0.5">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-[9.5px] font-semibold uppercase tracking-wide block truncate" style="color: ${c.isHero ? '#e4e4e7' : 'var(--text-secondary)'};">${c.label}</span>
                      ${c.dotColor ? `<span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${c.dotColor};"></span>` : ''}
                    </div>
                    <span class="as-debt-stat-val font-extrabold text-[13.5px] sm:text-[15px] leading-tight block truncate" style="color: ${c.isHero ? '#ffffff' : c.valColor};">${c.val}</span>
                  </div>
                `).join('')}
              </div>
              <div class="as-debt-side-actions hidden">
                <button type="button" onclick="ownerActions.openClientDebtBill()" style="background: var(--accent-grad);" class="w-full h-8 px-2 rounded-[10px] text-white font-bold text-[10px] inline-flex items-center justify-center gap-1 border-0">${DEBT_SVG.send}<span>Gửi Công Nợ</span></button>
              </div>
            </div>

            <div class="as-debt-main-col min-w-0 space-y-2">
              ${filtered.length === 0 ? `
                <div class="as-humind-card text-center py-10 rounded-[16px] mx-auto max-w-sm space-y-2.5 p-4">
                  <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle); color: var(--text-muted);" class="w-10 h-10 mx-auto rounded-[5px] border flex items-center justify-center">${DEBT_SVG.empty}</div>
                  <div class="as-debt-empty-msg font-bold text-xs">Chưa có show nào trong danh mục lọc này (${unsettledCount} show chờ xử lý)</div>
                  <div class="flex items-center justify-center gap-1.5">
                    <button type="button" onclick="appActions.openAddModal()" style="background-color: var(--accent);" class="px-3.5 py-1.5 rounded-[5px] text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer">${DEBT_SVG.bolt}<span>Nổ Show</span></button>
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
                      ? 'rgba(16, 185, 129, 0.14)'
                      : isOwner
                      ? 'var(--accent-soft)'
                      : 'var(--warning-soft)';
                    const saveBarHtml = `
                      <div id="debt-save-show-bar-${escapeHtml(sh.id)}" style="background-color: var(--accent-soft);" class="${isShowDirty ? 'flex' : 'hidden'} items-center justify-between gap-2 px-2.5 py-1.5">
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

                      return `
                        <article id="debt-show-card-${escapeHtml(sh.id)}" style="background-color: ${cardBg}; box-shadow: var(--shadow-card);" class="rounded-[18px] overflow-hidden flex flex-col justify-between min-w-0">
                          <div onclick="ownerActions.toggleExpandShow('${sh.id}')" style="background-color: ${headBg};" class="px-3.5 py-2.5 space-y-1 cursor-pointer select-none">
                            <div class="flex items-center justify-between gap-1.5 min-w-0">
                              <div class="flex items-center gap-1.5 min-w-0 flex-1">
                                <span class="text-[10.5px] font-bold whitespace-nowrap shrink-0" style="color: var(--accent);">${dateLabel} <span class="font-semibold opacity-75">(${days}n)</span></span>
                                <span class="opacity-40">-</span>
                                <h4 class="font-extrabold text-[12px] leading-snug truncate">${escapeHtml(displayLocation)}</h4>
                              </div>
                              <span class="text-[12px] font-extrabold tracking-tight shrink-0" style="color: ${isCounted && m.netProfit !== 0 ? 'var(--accent)' : 'var(--text-muted)'};">${isCounted ? `${m.netProfit >= 0 ? '+' : ''}${fmtMoney(m.netProfit)}` : '0đ'}</span>
                            </div>
                            <div class="flex items-center justify-between gap-2 text-[10px] min-w-0" style="color: var(--text-secondary);">
                              <div class="flex items-center gap-1.5 min-w-0 truncate">
                                <span class="px-1.5 py-[1px] rounded-full text-[9px] font-bold shrink-0" style="background-color: var(--bg-surface); color: var(--accent);">Chủ show</span>
                                ${partnerText ? `<span class="truncate">Đối tác: <b style="color: var(--text-primary);">${escapeHtml(partnerText)}</b></span>` : ''}
                              </div>
                              <span class="shrink-0 inline-flex items-center">${expanded ? DEBT_SVG.chevUp : DEBT_SVG.chevDown}</span>
                            </div>
                          </div>

                          <div class="p-2.5 flex-1 flex flex-col justify-between gap-2">
                            <div class="space-y-2">
                              ${holdBillingBarHtml}
                              ${expanded ? `
                                <div class="space-y-2">
                                  <div style="background-color: var(--bg-subtle);" class="grid grid-cols-3 gap-1 p-1 rounded-[10px]">
                                    ${OWNER_STATUS_OPTIONS.map(s => `<button type="button" onclick="ownerActions.setStatus('${sh.id}', '${s.id}')" style="${getColoredStatusBtnStyle(s.id, m.rec.status === s.id)}" class="py-1 px-1.5 rounded-[7px] text-[9.5px] border truncate cursor-pointer">${escapeHtml(formatCleanStatusLabel(s.label))}</button>`).join('')}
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

                                  <div class="space-y-1">
                                    <div class="flex items-center justify-between gap-2">
                                      <span class="text-[9.5px] font-medium uppercase tracking-wide" style="color: var(--text-muted);">Chi CTP (${crewMembers.length})</span>
                                      ${crewMembers.length > 0 ? `<button type="button" onclick="ownerActions.toggleAllCrewRowsForShow('${sh.id}', '${crewMembers.join(',')}')" style="color: var(--text-muted);" class="text-[9.5px] font-medium hover:underline cursor-pointer">${crewMembers.some(mid => !state.ownerExpandedCrewRows?.[`${sh.id}_${mid}`]) ? 'Mở tất cả' : 'Thu gọn'}</button>` : ''}
                                    </div>
                                    ${crewMembers.length === 0 ? `<div class="text-[10px] opacity-60" style="color: var(--text-muted);">Trống</div>` : `
                                      <div style="background-color: var(--bg-subtle); border-color: var(--border-default);" class="divide-y rounded-[5px] border overflow-hidden">
                                        ${crewMembers.map(mid => {
                                          const mem = getMember(mid);
                                          const memCost = Number(m.rec.crewCosts?.[mid]) || 0;
                                          const memTasks = m.rec.crewTasks?.[mid] || {};
                                          const activeTaskSummary = taskKeys.filter(tk => memTasks[tk] !== undefined && memTasks[tk] !== null).map(tk => `${taskLabels[tk]} ${formatCompactMoneyPlain(memTasks[tk])}`).join(' • ');
                                          const roleHint = (sh.roles?.[mid] || []).join(', ');
                                          const isCrewOpen = Boolean(state.ownerExpandedCrewRows?.[`${sh.id}_${mid}`]);
                                          return `
                        <article id="debt-show-card-${escapeHtml(sh.id)}" style="background-color: ${cardBg}; box-shadow: var(--shadow-card);" class="rounded-[18px] overflow-hidden flex flex-col justify-between min-w-0">
                          <div onclick="ownerActions.toggleExpandShow('${sh.id}')" style="background-color: ${headBg};" class="px-3.5 py-2.5 space-y-1 cursor-pointer select-none">
                            <div class="flex items-center justify-between gap-1.5 min-w-0">
                              <div class="flex items-center gap-1.5 min-w-0 flex-1">
                                <span class="text-[10.5px] font-bold whitespace-nowrap shrink-0" style="color: ${isRowDone ? '#10b981' : 'var(--warning)'};">${dateLabel} <span class="font-semibold opacity-75">(${days}n)</span></span>
                                <span class="opacity-40">-</span>
                                <h4 class="font-extrabold text-[12px] leading-snug truncate">${escapeHtml(displayLocation)}</h4>
                              </div>
                              <span class="text-[12px] font-extrabold tracking-tight shrink-0" style="color: ${isCounted && cm.grossCtp > 0 ? 'var(--text-primary)' : 'var(--text-muted)'};">${isCounted ? fmtMoney(cm.grossCtp) : '0đ'}</span>
                            </div>
                            <div class="flex items-center justify-between gap-2 text-[10px] min-w-0" style="color: var(--text-secondary);">
                              <div class="flex items-center gap-1.5 min-w-0 truncate">
                                <span class="px-1.5 py-[1px] rounded-full text-[9px] font-bold shrink-0" style="background-color: var(--bg-surface); color: ${isRowDone ? '#10b981' : 'var(--warning)'};">Đi CTP</span>
                                <span class="shrink-0">Sếp: <b style="color: var(--text-primary);">${escapeHtml(owner.name)}</b></span>
                                ${partnerText ? `<span>•</span><span class="truncate">Đối tác: <b style="color: var(--text-primary);">${escapeHtml(partnerText)}</b></span>` : ''}
                              </div>
                              <span class="shrink-0 inline-flex items-center">${expanded ? DEBT_SVG.chevUp : DEBT_SVG.chevDown}</span>
                            </div>
                          </div>

                          <div class="p-2.5 flex-1 flex flex-col justify-between gap-2">
                            <div class="space-y-2">
                              ${holdBillingBarHtml}
                              ${expanded ? `
                                <div class="space-y-2">
                                  <div style="background-color: var(--bg-subtle);" class="as-debt-status-btns grid grid-cols-2 gap-1 p-1 rounded-[10px]">
                                    ${CREW_CTP_STATUS_OPTIONS.map(s => `<button type="button" onclick="ownerActions.setCrewCtpStatus('${sh.id}', '${s.id}')" style="${getColoredStatusBtnStyle(s.id, cm.meta.ctpStatus === s.id)}" class="py-1 px-1.5 rounded-[7px] text-[10px] border truncate cursor-pointer">${escapeHtml(formatCleanStatusLabel(s.label))}</button>`).join('')}
                                  </div>
                                                <div class="flex items-center gap-1 shrink-0">
                                                  <span class="font-semibold text-[10.5px]" style="color: ${memCost > 0 ? 'var(--text-primary)' : 'var(--text-muted)'};">${formatCompactMoneyPlain(memCost)}</span>
                                                  <span style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-muted);" class="w-4 h-4 rounded-[4px] border flex items-center justify-center">${isCrewOpen ? DEBT_SVG.chevUp : DEBT_SVG.edit}</span>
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

                                  <div style="border-color: var(--border-subtle);" class="pt-1.5 border-t space-y-1">
                                    <div class="flex items-center justify-between gap-2">
                                      <div class="flex items-center gap-1.5 flex-wrap">
                                        <span class="text-[9.5px] font-medium uppercase tracking-wide" style="color: var(--text-muted);">Phát sinh</span>
                                        ${allExpList.length > 0 ? `<span id="debt-show-other-sum-${sh.id}" class="font-medium text-[10px]" style="color: var(--danger);">${otherExpSum.toLocaleString('vi-VN')}đ</span>` : ''}
                                      </div>
                                      <button type="button" onclick="ownerActions.addOwnerExpense('${sh.id}')" style="background-color: var(--bg-subtle); border-color: var(--border-subtle); color: var(--text-muted);" class="px-1.5 py-0.5 rounded-[4px] border text-[9.5px] font-medium cursor-pointer">+ Thêm</button>
                                    </div>
                                    ${allExpList.length === 0 ? `<div class="text-[10px] opacity-60" style="color: var(--text-muted);">Trống</div>` : `
                                      <ul class="divide-y" style="border-color: var(--border-subtle);">
                                        ${allExpList.map((ex, exIdx) => {
                                          const isCrewCtpItem = ex._source === 'crew_ctp';
                                          const payerName = ex.payerId && ex.payerId !== sh.ownerId ? getMember(ex.payerId).name : '';
                                          const rowKey = `${sh.id}_${ex.id || exIdx}`;
                                          const isEditingRow = !isCrewCtpItem && state.ownerEditingExpenseKey === rowKey;
                                          if (isEditingRow) {
                                            return `
                                              <li class="py-1 flex items-center gap-1.5">
                                                <div style="background-color: var(--bg-subtle); border-color: var(--border-default);" class="flex-1 min-w-0 flex items-center gap-1 p-1 rounded-[5px] border">
                                                  <input id="debt-exp-name-${escapeHtml(rowKey)}" type="text" value="${escapeHtml(ex.name || '')}" oninput="ownerActions.saveOwnerExpenseField('${sh.id}', ${exIdx}, 'name', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ownerActions.finishEditOwnerExpense();}" placeholder="Khoản chi..." style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-primary);" class="flex-1 min-w-0 h-6 px-2 border rounded-[4px] text-[10.5px] font-semibold focus:outline-none" />
                                                  <input type="text" inputmode="decimal" value="${ex.amount ? Number(ex.amount) : ''}" oninput="ownerActions.saveOwnerExpenseField('${sh.id}', ${exIdx}, 'amount', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ownerActions.finishEditOwnerExpense();}" placeholder="Số tiền" style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--danger);" class="w-16 shrink-0 h-6 px-1.5 border rounded-[4px] text-[10.5px] font-bold text-right focus:outline-none" />
                                                </div>
                                                <button type="button" onclick="ownerActions.finishEditOwnerExpense()" style="color: var(--accent);" class="px-1 font-bold text-[11px] cursor-pointer">Lưu</button>
                                                <button type="button" onclick="ownerActions.removeOwnerExpense('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="px-1 font-bold text-[11px] cursor-pointer">✕</button>
                                              </li>
                                            `;
                                          }
                                          return `
                                            <li class="flex items-center justify-between gap-1.5 py-0.5">
                                              <div class="flex items-center gap-1 min-w-0 flex-1 text-[10.5px]">
                                                <span class="font-semibold truncate">${escapeHtml(ex.name || 'Khoản phát sinh')}</span>
                                                ${payerName ? `<span class="text-[9.5px] shrink-0" style="color: var(--text-muted);">(${escapeHtml(payerName)})</span>` : ''}
                                                <span style="color: var(--text-muted);">—</span>
                                                <span class="font-bold shrink-0" style="color: var(--danger);">${Number(ex.amount || 0).toLocaleString('vi-VN')}đ</span>
                                              </div>
                                              ${isCrewCtpItem ? `<span style="background-color: var(--accent-soft); color: var(--accent);" class="px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold shrink-0">Ứng CTP</span>` : `
                                                <div class="flex items-center gap-0.5 shrink-0">
                                                  <button type="button" onclick="ownerActions.startEditOwnerExpense('${escapeHtml(rowKey)}', '${sh.id}', '${escapeHtml(ex.id || '')}')" style="color: var(--text-secondary);" class="px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-semibold cursor-pointer">Sửa</button>
                                                  <button type="button" onclick="ownerActions.removeOwnerExpense('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="w-4 h-4 rounded-[4px] font-bold text-[9.5px] flex items-center justify-center cursor-pointer">✕</button>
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
                              <div style="border-color: var(--border-subtle);" class="pt-1.5 border-t flex items-center justify-between text-[10.5px]">
                                <div><span class="text-[9.5px] block" style="color: var(--text-muted);">Tổng chi</span><span id="debt-show-total-exp-${sh.id}" class="font-semibold" style="color: ${m.totalExpense > 0 ? 'var(--danger)' : 'var(--text-muted)'};">${m.totalExpense.toLocaleString('vi-VN')}đ</span></div>
                                <div class="text-right"><span class="text-[9.5px] block" style="color: var(--text-muted);">Lãi chủ show</span><span id="debt-show-net-profit-${sh.id}" class="text-[11.5px] font-bold" style="color: ${m.netProfit !== 0 ? 'var(--accent)' : 'var(--text-muted)'};">${m.netProfit >= 0 ? '+' : ''}${m.netProfit.toLocaleString('vi-VN')}đ</span></div>
                              </div>
                            ` : `<div class="flex items-center justify-between text-[10px]"><span style="color: var(--text-muted);">Đã thu gọn</span><button type="button" onclick="ownerActions.toggleExpandShow('${sh.id}')" style="color: var(--accent);" class="font-semibold hover:underline cursor-pointer">Mở rộng</button></div>`}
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
                        <article id="debt-show-card-${escapeHtml(sh.id)}" style="background-color: ${cardBg}; box-shadow: var(--shadow-card);" class="rounded-[16px] overflow-hidden flex flex-col justify-between min-w-0">
                          <div onclick="ownerActions.toggleExpandShow('${sh.id}')" style="background-color: ${headBg};" class="px-3 py-2 space-y-1 cursor-pointer select-none">
                            <div class="flex items-center justify-between gap-1.5 min-w-0">
                              <div class="flex items-center gap-1.5 min-w-0 flex-1">
                                <span class="text-[10.5px] font-medium whitespace-nowrap shrink-0" style="color: var(--accent);">${dateLabel} <span class="font-normal" style="color: var(--text-muted);">(${days}n)</span></span>
                                <span style="color: var(--text-muted);">-</span>
                                <h4 class="font-semibold text-[11.5px] leading-snug truncate">${escapeHtml(displayLocation)}</h4>
                              </div>
                              <span class="text-[11.5px] font-semibold tracking-tight shrink-0" style="color: ${isCounted && cm.grossCtp > 0 ? 'var(--text-primary)' : 'var(--text-muted)'};">${isCounted ? fmtMoney(cm.grossCtp) : '0đ'}</span>
                            </div>
                            <div class="flex items-center justify-between gap-2 text-[10px] min-w-0" style="color: var(--text-muted);">
                              <div class="flex items-center gap-1.5 min-w-0 truncate">
                                <span class="shrink-0">Sếp: <b>${escapeHtml(owner.name)}</b></span>
                                ${partnerText ? `<span>•</span><span class="truncate">Đối tác: <b>${escapeHtml(partnerText)}</b></span>` : ''}
                              </div>
                              <span class="shrink-0 inline-flex items-center">${expanded ? DEBT_SVG.chevUp : DEBT_SVG.chevDown}</span>
                            </div>
                          </div>

                          <div class="p-2 flex-1 flex flex-col justify-between gap-2">
                            <div class="space-y-2">
                              ${holdBillingBarHtml}
                              ${expanded ? `
                                <div class="space-y-2">
                                  <div style="background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-debt-status-btns grid grid-cols-2 gap-1 p-0.5 rounded-[5px] border">
                                    ${CREW_CTP_STATUS_OPTIONS.map(s => `<button type="button" onclick="ownerActions.setCrewCtpStatus('${sh.id}', '${s.id}')" style="${getColoredStatusBtnStyle(s.id, cm.meta.ctpStatus === s.id)}" class="py-1 px-1.5 rounded-[4px] text-[10px] border truncate cursor-pointer">${escapeHtml(formatCleanStatusLabel(s.label))}</button>`).join('')}
                                  </div>
                                  <div class="space-y-1">
                                    <div class="flex items-center justify-between gap-2">
                                      <span class="text-[9.5px] font-medium uppercase tracking-wide" style="color: var(--text-muted);">Nhiệm vụ CTP</span>
                                      <span class="font-normal text-[10px]" style="color: var(--text-muted);">${cm.taskSum.toLocaleString('vi-VN')}đ</span>
                                    </div>
                                    <div class="grid grid-cols-3 gap-1">
                                      ${taskKeys.map(tk => {
                                        const active = linkedTasks[tk] !== undefined && linkedTasks[tk] !== null;
                                        const tVal = active ? linkedTasks[tk] : getDefaultRateForTask(tk, sh);
                                        return `
                                          <div style="background-color: ${active ? 'var(--accent-soft)' : 'var(--bg-subtle)'};" class="h-6 rounded-[6px] border-0 px-1.5 flex items-center justify-between gap-1 min-w-0">
                                            <button type="button" onclick="ownerActions.toggleSyncedCtpTask('${sh.id}', '${tk}')" style="color: ${active ? 'var(--accent)' : 'var(--text-muted)'};" class="text-left text-[10px] truncate cursor-pointer border-0 bg-transparent ${active ? 'font-bold shrink-0' : 'font-medium w-full'}">${taskLabels[tk]}</button>
                                            ${active ? `<input type="text" inputmode="decimal" value="${formatCompactMoneyPlain(tVal)}" onfocus="state.isTypingFinanceInput=true;this.value='${Number(tVal || 0) || ''}';this.select();" oninput="ownerActions.handleSyncedCtpTaskInput('${sh.id}', '${tk}', this)" onblur="ownerActions.finishSyncedCtpTaskInput('${sh.id}', '${tk}', this)" style="color: var(--text-primary);" class="flex-1 min-w-0 bg-transparent text-right font-bold text-[10px] focus:outline-none" />` : ''}
                                          </div>
                                        `;
                                      }).join('')}
                                    </div>
                                  </div>
                                  <div style="border-color: var(--border-subtle);" class="pt-1.5 border-t space-y-1">
                                    <div class="flex items-center justify-between gap-2">
                                      <div class="flex items-center gap-1.5 min-w-0">
                                        <span class="text-[9.5px] font-medium uppercase tracking-wide shrink-0" style="color: var(--text-muted);">Phát sinh</span>
                                        ${myExtras.length > 0 ? `<span id="ctp-show-extra-sum-${sh.id}" class="font-medium text-[10px] shrink-0" style="color: var(--accent);">${myExtrasSum.toLocaleString('vi-VN')}đ</span>` : ''}
                                      </div>
                                      <button type="button" onclick="ctpActions.addExtraItem('${sh.id}')" style="background-color: var(--bg-subtle); border-color: var(--border-subtle); color: var(--text-muted);" class="px-1.5 py-0.5 rounded-[4px] border text-[9.5px] font-medium shrink-0 cursor-pointer">+ Thêm</button>
                                    </div>
                                    ${myExtras.length === 0 ? `<div class="text-[10px] opacity-60" style="color: var(--text-muted);">Trống</div>` : `
                                      <ul class="divide-y" style="border-color: var(--border-subtle);">
                                        ${myExtras.map((ex, exIdx) => {
                                          const rowKey = `${sh.id}_${ex.id || exIdx}`;
                                          const isEditingRow = state.ctpEditingExtraKey === rowKey;
                                          if (isEditingRow) {
                                            return `
                                              <li class="py-1 flex items-center gap-1.5">
                                                <div style="background-color: var(--bg-subtle); border-color: var(--border-default);" class="flex-1 min-w-0 flex items-center gap-1 p-1 rounded-[5px] border">
                                                  <input id="ctp-extra-name-${escapeHtml(rowKey)}" type="text" value="${escapeHtml(ex.name || '')}" oninput="ctpActions.saveExtraField('${sh.id}', ${exIdx}, 'name', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ctpActions.finishEditExtra();}" placeholder="Khoản chi..." style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-primary);" class="flex-1 min-w-0 h-6 px-2 border rounded-[4px] text-[10.5px] font-semibold focus:outline-none" />
                                                  <input type="text" inputmode="decimal" value="${ex.amount ? Number(ex.amount) : ''}" oninput="ctpActions.saveExtraField('${sh.id}', ${exIdx}, 'amount', this, '${escapeHtml(ex.id || '')}')" onkeydown="if(event.key==='Enter'){event.preventDefault();ctpActions.finishEditExtra();}" placeholder="Số tiền" style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--accent);" class="w-16 shrink-0 h-6 px-1.5 border rounded-[4px] text-[10.5px] font-bold text-right focus:outline-none" />
                                                </div>
                                                <button type="button" onclick="ctpActions.finishEditExtra()" style="color: var(--accent);" class="px-1 font-bold text-[11px] cursor-pointer">Lưu</button>
                                                <button type="button" onclick="ctpActions.removeExtraItem('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="px-1 font-bold text-[11px] cursor-pointer">✕</button>
                                              </li>
                                            `;
                                          }
                                          return `
                                            <li class="flex items-center justify-between gap-1.5 py-0.5">
                                              <div class="flex items-center gap-1 min-w-0 flex-1 text-[10.5px]">
                                                <span class="font-semibold truncate">${escapeHtml(ex.name || 'Khoản phát sinh')}</span>
                                                <span style="color: var(--text-muted);">—</span>
                                                <span class="font-bold shrink-0" style="color: var(--accent);">${Number(ex.amount || 0).toLocaleString('vi-VN')}đ</span>
                                              </div>
                                              <div class="flex items-center gap-0.5 shrink-0">
                                                <button type="button" onclick="ctpActions.startEditExtra('${escapeHtml(rowKey)}', '${sh.id}', '${escapeHtml(ex.id || '')}')" style="color: var(--text-secondary);" class="px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-semibold cursor-pointer">Sửa</button>
                                                <button type="button" onclick="ctpActions.removeExtraItem('${sh.id}', ${exIdx}, '${escapeHtml(ex.id || '')}')" style="color: var(--text-muted);" class="w-4 h-4 rounded-[4px] font-bold text-[9.5px] flex items-center justify-center cursor-pointer">✕</button>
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
                              <div style="border-color: var(--border-subtle);" class="pt-1.5 border-t flex items-center justify-between text-[10.5px]">
                                <div><span class="text-[9.5px] block" style="color: var(--text-muted);">CTP + PS</span><span class="font-medium" style="color: var(--text-secondary);">${cm.taskSum.toLocaleString('vi-VN')}đ + ${cm.extraBillSum.toLocaleString('vi-VN')}đ</span></div>
                                <div class="text-right"><span class="text-[9.5px] block" style="color: var(--text-muted);">Tổng bill</span><span class="text-[11.5px] font-bold" style="color: ${cm.grossCtp > 0 ? 'var(--accent)' : 'var(--text-muted)'};">${cm.grossCtp.toLocaleString('vi-VN')}đ</span></div>
                              </div>
                            ` : `<div class="flex items-center justify-between text-[10px]"><span style="color: var(--text-muted);">Đã thu gọn</span><button type="button" onclick="ownerActions.toggleExpandShow('${sh.id}')" style="color: var(--accent);" class="font-semibold hover:underline cursor-pointer">Mở rộng</button></div>`}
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
