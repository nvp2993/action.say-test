import { doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db, APP_ID } from '../config/firebase.js';
import { state, triggerRender } from '../state/store.js';
import { getShowDays } from '../utils/helpers.js';

let finUnsubs = [];
let ctpTimer = null;
let ownerTimer = null;
let _lastFinanceMemberId = '';
let _lastPeerSignature = '';

export function detachFinanceListeners() {
  finUnsubs.forEach(fn => { try { fn(); } catch {} });
  finUnsubs = [];
  _lastFinanceMemberId = '';
  _lastPeerSignature = '';
}

function mergeCtpItemsFromRemote(remoteItems, sourcePid = '') {
  if (!remoteItems || typeof remoteItems !== 'object') return;
  Object.entries(remoteItems).forEach(([showId, remoteEntry]) => {
    if (!remoteEntry || typeof remoteEntry !== 'object') return;
    const localEntry = state.ctpItems?.[showId] || { tasks: {}, extras: [] };
    const mergedTasks = { ...(localEntry.tasks || {}), ...(remoteEntry.tasks || {}) };

    const localExtras = Array.isArray(localEntry.extras) ? localEntry.extras : [];
    const remoteExtras = Array.isArray(remoteEntry.extras) ? remoteEntry.extras : [];
    const remoteIds = new Set(remoteExtras.map(x => x && x.id).filter(Boolean));
    const byId = new Map();
    const anon = [];

    localExtras.forEach(ex => {
      if (!ex) return;
      if (ex.id) {
        const belongsToSource = sourcePid && (ex.payerId === sourcePid || ex.createdById === sourcePid);
        if (belongsToSource && !remoteIds.has(ex.id)) {
          return;
        }
        byId.set(ex.id, ex);
      } else if (!sourcePid) {
        anon.push(ex);
      }
    });

    remoteExtras.forEach(ex => {
      if (!ex) return;
      if (ex.id) {
        const prev = byId.get(ex.id);
        if (!prev || Number(ex.updatedAt || 0) >= Number(prev.updatedAt || 0)) {
          byId.set(ex.id, ex);
        }
      } else {
        anon.push(ex);
      }
    });

    state.ctpItems[showId] = {
      ...localEntry,
      ...remoteEntry,
      tasks: mergedTasks,
      extras: [...byId.values(), ...anon]
    };
  });
}

export function attachFinanceListeners(memberId) {
  const uid = memberId || state.currentUserId;
  if (!uid) return;

  const peerIds = Array.from(new Set([
    uid,
    ...(state.members || []).map(m => m?.id).filter(Boolean)
  ]));
  const peerSig = `${uid}|${peerIds.slice().sort().join(',')}`;
  if (uid === _lastFinanceMemberId && peerSig === _lastPeerSignature && finUnsubs.length > 0) {
    return;
  }

  detachFinanceListeners();
  _lastFinanceMemberId = uid;
  _lastPeerSignature = peerSig;

  peerIds.forEach(pid => {
    const ctpRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'user_ctp_data', pid);
    finUnsubs.push(onSnapshot(ctpRef, (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      if (d.items) {
        if (pid === uid) {
          state.ctpItems = { ...state.ctpItems, ...d.items };
        } else {
          mergeCtpItemsFromRemote(d.items, pid);
        }
        try { localStorage.setItem('as_ctp_items_2026', JSON.stringify(state.ctpItems)); } catch {}
      }
      if (pid === uid && Array.isArray(d.customShows)) {
        state.ctpCustomShows = d.customShows;
        try { localStorage.setItem('as_ctp_custom_shows_2026', JSON.stringify(state.ctpCustomShows)); } catch {}
      }
      if (state.activeTab === 'ctp' || state.activeTab === 'owner_stats' || state.quickExpenseModal) {
        triggerRender();
      }
    }));

    const ownerRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'owner_finance_v2', pid);
    finUnsubs.push(onSnapshot(ownerRef, (snap) => {
      if (!snap.exists() || !snap.data()?.map) return;
      state.ownerFinanceMap = { ...state.ownerFinanceMap, ...snap.data().map };
      try { localStorage.setItem('as_owner_finance_2026', JSON.stringify(state.ownerFinanceMap)); } catch {}
      if (state.activeTab === 'owner_stats' || state.quickExpenseModal) {
        triggerRender();
      }
    }));
  });
}

