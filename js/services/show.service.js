import { doc, setDoc, onSnapshot, collection } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { db, APP_ID } from '../config/firebase.js';
import { state, triggerRender } from '../state/store.js';
import { getMember, getShowActiveDates, getMemberShowDates, expandContiguousDates } from '../utils/helpers.js';
import { syncSharedExpenseListenersForActiveShows } from './finance.service.js';

let unsubs = [];

function normalizeExternalCrewList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(p => p && (String(p.name || '').trim() || (Array.isArray(p.roles) && p.roles.length > 0)))
    .map((p, i) => ({
      name: String(p.name || '').trim() || `NS ${i + 1}`,
      roles: Array.isArray(p.roles) ? [...p.roles] : []
    }));
}

function normalizeShowsList(shows) {
  if (!Array.isArray(shows)) return [];
  return shows.map(sh => {
    if (!sh) return sh;
    return {
      ...sh,
      externalCrew: normalizeExternalCrewList(sh.externalCrew)
    };
  });
}

export function detachShowListeners() {
  unsubs.forEach(fn => { try { fn(); } catch {} });
  unsubs = [];
}

export function attachShowListeners() {
  detachShowListeners();

  // 1. Lắng nghe Shows Master & Cấu hình Studio
  const masterRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'app_single_doc', 'shows_master');
  unsubs.push(onSnapshot(masterRef, (snap) => {
    state.cloudSynced = true;
    if (snap.exists()) {
      const d = snap.data();
      if (Array.isArray(d.shows)) {
        state.shows = normalizeShowsList(d.shows);
        localStorage.setItem('as_shows_backup_2026', JSON.stringify(state.shows));
      }
      if (Array.isArray(d.visibleYears) && d.visibleYears.length) state.visibleYears = d.visibleYears;
      if (d.lockedMonths) state.lockedMonths = d.lockedMonths;
      if (d.ctpRatesConfig) state.ctpRatesConfig = { ...state.ctpRatesConfig, ...d.ctpRatesConfig };
      if (Array.isArray(d.customColorRules)) state.customColorRules = d.customColorRules;
      if (d.themeConfig && typeof d.themeConfig === 'object') {
        state.themeConfig = { ...state.themeConfig, ...d.themeConfig };
        try { localStorage.setItem('as_theme_config_2026', JSON.stringify(state.themeConfig)); } catch {}
      }
      if (d.studioBroadcast) state.studioBroadcast = d.studioBroadcast;
      if (Array.isArray(d.deletedShowsTrash)) state.deletedShowsTrash = d.deletedShowsTrash;
      if (Array.isArray(d.activityLogs)) state.activityLogs = d.activityLogs;
      if (d.readonlyMaintenanceMode !== undefined) state.readonlyMaintenanceMode = Boolean(d.readonlyMaintenanceMode);
      if (d.memberStylesMap) {
        state.members.forEach(m => {
          const cfg = d.memberStylesMap[m.id];
          if (cfg) {
            if (cfg.bg) m.bg = cfg.bg;
            if (cfg.text) m.text = cfg.text;
            if (cfg.order !== undefined) m.order = cfg.order;
          }
        });
      }
    }
    try {
      syncSharedExpenseListenersForActiveShows();
    } catch (e) {
      console.warn('SHOW_SNAPSHOT_SHARED_EXP_WARN:', e);
    }
    triggerRender();
  }, () => { state.cloudSynced = false; triggerRender(); }));

  // 2. Lắng nghe Hồ sơ Crew Profiles (Avatar, CCCD, VietQR)
  const profCol = collection(db, 'artifacts', APP_ID, 'public', 'data', 'crew_profiles');
  unsubs.push(onSnapshot(profCol, (snap) => {
    snap.docs.forEach(d => { state.memberProfiles[d.id] = d.data(); });
    localStorage.setItem('as_member_profiles_2026', JSON.stringify(state.memberProfiles));
    triggerRender();
  }));

  // 3. Lắng nghe Cấu hình Branding & Họ tên xuất vé
  const cfgCol = collection(db, 'artifacts', APP_ID, 'public', 'data', 'studio_config');
  unsubs.push(onSnapshot(cfgCol, (snap) => {
    snap.docs.forEach(d => {
      if (d.id === 'branding' && d.data()?.customLogoUrl) {
        state.customLogoUrl = d.data().customLogoUrl;
        localStorage.setItem('as_custom_logo_2026', state.customLogoUrl);
      }
      if (d.id === 'official_names' && d.data()?.names) {
        state.officialLegalNames = d.data().names;
        localStorage.setItem('as_official_legal_names_2026', JSON.stringify(state.officialLegalNames));
      }
    });
    triggerRender();
  }));
}

function datesOverlap(aStart, aEnd, bStart, bEnd) {
  if (!aStart || !bStart) return false;
  const s1 = new Date(`${aStart}T00:00:00`).getTime();
  const e1 = new Date(`${aEnd || aStart}T00:00:00`).getTime();
  const s2 = new Date(`${bStart}T00:00:00`).getTime();
  const e2 = new Date(`${bEnd || bStart}T00:00:00`).getTime();
  return s1 <= e2 && e1 >= s2;
}

