import { state } from '../state/store.js';
import { POST_STATUS_OPTIONS } from '../config/constants.js';
import { escapeHtml, formatDayMonth, getMember, formatMemberRolesClean, formatShowDatesSmart, getShowActiveDates, getMemberShowDates } from '../utils/helpers.js';
import { canEditShow, getFilteredShows, getVisiblePartnerText } from '../services/show.service.js';

const SVG = {
  search: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  list: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="18" x="5" y="3" rx="2"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/></svg>`,
  empty: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/></svg>`,
  bolt: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  calPlus: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M12 14v6"/><path d="M9 17h6"/></svg>`,
  users: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  share: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/></svg>`,
  trash: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`
};

function isLandscapePhoneNow() {
  return typeof window !== 'undefined' && window.innerWidth > window.innerHeight && window.innerHeight <= 560 && window.innerWidth <= 960;
}

function getStatusTextMeta(sh) {
  if (sh.isCancelled) {
    return {
      label: 'Đã hủy',
      textColor: 'var(--danger)',
      textCls: 'font-semibold',
      stickyBg: 'var(--danger-soft)',
      rowStyle: 'background-color: var(--danger-soft);'
    };
  }
  if (sh.isHold) {
    return {
      label: 'Giữ lịch',
      textColor: 'var(--warning)',
      textCls: 'font-bold',
      stickyBg: 'var(--warning-soft)',
      rowStyle: 'background-color: var(--warning-soft);'
    };
  }
  return {
    label: 'Đã chốt',
    textColor: 'var(--accent)',
    textCls: 'font-semibold',
    stickyBg: 'var(--bg-surface)',
    rowStyle: 'background-color: var(--bg-surface);'
  };
}

function renderFilterMemberPillHtml(member) {
  const isActive = state.filterMemberId === member.id;
  const bg = member.bg || '#334155';
  const color = member.text || '#ffffff';
  const styleStr = isActive
    ? `background:${bg};color:${color};box-shadow:0 0 0 1.5px var(--text-primary);`
    : `background:${bg};color:${color};opacity:0.9;`;

  return `
    <button
      type="button"
      onclick="appActions.setFilterMember('${escapeHtml(member.id)}')"
      style="${styleStr}"
      class="h-[22px] px-2 rounded-[5px] text-[10px] font-bold tracking-wide uppercase whitespace-nowrap inline-flex items-center justify-center shrink-0 cursor-pointer transition hover:opacity-100"
    >${escapeHtml(member.name)}</button>
  `;
}

function renderCrewBadgeInRowHtml(memberId) {
  const m = getMember(memberId);
  return `
    <span
      style="background:${m.bg || '#334155'};color:${m.text || '#ffffff'}"
      class="as-crew-row-pill inline-flex items-center h-[19px] px-2 rounded-[5px] text-[10px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0"
    >${escapeHtml(m.name)}</span>
  `;
}