export function saveCtpState(immediate = false) {
  try {
    localStorage.setItem('as_ctp_items_2026', JSON.stringify(state.ctpItems));
    localStorage.setItem('as_ctp_custom_shows_2026', JSON.stringify(state.ctpCustomShows));
  } catch (e) {
    console.warn('LOCALSTORAGE_CTP_WARN:', e);
  }
  if (!state.currentUserId) return Promise.resolve();

  clearTimeout(ctpTimer);
  const push = async () => {
    try {
      const ref = doc(db, 'artifacts', APP_ID, 'public', 'data', 'user_ctp_data', state.currentUserId);
      await setDoc(ref, { items: state.ctpItems, customShows: state.ctpCustomShows, updatedAt: Date.now() }, { merge: true });
    } catch (err) {
      console.error('SAVE_CTP_CLOUD_ERR:', err);
      throw err;
    }
  };
  if (immediate) return push();
  ctpTimer = setTimeout(() => { push().catch(() => {}); }, 500);
  return Promise.resolve();
}

export function saveOwnerFinanceState(immediate = false) {
  try {
    localStorage.setItem('as_owner_finance_2026', JSON.stringify(state.ownerFinanceMap));
  } catch (e) {
    console.warn('LOCALSTORAGE_OWNER_WARN:', e);
  }
  if (!state.currentUserId) return Promise.resolve();

  clearTimeout(ownerTimer);
  const push = async () => {
    try {
      const ref = doc(db, 'artifacts', APP_ID, 'public', 'data', 'owner_finance_v2', state.currentUserId);
      await setDoc(ref, { map: state.ownerFinanceMap, updatedAt: Date.now() }, { merge: true });
    } catch (err) {
      console.error('SAVE_OWNER_CLOUD_ERR:', err);
      throw err;
    }
  };
  if (immediate) return push();
  ownerTimer = setTimeout(() => { push().catch(() => {}); }, 500);
  return Promise.resolve();
}

export function getDefaultRateForTask(taskKey, sh) {
  const days = getShowDays(sh);
  const r = state.ctpRatesConfig || {};
  if (taskKey === 'quay') return days === 1 ? (r.quay1Day ?? 1500000) : (r.quayMultiDay ?? 1200000) * days;
  if (taskKey === 'chup') return days === 1 ? (r.chup1Day ?? 1500000) : (r.chupMultiDay ?? 1200000) * days;
  if (taskKey === 'dung') return r.dung ?? 1000000;
  if (taskKey === 'lamhinh') return r.lamhinh ?? 300000;
  if (taskKey === 'flycam') return r.flycam ?? 1000000;
  if (taskKey === 'gimbal') return r.gimbal ?? 200000;
  return 0;
}

export function findAnyCtpShow(showId) {
  return state.shows.find(s => s.id === showId) || (state.ctpCustomShows || []).find(s => s.id === showId);
}

export function getMemberExtrasForShow(showId, memberId) {
  const sh = findAnyCtpShow(showId);
  const extras = Array.isArray(state.ctpItems?.[showId]?.extras) ? state.ctpItems[showId].extras : [];
  return extras.filter(ex => {
    if (!ex) return false;
    if (ex.payerId) return ex.payerId === memberId;
    return sh ? sh.ownerId !== memberId : true;
  });
}

export function getCrewExtrasForOwnerShow(showId, ownerId) {
  const extras = Array.isArray(state.ctpItems?.[showId]?.extras) ? state.ctpItems[showId].extras : [];
  return extras.filter(ex => {
    if (!ex || !(Number(ex.amount) > 0)) return false;
    return ex.payerId && ex.payerId !== ownerId;
  });
}

