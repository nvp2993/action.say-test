import { state } from '../state/store.js';
import { escapeHtml, getSortedMembers, expandContiguousDates } from '../utils/helpers.js';
import { getActiveNonCancelledShows } from '../services/show.service.js';
import { renderUnifiedDateBarHtml } from './header.ui.js';

/**
 * Lấy danh sách ngày chạy của từng thành viên trong show
 * (hỗ trợ cả lịch liên tục, lịch cách ngày và đổi ngày lẻ theo nhân sự).
 */
function resolveMemberDatesForMatrix(sh, mid) {
  const showDates = Array.isArray(sh?.activeDates) && sh.activeDates.length > 0
    ? sh.activeDates
    : (sh?.startDate ? expandContiguousDates(sh.startDate, sh.endDate || sh.startDate) : []);

  const customMemDates = sh?.memberDates?.[mid];
  if (Array.isArray(customMemDates) && customMemDates.length > 0) {
    return customMemDates.filter(d => showDates.includes(d));
  }
  return showDates;
}

export function getMatrixData() {
  const year = Number(state.selectedYear);
  const month = Number(state.selectedMonth);
  const daysInMonth = new Date(year, month, 0).getDate();
  const matrix = {};

  for (let d = 1; d <= daysInMonth; d++) {
    matrix[d] = {};
    (state.members || []).forEach(m => {
      matrix[d][m.id] = [];
    });
  }

  getActiveNonCancelledShows().forEach(sh => {
    if (!sh || !sh.startDate) return;
    (sh.memberIds || []).forEach(mid => {
      const dates = resolveMemberDatesForMatrix(sh, mid);
      dates.forEach(iso => {
        const parts = String(iso || '').split('-').map(Number);
        if (parts.length !== 3) return;
        const [y, m, d] = parts;
        if (y === year && m === month && matrix[d]?.[mid]) {
          matrix[d][mid].push(sh);
        }
      });
    });
  });

  return { daysInMonth, matrix };
}