function renderTableHtml(filtered) {
  if (!filtered || filtered.length === 0) {
    return `
      <div id="as-shows-table-region" style="background-color: var(--bg-canvas);" class="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2.5">
        <div style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-muted);" class="w-10 h-10 rounded-[5px] border flex items-center justify-center">${SVG.empty}</div>
        <div style="color: var(--text-secondary);" class="text-[11px] font-bold uppercase">Chưa có dữ liệu</div>
        <button type="button" onclick="appActions.openAddModal('${state.selectedYear}-${String(state.selectedMonth).padStart(2, '0')}-01')" style="background-color: var(--accent);" class="px-3 py-1.5 rounded-[5px] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer">
          ${SVG.bolt}<span>Nổ Show Mới</span>
        </button>
      </div>
    `;
  }

  return `
    <div
      id="as-shows-table-region"
      onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)"
      style="overflow-x: auto; overflow-y: auto; -webkit-overflow-scrolling: touch; touch-action: pan-x pan-y; background-color: var(--bg-surface);"
      class="flex-1 min-h-0 min-w-0 relative p-0"
    >
      <style>
        .as-shows-sticky-stt {
          position: sticky;
          left: 0;
          width: 36px;
          min-width: 36px;
          max-width: 36px;
        }
        .as-shows-sticky-loc {
          position: sticky;
          left: 36px;
          width: 132px;
          min-width: 132px;
          max-width: 132px;
          box-shadow: 2px 0 6px -2px rgba(0, 0, 0, 0.14);
        }
        .as-ledger-table {
          min-width: 860px;
          border-collapse: separate;
          border-spacing: 0;
        }
        .as-col-partner { width: 140px; }
        .as-col-date { width: 108px; }
        .as-col-crew { min-width: 220px; }
        .as-col-owner { width: 88px; }
        .as-col-creator { width: 88px; }
        .as-col-status { width: 84px; }

        @media (orientation: landscape) and (max-height: 560px) {
          #as-shows-table-region {
            overflow-x: hidden !important;
            padding: 0 !important;
          }
          .as-shows-table-shell {
            display: block !important;
            width: 100% !important;
            min-width: 0 !important;
          }
          .as-ledger-table {
            min-width: 0 !important;
            width: 100% !important;
            table-layout: fixed !important;
            font-size: 10px !important;
          }
          .as-ledger-table th,
          .as-ledger-table td {
            padding: 4px 5px !important;
          }
          .as-shows-sticky-stt {
            position: static !important;
            width: 28px !important;
            min-width: 28px !important;
            max-width: 28px !important;
          }
          .as-shows-sticky-loc {
            position: static !important;
            width: 112px !important;
            min-width: 0 !important;
            max-width: none !important;
            box-shadow: none !important;
          }
          .as-col-partner { width: 106px !important; }
          .as-col-date { width: 84px !important; }
          .as-col-crew { min-width: 0 !important; width: auto !important; }
          .as-col-owner { width: 68px !important; }
          .as-col-creator { width: 68px !important; }
          .as-col-status { width: 64px !important; }
          .as-crew-row-pill {
            height: 17px !important;
            padding: 0 5px !important;
            font-size: 8.5px !important;
          }
          .as-shows-filter-bar {
            display: block !important;
            padding: 4px 8px !important;
          }
          .as-datebar-show-actions {
            display: none !important;
          }
        }
      </style>

      <div class="as-shows-table-shell inline-block min-w-full align-top" style="background-color: var(--bg-surface);">
        <table class="as-ledger-table w-full text-[11px] tabular-nums">
          <thead class="sticky top-0 z-20">
            <tr style="background-color: var(--bg-subtle); color: var(--text-primary);" class="font-bold text-[11px]">
              <th style="position: sticky; top: 0; left: 0; z-index: 30; background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-shows-sticky-stt py-2 px-1 border-r border-b text-center whitespace-nowrap">STT</th>
              <th style="position: sticky; top: 0; left: 36px; z-index: 29; background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-shows-sticky-loc py-2 px-2.5 border-r border-b text-left whitespace-nowrap">Địa điểm</th>
              <th style="position: sticky; top: 0; z-index: 20; background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-col-partner py-2 px-2.5 border-r border-b text-left whitespace-nowrap">Tên show - Đối tác</th>
              <th style="position: sticky; top: 0; z-index: 20; background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-col-date py-2 px-2 border-r border-b text-center whitespace-nowrap">Ngày</th>
              <th style="position: sticky; top: 0; z-index: 20; background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-col-crew py-2 px-2 border-r border-b text-left whitespace-nowrap">Nhân sự</th>
              <th style="position: sticky; top: 0; z-index: 20; background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-col-owner py-2 px-2 border-r border-b text-center whitespace-nowrap">Chủ show</th>
              <th style="position: sticky; top: 0; z-index: 20; background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-col-creator py-2 px-2 border-r border-b text-center whitespace-nowrap">Người tạo</th>
              <th style="position: sticky; top: 0; z-index: 20; background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-col-status py-2 px-2 border-b text-center whitespace-nowrap">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((sh, idx) => {
              const owner = getMember(sh.ownerId);
              const creator = getMember(sh.creatorId || sh.ownerId);
              const partner = getVisiblePartnerText(sh);
              const st = getStatusTextMeta(sh);
              const cleanLoc = String(sh.location || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim() || sh.location || '-';
              const dateStr = formatShowDatesSmart(sh);
              const postText = sh.postStatus === 'done'
                ? `<span class="ml-1 text-[10px] font-semibold" style="color: var(--accent);">(Xong)</span>`
                : sh.postStatus === 'editing'
                ? `<span class="ml-1 text-[10px] font-semibold" style="color: var(--warning);">(Đang dựng)</span>`
                : '';

              return `
                <tr onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')" style="${st.rowStyle}" class="cursor-pointer transition-opacity hover:opacity-90">
                  <td style="position: sticky; left: 0; z-index: 15; background-color:${st.stickyBg}; border-color: var(--border-subtle); color: var(--text-muted);${sh.isHold ? 'box-shadow: inset 3px 0 0 var(--warning);' : ''}" class="as-shows-sticky-stt py-1.5 px-1 border-r border-b text-center text-[11px] font-semibold">${idx + 1}</td>
                  <td style="position: sticky; left: 36px; z-index: 14; background-color:${st.stickyBg}; border-color: var(--border-default); color: var(--text-primary);" class="as-shows-sticky-loc py-1.5 px-2.5 border-r border-b font-bold">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="w-2 h-2 rounded-full shrink-0 border border-black/15" style="background-color:${sh.color || '#dbeafe'}"></span>
                      <span class="truncate ${sh.isCancelled ? 'line-through' : ''}" style="${sh.isCancelled ? 'color: var(--danger);' : ''}">${escapeHtml(cleanLoc)}</span>
                      ${postText}
                    </div>
                  </td>
                  <td style="border-color: var(--border-subtle); color: var(--text-secondary);" class="as-col-partner py-1.5 px-2.5 border-r border-b truncate">
                    ${partner ? escapeHtml(partner) : '<span style="color: var(--text-muted);">-</span>'}
                  </td>
                  <td style="border-color: var(--border-subtle); color: var(--text-primary);" class="as-col-date py-1.5 px-2 border-r border-b text-center font-semibold whitespace-nowrap">
                    ${escapeHtml(dateStr)}
                  </td>
                  <td style="border-color: var(--border-subtle);" class="as-col-crew py-1.5 px-2 border-r border-b">
                    <div class="flex flex-wrap gap-1">
                      ${(sh.memberIds || []).map(mid => renderCrewBadgeInRowHtml(mid)).join('')}
                      ${(sh.externalCrew || []).map((p, eIdx) => {
                        const extLabel = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
                        return `<span style="background-color: var(--bg-subtle); color: var(--text-primary); border-color: var(--border-default);" class="as-crew-row-pill inline-flex items-center h-[19px] px-2 rounded-[5px] border text-[10px] font-semibold whitespace-nowrap shrink-0">CTV: ${escapeHtml(extLabel)}</span>`;
                      }).join('')}
                    </div>
                  </td>
                  <td style="border-color: var(--border-subtle); color: var(--text-primary);" class="as-col-owner py-1.5 px-2 border-r border-b text-center truncate">
                    <span class="font-semibold">${escapeHtml(owner.name)}</span>
                  </td>
                  <td style="border-color: var(--border-subtle); color: var(--text-secondary);" class="as-col-creator py-1.5 px-2 border-r border-b text-center truncate">
                    <span>${escapeHtml(creator.name)}</span>
                  </td>
                  <td style="border-color: var(--border-subtle);" class="as-col-status py-1.5 px-2 border-b text-center whitespace-nowrap">
                    <span class="${st.textCls}" style="color: ${st.textColor};">${st.label}</span>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function preserveSearchFocusAndCaret(inputEl, valueStr) {
  if (!inputEl) return;
  const start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : valueStr.length;
  const end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : valueStr.length;
  if (inputEl.value !== valueStr) {
    inputEl.value = valueStr;
  }
  if (document.activeElement !== inputEl) {
    inputEl.focus({ preventScroll: true });
  }
  try {
    inputEl.setSelectionRange(start, end);
  } catch {}
}

export function syncShowsSearchSmooth(nextQuery, sourceEl = null) {
  const val = String(nextQuery ?? '');
  state.searchQuery = val;
  const filtered = getFilteredShows();
  const tableRegion = document.getElementById('as-shows-table-region');
  if (tableRegion) {
    tableRegion.outerHTML = renderTableHtml(filtered);
  }
  const countEl = document.getElementById('as-shows-month-count');
  if (countEl && !state.filterAllMonthsInList) {
    countEl.textContent = `T${state.selectedMonth} (${filtered.length})`;
  }
  const targetInput = sourceEl || document.querySelector('input[data-as-search-input="1"]');
  preserveSearchFocusAndCaret(targetInput, val);
}

export function renderShowsTabHtml() {
  const filtered = getFilteredShows();
  const isLandscape = isLandscapePhoneNow();
  const searchId = isLandscape ? 'search-input-box-portrait' : 'search-input-box';
  const sortedFilterMembers = [...state.members].sort((a, b) =>
    a.id === state.currentUserId ? -1 : b.id === state.currentUserId ? 1 : 0
  );

  return `
    <div style="font-family: var(--app-font); background-color: var(--bg-canvas); color: var(--text-primary);" class="flex-1 flex flex-col min-h-0 min-w-0">
      ${state.zenFullscreen ? '' : `
        <div style="background-color: var(--bg-surface); border-color: var(--border-default);" class="as-shows-filter-bar px-2.5 py-1.5 border-b shrink-0 space-y-1.5">
          <div class="as-shows-search-row flex items-center gap-1.5">
            <div class="relative flex-1 min-w-0">
              <span style="color: var(--text-muted);" class="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">${SVG.search}</span>
              <input
                id="${searchId}"
                data-as-search-input="1"
                type="text"
                value="${escapeHtml(state.searchQuery || '')}"
                oninput="window.asSyncSearchSmooth(this.value, this)"
                placeholder="Tìm Hồ Tràm, Đà Nẵng, Phú Quốc, Golf..."
                style="background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-primary);"
                class="w-full h-7 pl-7 pr-2.5 border rounded-[5px] text-[11px] focus:outline-none"
              />
            </div>
            <button type="button" onclick="appActions.openZaloTomorrowModal()" style="background-color: var(--accent);" class="h-7 px-2.5 rounded-[5px] text-[11px] font-semibold text-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer">
              ${SVG.list}
              <span>Điểm danh Mai</span>
            </button>
            <button type="button" onclick="appActions.toggleAllMonths()" style="${state.filterAllMonthsInList ? 'background-color: var(--text-primary); color: var(--bg-surface); border-color: var(--text-primary);' : 'background-color: var(--bg-subtle); color: var(--text-primary); border-color: var(--border-default);'}" class="h-7 px-2.5 rounded-[5px] text-[11px] font-semibold border shrink-0 whitespace-nowrap transition cursor-pointer">
              <span id="as-shows-month-count">${state.filterAllMonthsInList ? `Tất cả (${state.shows.length})` : `T${state.selectedMonth} (${filtered.length})`}</span>
            </button>
          </div>

          <div style="display: flex !important; -webkit-overflow-scrolling: touch; touch-action: pan-x;" class="as-member-filter-strip flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 min-w-0">
            <button
              type="button"
              onclick="appActions.setFilterMember('all')"
              style="${state.filterMemberId === 'all' ? 'background-color: var(--text-primary); color: var(--bg-surface);' : 'background-color: var(--bg-subtle); color: var(--text-primary);'}"
              class="h-[22px] px-2.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition"
            >Tất cả (${state.members.length})</button>
            ${sortedFilterMembers.map(m => renderFilterMemberPillHtml(m)).join('')}
          </div>
        </div>
      `}

      ${renderTableHtml(filtered)}
    </div>
  `;
}

if (typeof window !== 'undefined') {
  window.asSyncSearchSmooth = syncShowsSearchSmooth;
}

export function renderDetailModalHtml() {
  if (!state.detailShowId) return '';
  const sh = state.shows.find(s => s.id === state.detailShowId);
  if (!sh) return '';
  const editable = canEditShow(sh);
  const owner = getMember(sh.ownerId);
  const creator = getMember(sh.creatorId || sh.ownerId);
  const curPost = sh.postStatus || 'pending';
  const st = getStatusTextMeta(sh);
  const dateRange = formatShowDatesSmart(sh);
  const fullDates = getShowActiveDates(sh);
  const partnerText = getVisiblePartnerText(sh);

  const postIconSvg = (id) => {
    if (id === 'editing') return `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" x2="8.12" y1="4" y2="15.88"/><line x1="14.47" x2="20" y1="14.48" y2="20"/><line x1="8.12" x2="12" y1="8.12" y2="12"/></svg>`;
    if (id === 'done') return `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg>`;
  };
  const cleanPostLabel = (lbl) => String(lbl || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();

  return `
    <div onclick="appActions.closeShowDetail()" style="font-family: var(--app-font);" class="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3 sm:p-4 tabular-nums">
      <div onclick="event.stopPropagation()" style="background-color: var(--bg-elevated); border-color: var(--border-default); color: var(--text-primary);" class="w-full max-w-md rounded-[10px] border shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden text-[11.5px]">
        <div style="background-color: var(--bg-subtle); border-color: var(--border-default);" class="flex items-start justify-between gap-2.5 px-4 py-2.5 border-b shrink-0">
          <div class="flex items-start gap-2.5 min-w-0">
            <span class="w-[3.5px] h-9 rounded-[2px] shrink-0 mt-0.5" style="background-color: ${sh.isCancelled ? 'var(--danger)' : sh.isHold ? 'var(--warning)' : 'var(--accent)'};"></span>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span style="background-color: var(--text-primary); color: var(--bg-surface);" class="px-1.5 py-[2px] rounded-[4px] text-[9.5px] font-bold shrink-0">STT ${sh.stt || '-'}</span>
                <h3 class="text-[13.5px] font-extrabold leading-tight truncate">${escapeHtml(sh.location)}</h3>
                <span style="background-color: var(--bg-surface); border-color: var(--border-default); color: ${st.textColor};" class="px-1.5 py-[1px] rounded-[4px] border text-[9.5px] shrink-0 ${st.textCls}">${st.label}</span>
              </div>
              <div class="flex items-center gap-1.5 mt-1 flex-wrap text-[10.5px]" style="color: var(--text-secondary);">
                <span>Chủ show: <b style="color: var(--text-primary);">${escapeHtml(owner.name)}</b></span>
                ${partnerText ? `<span>•</span><span class="truncate">Đối tác: <b style="color: var(--text-primary);">${escapeHtml(partnerText)}</b></span>` : ''}
              </div>
            </div>
          </div>
          <button type="button" onclick="appActions.closeShowDetail()" aria-label="Đóng" style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-primary);" class="w-7 h-7 rounded-[5px] border inline-flex items-center justify-center shrink-0 cursor-pointer">${SVG.close}</button>
        </div>

        <div style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-3.5 sm:p-4 space-y-2.5">
          ${sh.isCancelled ? `
            <div style="background-color: var(--danger-soft); border-color: var(--danger-border); color: var(--danger);" class="p-2 rounded-[5px] border text-[11px]">
              <div class="font-bold uppercase text-[10px]">Show này đã báo hủy</div>
              <div class="mt-0.5">Lý do: ${escapeHtml(sh.cancelReason || 'Đã hủy lịch')}</div>
            </div>
          ` : ''}

          <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle); color: var(--text-secondary);" class="flex items-center justify-between text-[11px] border px-2.5 py-1.5 rounded-[5px]">
            <span>Ngày chạy</span>
            <span style="color: var(--text-primary);" class="font-bold">${escapeHtml(dateRange)}</span>
          </div>

          <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="p-2.5 rounded-[5px] border space-y-1.5">
            <div style="color: var(--text-muted);" class="text-[10px] font-bold uppercase tracking-wider">Nhân sự &amp; Nhiệm vụ</div>
            <div class="space-y-1 text-[11px]">
              ${(sh.memberIds || []).map(id => {
                const roleStr = formatMemberRolesClean(sh.roles?.[id]);
                const mDates = getMemberShowDates(sh, id);
                const mDateTag = mDates.length < fullDates.length
                  ? `<span style="background-color: var(--accent-soft); color: var(--accent);" class="px-1.5 py-0.5 rounded-[4px] text-[9.5px] font-bold">${escapeHtml(formatShowDatesSmart({ activeDates: mDates }))}</span>`
                  : '';
                return `<div class="flex flex-wrap items-center gap-1.5"><span>-</span>${renderCrewBadgeInRowHtml(id)}${mDateTag}${roleStr ? `<span>-</span><span style="color: var(--text-secondary);">${escapeHtml(roleStr)}</span>` : ''}</div>`;
              }).join('')}
              ${(sh.externalCrew || []).length > 0 ? `
                <div style="border-color: var(--border-default);" class="border-t pt-1.5 mt-1.5 space-y-1">
                  ${(sh.externalCrew || []).map((p, eIdx) => {
                    const extLabel = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
                    const rStr = Array.isArray(p?.roles) ? p.roles.filter(Boolean).join(', ') : String(p?.roles || '').trim();
                    return `<div class="flex items-center gap-1.5"><span>-</span><span style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-primary);" class="px-2 py-0.5 rounded-[5px] border text-[10px] font-semibold">CTV: ${escapeHtml(extLabel)}</span>${rStr ? `<span>-</span><span style="color: var(--text-secondary);">${escapeHtml(rStr)}</span>` : ''}</div>`;
                  }).join('')}
                </div>
              ` : ''}
            </div>
          </div>

          <div style="border-color: var(--border-subtle);" class="space-y-1.5 pt-2 border-t">
            <div style="color: var(--text-muted);" class="text-[10px] font-bold uppercase tracking-wider">Tiến độ Hậu kỳ</div>
            <div class="grid grid-cols-3 gap-1.5">
              ${POST_STATUS_OPTIONS.map(stOpt => `
                <button type="button" onclick="appActions.updatePostStatus('${sh.id}', '${stOpt.id}')" style="${curPost === stOpt.id ? 'background-color: var(--accent); color: #ffffff; border-color: var(--accent);' : 'background-color: var(--bg-subtle); color: var(--text-secondary); border-color: var(--border-default);'}" class="py-1.5 px-2 rounded-[5px] text-[10.5px] font-semibold border cursor-pointer transition inline-flex items-center justify-center gap-1">${postIconSvg(stOpt.id)}<span class="truncate">${escapeHtml(cleanPostLabel(stOpt.label))}</span></button>
              `).join('')}
            </div>
          </div>

          <div style="border-color: var(--border-subtle);" class="space-y-1.5 pt-2 border-t">
            <div style="color: var(--text-muted);" class="text-[10px] font-bold uppercase tracking-wider">Tiện ích show</div>
            <div class="grid grid-cols-3 gap-1.5">
              <button type="button" onclick="appActions.exportShowToAppleCalendar('${sh.id}')" style="background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-primary);" class="h-8 px-2 border rounded-[5px] font-semibold text-[10.5px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition">
                ${SVG.calPlus}<span>Lưu lịch</span>
              </button>
              <button type="button" onclick="appActions.openCrewManifestModal('${sh.id}')" style="background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-primary);" class="h-8 px-2 border rounded-[5px] font-semibold text-[10.5px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition">
                ${SVG.users}<span>DS CCCD</span>
              </button>
              <button type="button" onclick="handoverActions.openModal('${sh.id}', true)" style="background-color: var(--bg-subtle); border-color: var(--border-default); color: var(--text-primary);" class="h-8 px-2 border rounded-[5px] font-semibold text-[10.5px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition">
                ${SVG.share}<span>Bàn giao</span>
              </button>
            </div>
          </div>

          <div style="color: var(--text-muted);" class="flex items-center justify-between text-[10.5px] pt-1">
            <span>Chủ show: <b style="color: var(--text-primary);">${escapeHtml(owner.name)}</b></span>
            <span>Người tạo: <b style="color: var(--text-primary);">${escapeHtml(creator.name)}</b></span>
          </div>
        </div>

        <div style="padding-bottom: max(10px, env(safe-area-inset-bottom)); background-color: var(--bg-subtle); border-color: var(--border-default);" class="px-3.5 sm:px-4 pt-2.5 border-t shrink-0">
          ${editable ? `
            <div class="flex gap-1.5">
              <button type="button" onclick="appActions.openEditModal('${sh.id}')" style="background-color: var(--accent);" class="flex-1 text-white font-bold py-1.5 rounded-[5px] text-[11px] cursor-pointer transition">Chỉnh sửa</button>
              <button type="button" onclick="appActions.toggleCancelShow('${sh.id}')" style="${sh.isCancelled ? 'background-color: var(--accent); color: #ffffff; border-color: var(--accent);' : 'background-color: var(--warning-soft); color: var(--warning); border-color: var(--warning-border);'}" class="px-2.5 py-1.5 rounded-[5px] text-[11px] font-semibold border cursor-pointer transition">${sh.isCancelled ? 'Khôi phục' : 'Báo Hủy'}</button>
              <button type="button" onclick="appActions.deleteShow('${sh.id}')" title="Xóa show" style="background-color: var(--danger);" class="px-2.5 py-1.5 text-white rounded-[5px] text-[11px] inline-flex items-center justify-center cursor-pointer transition">${SVG.trash}</button>
            </div>
          ` : `<div style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-secondary);" class="border py-1.5 px-2 rounded-[5px] text-center text-[10.5px]">Chỉ Người tạo (${escapeHtml(creator.name)}) hoặc Admin mới được sửa</div>`}
        </div>
      </div>
    </div>
  `;
}
