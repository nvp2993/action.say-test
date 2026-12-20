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
      textCls: 'text-[#dc2626] font-semibold',
      rowCls: 'bg-[#fff5f5] hover:bg-[#fee2e2]/60',
      stickyBg: '#fff5f5'
    };
  }
  if (sh.isHold) {
    return {
      label: 'Giữ lịch',
      textCls: 'text-[#b46905] font-bold',
      rowCls: 'bg-[#fffbeb] hover:bg-[#fef3c7]/80',
      stickyBg: '#fffbeb'
    };
  }
  return {
    label: 'Đã chốt',
    textCls: 'text-[#1d8f7d] font-semibold',
    rowCls: 'bg-white hover:bg-[#f8f9fa]',
    stickyBg: '#ffffff'
  };
}

function renderFilterMemberPillHtml(member) {
  const isActive = state.filterMemberId === member.id;
  const bg = member.bg || '#334155';
  const color = member.text || '#ffffff';
  const styleStr = isActive
    ? `background:${bg};color:${color};box-shadow:0 0 0 1.5px #22252f;`
    : `background:${bg};color:${color};opacity:0.92;`;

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
      <div id="as-shows-table-region" class="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#f8f9fa] space-y-2.5">
        <div class="w-10 h-10 rounded-[5px] bg-white border border-[#eaedf1] text-slate-400 flex items-center justify-center">${SVG.empty}</div>
        <div class="text-[11px] font-bold text-slate-500 uppercase">Chưa có dữ liệu</div>
        <button type="button" onclick="appActions.openAddModal('${state.selectedYear}-${String(state.selectedMonth).padStart(2, '0')}-01')" class="px-3 py-1.5 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition">
          ${SVG.bolt}<span>Nổ Show Mới</span>
        </button>
      </div>
    `;
  }

  return `
    <div
      id="as-shows-table-region"
      onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)"
      style="overflow-x: auto; overflow-y: auto; -webkit-overflow-scrolling: touch; touch-action: pan-x pan-y;"
      class="flex-1 min-h-0 min-w-0 relative bg-white p-0"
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
          box-shadow: 2px 0 6px -2px rgba(15, 23, 42, 0.14);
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
          .as-shows-filter-bar > .space-y-1\\.5 > * + *,
          .as-shows-filter-bar .space-y-1\\.5 {
            gap: 4px !important;
          }
          .as-datebar-show-actions {
            display: none !important;
          }
        }
      </style>

      <div class="as-shows-table-shell inline-block min-w-full bg-white align-top">
        <table class="as-ledger-table w-full text-[11px] tabular-nums">
          <thead class="sticky top-0 z-20">
            <tr class="bg-[#f1f4f9] text-[#22252f] font-bold text-[11px]">
              <th style="position: sticky; top: 0; left: 0; z-index: 30; background: #f1f4f9;" class="as-shows-sticky-stt py-2 px-1 border-r border-b border-[#dce2ea] text-center whitespace-nowrap">STT</th>
              <th style="position: sticky; top: 0; left: 36px; z-index: 29; background: #f1f4f9;" class="as-shows-sticky-loc py-2 px-2.5 border-r border-b border-[#dce2ea] text-left whitespace-nowrap">Địa điểm</th>
              <th style="position: sticky; top: 0; z-index: 20; background: #f1f4f9;" class="as-col-partner py-2 px-2.5 border-r border-b border-[#dce2ea] text-left whitespace-nowrap">Tên show - Đối tác</th>
              <th style="position: sticky; top: 0; z-index: 20; background: #f1f4f9;" class="as-col-date py-2 px-2 border-r border-b border-[#dce2ea] text-center whitespace-nowrap">Ngày</th>
              <th style="position: sticky; top: 0; z-index: 20; background: #f1f4f9;" class="as-col-crew py-2 px-2 border-r border-b border-[#dce2ea] text-left whitespace-nowrap">Nhân sự</th>
              <th style="position: sticky; top: 0; z-index: 20; background: #f1f4f9;" class="as-col-owner py-2 px-2 border-r border-b border-[#dce2ea] text-center whitespace-nowrap">Chủ show</th>
              <th style="position: sticky; top: 0; z-index: 20; background: #f1f4f9;" class="as-col-creator py-2 px-2 border-r border-b border-[#dce2ea] text-center whitespace-nowrap">Người tạo</th>
              <th style="position: sticky; top: 0; z-index: 20; background: #f1f4f9;" class="as-col-status py-2 px-2 border-b border-[#dce2ea] text-center whitespace-nowrap">Trạng thái</th>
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
                ? `<span class="ml-1 text-[10px] font-semibold text-[#1d8f7d]">(Xong)</span>`
                : sh.postStatus === 'editing'
                ? `<span class="ml-1 text-[10px] font-semibold text-[#0284c7]">(Đang dựng)</span>`
                : '';

              return `
                <tr onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')" class="cursor-pointer transition-colors ${st.rowCls}">
                  <td style="position: sticky; left: 0; z-index: 15; background-color:${st.stickyBg};${sh.isHold ? 'box-shadow: inset 3px 0 0 #f7b731;' : ''}" class="as-shows-sticky-stt py-1.5 px-1 border-r border-b border-[#eaedf1] text-center text-[11px] text-slate-500 font-semibold">${idx + 1}</td>
                  <td style="position: sticky; left: 36px; z-index: 14; background-color:${st.stickyBg};" class="as-shows-sticky-loc py-1.5 px-2.5 border-r border-b border-[#dce2ea] font-bold text-[#22252f]">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="w-2 h-2 rounded-full shrink-0 border border-black/15" style="background-color:${sh.color || '#dbeafe'}"></span>
                      <span class="truncate ${sh.isCancelled ? 'line-through text-[#dc2626]' : ''}">${escapeHtml(cleanLoc)}</span>
                      ${postText}
                    </div>
                  </td>
                  <td class="as-col-partner py-1.5 px-2.5 border-r border-b border-[#eaedf1] text-slate-600 truncate">
                    ${partner ? escapeHtml(partner) : '<span class="text-slate-300">-</span>'}
                  </td>
                  <td class="as-col-date py-1.5 px-2 border-r border-b border-[#eaedf1] text-center font-semibold text-slate-800 whitespace-nowrap">
                    ${escapeHtml(dateStr)}
                  </td>
                  <td class="as-col-crew py-1.5 px-2 border-r border-b border-[#eaedf1]">
                    <div class="flex flex-wrap gap-1">
                      ${(sh.memberIds || []).map(mid => renderCrewBadgeInRowHtml(mid)).join('')}
                      ${(sh.externalCrew || []).map((p, eIdx) => {
                        const extLabel = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
                        return `<span class="as-crew-row-pill inline-flex items-center h-[19px] px-2 rounded-[5px] bg-[#eef0f7] text-[#22252f] text-[10px] font-semibold whitespace-nowrap shrink-0">CTV: ${escapeHtml(extLabel)}</span>`;
                      }).join('')}
                    </div>
                  </td>
                  <td class="as-col-owner py-1.5 px-2 border-r border-b border-[#eaedf1] text-center truncate">
                    <span class="font-semibold text-slate-700">${escapeHtml(owner.name)}</span>
                  </td>
                  <td class="as-col-creator py-1.5 px-2 border-r border-b border-[#eaedf1] text-center truncate">
                    <span class="text-slate-500">${escapeHtml(creator.name)}</span>
                  </td>
                  <td class="as-col-status py-1.5 px-2 border-b border-[#eaedf1] text-center whitespace-nowrap">
                    <span class="${st.textCls}">${st.label}</span>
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
    <div style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;" class="flex-1 flex flex-col min-h-0 min-w-0 bg-[#f8f9fa]">
      ${state.zenFullscreen ? '' : `
        <div class="as-shows-filter-bar bg-white px-2.5 py-1.5 border-b border-[#eaedf1] shrink-0 space-y-1.5">
          <div class="as-shows-search-row flex items-center gap-1.5">
            <div class="relative flex-1 min-w-0">
              <span class="text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">${SVG.search}</span>
              <input
                id="${searchId}"
                data-as-search-input="1"
                type="text"
                value="${escapeHtml(state.searchQuery || '')}"
                oninput="window.asSyncSearchSmooth(this.value, this)"
                placeholder="Tìm Hồ Tràm, Đà Nẵng, Phú Quốc, Golf..."
                class="w-full h-7 pl-7 pr-2.5 bg-white border border-[#dce2ea] rounded-[5px] text-[11px] text-[#22252f] placeholder:text-slate-400 focus:outline-none focus:border-[#38cab3]"
              />
            </div>
            <button type="button" onclick="appActions.openZaloTomorrowModal()" class="h-7 px-2.5 rounded-[5px] text-[11px] font-semibold bg-[#38cab3] hover:bg-[#2eb8a2] text-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer">
              ${SVG.list}
              <span>Điểm danh Mai</span>
            </button>
            <button type="button" onclick="appActions.toggleAllMonths()" class="h-7 px-2.5 rounded-[5px] text-[11px] font-semibold border shrink-0 whitespace-nowrap transition cursor-pointer ${state.filterAllMonthsInList ? 'bg-[#22252f] text-white border-[#22252f]' : 'bg-white text-[#22252f] border-[#dce2ea] hover:bg-[#f8f9fa]'}">
              <span id="as-shows-month-count">${state.filterAllMonthsInList ? `Tất cả (${state.shows.length})` : `T${state.selectedMonth} (${filtered.length})`}</span>
            </button>
          </div>

          <div style="display: flex !important; -webkit-overflow-scrolling: touch; touch-action: pan-x;" class="as-member-filter-strip flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 min-w-0">
            <button
              type="button"
              onclick="appActions.setFilterMember('all')"
              class="h-[22px] px-2.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition ${
                state.filterMemberId === 'all'
                  ? 'bg-[#22252f] text-white'
                  : 'bg-[#eef0f7] text-[#22252f] hover:bg-slate-200'
              }"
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
    <div onclick="appActions.closeShowDetail()" style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;" class="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4 tabular-nums">
      <div onclick="event.stopPropagation()" class="bg-white w-full max-w-md rounded-[8px] sm:rounded-[6px] border border-[#dce2ea] shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden text-[11.5px] text-[#22252f]">
        <div class="flex items-start justify-between gap-2.5 px-4 py-2.5 bg-[#f4f6f9] border-b border-[#dce2ea] shrink-0">
          <div class="flex items-start gap-2.5 min-w-0">
            <span class="w-[3.5px] h-9 rounded-[2px] ${sh.isCancelled ? 'bg-[#e11d48]' : sh.isHold ? 'bg-[#f7b731]' : 'bg-[#38cab3]'} shrink-0 mt-0.5"></span>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span class="px-1.5 py-[2px] rounded-[4px] bg-[#22252f] text-white text-[9.5px] font-bold shrink-0">STT ${sh.stt || '-'}</span>
                <h3 class="text-[13.5px] font-extrabold text-[#181a20] leading-tight truncate">${escapeHtml(sh.location)}</h3>
                <span class="px-1.5 py-[1px] rounded-[4px] bg-white border border-[#dce2ea] text-[9.5px] shrink-0 ${st.textCls}">${st.label}</span>
              </div>
              <div class="flex items-center gap-1.5 mt-1 flex-wrap text-[10.5px]">
                <span class="text-slate-500">Chủ show: <b class="text-[#181a20]">${escapeHtml(owner.name)}</b></span>
                ${partnerText ? `<span class="text-slate-300">•</span><span class="text-slate-500 truncate">Đối tác: <b class="text-[#181a20]">${escapeHtml(partnerText)}</b></span>` : ''}
              </div>
            </div>
          </div>
          <button type="button" onclick="appActions.closeShowDetail()" aria-label="Đóng" style="border-radius: 5px !important;" class="w-7 h-7 bg-white hover:bg-slate-100 border border-[#dce2ea] text-[#22252f] inline-flex items-center justify-center shrink-0 cursor-pointer">${SVG.close}</button>
        </div>

        <div style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-3.5 sm:p-4 space-y-2.5 bg-white">
          ${sh.isCancelled ? `
            <div class="p-2 rounded-[5px] bg-[#fff5f5] border border-[#f34343]/25 text-[#dc2626] text-[11px]">
              <div class="font-bold uppercase text-[10px]">Show này đã báo hủy</div>
              <div class="mt-0.5">Lý do: ${escapeHtml(sh.cancelReason || 'Đã hủy lịch')}</div>
            </div>
          ` : ''}

          <div class="flex items-center justify-between text-[11px] bg-[#f8f9fa] border border-[#eaedf1] px-2.5 py-1.5 rounded-[5px] text-slate-600">
            <span>Ngày chạy</span>
            <span class="text-[#22252f] font-bold">${escapeHtml(dateRange)}</span>
          </div>

          <div class="bg-[#f8f9fa] p-2.5 rounded-[5px] border border-[#eaedf1] space-y-1.5">
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nhân sự &amp; Nhiệm vụ</div>
            <div class="space-y-1 text-[11px]">
              ${(sh.memberIds || []).map(id => {
                const roleStr = formatMemberRolesClean(sh.roles?.[id]);
                const mDates = getMemberShowDates(sh, id);
                const mDateTag = mDates.length < fullDates.length
                  ? `<span class="px-1.5 py-0.5 rounded-[4px] bg-[#38cab3]/15 text-[#0f766e] text-[9.5px] font-bold">${escapeHtml(formatShowDatesSmart({ activeDates: mDates }))}</span>`
                  : '';
                return `<div class="flex flex-wrap items-center gap-1.5 text-slate-800"><span>-</span>${renderCrewBadgeInRowHtml(id)}${mDateTag}${roleStr ? `<span>-</span><span class="text-slate-600">${escapeHtml(roleStr)}</span>` : ''}</div>`;
              }).join('')}
              ${(sh.externalCrew || []).length > 0 ? `
                <div class="border-t border-[#eaedf1] pt-1.5 mt-1.5 space-y-1">
                  ${(sh.externalCrew || []).map((p, eIdx) => {
                    const extLabel = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
                    const rStr = Array.isArray(p?.roles) ? p.roles.filter(Boolean).join(', ') : String(p?.roles || '').trim();
                    return `<div class="flex items-center gap-1.5 text-slate-800"><span>-</span><span class="px-2 py-0.5 rounded-[5px] bg-[#eef0f7] text-[#22252f] text-[10px] font-semibold">CTV: ${escapeHtml(extLabel)}</span>${rStr ? `<span>-</span><span class="text-slate-600">${escapeHtml(rStr)}</span>` : ''}</div>`;
                  }).join('')}
                </div>
              ` : ''}
            </div>
          </div>

          <div class="space-y-1.5 pt-2 border-t border-[#eaedf1]">
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tiến độ Hậu kỳ</div>
            <div class="grid grid-cols-3 gap-1.5">
              ${POST_STATUS_OPTIONS.map(stOpt => `
                <button type="button" onclick="appActions.updatePostStatus('${sh.id}', '${stOpt.id}')" class="py-1.5 px-2 rounded-[5px] text-[10.5px] font-semibold border cursor-pointer transition inline-flex items-center justify-center gap-1 ${curPost === stOpt.id ? 'bg-[#38cab3] text-[#181a20] border-[#38cab3] font-bold' : 'bg-white text-slate-600 border-[#eaedf1] hover:bg-[#f8f9fa]'}">${postIconSvg(stOpt.id)}<span class="truncate">${escapeHtml(cleanPostLabel(stOpt.label))}</span></button>
              `).join('')}
            </div>
          </div>

          <div class="space-y-1.5 pt-2 border-t border-[#eaedf1]">
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tiện ích show</div>
            <div class="grid grid-cols-3 gap-1.5">
              <button type="button" onclick="appActions.exportShowToAppleCalendar('${sh.id}')" class="h-8 px-2 bg-[#f8f9fa] hover:bg-white border border-[#dce2ea] text-[#22252f] rounded-[5px] font-semibold text-[10.5px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition">
                ${SVG.calPlus}<span>Lưu lịch</span>
              </button>
              <button type="button" onclick="appActions.openCrewManifestModal('${sh.id}')" class="h-8 px-2 bg-[#f8f9fa] hover:bg-white border border-[#dce2ea] text-[#22252f] rounded-[5px] font-semibold text-[10.5px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition">
                ${SVG.users}<span>DS CCCD</span>
              </button>
              <button type="button" onclick="handoverActions.openModal('${sh.id}', true)" class="h-8 px-2 bg-[#f8f9fa] hover:bg-white border border-[#dce2ea] text-[#181a20] rounded-[5px] font-semibold text-[10.5px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition">
                ${SVG.share}<span>Bàn giao</span>
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between text-[10.5px] text-slate-500 pt-1">
            <span>Chủ show: <b class="text-slate-700">${escapeHtml(owner.name)}</b></span>
            <span>Người tạo: <b class="text-slate-700">${escapeHtml(creator.name)}</b></span>
          </div>
        </div>

        <div style="padding-bottom: max(10px, env(safe-area-inset-bottom));" class="px-3.5 sm:px-4 pt-2.5 border-t border-[#eaedf1] bg-[#f8f9fa] shrink-0">
          ${editable ? `
            <div class="flex gap-1.5">
              <button type="button" onclick="appActions.openEditModal('${sh.id}')" class="flex-1 bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-bold py-1.5 rounded-[5px] text-[11px] cursor-pointer transition">Chỉnh sửa</button>
              <button type="button" onclick="appActions.toggleCancelShow('${sh.id}')" class="px-2.5 py-1.5 rounded-[5px] text-[11px] font-semibold border cursor-pointer transition ${sh.isCancelled ? 'bg-[#38cab3] text-white border-[#38cab3]' : 'bg-[#f7b731]/15 text-[#b46905] border-[#f7b731]/40'}">${sh.isCancelled ? 'Khôi phục' : 'Báo Hủy'}</button>
              <button type="button" onclick="appActions.deleteShow('${sh.id}')" title="Xóa show" class="px-2.5 py-1.5 bg-[#f34343] hover:bg-[#dc2626] text-white rounded-[5px] text-[11px] inline-flex items-center justify-center cursor-pointer transition">${SVG.trash}</button>
            </div>
          ` : `<div class="bg-white border border-[#eaedf1] py-1.5 px-2 rounded-[5px] text-center text-[10.5px] text-slate-600">Chỉ Người tạo (${escapeHtml(creator.name)}) hoặc Admin mới được sửa</div>`}
        </div>
      </div>
    </div>
  `;
}
