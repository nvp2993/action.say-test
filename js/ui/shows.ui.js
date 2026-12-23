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
      stickyBg: 'var(--danger-solid-bg)',
      rowStyle: 'background-color: var(--danger-soft);'
    };
  }
  if (sh.isHold) {
    return {
      label: 'Giữ lịch',
      textColor: 'var(--warning)',
      textCls: 'font-bold',
      stickyBg: 'var(--warning-solid-bg)',
      rowStyle: 'background-color: var(--warning-soft);'
    };
  }
  return {
    label: 'Đã chốt',
    textColor: 'var(--ok)',
    textCls: 'font-semibold',
    stickyBg: 'var(--bg-surface)',
    rowStyle: 'background-color: var(--bg-surface);'
  };
}

function renderFilterMemberPillHtml(member) {
  const isActive = state.filterMemberId === member.id;
  const dotBg = member.bg || 'var(--accent)';
  const activeCls = isActive ? 'is-active' : '';

  return `
    <button
      type="button"
      onclick="appActions.setFilterMember('${escapeHtml(member.id)}')"
      class="as-crew-pill-neutral ${activeCls} h-[26px] px-2.5 rounded-full text-[10.5px] font-bold tracking-tight whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition"
    >
      <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color:${escapeHtml(dotBg)};"></span>
      <span>${escapeHtml(member.name)}</span>
    </button>
  `;
}

function renderCrewBadgeInRowHtml(memberId) {
  const m = getMember(memberId);
  const dotBg = m.bg || 'var(--accent)';
  return `
    <span
      class="as-crew-row-pill as-crew-pill-neutral inline-flex items-center gap-1.5 h-[22px] px-2 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0"
    >
      <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color:${escapeHtml(dotBg)};"></span>
      <span>${escapeHtml(m.name)}</span>
    </span>
  `;
}