export function getCombinedCtpShows() {
  const uid = state.currentUserId;
  const regular = (state.shows || []).filter(sh => {
    if (!sh || sh.isCancelled || !sh.startDate) return false;
    const [y, m] = sh.startDate.split('-').map(Number);
    if (y !== state.selectedYear || m !== state.ctpMonth) return false;
    if (state.ctpOwnerId !== 'all' && sh.ownerId !== state.ctpOwnerId) return false;

    const isCrewMember = (sh.memberIds || []).includes(uid) && sh.ownerId !== uid;
    const myExtras = getMemberExtrasForShow(sh.id, uid);
    const hasMyExpense = myExtras.length > 0 && sh.ownerId !== uid;

    return isCrewMember || hasMyExpense;
  }).sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

  const custom = (state.ctpCustomShows || []).filter(sh => {
    if (!sh || sh.isCancelled || sh.isHold) return false;
    const m = sh.startDate ? parseInt(sh.startDate.split('-')[1], 10) : Number(sh.ctpMonth);
    if (m !== state.ctpMonth) return false;
    if (state.ctpOwnerId !== 'all' && sh.ownerId !== state.ctpOwnerId) return false;
    return true;
  });

  return [...regular, ...custom];
}

export function ensureOwnerFinRecord(sh) {
  const id = typeof sh === 'string' ? sh : sh.id;
  if (!state.ownerFinanceMap[id]) {
    state.ownerFinanceMap[id] = {
      clientPrice: 0,
      depositPaid: 0,
      status: 'unpaid',
      crewCosts: {},
      crewTasks: {},
      otherExpenses: [],
      crewMemberMeta: {},
      note: ''
    };
  }
  const rec = state.ownerFinanceMap[id];
  if (!rec.crewCosts) rec.crewCosts = {};
  if (!rec.crewTasks) rec.crewTasks = {};
  if (!Array.isArray(rec.otherExpenses)) rec.otherExpenses = [];
  if (!rec.crewMemberMeta) rec.crewMemberMeta = {};
  return rec;
}

export function calculateOwnerShowMetrics(sh) {
  const rec = ensureOwnerFinRecord(sh);
  const clientPrice = Number(rec.clientPrice) || 0;
  const depositPaid = Number(rec.depositPaid) || 0;
  let crewCtpTotal = 0;
  (sh.memberIds || []).forEach(mid => {
    if (mid === sh.ownerId) return;
    crewCtpTotal += (Number(rec.crewCosts?.[mid]) || 0);
  });
  const ownerExpTotal = (rec.otherExpenses || []).reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
  const crewPaidExtras = getCrewExtrasForOwnerShow(sh.id, sh.ownerId);
  const crewExtrasTotal = crewPaidExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
  const otherExpTotal = ownerExpTotal + crewExtrasTotal;
  const totalExpense = crewCtpTotal + otherExpTotal;
  const netProfit = clientPrice - totalExpense;
  const remainingClientDebt = rec.status === 'settled' ? 0 : Math.max(0, clientPrice - depositPaid);
  return { rec, clientPrice, depositPaid, crewCtpTotal, ownerExpTotal, crewExtrasTotal, otherExpTotal, totalExpense, netProfit, remainingClientDebt };
}

