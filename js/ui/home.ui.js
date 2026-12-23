export function renderHomeTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid) || { id: uid, name: 'Thành viên', bg: '#141416', text: '#ffffff' };
  const members = Array.isArray(state.members) ? state.members : [];
  const savedAvatars = readSavedAvatarsMap();
  const todayIso = getTodayISO();
  const isDark = isDarkModeActive();

  const targetYear = Number(state.selectedYear) || new Date().getFullYear();
  const targetMonth = Number(state.selectedMonth) || (new Date().getMonth() + 1);
  const selectedIso = state.homeSelectedDate || todayIso;

  const officialShows = (getActiveNonCancelledShows() || []).filter(sh => sh && !sh.isHold && !sh.isPersonalBusy);
  const activeHolds = (state.shows || []).filter(
    s => s && s.isHold && !s.isPersonalBusy && !s.isCancelled && (s.ownerId === uid || (s.memberIds || []).includes(uid))
  );

  // Tính mật độ show 7 ngày tới (kể từ hôm nay)
  const next7Days = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(`${todayIso}T00:00:00`);
    dt.setDate(dt.getDate() + i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const count = officialShows.filter(sh => getShowActiveDates(sh).includes(iso)).length;
    const dowLabel = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][dt.getDay()];
    return { iso, dayNum: dt.getDate(), dowLabel, count, isSelected: iso === selectedIso, isToday: i === 0 };
  });
  const max7Count = Math.max(1, ...next7Days.map(d => d.count));

  // Tính Top 3 MVP tháng hiện tại
  const mvpBoard = members.map(m => {
    const count = officialShows.filter(sh => {
      if (!sh.startDate) return false;
      const [y, mo] = String(sh.startDate).split('-').map(Number);
      return y === targetYear && mo === targetMonth && ((sh.memberIds || []).includes(m.id) || sh.ownerId === m.id);
    }).length;
    return { member: m, count };
  }).sort((a, b) => b.count - a.count).slice(0, 3);

  // Trạng thái nhân sự ngày đang chọn (Rảnh / Giữ lịch / Bận)
  const holdDayShows = (state.shows || []).filter(
    s => s && s.isHold && !s.isPersonalBusy && !s.isCancelled && getShowActiveDates(s).includes(selectedIso)
  );
  const busyCrewSet = new Set();
  const holdCrewSet = new Set();
  selectedStats.dayShows.forEach(sh => (sh.memberIds || []).forEach(id => busyCrewSet.add(id)));
  holdDayShows.forEach(sh => (sh.memberIds || []).forEach(id => {
    if (!busyCrewSet.has(id)) holdCrewSet.add(id);
  }));
  const freeCrewList = members.filter(m => !busyCrewSet.has(m.id) && !holdCrewSet.has(m.id));
  const holdCrewList = members.filter(m => holdCrewSet.has(m.id));
  const busyCrewList = members.filter(m => busyCrewSet.has(m.id));

  return `
    <main style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary); -webkit-overflow-scrolling: touch;" class="as-home-main flex-1 min-h-0 overflow-y-auto custom-scroll px-3 sm:px-5 lg:px-7 tabular-nums">
      <div class="w-full max-w-none mx-auto space-y-4">