export function cleanupMatchingHoldsForOfficialShow(officialShow) {
  if (!officialShow || officialShow.isHold || officialShow.isCancelled) return 0;
  const officialDates = new Set(getShowActiveDates(officialShow));
  const before = (state.shows || []).length;
  state.shows = (state.shows || []).filter(sh => {
    if (!sh) return false;
    if (!sh.isHold || sh.isPersonalBusy || sh.isCancelled) return true;
    const sameOwner = sh.ownerId && officialShow.ownerId && sh.ownerId === officialShow.ownerId;
    const overlap = officialDates.size > 0
      ? getShowActiveDates(sh).some(d => officialDates.has(d))
      : datesOverlap(sh.startDate, sh.endDate, officialShow.startDate, officialShow.endDate);
    return !(sameOwner && overlap);
  });
  return before - state.shows.length;
}

export async function syncShowsToCloud() {
  state.shows = normalizeShowsList(state.shows);
  localStorage.setItem('as_shows_backup_2026', JSON.stringify(state.shows));
  const masterRef = doc(db, 'artifacts', APP_ID, 'public', 'data', 'app_single_doc', 'shows_master');
  await setDoc(masterRef, { shows: state.shows, updatedAt: Date.now() }, { merge: true });
}

export async function saveMyProfileToCloud(memberId, profileObj) {
  state.memberProfiles[memberId] = { ...profileObj, updatedAt: Date.now() };
  localStorage.setItem('as_member_profiles_2026', JSON.stringify(state.memberProfiles));
  const ref = doc(db, 'artifacts', APP_ID, 'public', 'data', 'crew_profiles', memberId);
  await setDoc(ref, state.memberProfiles[memberId], { merge: true });
}

export function canEditShow(show) {
  if (!show) return false;
  if (state.isAdminMode) return true;
  if (!state.currentUserId) return false;
  const creatorId = String(show.creatorId || '').trim();
  const ownerId = String(show.ownerId || '').trim();
  return creatorId === state.currentUserId || ownerId === state.currentUserId;
}

export function canSeeShowPartner(show) {
  if (!show) return false;
  if (!show.hidePartner && !show.isCustomCtp) return true;
  const creatorId = String(show.creatorId || show.userId || show.ownerId || '').trim();
  return creatorId !== '' && creatorId === state.currentUserId;
}

export function getVisiblePartnerText(show) {
  return (show && show.partner && canSeeShowPartner(show)) ? show.partner : '';
}

export function isYearMonthLocked(yearNum, monthNum) {
  if (state.isAdminMode) return false;
  const lm = state.lockedMonths || {};
  return Boolean(lm[`${yearNum}-${monthNum}`] ?? (Number(yearNum) === 2026 ? lm[monthNum] : false));
}

export function getActiveNonCancelledShows() {
  return (state.shows || []).filter(sh => sh && !sh.isCancelled);
}

export function getBusyMembersMap(startDate, endDate, excludeShowId = null, customDates = null, memberDatesMap = null) {
  const map = {};
  const fallbackList = Array.isArray(customDates) && customDates.length > 0
    ? customDates.filter(Boolean)
    : expandContiguousDates(startDate, endDate || startDate);
  if (!fallbackList.length) return map;

  getActiveNonCancelledShows().forEach(sh => {
    if (excludeShowId && sh.id === excludeShowId) return;
    const cleanLoc = String(sh.location || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim() || sh.location;
    const label = sh.isPersonalBusy
      ? (sh.isPrivateBusy ? 'Bận cá nhân' : (sh.busyReason ? `Bận: ${sh.busyReason}` : 'Bận cá nhân'))
      : (sh.isHold ? `Giữ: ${cleanLoc}` : cleanLoc);

    (sh.memberIds || []).forEach(mid => {
      const targetForMid = Array.isArray(memberDatesMap?.[mid]) && memberDatesMap[mid].length > 0
        ? memberDatesMap[mid]
        : fallbackList;
      const targetSet = new Set(targetForMid);
      const hasOverlap = getMemberShowDates(sh, mid).some(d => targetSet.has(d));
      if (hasOverlap) {
        if (!map[mid]) map[mid] = [];
        if (!map[mid].includes(label)) map[mid].push(label);
      }
    });
  });
  return map;
}

export function getFilteredShows() {
  return (state.shows || [])
    .filter(sh => {
      if (!sh || !sh.startDate || sh.isPersonalBusy) return false;
      const dates = getShowActiveDates(sh);
      if (state.filterAllMonthsInList) {
        const inYear = dates.some(d => Number(String(d).split('-')[0]) === Number(state.selectedYear));
        if (!inYear) return false;
      } else {
        const inMonth = dates.some(d => {
          const [y, m] = String(d).split('-').map(Number);
          return y === Number(state.selectedYear) && m === Number(state.selectedMonth);
        });
        if (!inMonth) return false;
      }
      if (state.filterMemberId !== 'all' && !(sh.memberIds || []).includes(state.filterMemberId)) return false;
      if (state.searchQuery.trim() !== '') {
        const q = state.searchQuery.toLowerCase();
        const text = `${sh.location || ''} ${getVisiblePartnerText(sh)} ${sh.note || ''} ${sh.stt || ''} ${getMember(sh.ownerId).name}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || '') || (Number(a.stt) || 0) - (Number(b.stt) || 0));
}