export function calculateCrewShowMetrics(sh) {
  const uid = state.currentUserId;
  const ctpItem = state.ctpItems[sh.id] || { tasks: {}, extras: [] };
  const taskSum = Object.entries(ctpItem.tasks || {}).reduce((s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
  const myExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
  const extraBillSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
  const grossCtp = taskSum + extraBillSum;
  const rec = ensureOwnerFinRecord(sh);
  if (!rec.crewMemberMeta[uid]) {
    rec.crewMemberMeta[uid] = { ctpStatus: 'unpaid', selfExpense: 0, selfExpenseNote: '' };
  }
  const meta = rec.crewMemberMeta[uid];
  const isSettled = meta.ctpStatus === 'settled';
  return {
    ctpItem: { ...ctpItem, extras: myExtras },
    meta,
    taskSum,
    extraBillSum,
    grossCtp,
    selfExpense: 0,
    netPocket: grossCtp,
    isSettled,
    pendingCtpDebt: isSettled ? 0 : Math.max(0, grossCtp)
  };
}

export async function saveQuickShowExpensesBatch({ showId, entries = [], deletedIds = [] }) {
  if (!showId) throw new Error('Thiếu showId');

  const sh = findAnyCtpShow(showId);
  const showOwnerId = sh?.ownerId || '';

  if (!state.ctpItems[showId]) state.ctpItems[showId] = { tasks: {}, extras: [] };
  if (!Array.isArray(state.ctpItems[showId].extras)) state.ctpItems[showId].extras = [];

  const ownerRec = ensureOwnerFinRecord(showId);
  if (!Array.isArray(ownerRec.otherExpenses)) ownerRec.otherExpenses = [];

  const deletedSet = new Set((deletedIds || []).filter(Boolean));
  const touchedCtpPayers = new Set();
  let ctpChanged = false;
  let ownerChanged = false;

  if (deletedSet.size > 0) {
    const beforeExtrasLen = state.ctpItems[showId].extras.length;
    state.ctpItems[showId].extras = state.ctpItems[showId].extras.filter(ex => {
      if (!ex) return false;
      if (ex.id && deletedSet.has(ex.id)) {
        if (ex.payerId) touchedCtpPayers.add(ex.payerId);
        return false;
      }
      return true;
    });
    if (state.ctpItems[showId].extras.length !== beforeExtrasLen) ctpChanged = true;

    const beforeOtherLen = ownerRec.otherExpenses.length;
    ownerRec.otherExpenses = ownerRec.otherExpenses.filter(ex => {
      if (!ex) return false;
      return !(ex.id && deletedSet.has(ex.id));
    });
    if (ownerRec.otherExpenses.length !== beforeOtherLen) ownerChanged = true;
  }

  (entries || []).forEach((item, idx) => {
    const cleanTitle = String(item?.title || '').trim();
    const numAmount = Number(item?.amount) || 0;
    if (!cleanTitle || numAmount <= 0) return;

    const payerId = item?.payerId || state.currentUserId;
    const isOwnerPaying = Boolean(showOwnerId && payerId === showOwnerId);
    const entryId = item?.id || `exp_${Date.now()}_${idx}`;

    const prevExtraIdx = state.ctpItems[showId].extras.findIndex(x => x && x.id === entryId);
    const prevOtherIdx = ownerRec.otherExpenses.findIndex(x => x && x.id === entryId);

    if (prevExtraIdx >= 0) {
      const prevPayer = state.ctpItems[showId].extras[prevExtraIdx]?.payerId;
      if (prevPayer) touchedCtpPayers.add(prevPayer);
      state.ctpItems[showId].extras.splice(prevExtraIdx, 1);
      ctpChanged = true;
    }
    if (prevOtherIdx >= 0) {
      ownerRec.otherExpenses.splice(prevOtherIdx, 1);
      ownerChanged = true;
    }

    if (isOwnerPaying) {
      ownerRec.otherExpenses.push({
        id: entryId,
        name: cleanTitle,
        amount: numAmount,
        payerId,
        createdById: state.currentUserId,
        updatedAt: Date.now()
      });
      ownerChanged = true;
    } else {
      state.ctpItems[showId].extras.push({
        id: entryId,
        name: cleanTitle,
        amount: numAmount,
        payerId,
        createdById: state.currentUserId,
        updatedAt: Date.now()
      });
      touchedCtpPayers.add(payerId);
      if (state.currentUserId) touchedCtpPayers.add(state.currentUserId);
      ctpChanged = true;
    }
  });

  if (ctpChanged) {
    await saveCtpState(true);
    const ctpPayload = {
      items: {
        [showId]: {
          tasks: state.ctpItems[showId].tasks || {},
          extras: state.ctpItems[showId].extras
        }
      },
      updatedAt: Date.now()
    };

    await Promise.all(
      Array.from(touchedCtpPayers)
        .filter(pid => pid && pid !== state.currentUserId)
        .map(pid => {
          const ref = doc(db, 'artifacts', APP_ID, 'public', 'data', 'user_ctp_data', pid);
          return setDoc(ref, ctpPayload, { merge: true });
        })
    );
  }

  if (ownerChanged) {
    await saveOwnerFinanceState(true);
    if (showOwnerId && showOwnerId !== state.currentUserId) {
      const ownerDocRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'owner_finance_v2', showOwnerId);
      await setDoc(
        ownerDocRef,
        {
          map: {
            [showId]: state.ownerFinanceMap[showId]
          },
          updatedAt: Date.now()
        },
        { merge: true }
      );
    }
  }

  if (ctpChanged || ownerChanged) {
    triggerRender();
  }
}
