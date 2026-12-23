import { state } from '../state/store.js';
import { escapeHtml } from '../utils/helpers.js';
import { getBusyMembersMap } from '../services/show.service.js';

function formatIsoToDmy(isoStr) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '--/--/----';
  const yyyy = m[1];
  const mm = String(m[2]).padStart(2, '0');
  const dd = String(m[3]).padStart(2, '0');
  return `${dd}/${mm}/${yyyy}`;
}

function normalizeLocationKey(rawLabel) {
  const cleaned = String(rawLabel || '')
    .replace(/^⏳\s*GIỮ LỊCH:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Có lịch';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function readSavedAvatarsSafe() {
  try {
    return JSON.parse(localStorage.getItem('as_member_avatars_2026') || '{}') || {};
  } catch {
    return {};
  }
}

function getMemberInitials(m) {
  const parts = String(m?.name || m?.shortLabel || 'AS').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
  }
  return String(m?.shortLabel || m?.name || 'AS').slice(0, 2).toUpperCase();
}

export function renderCrewBoardTabHtml() {
  const busyMap = getBusyMembersMap(state.checkStart, state.checkEnd);
  const savedAvatars = readSavedAvatarsSafe();

  const sortedMembers = [...(state.members || [])].sort((a, b) => {
    const aBusy = !!busyMap[a.id];
    const bBusy = !!busyMap[b.id];
    if (aBusy !== bBusy) return aBusy ? 1 : -1;
    if (a.id === state.currentUserId) return -1;
    if (b.id === state.currentUserId) return 1;
    return (Number(a.order) || 99) - (Number(b.order) || 99);
  });

  const freeList = sortedMembers.filter(m => !busyMap[m.id]);
  const busyList = sortedMembers.filter(m => !!busyMap[m.id]);
  const totalCount = sortedMembers.length;
  const freePct = totalCount > 0 ? Math.round((freeList.length / totalCount) * 100) : 0;

  const locationGroupMap = new Map();
  busyList.forEach(m => {
    const rawLabels = Array.isArray(busyMap[m.id]) ? busyMap[m.id] : [];
    const labels = rawLabels.length ? rawLabels : ['Có lịch'];
    labels.forEach(lbl => {
      const locName = normalizeLocationKey(lbl);
      const groupKey = locName.toLowerCase();
      if (!locationGroupMap.has(groupKey)) {
        locationGroupMap.set(groupKey, { location: locName, members: [] });
      }
      const entry = locationGroupMap.get(groupKey);
      if (!entry.members.some(x => x.id === m.id)) {
        entry.members.push(m);
      }
    });
  });

  const busyByLocation = Array.from(locationGroupMap.values()).sort(
    (a, b) => b.members.length - a.members.length || a.location.localeCompare(b.location, 'vi')
  );

  const startDmy = formatIsoToDmy(state.checkStart);
  const endDmy = formatIsoToDmy(state.checkEnd);
  const calIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: var(--accent);" class="shrink-0 pointer-events-none"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>`;

  const renderAvatarBox = (m) => {
    const prof = state.memberProfiles?.[m.id] || {};
    const avatarSrc = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
    if (avatarSrc) {
      return `<img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(m.name)}" class="as-cb-ava w-9 h-9 rounded-[11px] object-cover shrink-0 block" />`;
    }
    return `
      <span style="background-color:${escapeHtml(m.bg || '#334155')};color:${escapeHtml(m.text || '#ffffff')}" class="as-cb-ava w-9 h-9 rounded-[11px] text-[11px] font-extrabold flex items-center justify-center shrink-0">
        ${escapeHtml(getMemberInitials(m))}
      </span>
    `;
  };

  return `
    <div
      style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary); -webkit-font-smoothing: antialiased;"
      class="flex-1 flex flex-col min-h-0 min-w-0 text-xs tabular-nums"
    >
      <!-- Thanh công cụ ngữ cảnh (Bo mềm đồng bộ giao diện mới) -->
      <div style="background-color: var(--bg-surface); border-color: var(--border-subtle);" class="as-work-subbar border-b px-2.5 sm:px-3.5 py-2 shrink-0 flex items-center justify-between gap-2 min-h-[46px]">
        <button
          type="button"
          onclick="appActions.setTab('matrix')"
          style="background-color: var(--bg-subtle); color: var(--text-primary);"
          class="h-8 px-3 rounded-[10px] border-0 text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition active:scale-[0.98]"
        >
          <span>←</span>
          <span class="sm:hidden">Quay lại</span>
          <span class="hidden sm:inline">Quay lại Bảng CT</span>
        </button>

        <div class="flex items-center justify-end min-w-0 flex-1">
          <div style="background-color: var(--bg-subtle);" class="inline-flex items-center h-8 rounded-[10px] overflow-hidden max-w-full px-1">
            <label
              title="Chọn ngày bắt đầu"
              class="relative h-full px-2 sm:px-2.5 inline-flex items-center gap-1.5 cursor-pointer transition select-none"
            >
              <span class="hidden sm:inline text-[10px] font-semibold" style="color: var(--text-muted);">Từ</span>
              <span class="text-[11.5px] sm:text-[12px] font-extrabold tracking-tight tabular-nums whitespace-nowrap" style="color: var(--text-primary);">${escapeHtml(startDmy)}</span>
              ${calIconSvg}
              <input
                type="date"
                aria-label="Từ ngày"
                value="${escapeHtml(state.checkStart)}"
                onchange="appActions.setCheckDate('checkStart', this.value)"
                class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>

            <span class="px-0.5 font-bold text-[11px] select-none shrink-0" style="color: var(--text-muted);">→</span>

            <label
              title="Chọn ngày kết thúc"
              class="relative h-full px-2 sm:px-2.5 inline-flex items-center gap-1.5 cursor-pointer transition select-none"
            >
              <span class="hidden sm:inline text-[10px] font-semibold" style="color: var(--text-muted);">Đến</span>
              <span class="text-[11.5px] sm:text-[12px] font-extrabold tracking-tight tabular-nums whitespace-nowrap" style="color: var(--text-primary);">${escapeHtml(endDmy)}</span>
              ${calIconSvg}
              <input
                type="date"
                aria-label="Đến ngày"
                min="${escapeHtml(state.checkStart)}"
                value="${escapeHtml(state.checkEnd)}"
                onchange="appActions.setCheckDate('checkEnd', this.value)"
                class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>
          </div>
        </div>
      </div>

      <!-- Layout 2 cột đồng bộ trên Desktop / 1 cột Mobile -->
      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]">
        <!-- Sidebar Desktop -->
        <aside style="background-color: var(--bg-subtle);" class="hidden lg:flex flex-col gap-3 p-3.5 overflow-y-auto custom-scroll">
          <div class="as-humind-card p-3.5 rounded-[16px] space-y-2.5 text-[11px]">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[10px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">Tổng quan quân số</span>
              <span class="font-extrabold" style="color: var(--text-primary);">${totalCount} thành viên</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <div style="background-color: var(--ok-soft);" class="px-2.5 py-2 rounded-[10px] flex items-center justify-between">
                <span class="font-semibold" style="color: var(--ok);">Sẵn sàng</span>
                <span class="font-extrabold" style="color: var(--ok);">${freeList.length}</span>
              </div>
              <div style="background-color: var(--warning-soft);" class="px-2.5 py-2 rounded-[10px] flex items-center justify-between">
                <span class="font-semibold" style="color: var(--warning);">Có lịch</span>
                <span class="font-extrabold" style="color: var(--warning);">${busyList.length}</span>
              </div>
            </div>
            <div style="background-color: var(--bg-subtle);" class="w-full h-1.5 rounded-full overflow-hidden flex">
              <div style="width:${freePct}%; background-color: var(--ok);" class="h-full transition-all"></div>
              <div style="width:${100 - freePct}%; background-color: var(--warning);" class="h-full transition-all"></div>
            </div>
          </div>

          <div class="as-humind-card p-3.5 rounded-[16px] space-y-2.5">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[10px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">Chạm nhanh nổ show</span>
              <span class="font-extrabold text-[10px]" style="color: var(--ok);">${freeList.length} rảnh</span>
            </div>
            ${freeList.length === 0 ? `
              <div class="text-[11px] py-2 text-center" style="color: var(--text-muted);">Toàn bộ ekip đều kín lịch</div>
            ` : `
              <div class="flex flex-wrap gap-1.5">
                ${freeList.map(m => `
                  <button
                    type="button"
                    onclick="appActions.openAddModal('${escapeHtml(state.checkStart)}', '${escapeHtml(m.id)}')"
                    style="background-color: var(--bg-subtle); color: var(--text-primary);"
                    class="h-7 px-2.5 rounded-full border-0 text-[10.5px] font-bold cursor-pointer transition hover:opacity-85"
                  >+ ${escapeHtml(m.name)}</button>
                `).join('')}
              </div>
            `}
          </div>

          <div class="as-humind-card p-3.5 rounded-[16px] space-y-2.5">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[10px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">Lịch bận theo địa điểm</span>
              <span class="font-extrabold text-[10px]" style="color: var(--warning);">${busyByLocation.length} địa điểm</span>
            </div>
            ${busyByLocation.length === 0 ? `
              <div style="background-color: var(--ok-soft); color: var(--ok);" class="text-[11px] font-bold py-2.5 px-3 rounded-[11px]">
                ✓ Không có thành viên nào trùng lịch
              </div>
            ` : `
              <div class="space-y-1.5">
                ${busyByLocation.map(grp => `
                  <div style="background-color: var(--bg-subtle);" class="px-3 py-2 rounded-[12px] space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-extrabold text-[11.5px] truncate" style="color: var(--text-primary);">${escapeHtml(grp.location)}</span>
                      <span style="background-color: var(--warning-soft); color: var(--warning);" class="px-2 py-0.5 rounded-full font-bold text-[9.5px] shrink-0">${grp.members.length} người</span>
                    </div>
                    <div class="flex flex-wrap gap-1">
                      ${grp.members.map(mem => `
                        <span style="background-color: var(--bg-surface); color: var(--text-secondary);" class="px-2 py-0.5 rounded-[6px] text-[10px] font-bold">${escapeHtml(mem.name)}</span>
                      `).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </aside>

        <!-- Main Content -->
        <div
          id="crew-board-scroll-list"
          onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)"
          style="background-color: var(--bg-canvas); -webkit-overflow-scrolling: touch; padding-bottom: calc(88px + env(safe-area-inset-bottom, 0px));"
          class="flex-1 min-h-0 overflow-y-auto custom-scroll px-2.5 sm:px-4 pt-2.5"
        >
          <div class="as-cb-content-inner max-w-6xl mx-auto space-y-3">
            <!-- 4 Stat Cards đồng bộ phong cách Home / CTP / Công nợ -->
            <div class="as-cb-stats-col grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div style="background-color: var(--hero-bg); box-shadow: var(--shadow-card);" class="as-cb-stat-card px-3.5 py-2.5 rounded-[16px] text-white flex flex-col justify-between gap-1">
                <span class="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 truncate">Tổng nhân sự</span>
                <div class="flex items-baseline gap-1.5">
                  <span class="as-cb-stat-val text-[18px] sm:text-[19px] font-extrabold leading-none text-white">${totalCount}</span>
                  <span class="text-[10.5px] font-medium text-zinc-400">người</span>
                </div>
              </div>

              <div class="as-humind-card as-cb-stat-card px-3.5 py-2.5 rounded-[16px] flex flex-col justify-between gap-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-[9.5px] font-bold uppercase tracking-wider truncate" style="color: var(--text-secondary);">Sẵn sàng</span>
                  <span class="w-2 h-2 rounded-full shrink-0" style="background-color: var(--ok);"></span>
                </div>
                <div class="flex items-baseline gap-1.5">
                  <span class="as-cb-stat-val text-[18px] sm:text-[19px] font-extrabold leading-none" style="color: var(--ok);">${freeList.length}</span>
                  <span class="text-[10.5px] font-medium" style="color: var(--text-muted);">rảnh</span>
                </div>
              </div>

              <div class="as-humind-card as-cb-stat-card px-3.5 py-2.5 rounded-[16px] flex flex-col justify-between gap-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-[9.5px] font-bold uppercase tracking-wider truncate" style="color: var(--text-secondary);">Đang có lịch</span>
                  <span class="w-2 h-2 rounded-full shrink-0" style="background-color: var(--warning);"></span>
                </div>
                <div class="flex items-baseline gap-1.5">
                  <span class="as-cb-stat-val text-[18px] sm:text-[19px] font-extrabold leading-none" style="color: var(--warning);">${busyList.length}</span>
                  <span class="text-[10.5px] font-medium" style="color: var(--text-muted);">bận</span>
                </div>
              </div>

              <div class="as-humind-card as-cb-stat-card px-3.5 py-2.5 rounded-[16px] flex flex-col justify-between gap-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-[9.5px] font-bold uppercase tracking-wider truncate" style="color: var(--text-secondary);">Tỷ lệ rảnh</span>
                  <span class="text-[10px] font-extrabold" style="color: var(--ok);">${freeList.length}/${totalCount}</span>
                </div>
                <div class="space-y-1.5">
                  <span class="as-cb-stat-val text-[18px] sm:text-[19px] font-extrabold leading-none block" style="color: var(--text-primary);">${freePct}%</span>
                  <div style="background-color: var(--bg-subtle);" class="w-full h-1.5 rounded-full overflow-hidden">
                    <div style="width:${freePct}%; background: var(--accent-grad);" class="h-full rounded-full transition-all"></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="as-cb-split-board min-w-0 space-y-3">
              <!-- Section 1: Ekip sẵn sàng -->
              <section class="as-humind-card as-cb-sec-free rounded-[20px] p-3.5 sm:p-4 space-y-3">
                <div class="as-cb-sec-head flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="w-2 h-2 rounded-full inline-block shrink-0" style="background-color: var(--ok);"></span>
                    <h3 class="font-extrabold text-[13px] tracking-tight truncate" style="color: var(--text-primary);">Ekip sẵn sàng (${freeList.length}/${totalCount})</h3>
                  </div>
                  <span class="as-cb-sec-hint text-[10.5px] font-semibold shrink-0" style="color: var(--text-muted);">Chạm thẻ để nổ show</span>
                </div>

                ${freeList.length === 0 ? `
                  <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="py-6 text-center text-[11.5px] rounded-[14px]">
                    Không có nhân sự rảnh trong khoảng ngày này.
                  </div>
                ` : `
                  <div class="as-cb-member-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                    ${freeList.map(m => `
                      <button
                        type="button"
                        onclick="appActions.openAddModal('${escapeHtml(state.checkStart)}', '${escapeHtml(m.id)}')"
                        style="background-color: var(--bg-subtle);"
                        class="as-cb-member-card as-cb-card-free p-2.5 rounded-[14px] border-0 flex items-center justify-between gap-2.5 text-left cursor-pointer transition active:scale-[0.98]"
                      >
                        <div class="flex items-center gap-2.5 min-w-0">
                          ${renderAvatarBox(m)}
                          <div class="min-w-0">
                            <div class="as-cb-mem-name font-extrabold text-[13px] leading-snug truncate" style="color: var(--text-primary);">${escapeHtml(m.name)}</div>
                            <div class="as-cb-free-sub text-[10.5px] font-bold leading-tight mt-0.5" style="color: var(--ok);">Sẵn sàng</div>
                          </div>
                        </div>
                        <span style="background-color: var(--bg-surface); color: var(--accent);" class="as-cb-badge h-7 px-2.5 rounded-full text-[10.5px] font-extrabold inline-flex items-center shrink-0">+ Show</span>
                      </button>
                    `).join('')}
                  </div>
                `}
              </section>

              <!-- Section 2: Ekip đang có lịch -->
              <section class="as-humind-card as-cb-sec-busy rounded-[20px] p-3.5 sm:p-4 space-y-3">
                <div class="as-cb-sec-head flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="w-2 h-2 rounded-full inline-block shrink-0" style="background-color: var(--warning);"></span>
                    <h3 class="font-extrabold text-[13px] tracking-tight truncate" style="color: var(--text-primary);">Ekip đang có lịch (${busyList.length}/${totalCount})</h3>
                  </div>
                  <span class="as-cb-sec-hint text-[10.5px] font-semibold shrink-0" style="color: var(--text-muted);">Lịch trùng ngày</span>
                </div>

                ${busyList.length === 0 ? `
                  <div style="background-color: var(--ok-soft); color: var(--ok);" class="py-5 text-center text-[11.5px] font-bold rounded-[14px]">
                    ✓ Tất cả nhân sự đều đang rảnh.
                  </div>
                ` : `
                  <div class="as-cb-member-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                    ${busyList.map(m => {
                      const showLabels = busyMap[m.id] || [];
                      const firstShow = normalizeLocationKey(showLabels[0] || 'Có lịch');
                      const extraCount = showLabels.length > 1 ? ` (+${showLabels.length - 1})` : '';
                      return `
                        <div style="background-color: var(--bg-subtle);" class="as-cb-member-card as-cb-card-busy p-2.5 rounded-[14px] flex items-center justify-between gap-2.5">
                          <div class="flex items-center gap-2.5 min-w-0">
                            ${renderAvatarBox(m)}
                            <div class="min-w-0">
                              <div class="as-cb-mem-name font-extrabold text-[13px] leading-snug truncate" style="color: var(--text-primary);">${escapeHtml(m.name)}</div>
                              <div class="as-cb-busy-loc text-[11px] font-medium leading-tight mt-0.5 truncate" style="color: var(--text-secondary);" title="${escapeHtml(showLabels.join(', '))}">
                                ${escapeHtml(firstShow + extraCount)}
                              </div>
                            </div>
                          </div>
                          <span style="background-color: var(--warning-soft); color: var(--warning);" class="as-cb-badge h-7 px-2.5 rounded-full text-[10px] font-extrabold inline-flex items-center shrink-0">Có lịch</span>
                        </div>
                      `;
                    }).join('')}
                  </div>
                `}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
