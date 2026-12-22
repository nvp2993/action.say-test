import { state } from '../state/store.js';
import { escapeHtml, getSortedMembers, expandContiguousDates } from '../utils/helpers.js';
import { getActiveNonCancelledShows } from '../services/show.service.js';
import { renderUnifiedDateBarHtml } from './header.ui.js';

function isDarkModeActive() {
  if (typeof document !== 'undefined' && document.documentElement?.getAttribute('data-theme') === 'dark') {
    return true;
  }
  try {
    return localStorage.getItem('as_theme_mode_2026') === 'dark';
  } catch {
    return false;
  }
}

/**
 * Chuyển màu pastel hex (Light Mode) sang cặp màu Dark Mode sang & dịu mắt:
 * nền tối pha màu (16% opacity) + chữ sáng rõ + vạch nhấn mảnh bên trái.
 */
function hexToRgb(hex) {
  const clean = String(hex || '').trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? null : { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) ? null : { r, g, b };
  }
  return null;
}

function getMatrixCellColors(rawColor, isHold, isBusy, isDark) {
  if (!isDark) {
    if (isBusy) {
      return {
        bgStyle: 'background: repeating-linear-gradient(-45deg, #fee2e2 0px, #fee2e2 5px, #fecaca 5px, #fecaca 10px);',
        borderColor: '#fca5a5',
        textColor: '#991b1b',
        badgeBg: '#181a20',
        badgeText: '#ffffff',
        accentBar: ''
      };
    }
    const bg = isHold ? '#fef3c7' : (rawColor || '#dbeafe');
    return {
      bgStyle: `background-color: ${bg};`,
      borderColor: 'var(--border-subtle)',
      textColor: '#181a20',
      badgeBg: '#181a20',
      badgeText: '#ffffff',
      accentBar: ''
    };
  }

  // DARK MODE (Obsidian)
  if (isBusy) {
    return {
      bgStyle: 'background: repeating-linear-gradient(-45deg, rgba(248, 113, 113, 0.14) 0px, rgba(248, 113, 113, 0.14) 5px, rgba(248, 113, 113, 0.06) 5px, rgba(248, 113, 113, 0.06) 10px);',
      borderColor: 'rgba(248, 113, 113, 0.24)',
      textColor: '#fca5a5',
      badgeBg: 'rgba(248, 113, 113, 0.25)',
      badgeText: '#fecaca',
      accentBar: 'box-shadow: inset 2px 0 0 #f87171;'
    };
  }

  if (isHold) {
    return {
      bgStyle: 'background-color: rgba(251, 191, 36, 0.14);',
      borderColor: 'rgba(251, 191, 36, 0.22)',
      textColor: '#fde68a',
      badgeBg: 'rgba(251, 191, 36, 0.25)',
      badgeText: '#fef3c7',
      accentBar: 'box-shadow: inset 2px 0 0 #fbbf24;'
    };
  }

  const rgb = hexToRgb(rawColor || '#dbeafe') || { r: 147, g: 197, b: 253 };
  // Nâng nhẹ độ sáng cho chữ trên nền tối để luôn dễ đọc
  const tr = Math.min(255, Math.round(rgb.r * 0.72 + 82));
  const tg = Math.min(255, Math.round(rgb.g * 0.72 + 82));
  const tb = Math.min(255, Math.round(rgb.b * 0.72 + 82));

  return {
    bgStyle: `background-color: rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.17);`,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    textColor: `rgb(${tr}, ${tg}, ${tb})`,
    badgeBg: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.28)`,
    badgeText: '#ffffff',
    accentBar: `box-shadow: inset 2px 0 0 rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.75);`
  };
}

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
  const isDark = isDarkModeActive();
  const colMinWidth = compact ? 58 : 82;
  const compactIconSvg = compact
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m15 15 6 6"/><path d="m9 9-6-6"/><path d="M21 15v6h-6"/><path d="M3 9V3h6"/></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m4 14 6-6"/><path d="m20 10-6 6"/><path d="M10 14V8H4"/><path d="M14 10v6h6"/></svg>`;

  return `
    <div
      style="font-family: var(--app-font); background-color: var(--bg-surface); color: var(--text-primary);"
      class="as-tab-slide-right flex-1 flex flex-col min-h-0 tabular-nums"
    >
      <style>
        @media (orientation: landscape) and (max-height: 520px) {
          .as-work-subbar {
            display: flex !important;
            min-height: 34px !important;
            padding-top: 3px !important;
            padding-bottom: 3px !important;
          }
        }
        .as-matrix-ym-wrap > div {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 4px;
        }
      </style>

      <!-- Thanh công cụ ngữ cảnh -->
      <div style="background-color: var(--bg-subtle); border-color: var(--border-default);" class="as-work-subbar border-b px-2 sm:px-3 py-1.5 shrink-0 flex items-center justify-between gap-2 min-h-[40px] w-full">
        <div class="as-matrix-ym-wrap flex-1 min-w-0 overflow-x-auto no-scrollbar">
          ${renderUnifiedDateBarHtml('matrix')}
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onclick="appActions.setTab('free_finder')"
            title="Kiểm tra nhân sự rảnh / bận theo khoảng ngày"
            style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-primary);"
            class="h-7 px-2 sm:px-2.5 rounded-[5px] border text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition"
          >
            <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--accent);"></span>
            <span class="sm:hidden">NS Rảnh</span>
            <span class="hidden sm:inline">Check NS rảnh</span>
          </button>

          <button
            type="button"
            onclick="appActions.toggleCompactMatrix()"
            title="${compact ? 'Mở rộng độ rộng cột' : 'Thu gọn độ rộng cột'}"
            aria-label="${compact ? 'Mở rộng cột' : 'Thu gọn cột'}"
            style="background-color: var(--bg-surface); border-color: var(--border-default); color: var(--text-primary);"
            class="sm:hidden w-7 h-7 rounded-[5px] border inline-flex items-center justify-center shrink-0 cursor-pointer transition"
          >${compactIconSvg}</button>
        </div>
      </div>

      <!-- Khung cuộn ngang/dọc riêng biệt để Sticky cột NGÀY hoạt động chuẩn -->
      <div
        id="as-matrix-scroll-wrap"
        onscroll="window.asHandleLandscapeScroll && window.asHandleLandscapeScroll(this)"
        style="-webkit-overflow-scrolling: touch; background-color: var(--bg-surface);"
        class="flex-1 min-h-0 w-full overflow-auto overscroll-x-contain custom-scroll relative"
      >
        <table
          style="border-collapse: separate; border-spacing: 0; width: max-content; min-width: 100%;"
          class="as-matrix-table select-none table-fixed"
        >
          <thead>
            <tr>
              <th
                style="position: sticky; top: 0; left: 0; z-index: 30; width: 44px; min-width: 44px; max-width: 44px; box-shadow: 2px 0 8px -2px rgba(0, 0, 0, 0.18); background-color: var(--hero-bg); color: #ffffff;"
                class="py-2.5 px-1 text-center font-bold text-[9.5px] uppercase tracking-tight"
              >NGÀY</th>

              ${cols.map(mem => `
                <th
                  style="position: sticky; top: 0; z-index: 20; min-width: ${colMinWidth}px; width: ${colMinWidth}px; background-color: var(--hero-bg); color: #ffffff;"
                  class="as-matrix-th-member font-semibold uppercase text-center py-2.5 px-1 ${compact ? 'text-[9px]' : 'text-[10px]'} truncate"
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
                  <td
                    ondblclick="holdBellActions.openQuickHoldSheet('${dateStr}')"
                    title="Nháy đúp để Giữ lịch nhanh"
                    style="position: sticky; left: 0; z-index: 15; width: 44px; min-width: 44px; max-width: 44px; box-shadow: 2px 0 8px -2px rgba(0, 0, 0, 0.12); border-color: var(--border-subtle); background-color: ${isWeekend ? 'var(--accent-soft)' : 'var(--bg-surface)'}; color: ${isWeekend ? 'var(--accent)' : 'var(--text-primary)'};"
                    class="border-r border-b text-center align-middle font-bold text-[10px] py-1.5 cursor-pointer"
                  >${day}</td>

                  ${cols.map(mem => {
                    const cellShows = matrix[day]?.[mem.id] || [];
                    const first = cellShows[0];
                    const isBusyCell = Boolean(first?.isPersonalBusy);
                    const cls = first?.isHold && !isBusyCell ? 'as-is-hold-cell' : '';

                    const palette = first
                      ? getMatrixCellColors(first.color, Boolean(first.isHold), isBusyCell, isDark)
                      : null;

                    const cellStyle = first
                      ? `${palette.bgStyle} ${palette.accentBar} min-width: ${colMinWidth}px; width: ${colMinWidth}px; border-color: ${palette.borderColor};`
                      : `background-color: var(--bg-surface); min-width: ${colMinWidth}px; width: ${colMinWidth}px; border-color: var(--border-subtle);`;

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
                        class="border-r border-b cursor-pointer px-1 py-1 align-middle text-center h-[30px] sm:h-[32px] transition-opacity hover:opacity-90 ${cls}"
                      >
                        ${first ? (
                          isBusyCell
                            ? `<div style="color: ${palette.textColor};" class="w-full flex items-center justify-center text-center font-bold text-[9px] sm:text-[9.5px] leading-tight truncate">${escapeHtml(busyLabel)}</div>`
                            : cellShows.length === 1
                            ? `<div style="color: ${palette.textColor};" class="w-full flex items-center justify-center text-center font-semibold text-[9px] sm:text-[10px] leading-tight break-words line-clamp-2">${escapeHtml(first.location)}</div>`
                            : `
                              <div class="w-full flex flex-col items-center justify-center gap-0.5 text-center">
                                <span style="background-color: ${palette.badgeBg}; color: ${palette.badgeText};" class="inline-flex items-center justify-center px-1 py-[1px] rounded-[3px] font-bold text-[7px] sm:text-[7.5px] leading-none whitespace-nowrap tracking-tight">
                                  ${cellShows.length} SHOW
                                </span>
                                <div class="w-full space-y-[1px]">
                                  ${cellShows.map((s, k) => `<div style="color: ${palette.textColor};" class="font-semibold text-[8px] sm:text-[8.5px] leading-tight truncate text-center">${k + 1}. ${escapeHtml(s.location)}</div>`).join('')}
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