function renderTableHtml(filtered) {
  if (!filtered || filtered.length === 0) {
    const isSearching = Boolean(String(state.searchQuery || '').trim());
    return `
      <div id="as-shows-table-region" style="background-color: var(--bg-canvas);" class="flex-1 flex flex-col items-center ${isSearching ? 'justify-start pt-8' : 'justify-center'} p-6 text-center space-y-2.5">
        <div style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-muted);" class="w-10 h-10 rounded-[5px] border flex items-center justify-center">${SVG.empty}</div>
        <div style="color: var(--text-secondary);" class="text-[11px] font-bold uppercase">${isSearching ? 'Không tìm thấy show phù hợp' : 'Chưa có dữ liệu'}</div>
        <button type="button" onclick="appActions.openAddModal('${state.selectedYear}-${String(state.selectedMonth).padStart(2, '0')}-01')" style="background-color: var(--accent);" class="px-3 py-1.5 rounded-[5px] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer border-0">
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

        @media (orientation: landscape) and (min-width: 568px) and (max-width: 960px) and (max-height: 500px) {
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
            font-size: 9.5px !important;
          }
          .as-ledger-table th,
          .as-ledger-table td {
            padding: 3.5px 4px !important;
          }
          .as-shows-sticky-stt {
            position: static !important;
            width: 26px !important;
            min-width: 26px !important;
            max-width: 26px !important;
          }
          .as-shows-sticky-loc {
            position: static !important;
            width: 104px !important;
            min-width: 0 !important;
            max-width: none !important;
            box-shadow: none !important;
          }
          .as-col-partner { width: 92px !important; }
          .as-col-date { width: 76px !important; }
          .as-col-crew { min-width: 0 !important; width: auto !important; }
          .as-col-owner { width: 60px !important; }
          .as-col-creator { width: 60px !important; }
          .as-col-status { width: 76px !important; }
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
                ? `<span class="ml-1 text-[10px] font-semibold" style="color: var(--ok);">(Xong)</span>`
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
        <div style="background-color: var(--bg-surface);" class="as-shows-filter-bar px-2.5 sm:px-3.5 py-2 shrink-0 space-y-2">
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
                style="background-color: var(--bg-subtle); color: var(--text-primary);"
                class="w-full h-8 pl-8 pr-3 rounded-[10px] text-[11.5px] focus:outline-none border-0"
              />
            </div>
            <button type="button" onclick="appActions.openZaloTomorrowModal()" style="background: var(--accent-grad);" class="h-8 px-3 rounded-[10px] text-[11px] font-bold text-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer border-0">
              ${SVG.list}
              <span>Điểm danh Mai</span>
            </button>
            <button type="button" onclick="appActions.toggleAllMonths()" style="${state.filterAllMonthsInList ? 'background-color: var(--hero-bg); color: #ffffff;' : 'background-color: var(--bg-subtle); color: var(--text-primary);'}" class="h-8 px-3 rounded-[10px] text-[11px] font-semibold shrink-0 whitespace-nowrap transition cursor-pointer border-0">
              <span id="as-shows-month-count">${state.filterAllMonthsInList ? `Tất cả (${state.shows.length})` : `T${state.selectedMonth} (${filtered.length})`}</span>
            </button>
          </div>

          <div style="display: flex !important; -webkit-overflow-scrolling: touch; touch-action: pan-x;" class="as-member-filter-strip flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0">
            <button
              type="button"
              onclick="appActions.setFilterMember('all')"
              style="${state.filterMemberId === 'all' ? 'background-color: var(--hero-bg); color: #ffffff;' : 'background-color: var(--bg-subtle); color: var(--text-primary);'}"
              class="h-[24px] px-3 rounded-full text-[10px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition border-0"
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
  const totalCrewCount = (sh.memberIds || []).length + (sh.externalCrew || []).length;

  const cleanPostLabel = (lbl) => String(lbl || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  const statusPillBg = sh.isCancelled
    ? 'var(--danger-soft)'
    : sh.isHold
      ? 'var(--warning-soft)'
      : 'rgba(16, 185, 129, 0.13)';
  const statusPillColor = sh.isCancelled
    ? 'var(--danger)'
    : sh.isHold
      ? 'var(--warning)'
      : '#10b981';

  return `
    <div onclick="appActions.closeShowDetail()" style="font-family: var(--app-font);" class="as-backdrop-anim fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 tabular-nums">
      <div onclick="event.stopPropagation()" style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.55);" class="as-sheet-slide-up ios-sheet w-full max-w-[440px] rounded-t-[26px] sm:rounded-[24px] flex flex-col max-h-[88dvh] overflow-hidden text-[12px]">

        <!-- 1. HEADER -->
        <div style="border-color: var(--border-subtle);" class="px-5 pt-5 pb-3.5 border-b flex items-start justify-between gap-3 shrink-0">
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${sh.stt ? `
                <span style="background-color: var(--bg-subtle); color: var(--text-primary);" class="px-2 py-0.5 rounded-[7px] text-[10.5px] font-extrabold tracking-tight shrink-0">
                  STT ${escapeHtml(sh.stt)}
                </span>
              ` : ''}
              <span style="background-color: ${statusPillBg}; color: ${statusPillColor};" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold shrink-0">
                <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${statusPillColor};"></span>
                ${escapeHtml(st.label)}
              </span>
            </div>

            <h3 class="text-[19px] sm:text-[20px] font-extrabold tracking-tight leading-snug truncate" style="color: var(--text-primary);">
              ${escapeHtml(sh.location)}
            </h3>

            <div class="flex items-center gap-1.5 flex-wrap text-[11.5px] font-medium" style="color: var(--text-secondary);">
              <span>Chủ show: <b style="color: var(--text-primary);">${escapeHtml(owner.name)}</b></span>
              ${partnerText ? `<span class="opacity-45">•</span><span class="truncate">Đối tác: <b style="color: var(--text-primary);">${escapeHtml(partnerText)}</b></span>` : ''}
            </div>
          </div>

          <button
            type="button"
            onclick="appActions.closeShowDetail()"
            aria-label="Đóng"
            style="background-color: var(--bg-subtle); color: var(--text-secondary);"
            class="w-8 h-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer transition hover:opacity-80"
          >${SVG.close}</button>
        </div>

        <!-- BODY -->
        <div style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll px-5 py-4 space-y-4">
          ${sh.isCancelled ? `
            <div style="background-color: var(--danger-soft); color: var(--danger);" class="px-3.5 py-2.5 rounded-[14px] text-[11.5px]">
              <div class="font-extrabold uppercase text-[10px]">Show này đã báo hủy</div>
              <div class="mt-0.5 font-medium">Lý do: ${escapeHtml(sh.cancelReason || 'Đã hủy lịch')}</div>
            </div>
          ` : ''}

          <!-- 2. NGÀY CHẠY -->
          <div style="background-color: var(--bg-subtle);" class="rounded-[14px] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span class="text-[12px] font-semibold inline-flex items-center gap-1.5" style="color: var(--text-secondary);">
              <span style="color: var(--accent);">${SVG.calPlus}</span>
              <span>Ngày chạy</span>
            </span>
            <span class="text-[13px] font-extrabold tracking-tight" style="color: var(--text-primary);">
              ${escapeHtml(dateRange)}
              ${fullDates.length > 0 ? `<span class="font-bold text-[11px] ml-0.5" style="color: var(--accent);">(${fullDates.length} ngày)</span>` : ''}
            </span>
          </div>

          <!-- 3. NHÂN SỰ & NHIỆM VỤ (CHIP GỌN) -->
          <div class="space-y-2">
            <div class="flex items-center justify-between px-0.5">
              <span style="color: var(--text-muted);" class="text-[10.5px] font-extrabold uppercase tracking-wider">Nhân sự &amp; Nhiệm vụ</span>
              <span style="color: var(--text-secondary);" class="text-[11px] font-bold">${totalCrewCount} nhân sự</span>
            </div>

            ${totalCrewCount === 0 ? `
              <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="rounded-[12px] px-3 py-2.5 text-[11.5px]">Chưa phân công nhân sự.</div>
            ` : `
              <div class="flex flex-wrap gap-1.5">
                ${(sh.memberIds || []).map(id => {
                  const m = getMember(id);
                  const roleStr = formatMemberRolesClean(sh.roles?.[id]);
                  const mDates = getMemberShowDates(sh, id);
                  const mDateTag = mDates.length < fullDates.length
                    ? `<span style="background-color: var(--accent-soft); color: var(--accent);" class="px-1.5 py-[1px] rounded-[6px] text-[9.5px] font-bold shrink-0">${escapeHtml(formatShowDatesSmart({ activeDates: mDates }))}</span>`
                    : '';
                  return `
                    <span style="background-color: var(--bg-subtle);" class="rounded-[10px] px-2.5 py-1.5 inline-flex items-center gap-1.5 max-w-full">
                      <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${escapeHtml(m.bg || 'var(--accent)')};"></span>
                      <span style="color: var(--text-primary);" class="text-[11.5px] font-bold truncate">${escapeHtml(m.name)}</span>
                      ${roleStr ? `<span style="color: var(--text-secondary);" class="text-[11px] font-medium truncate">${escapeHtml(roleStr)}</span>` : ''}
                      ${mDateTag}
                    </span>
                  `;
                }).join('')}

                ${(sh.externalCrew || []).map((p, eIdx) => {
                  const extLabel = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
                  const rStr = Array.isArray(p?.roles) ? p.roles.filter(Boolean).join(', ') : String(p?.roles || '').trim();
                  return `
                    <span style="background-color: var(--bg-subtle);" class="rounded-[10px] px-2.5 py-1.5 inline-flex items-center gap-1.5 max-w-full">
                      <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--warning);"></span>
                      <span style="color: var(--text-primary);" class="text-[11.5px] font-bold truncate">${escapeHtml(extLabel)}</span>
                      ${rStr ? `<span style="color: var(--text-secondary);" class="text-[11px] font-medium truncate">${escapeHtml(rStr)}</span>` : ''}
                      <span style="background-color: var(--warning-soft); color: var(--warning);" class="px-1.5 py-[1px] rounded-[6px] text-[9.5px] font-bold shrink-0">Ngoài</span>
                    </span>
                  `;
                }).join('')}
              </div>
            `}
          </div>

          <!-- 4. TIẾN ĐỘ HẬU KỲ -->
          <div class="space-y-2">
            <div style="color: var(--text-muted);" class="text-[10.5px] font-extrabold uppercase tracking-wider px-0.5">Tiến độ hậu kỳ</div>
            <div style="background-color: var(--bg-subtle);" class="grid grid-cols-3 gap-1.5 p-1 rounded-[14px]">
              ${POST_STATUS_OPTIONS.map(stOpt => {
                const active = curPost === stOpt.id;
                const isDone = stOpt.id === 'done';
                const activeStyle = isDone
                  ? 'background-color: rgba(16, 185, 129, 0.14); color: #10b981; font-weight: 800;'
                  : 'background-color: var(--accent-soft); color: var(--accent); font-weight: 800;';
                return `
                  <button
                    type="button"
                    onclick="appActions.updatePostStatus('${sh.id}', '${stOpt.id}')"
                    style="${active ? activeStyle : 'background: transparent; color: var(--text-secondary); font-weight: 600;'}"
                    class="py-2 px-1.5 rounded-[10px] border-0 cursor-pointer text-[11px] truncate text-center transition"
                  >${escapeHtml(cleanPostLabel(stOpt.label))}</button>
                `;
              }).join('')}
            </div>
          </div>

          <!-- 5. TIỆN ÍCH SHOW -->
          <div class="space-y-2">
            <div style="color: var(--text-muted);" class="text-[10.5px] font-extrabold uppercase tracking-wider px-0.5">Tiện ích show</div>
            <div class="grid grid-cols-3 gap-2">
              <button type="button" onclick="appActions.exportShowToAppleCalendar('${sh.id}')" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="py-2.5 px-2 rounded-[13px] border-0 font-bold text-[11.5px] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition hover:opacity-85">
                <span style="color: var(--accent);">${SVG.calPlus}</span><span>Lưu lịch</span>
              </button>
              <button type="button" onclick="appActions.openCrewManifestModal('${sh.id}')" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="py-2.5 px-2 rounded-[13px] border-0 font-bold text-[11.5px] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition hover:opacity-85">
                <span style="color: var(--accent);">${SVG.users}</span><span>DS CCCD</span>
              </button>
              <button type="button" onclick="handoverActions.openModal('${sh.id}', true)" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="py-2.5 px-2 rounded-[13px] border-0 font-bold text-[11.5px] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition hover:opacity-85">
                <span style="color: var(--accent);">${SVG.share}</span><span>Bàn giao</span>
              </button>
            </div>
          </div>

          <!-- 6. META -->
          <div style="color: var(--text-muted);" class="flex items-center justify-between text-[11.5px] px-0.5 pt-0.5">
            <span>Chủ show: <b style="color: var(--text-secondary);">${escapeHtml(owner.name)}</b></span>
            <span>Người tạo: <b style="color: var(--text-secondary);">${escapeHtml(creator.name)}</b></span>
          </div>
        </div>

        <!-- 7. FOOTER ACTIONS -->
        <div style="padding-bottom: max(14px, env(safe-area-inset-bottom)); background-color: var(--bg-elevated); border-color: var(--border-subtle);" class="px-5 pt-3.5 border-t shrink-0">
          ${editable ? `
            <div class="flex items-center gap-2">
              <button type="button" onclick="appActions.openEditModal('${sh.id}')" style="background: var(--accent-grad);" class="flex-1 h-11 text-white font-extrabold rounded-[14px] border-0 text-[12.5px] cursor-pointer transition active:scale-[0.98]">Chỉnh sửa</button>
              <button type="button" onclick="appActions.toggleCancelShow('${sh.id}')" style="${sh.isCancelled ? 'background: var(--accent-grad); color: #ffffff;' : 'background-color: var(--warning-soft); color: var(--warning);'}" class="h-11 px-4 rounded-[14px] border-0 text-[12px] font-bold cursor-pointer transition shrink-0">${sh.isCancelled ? 'Khôi phục' : 'Báo Hủy'}</button>
              <button type="button" onclick="appActions.deleteShow('${sh.id}')" title="Xóa show" aria-label="Xóa show" style="background-color: var(--danger-soft); color: var(--danger);" class="w-11 h-11 rounded-[14px] border-0 inline-flex items-center justify-center cursor-pointer transition shrink-0">${SVG.trash}</button>
            </div>
          ` : `<div style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="py-2.5 px-3 rounded-[12px] text-center text-[11px] font-medium">Chỉ Người tạo (${escapeHtml(creator.name)}) hoặc Admin mới được sửa</div>`}
        </div>
      </div>
    </div>
  `;
}