export function renderMatrixTabHtml() {
  const { daysInMonth, matrix } = getMatrixData();
  const cols = getSortedMembers();
  const compact = Boolean(state.compactMatrix);
  const colMinWidth = compact ? 58 : 82;
  const compactIconSvg = compact
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m15 15 6 6"/><path d="m9 9-6-6"/><path d="M21 15v6h-6"/><path d="M3 9V3h6"/></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m4 14 6-6"/><path d="m20 10-6 6"/><path d="M10 14V8H4"/><path d="M14 10v6h6"/></svg>`;

  return `
    <div
      style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;"
      class="flex-1 flex flex-col min-h-0 bg-white tabular-nums"
    >
      <style>
        /* Đảm bảo thanh chọn năm/tháng luôn hiển thị khi điện thoại xoay ngang */
        @media (orientation: landscape) and (max-height: 520px) {
          .as-work-subbar {
            display: flex !important;
            min-height: 34px !important;
            padding-top: 3px !important;
            padding-bottom: 3px !important;
          }
        }
        /* Làm nổi bật cụm năm 2026 | 2027 tách biệt với dãy tháng T1..T12 */
        .as-matrix-ym-wrap > div {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 4px;
        }
      </style>

      <!-- Thanh công cụ ngữ cảnh: Luôn hiển thị kể cả khi xoay ngang, giãn full chiều ngang -->
      <div class="as-work-subbar bg-[#f8f9fa] border-b border-[#dce2ea] px-2 sm:px-3 py-1.5 shrink-0 flex items-center justify-between gap-2 min-h-[40px] w-full">
        <div class="as-matrix-ym-wrap flex-1 min-w-0 overflow-x-auto no-scrollbar">
          ${renderUnifiedDateBarHtml('matrix')}
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onclick="appActions.setTab('free_finder')"
            title="Kiểm tra nhân sự rảnh / bận theo khoảng ngày"
            class="h-7 px-2 sm:px-2.5 rounded-[5px] bg-white hover:bg-[#f0fdfa] border border-[#dce2ea] hover:border-[#38cab3] text-[#181a20] hover:text-[#0f766e] text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-[#10b981] shrink-0"></span>
            <span class="sm:hidden">NS Rảnh</span>
            <span class="hidden sm:inline">Check NS rảnh</span>
          </button>

          <button
            type="button"
            onclick="appActions.toggleCompactMatrix()"
            title="${compact ? 'Mở rộng độ rộng cột' : 'Thu gọn độ rộng cột'}"
            aria-label="${compact ? 'Mở rộng cột' : 'Thu gọn cột'}"
            class="sm:hidden w-7 h-7 rounded-[5px] bg-white hover:bg-slate-100 border border-[#dce2ea] text-[#181a20] inline-flex items-center justify-center shrink-0 cursor-pointer transition"
          >${compactIconSvg}</button>
        </div>
      </div>

      <!-- Khung cuộn ngang/dọc riêng biệt để Sticky cột NGÀY hoạt động chuẩn trên iOS & Android -->
      <div
        id="as-matrix-scroll-wrap"
        onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)"
        style="-webkit-overflow-scrolling: touch;"
        class="flex-1 min-h-0 w-full overflow-auto overscroll-x-contain custom-scroll relative bg-white"
      >
        <table
          style="border-collapse: separate; border-spacing: 0; width: max-content; min-width: 100%;"
          class="as-matrix-table select-none table-fixed"
        >
          <thead>
            <tr>
              <!-- Ô góc trái trên: Sticky cả top & left -->
              <th
                style="position: sticky; top: 0; left: 0; z-index: 30; width: 42px; min-width: 42px; max-width: 42px; box-shadow: 2px 0 6px -2px rgba(15, 23, 42, 0.14);"
                class="bg-[#f1f4f9] text-[#181a20] border-r border-b border-[#cbd5e1] py-2 px-1 text-center font-bold text-[9.5px] uppercase tracking-tight"
              >NGÀY</th>

              ${cols.map(mem => `
                <th
                  style="position: sticky; top: 0; z-index: 20; min-width: ${colMinWidth}px; width: ${colMinWidth}px;"
                  class="as-matrix-th-member bg-[#f8f9fa] text-[#181a20] border-r border-b border-[#cbd5e1] font-bold uppercase text-center py-2 px-1 ${compact ? 'text-[9px]' : 'text-[10px]'} truncate"
                >${escapeHtml(mem.shortLabel || mem.name)}</th>
              `).join('')}
            </tr>
          </thead>

          <tbody>
            ${Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
              const dateStr = `${state.selectedYear}-${String(state.selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dow = new Date(dateStr + 'T00:00:00').getDay();
              const isWeekend = dow === 0 || dow === 6;

              return `
                <tr>
                  <!-- Cột NGÀY: luôn dính chặt bên trái khi cuộn ngang trên điện thoại -->
                  <td
                    ondblclick="holdBellActions.openQuickHoldSheet('${dateStr}')"
                    title="Nháy đúp để Giữ lịch nhanh"
                    style="position: sticky; left: 0; z-index: 15; width: 42px; min-width: 42px; max-width: 42px; box-shadow: 2px 0 6px -2px rgba(15, 23, 42, 0.12);"
                    class="border-r border-b border-[#cbd5e1] text-center align-middle font-bold text-[10px] py-1.5 cursor-pointer ${
                      isWeekend
                        ? 'bg-[#fffbeb] text-[#e11d48]'
                        : 'bg-white text-[#181a20]'
                    }"
                  >${day}</td>

                  ${cols.map(mem => {
                    const cellShows = matrix[day]?.[mem.id] || [];
                    const first = cellShows[0];
                    const isBusyCell = Boolean(first?.isPersonalBusy);
                    const bg = first ? (isBusyCell ? '#fee2e2' : (first.isHold ? '#fef3c7' : (first.color || '#dbeafe'))) : '#ffffff';
                    const cls = first?.isHold && !isBusyCell ? 'as-is-hold-cell' : '';
                    const cellStyle = isBusyCell
                      ? `background: repeating-linear-gradient(-45deg, #fee2e2 0px, #fee2e2 5px, #fecaca 5px, #fecaca 10px); min-width: ${colMinWidth}px; width: ${colMinWidth}px;`
                      : `background-color: ${bg}; min-width: ${colMinWidth}px; width: ${colMinWidth}px;`;
                    const clickAttr = first
                      ? (cellShows.length === 1
                        ? (isBusyCell
                          ? `onclick="busyActions.openModal('${dateStr}')"`
                          : `onclick="appActions.openShowDetail('${escapeHtml(first.id)}')"`)
                        : `onclick="appActions.openDayShowsPicker('${dateStr}', '${escapeHtml(mem.id)}')"`)
                      : `onclick="appActions.openAddModal('${dateStr}', '${escapeHtml(mem.id)}')"`;
                    const busyLabel = isBusyCell
                      ? (first.isPrivateBusy ? 'BẬN' : (first.busyReason ? `BẬN: ${first.busyReason}` : 'BẬN'))
                      : '';

                    return `
                      <td
                        ${clickAttr}
                        style="${cellStyle}"
                        class="border-r border-b ${isBusyCell ? 'border-[#fca5a5]' : 'border-[#e5e9f0]'} cursor-pointer px-1 py-1 align-middle text-center h-[30px] sm:h-[32px] transition-opacity hover:opacity-90 ${cls}"
                      >
                        ${first ? (
                          isBusyCell
                            ? `<div class="w-full flex items-center justify-center text-center font-bold text-[#991b1b] text-[9px] sm:text-[9.5px] leading-tight truncate">${escapeHtml(busyLabel)}</div>`
                            : cellShows.length === 1
                            ? `<div class="w-full flex items-center justify-center text-center font-semibold text-[#181a20] text-[9px] sm:text-[10px] leading-tight break-words line-clamp-2">${escapeHtml(first.location)}</div>`
                            : `
                              <div class="w-full flex flex-col items-center justify-center gap-0.5 text-center">
                                <span class="inline-flex items-center justify-center px-1 py-[1px] rounded-[3px] bg-[#181a20] text-white font-bold text-[7px] sm:text-[7.5px] leading-none whitespace-nowrap tracking-tight">
                                  ${cellShows.length} SHOW
                                </span>
                                <div class="w-full space-y-[1px]">
                                  ${cellShows.map((s, k) => `<div class="font-semibold text-[#181a20] text-[8px] sm:text-[8.5px] leading-tight truncate text-center">${k + 1}. ${escapeHtml(s.location)}</div>`).join('')}
                                </div>
                              </div>
                            `
                        ) : ''}
                      </td>
                    `;
                  }).join('')}
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
