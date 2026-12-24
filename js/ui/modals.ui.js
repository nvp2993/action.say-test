import { state } from '../state/store.js';
import { ROLE_OPTIONS } from '../config/constants.js';
import { escapeHtml, getMember, formatDayMonth, buildVietQrUrl, getBankName, formatCompactMoneyPlain, expandContiguousDates, formatShowDatesSmart } from '../utils/helpers.js';
import { getBusyMembersMap, getVisiblePartnerText } from '../services/show.service.js';
import { getCombinedCtpShows, ensureOwnerFinRecord, calculateOwnerShowMetrics } from '../services/finance.service.js';

const M_SVG = {
  warn: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  bell: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  plus: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`,
  copy: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  camera: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  trash: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  check: `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
  calendar: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-slate-400 shrink-0 pointer-events-none"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>`
};

function formatIsoToDmy(isoStr) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '--/--/----';
  return `${String(m[3]).padStart(2, '0')}/${String(m[2]).padStart(2, '0')}/${m[1]}`;
}

function getShortMemberLabel(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0].charAt(0).toUpperCase();
    const second = parts[1].charAt(0).toUpperCase() + parts[1].slice(1);
    return `${first}.${second}`;
  }
  return parts[0] || '';
}

function getMemberInitials(m) {
  const parts = String(m?.name || m?.shortLabel || 'AS').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
  }
  return String(m?.shortLabel || m?.name || 'AS').slice(0, 2).toUpperCase();
}

function readSavedAvatarsMap() {
  try {
    return JSON.parse(localStorage.getItem('as_member_avatars_2026') || '{}') || {};
  } catch {
    return {};
  }
}

function readSavedJoinYearsMap() {
  try {
    return JSON.parse(localStorage.getItem('as_member_join_years_2026') || '{}') || {};
  } catch {
    return {};
  }
}

function renderModalHeaderHtml({ badge = '', title = '', subtitle = '', onClose = '', tone = 'light' }) {
  const badgeStyle = tone === 'amber'
    ? 'background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: #ffffff;'
    : tone === 'rose'
    ? 'background: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%); color: #ffffff;'
    : 'background: var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%)); color: #ffffff;';

  return `
    <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="flex items-center justify-between gap-2.5 px-5 py-3.5 border-b shrink-0">
      <div class="flex items-center gap-3 min-w-0">
        ${badge ? `<span style="${badgeStyle}" class="px-2.5 py-1 rounded-full text-[9.5px] font-extrabold uppercase tracking-wide shrink-0">${escapeHtml(badge)}</span>` : ''}
        <div class="min-w-0">
          <h3 style="color: var(--text-primary);" class="font-extrabold text-[14.5px] leading-tight truncate">${escapeHtml(title)}</h3>
          ${subtitle ? `<p style="color: var(--text-secondary);" class="text-[11px] font-medium mt-0.5 truncate">${subtitle}</p>` : ''}
        </div>
      </div>
      <button
        type="button"
        onclick="${onClose}"
        aria-label="Đóng"
        style="background-color: var(--bg-surface); color: var(--text-secondary);"
        class="w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer border-0 transition hover:opacity-80"
      >${M_SVG.close}</button>
    </div>
  `;
}

function renderModalShellHtml({
  onBackdropClick = '',
  maxWidthCls = 'max-w-md',
  headerHtml = '',
  bodyHtml = '',
  footerHtml = '',
  bodyNoPadding = false,
  alwaysCenter = false,
  noAnim = false,
  fixedMobileHeight = false
}) {
  const bodyWrapCls = bodyNoPadding
    ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
    : 'flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-4 sm:p-5 space-y-3.5';

  const backdropAlignCls = alwaysCenter
    ? 'items-center p-3 sm:p-4'
    : 'items-end sm:items-center p-0 sm:p-4';

  const sheetRadiusCls = alwaysCenter
    ? 'rounded-[22px] max-h-[88dvh]'
    : 'rounded-t-[26px] sm:rounded-[22px] max-h-[92dvh]';

  const mobileHeightStyle = fixedMobileHeight
    ? 'height: min(76dvh, 620px); min-height: 460px;'
    : '';

  return `
    <style>
      @keyframes asBackdropFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes asSheetSlideUp {
        from { opacity: 0; transform: translate3d(0, 32px, 0) scale(0.98); }
        to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
      }
      .as-backdrop-anim { animation: asBackdropFadeIn 0.2s ease-out both; }
      .as-sheet-slide-up { animation: asSheetSlideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1) both; }
      @media (min-width: 768px) {
        .as-form-modal-sheet {
          height: min(82dvh, 680px);
          min-height: 520px;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .as-backdrop-anim, .as-sheet-slide-up { animation: none !important; }
      }
    </style>
    <div
      ${onBackdropClick ? `onclick="${onBackdropClick}"` : ''}
      style="font-family: var(--app-font);${noAnim ? ' animation: none !important;' : ''}"
      class="as-backdrop-anim fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-center ${backdropAlignCls} tabular-nums"
    >
      <div
        onclick="event.stopPropagation()"
        style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.45);${mobileHeightStyle}${noAnim ? ' animation: none !important;' : ''}"
        class="as-sheet-slide-up as-form-modal-sheet ios-sheet w-full ${maxWidthCls} ${sheetRadiusCls} flex flex-col overflow-hidden text-[12px]"
      >
        ${headerHtml}
        <div style="-webkit-overflow-scrolling: touch; background-color: var(--bg-elevated);" class="${bodyWrapCls}">
          ${bodyHtml}
        </div>
        ${footerHtml ? `
          <div style="padding-bottom: max(12px, env(safe-area-inset-bottom)); background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="as-modal-footer-bar px-4 sm:px-5 pt-3 border-t shrink-0">
            ${footerHtml}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function renderSplitMiniCalendarHtml(f) {
  const cursor = f.splitPickerCursor || f.startDate || new Date().toISOString().slice(0, 10);
  const [y, m] = cursor.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const firstDow = new Date(y, m - 1, 1).getDay();
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;
  const pickedSet = new Set(Array.isArray(f.activeDates) ? f.activeDates : []);
  const sortedDates = Array.from(pickedSet).sort();

  const cells = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(`<span class="h-7"></span>`);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isSelected = pickedSet.has(iso);
    cells.push(`
      <button
        type="button"
        onclick="appActions.toggleSplitDateInForm('${iso}')"
        style="${isSelected ? 'background: var(--accent-grad); color: #ffffff; font-weight: 800;' : 'background-color: var(--bg-surface); color: var(--text-primary); font-weight: 600;'}"
        class="h-7 rounded-[8px] border-0 text-[11px] transition cursor-pointer flex items-center justify-center"
      >${d}</button>
    `);
  }

  return `
    <div style="background-color: var(--bg-subtle);" class="p-3 rounded-[14px] space-y-2">
      <div class="flex items-center justify-between px-0.5">
        <button type="button" onclick="appActions.shiftSplitCalendarMonth(-1)" style="background-color: var(--bg-surface); color: var(--text-primary);" class="w-7 h-7 rounded-[8px] border-0 text-xs font-bold cursor-pointer">‹</button>
        <span style="color: var(--text-primary);" class="text-[11.5px] font-extrabold">Tháng ${m} / ${y}</span>
        <button type="button" onclick="appActions.shiftSplitCalendarMonth(1)" style="background-color: var(--bg-surface); color: var(--text-primary);" class="w-7 h-7 rounded-[8px] border-0 text-xs font-bold cursor-pointer">›</button>
      </div>
      <div style="color: var(--text-muted);" class="grid grid-cols-7 gap-1 text-center text-[9.5px] font-bold">
        <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span style="color: var(--danger);">CN</span>
      </div>
      <div class="grid grid-cols-7 gap-1">${cells.join('')}</div>
      <div style="border-color: var(--border-subtle);" class="pt-2 border-t flex flex-wrap items-center gap-1">
        ${sortedDates.map(iso => `
          <button type="button" onclick="appActions.toggleSplitDateInForm('${iso}')" style="background-color: var(--accent-soft); color: var(--accent);" class="h-6 px-2 rounded-full border-0 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer">
            <span>${escapeHtml(formatDayMonth(iso))}</span><span class="text-[8.5px]">✕</span>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

export function renderToastHtml() {
  if (!state.toast) return '';
  const isErr = state.toast.type === 'error';
  return `
    <div style="font-family: var(--app-font); bottom: calc(76px + env(safe-area-inset-bottom, 0px));" class="fixed left-1/2 -translate-x-1/2 z-[70] pointer-events-none px-3 w-full max-w-sm flex justify-center">
      <div style="${isErr ? 'background-color: #dc2626; color: #ffffff;' : 'background-color: var(--hero-bg, #141416); color: #ffffff;'}" class="px-4 py-2 rounded-full text-[11.5px] font-bold shadow-xl">
        ${escapeHtml(state.toast.message || '')}
      </div>
    </div>
  `;
}

/**
 * Màn hình Đăng nhập (Chọn nhân sự + Nhập mã PIN 4 số)
 * Đồng bộ hoàn toàn hệ màu Obsidian + Sunset Coral và Light/Dark Mode
 */
export function renderPinModalHtml() {
  const pm = state.pinModal || { step: 'select', selectedId: null, pinInput: '', error: '', loading: false };
  const savedAvatars = readSavedAvatarsMap();
  const membersList = Array.isArray(state.members) ? state.members : [];
  const customLogo =
    state.customLogoDataUrl ||
    state.customLogoUrl ||
    state.studioLogoUrl ||
    (() => {
      try {
        return localStorage.getItem('as_custom_logo_2026') || '';
      } catch {
        return '';
      }
    })();

  const logoSrc =
    customLogo &&
    (customLogo.startsWith('data:image/') ||
      customLogo.startsWith('http://') ||
      customLogo.startsWith('https://') ||
      customLogo.startsWith('./') ||
      customLogo.startsWith('/'))
      ? customLogo
      : './assets/logo.png';

  const fallbackLogoSvg = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%23141416%27/%3E%3Ctext x=%2732%27 y=%2740%27 text-anchor=%27middle%27 font-family=%27Arial,sans-serif%27 font-weight=%27900%27 font-size=%2722%27 fill=%27%23fb923c%27%3EA%C3%97S%3C/text%3E%3C/svg%3E";

  const renderTileArt = (m, isPinCard = false) => {
    const prof = state.memberProfiles?.[m.id] || {};
    const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
    if (av) {
      return `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" loading="lazy" decoding="async" class="w-full h-full object-cover block" />`;
    }
    const bgTop = m.bg || '#27272a';
    return `
      <div style="background: linear-gradient(155deg, ${bgTop} 0%, #101013 145%); color: ${m.text || '#ffffff'};" class="w-full h-full flex items-center justify-center">
        <span class="${isPinCard ? 'text-2xl' : 'text-[13px] sm:text-[15px] md:text-[17px] -mt-1.5 sm:-mt-2'} font-black tracking-tight">${escapeHtml(getMemberInitials(m))}</span>
      </div>
    `;
  };

  const renderMemberTile = (m, idx) => `
    <button
      type="button"
      onclick="appActions.chooseMemberForPin('${escapeHtml(m.id)}')"
      class="as-pin-crew-tile aspect-square w-full cursor-pointer text-left group"
    >
      ${renderTileArt(m, false)}
      <span class="pointer-events-none absolute top-1 left-1 sm:top-1.5 sm:left-1.5 px-1 sm:px-1.5 py-[1.5px] sm:py-[2px] rounded-[4px] sm:rounded-[5px] bg-black/55 backdrop-blur-[2px] text-white/90 text-[6.5px] sm:text-[7.5px] md:text-[8px] font-mono font-bold leading-none">#${String(idx + 1).padStart(2, '0')}</span>
      <div class="pointer-events-none absolute inset-x-0 bottom-0 pt-4 pb-1 px-1.5 sm:pt-6 sm:pb-1.5 sm:px-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
        <span class="block text-[9px] sm:text-[10.5px] md:text-[11px] font-extrabold text-white tracking-tight truncate">${escapeHtml(m.name)}</span>
      </div>
    </button>
  `;

  const renderInlinePinHtml = () => {
    const m = getMember(pm.selectedId) || { id: pm.selectedId, name: 'Nhân sự', bg: '#27272a', text: '#ffffff' };
    const memIdx = membersList.findIndex(item => item.id === pm.selectedId);
    const curPin = String(pm.pinInput || '');
    const len = curPin.length;

    return `
      <div class="as-pin-fade flex-1 flex flex-col justify-between min-h-[290px] md:min-h-0">
        <div class="flex items-center justify-between gap-3 pb-3.5 mb-3 border-b" style="border-color: var(--border-subtle);">
          <button
            type="button"
            onclick="appActions.backToSelectMemberPin()"
            style="color: var(--text-secondary);"
            class="inline-flex items-center gap-1.5 text-[11.5px] font-bold hover:opacity-80 cursor-pointer transition bg-transparent border-0 p-0"
          >
            <span style="color: var(--accent);">←</span>
            <span>Chọn nhân sự khác</span>
          </button>
          ${memIdx >= 0 ? `<span style="background-color: var(--bg-subtle); color: var(--text-muted);" class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold">#${String(memIdx + 1).padStart(2, '0')}</span>` : ''}
        </div>

        <div class="my-auto py-3 flex flex-col items-center text-center space-y-5">
          <div class="flex flex-col items-center gap-2.5">
            <div class="w-[82px] h-[82px] md:w-[92px] md:h-[92px] rounded-[22px] p-[2.5px] shrink-0 shadow-lg" style="background: var(--accent-grad);">
              <div class="w-full h-full rounded-[19.5px] overflow-hidden bg-zinc-900">
                ${renderTileArt(m, true)}
              </div>
            </div>
            <div class="space-y-0.5">
              <div style="color: var(--text-primary);" class="font-black text-[18px] md:text-[20px] uppercase tracking-tight leading-tight">${escapeHtml(m.name)}</div>
              <div style="color: var(--text-muted);" class="text-[11.5px] font-medium">Nhập mã PIN 4 số để tiếp tục</div>
            </div>
          </div>

          <div class="relative inline-flex items-center gap-2.5 md:gap-3">
            ${[0, 1, 2, 3].map(i => {
              const filled = i < len;
              const isCurrent = i === Math.min(len, 3);
              const slotStateCls = pm.error
                ? 'is-error'
                : filled
                  ? 'is-filled'
                  : isCurrent
                    ? 'is-current'
                    : '';
              return `
                <div data-pin-slot="${i}" class="as-pin-slot ${slotStateCls}">
                  <span data-pin-dot="1" class="as-pin-dot ${filled ? 'is-filled' : ''}"></span>
                </div>
              `;
            }).join('')}

            <input
              id="as-inline-pin-field"
              type="password"
              inputmode="numeric"
              maxlength="4"
              autocomplete="one-time-code"
              aria-label="Nhập mã PIN 4 số"
              value="${escapeHtml(curPin)}"
              oninput="const c=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=c;document.querySelectorAll('[data-pin-slot]').forEach((slot,i)=>{const f=i<c.length;const cur=i===Math.min(c.length,3);slot.className='as-pin-slot '+(f?'is-filled':cur?'is-current':'');const dot=slot.querySelector('[data-pin-dot]');if(dot)dot.className='as-pin-dot '+(f?'is-filled':'');});appActions.handleNativePinInput(c);"
              autofocus
              class="absolute inset-0 w-full h-full opacity-0 cursor-text"
            />
          </div>

          <div class="min-h-[24px] flex items-center justify-center">
            ${pm.error
              ? `<span style="background-color: var(--danger-soft); color: var(--danger);" class="px-3 py-1 rounded-full text-[11px] font-bold">${escapeHtml(pm.error)}</span>`
              : pm.loading
                ? `<span style="color: var(--accent);" class="inline-flex items-center gap-1.5 text-[11.5px] font-bold"><span style="background-color: var(--accent);" class="w-2 h-2 rounded-full animate-pulse"></span>Đang xác thực mã PIN...</span>`
                : `<span style="color: var(--text-muted);" class="text-[11px] font-medium">Chạm vào các ô để nhập mật khẩu</span>`
            }
          </div>
        </div>

        <div class="pt-3 border-t flex items-center justify-center" style="border-color: var(--border-subtle);">
          <span style="color: var(--text-muted);" class="text-[10.5px] font-medium">Tự động đăng nhập khi đủ 4 chữ số</span>
        </div>
      </div>
    `;
  };

  const isPinStep = pm.step === 'pin' && Boolean(pm.selectedId);

  return `
    <style>
      .as-pin-sidebar-obsidian {
        background:
          radial-gradient(circle at 14% 12%, rgba(249, 115, 22, 0.24), transparent 46%),
          radial-gradient(circle at 88% 92%, rgba(220, 38, 38, 0.16), transparent 44%),
          linear-gradient(155deg, #1b1b20 0%, #101013 62%, #181316 100%);
      }
      .as-pin-stage-canvas {
        background-color: var(--bg-canvas);
        background-image:
          radial-gradient(circle at 88% 12%, rgba(249, 115, 22, 0.09), transparent 42%),
          radial-gradient(circle at 10% 88%, rgba(220, 38, 38, 0.06), transparent 42%);
      }
      .as-pin-crew-tile {
        position: relative;
        border-radius: 11px;
        overflow: hidden;
        border: 1px solid var(--border-subtle);
        background-color: var(--bg-subtle);
        box-shadow: 0 6px 14px -8px rgba(0, 0, 0, 0.35);
        transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
      }
      @media (min-width: 640px) {
        .as-pin-crew-tile {
          border-radius: 14px;
        }
      }
      .as-pin-crew-tile:hover {
        transform: translateY(-2px);
        border-color: rgba(249, 115, 22, 0.55);
        box-shadow: 0 14px 26px -12px rgba(234, 88, 12, 0.38), 0 0 0 2px rgba(249, 115, 22, 0.25);
      }
      .as-pin-crew-tile:active {
        transform: scale(0.96);
      }
      .as-pin-slot {
        width: 48px;
        height: 52px;
        border-radius: 14px;
        background-color: var(--bg-subtle);
        border: 1.5px solid var(--border-default);
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
      }
      @media (min-width: 768px) {
        .as-pin-slot {
          width: 56px;
          height: 58px;
          border-radius: 16px;
        }
      }
      .as-pin-slot.is-current {
        border-color: var(--text-muted);
      }
      .as-pin-slot.is-filled {
        background-color: var(--accent-soft);
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.14);
      }
      .as-pin-slot.is-error {
        background-color: var(--danger-soft);
        border-color: var(--danger);
      }
      .as-pin-dot {
        width: 10px;
        height: 10px;
        border-radius: 9999px;
        background-color: var(--border-default);
        transform: scale(0.75);
        transition: all 0.15s ease;
      }
      .as-pin-dot.is-filled {
        background: var(--accent-grad);
        transform: scale(1);
      }
      @keyframes asPinFadeSlide {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .as-pin-fade {
        animation: asPinFadeSlide 0.2s cubic-bezier(0.16, 1, 0.3, 1) both;
      }
    </style>

    <div
      style="font-family: var(--app-font); padding-bottom: env(safe-area-inset-bottom); background-color: var(--bg-canvas);"
      class="fixed inset-0 w-screen h-[100dvh] z-50 flex flex-col md:grid md:grid-cols-[360px_minmax(0,1fr)] lg:grid-cols-[430px_minmax(0,1fr)] overflow-hidden tabular-nums"
    >
      <!-- Cột trái: Obsidian Brand Panel -->
      <aside
        style="padding-top: max(16px, env(safe-area-inset-top));"
        class="as-pin-sidebar-obsidian relative z-10 text-white px-5 pb-3.5 md:p-9 lg:p-11 flex flex-col justify-between gap-2.5 md:gap-6 border-b md:border-b-0 md:border-r border-white/10 shrink-0 overflow-hidden"
      >
        <span aria-hidden="true" class="pointer-events-none select-none absolute -right-5 -top-4 text-[108px] md:text-[148px] font-black tracking-tighter leading-none text-white/[0.04] rotate-[16deg]">A×S</span>

        <div class="relative z-10 flex items-center justify-between gap-2">
          <div class="flex items-center gap-3 min-w-0">
            <img
              data-brand-logo="true"
              src="${escapeHtml(logoSrc)}"
              onerror="this.onerror=null;this.src='${fallbackLogoSvg}';"
              alt="Action x Say"
              class="w-10 h-10 md:w-12 md:h-12 rounded-[12px] border border-white/15 object-cover shrink-0 bg-zinc-900 shadow-md"
            />
            <div class="min-w-0 leading-tight">
              <div class="text-[12.5px] md:text-[14px] font-extrabold uppercase tracking-[0.14em] text-white truncate">ACTION × SAY</div>
              <div class="text-[9.5px] font-bold uppercase tracking-[0.16em]" style="color: #fb923c;">Crew Portal · ${state.selectedYear || 2026}</div>
            </div>
          </div>

          <button
            type="button"
            onclick="appActions.enterBackendPortal()"
            class="md:hidden h-7 px-2.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold text-orange-300 cursor-pointer transition shrink-0"
          >Admin</button>
        </div>

        <div class="relative z-10 space-y-1.5 md:space-y-3.5 md:my-auto">
          <div class="w-8 md:w-10 h-[3px] rounded-full" style="background: var(--accent-grad);"></div>
          <h1 class="text-[20px] md:text-[34px] lg:text-[38px] font-black tracking-tight leading-[1.12] text-white">
            <span class="md:hidden">Chọn hồ sơ <span style="color: #fb923c;">của bạn</span>.</span>
            <span class="hidden md:inline">Chọn hồ sơ<br/><span style="color: #fb923c;">của bạn</span>.</span>
          </h1>
          <p class="text-[11.5px] md:text-[13.5px] text-zinc-400 leading-relaxed md:max-w-[300px]">
            Chạm vào ảnh đại diện và nhập mã PIN 4 số để vào lịch chạy show &amp; công nợ.
          </p>
        </div>

        <div class="relative z-10 hidden md:flex items-center justify-between pt-4 border-t border-white/10 text-[11.5px] text-zinc-400">
          <span>Ekip <b class="text-white">${membersList.length}</b> thành viên</span>
          <button
            type="button"
            onclick="appActions.enterBackendPortal()"
            class="h-8 px-3.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-orange-300 cursor-pointer transition"
          >Admin →</button>
        </div>
      </aside>

      <!-- Cột phải: Stage chọn nhân sự / nhập PIN đồng bộ Light & Dark Mode -->
      <section class="as-pin-stage-canvas relative flex-1 min-h-0 flex flex-col justify-between overflow-y-auto custom-scroll">
        <div class="pointer-events-none select-none absolute -right-3 bottom-4 leading-none tracking-tighter text-[76px] md:text-[152px] font-black uppercase opacity-[0.035]" style="color: var(--text-primary);">CREW</div>

        <div class="relative z-10 flex-1 flex flex-col justify-center items-center px-3.5 sm:px-6 md:px-10 py-3.5 md:py-10">
          <div
            style="background-color: var(--bg-elevated); border: 1px solid var(--border-default); box-shadow: var(--shadow-card); color: var(--text-primary);"
            class="w-full max-w-[640px] rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-6 md:p-7 flex flex-col"
          >
            ${isPinStep ? renderInlinePinHtml() : `
              <div class="flex items-center justify-between gap-3 pb-2.5 mb-3 sm:pb-3.5 sm:mb-4 border-b" style="border-color: var(--border-subtle);">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-2 h-2 rounded-full shrink-0" style="background: var(--accent-grad);"></span>
                  <span class="text-[11px] sm:text-[11.5px] font-extrabold uppercase tracking-[0.12em] truncate">Danh sách nhân sự</span>
                </div>
                <span style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[10.5px] font-bold shrink-0">${membersList.length} hồ sơ</span>
              </div>

              <div class="grid grid-cols-4 md:grid-cols-5 gap-2 sm:gap-3">
                ${membersList.map((m, idx) => renderMemberTile(m, idx)).join('')}
              </div>
            `}
          </div>
        </div>

        <div class="md:hidden relative z-10 px-5 py-2.5 border-t flex items-center justify-between text-[10.5px] font-semibold shrink-0" style="border-color: var(--border-subtle); color: var(--text-muted);">
          <span>Ekip ${membersList.length} thành viên</span>
          <span>Action × Say</span>
        </div>
      </section>
    </div>
  `;
}

export function renderFormModalHtml() {
  const f = state.formModal;
  if (!f) return '';
  const isEdit = f.mode === 'edit';
  const step = Math.min(4, Math.max(1, Number(f.step) || 1));
  const isSplit = f.dateMode === 'split';
  const activeDates = isSplit
    ? Array.from(new Set(f.activeDates || [])).sort()
    : expandContiguousDates(f.startDate, f.endDate || f.startDate);
  const busyMap = activeDates.length
    ? getBusyMembersMap(activeDates[0], activeDates[activeDates.length - 1], isEdit ? f.showId : null, activeDates, f.memberDates)
    : {};
  const stripLeadingEmoji = (txt) => String(txt || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  const savedAvatars = readSavedAvatarsMap();

  const sortedMembers = [...(state.members || [])].sort((a, b) =>
    String(a?.name || '').localeCompare(String(b?.name || ''), 'vi')
  );
  const alphaOrderMap = new Map(sortedMembers.map((m, idx) => [m.id, idx]));
  const selectedIds = [...(f.memberIds || [])].sort(
    (a, b) => (alphaOrderMap.get(a) ?? 999) - (alphaOrderMap.get(b) ?? 999)
  );
  const conflictCount = selectedIds.filter(mid => (busyMap[mid] || []).length > 0).length;
  const externalCrewList = Array.isArray(f.externalCrew) ? f.externalCrew : [];
  const ownerObj = getMember(f.ownerId) || sortedMembers[0] || { name: '-' };
  const noAnim = !f._animateIn;
  if (f._animateIn) f._animateIn = false;

  const setStepJs = (target) => `appActions.goToFormStep(${target})`;

  const STEPS = [
    { id: 1, title: 'Thông tin', desc: 'Địa điểm & chủ show', icon: 'fa-location-dot' },
    { id: 2, title: 'Thời gian', desc: 'Liên tục / cách ngày', icon: 'fa-calendar-days' },
    { id: 3, title: 'Nhân sự', desc: 'Ekip & vai trò', icon: 'fa-users' },
    { id: 4, title: 'Xác nhận', desc: 'Kiểm tra & chốt', icon: 'fa-circle-check' }
  ];

  const pct = Math.round((step / 4) * 100);

  const verticalStepperHtml = STEPS.map(s => {
    const isDone = s.id < step;
    const isActive = s.id === step;
    return `
      <button
        type="button"
        onclick="${setStepJs(s.id)}"
        class="w-full p-2.5 rounded-[13px] flex items-center gap-3 text-left cursor-pointer transition border-0"
        style="background-color: ${isActive ? 'var(--bg-surface)' : 'transparent'}; box-shadow: ${isActive ? '0 6px 18px -10px rgba(0,0,0,0.18)' : 'none'};"
      >
        <span
          class="w-9 h-9 rounded-[10px] flex items-center justify-center text-[13px] shrink-0 transition"
          style="background: ${isActive ? 'var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%))' : isDone ? 'rgba(22,163,74,0.12)' : 'var(--bg-surface)'}; color: ${isActive ? '#fff' : isDone ? '#16a34a' : 'var(--text-muted)'};"
        >
          <i class="fa-solid ${isDone ? 'fa-check' : s.icon}"></i>
        </span>
        <span class="min-w-0 leading-tight">
          <span class="block text-[12.5px] font-bold truncate" style="color: ${isActive || isDone ? 'var(--text-primary)' : 'var(--text-secondary)'};">${s.title}</span>
          <span class="block text-[10.5px] truncate mt-0.5" style="color: var(--text-muted);">${s.desc}</span>
        </span>
      </button>
    `;
  }).join('');

  const mobileStepperHtml = STEPS.map(s => {
    const isDone = s.id < step;
    const isActive = s.id === step;
    return `
      <button type="button" onclick="${setStepJs(s.id)}" class="space-y-1 text-left bg-transparent border-0 p-0 cursor-pointer">
        <div class="h-1 rounded-full" style="background: ${isActive ? 'var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%))' : isDone ? '#16a34a' : 'var(--bg-subtle)'};"></div>
        <div class="text-[9.5px] font-bold truncate" style="color: ${isActive ? 'var(--accent)' : isDone ? '#16a34a' : 'var(--text-muted)'};">${s.title}</div>
      </button>
    `;
  }).join('');

  const errHtml = f.error ? `
    <div id="as-form-error-banner" class="px-3 py-2 rounded-[10px] bg-[#fff1f2] text-[#be123c] font-semibold text-[11px] flex items-center gap-1.5">
      <span class="shrink-0">${M_SVG.warn}</span>
      <span class="truncate">${escapeHtml(f.error)}</span>
    </div>
  ` : '';

  const step1Html = `
    <div class="space-y-3.5">
      ${errHtml}
      <div class="flex items-baseline justify-between gap-2">
        <h2 class="text-[19px] sm:text-[21px] font-extrabold tracking-tight" style="color: var(--text-primary);">${isEdit ? 'Sửa show' : 'Tạo show mới'}</h2>
        <span class="text-[11px] font-bold truncate" style="color: var(--accent);">Chủ show: ${escapeHtml(ownerObj.name)}</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="space-y-1">
          <label class="text-[11px] font-bold" style="color: var(--text-secondary);">Địa điểm <span class="text-[#e11d48]">*</span></label>
          <input
            id="as-form-location-input"
            type="text"
            value="${escapeHtml(f.location || '')}"
            oninput="appActions.updateFormField('location', this.value)"
            placeholder="VD: Hồ Tràm, Đà Nẵng..."
            style="background-color: var(--bg-subtle); color: var(--text-primary);"
            class="w-full h-10 px-3.5 rounded-[12px] text-[12.5px] font-semibold border-0 focus:outline-none"
          />
        </div>

        <div class="space-y-1">
          <div class="flex items-center justify-between gap-2">
            <label class="text-[11px] font-bold truncate" style="color: var(--text-secondary);">Đối tác</label>
            <label class="inline-flex items-center gap-1 text-[10.5px] font-semibold cursor-pointer select-none whitespace-nowrap shrink-0" style="color: var(--text-muted);">
              <input type="checkbox" ${f.hidePartner ? 'checked' : ''} onchange="appActions.updateFormField('hidePartner', this.checked)" class="rounded accent-[#ea580c]" />
              <span>Ẩn</span>
            </label>
          </div>
          <input
            type="text"
            value="${escapeHtml(f.partner || '')}"
            oninput="appActions.updateFormField('partner', this.value)"
            placeholder="Tên khách / công ty..."
            style="background-color: var(--bg-subtle); color: var(--text-primary);"
            class="w-full h-10 px-3.5 rounded-[12px] text-[12.5px] font-semibold border-0 focus:outline-none"
          />
        </div>
      </div>

      <div class="space-y-1.5 pt-0.5">
        <label class="text-[11px] font-bold" style="color: var(--text-secondary);">Chủ show</label>
        <div class="grid grid-rows-2 grid-flow-col auto-cols-max gap-2 overflow-x-auto no-scrollbar py-0.5" style="-webkit-overflow-scrolling: touch; touch-action: pan-x;">
          ${sortedMembers.map(m => {
            const active = f.ownerId === m.id;
            const prof = state.memberProfiles?.[m.id] || {};
            const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
            return `
              <button
                type="button"
                onclick="appActions.updateFormField('ownerId', '${escapeHtml(m.id)}')"
                title="${escapeHtml(m.name)}"
                class="w-[56px] flex flex-col items-center gap-1 bg-transparent border-0 p-0 cursor-pointer transition shrink-0"
              >
                <span class="relative w-[36px] h-[36px] rounded-[11px] overflow-hidden inline-flex items-center justify-center shrink-0" style="${active ? 'box-shadow: 0 0 0 2px var(--accent);' : 'box-shadow: inset 0 0 0 1px var(--border-default);'} background:${av ? 'transparent' : (m.bg || '#334155')}; color:${m.text || '#ffffff'};">
                  ${av
                    ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover block" />`
                    : `<span class="text-[10px] font-extrabold">${escapeHtml(getMemberInitials(m))}</span>`
                  }
                  ${active ? `<span class="absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full text-white text-[8px] font-black flex items-center justify-center" style="background: var(--accent-grad);">✓</span>` : ''}
                </span>
                <span class="w-full px-1 py-[2px] rounded-[6px] text-[9px] font-extrabold truncate leading-tight text-center" style="background:${active ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; color:${active ? 'var(--accent)' : 'var(--text-secondary)'};">${escapeHtml(getShortMemberLabel(m.name))}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  const step2Html = `
    <div class="space-y-4">
      ${errHtml}
      <div>
        <div class="text-[10.5px] font-bold uppercase tracking-[0.14em]" style="color: var(--accent);">Bước 2 — Thời gian</div>
        <h2 class="text-[20px] sm:text-[22px] font-extrabold tracking-tight mt-0.5" style="color: var(--text-primary);">Chọn lịch chạy show.</h2>
        <p class="text-[11.5px] mt-0.5" style="color: var(--text-secondary);">Hỗ trợ chọn khoảng ngày liên tục hoặc chọn lẻ nhiều ngày.</p>
      </div>

      <div class="inline-flex p-1 rounded-[12px] text-[12px] font-bold" style="background-color: var(--bg-subtle);">
        <button type="button" onclick="appActions.setFormDateMode('range')" class="px-4 py-1.5 rounded-[9px] border-0 cursor-pointer transition" style="background:${!isSplit ? 'var(--bg-surface)' : 'transparent'}; color:${!isSplit ? 'var(--text-primary)' : 'var(--text-muted)'};">Liên tục</button>
        <button type="button" onclick="appActions.setFormDateMode('split')" class="px-4 py-1.5 rounded-[9px] border-0 cursor-pointer transition" style="background:${isSplit ? 'var(--bg-surface)' : 'transparent'}; color:${isSplit ? 'var(--text-primary)' : 'var(--text-muted)'};">Cách ngày</button>
      </div>

      ${isSplit ? renderSplitMiniCalendarHtml(f) : `
        <div class="grid grid-cols-2 gap-2.5">
          <label title="Chọn ngày bắt đầu" style="background-color: var(--bg-subtle);" class="relative flex items-center justify-between h-11 px-3.5 rounded-[12px] min-w-0 cursor-pointer transition select-none">
            <span class="min-w-0">
              <span style="color: var(--text-muted);" class="block text-[9.5px] font-bold uppercase leading-none">Từ ngày</span>
              <span id="form-start-dmy" style="color: var(--text-primary);" class="text-[12.5px] font-extrabold tracking-tight tabular-nums whitespace-nowrap">${escapeHtml(formatIsoToDmy(f.startDate || ''))}</span>
            </span>
            ${M_SVG.calendar}
            <input
              type="date"
              value="${escapeHtml(f.startDate || '')}"
              onchange="const p=this.value.split('-');const el=document.getElementById('form-start-dmy');if(el&&p.length===3)el.textContent=p[2]+'/'+p[1]+'/'+p[0];appActions.updateFormField('startDate', this.value)"
              class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
          </label>
          <label title="Chọn ngày kết thúc" style="background-color: var(--bg-subtle);" class="relative flex items-center justify-between h-11 px-3.5 rounded-[12px] min-w-0 cursor-pointer transition select-none">
            <span class="min-w-0">
              <span style="color: var(--text-muted);" class="block text-[9.5px] font-bold uppercase leading-none">Đến ngày</span>
              <span id="form-end-dmy" style="color: var(--text-primary);" class="text-[12.5px] font-extrabold tracking-tight tabular-nums whitespace-nowrap">${escapeHtml(formatIsoToDmy(f.endDate || f.startDate || ''))}</span>
            </span>
            ${M_SVG.calendar}
            <input
              type="date"
              min="${escapeHtml(f.startDate || '')}"
              value="${escapeHtml(f.endDate || f.startDate || '')}"
              onchange="const p=this.value.split('-');const el=document.getElementById('form-end-dmy');if(el&&p.length===3)el.textContent=p[2]+'/'+p[1]+'/'+p[0];appActions.updateFormField('endDate', this.value)"
              class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
          </label>
        </div>
      `}

      <div class="rounded-[14px] p-3.5 flex items-center justify-between text-[12px]" style="background-color: var(--accent-soft); color: var(--accent);">
        <span class="font-semibold">Tổng thời lượng dự kiến</span>
        <span class="font-extrabold">${activeDates.length} ngày chạy</span>
      </div>
    </div>
  `;

  const step3Html = `
    <div class="space-y-3.5">
      ${errHtml}
      <div class="flex items-start justify-between gap-2">
        <div>
          <div class="text-[10.5px] font-bold uppercase tracking-[0.14em]" style="color: var(--accent);">Bước 3 — Nhân sự</div>
          <h2 class="text-[20px] sm:text-[22px] font-extrabold tracking-tight mt-0.5" style="color: var(--text-primary);">Phân công ekip.</h2>
        </div>
        <div class="flex items-center gap-1.5 shrink-0 pt-2">
          <button type="button" onclick="appActions.selectOnlyMeInForm()" style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="h-6 px-2.5 rounded-full border-0 text-[10px] font-bold cursor-pointer">Chỉ mình tôi</button>
          <button type="button" onclick="appActions.selectAllMembersInForm()" style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="h-6 px-2.5 rounded-full border-0 text-[10px] font-bold cursor-pointer">Cả ekip</button>
        </div>
      </div>

      <div class="grid grid-rows-2 grid-flow-col auto-cols-max gap-2 overflow-x-auto no-scrollbar py-0.5" style="-webkit-overflow-scrolling: touch; touch-action: pan-x;">
        ${sortedMembers.map(m => {
          const picked = selectedIds.includes(m.id);
          const busyShows = busyMap[m.id] || [];
          const hasConflict = busyShows.length > 0;
          const prof = state.memberProfiles?.[m.id] || {};
          const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
          return `
            <button
              type="button"
              onclick="appActions.toggleFormMember('${escapeHtml(m.id)}')"
              title="${escapeHtml(m.name)}${hasConflict ? ` (Trùng: ${escapeHtml(busyShows.join(', '))})` : ''}"
              class="relative w-[56px] flex flex-col items-center gap-1 bg-transparent border-0 p-0 cursor-pointer transition shrink-0"
            >
              <span class="relative w-[36px] h-[36px] rounded-[11px] overflow-hidden inline-flex items-center justify-center shrink-0" style="${picked ? 'box-shadow: 0 0 0 2px var(--accent);' : 'box-shadow: inset 0 0 0 1px var(--border-default);'} background:${av ? 'transparent' : (m.bg || '#334155')}; color:${m.text || '#ffffff'};">
                ${av
                  ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover block" />`
                  : `<span class="text-[10px] font-extrabold">${escapeHtml(getMemberInitials(m))}</span>`
                }
                ${picked ? `<span class="absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full text-white text-[8px] font-black flex items-center justify-center" style="background: var(--accent-grad);">✓</span>` : ''}
                ${hasConflict ? `<span class="w-2 h-2 rounded-full bg-[#ef4444] ring-1 ring-white absolute top-0.5 right-0.5"></span>` : ''}
              </span>
              <span class="w-full px-1 py-[2px] rounded-[6px] text-[9px] font-extrabold truncate leading-tight text-center" style="background:${picked ? 'var(--accent-soft)' : 'var(--bg-subtle)'}; color:${picked ? 'var(--accent)' : 'var(--text-secondary)'};">${escapeHtml(getShortMemberLabel(m.name))}</span>
            </button>
          `;
        }).join('')}
        <button
          type="button"
          onclick="appActions.addExternalCrewDraft()"
          class="w-[56px] flex flex-col items-center gap-1 bg-transparent border-0 p-0 cursor-pointer transition shrink-0"
        >
          <span class="w-[36px] h-[36px] rounded-[11px] inline-flex items-center justify-center text-[16px] font-black shrink-0" style="background-color: var(--bg-subtle); color: var(--accent);">+</span>
          <span class="w-full px-1 py-[2px] rounded-[6px] text-[9px] font-extrabold leading-tight text-center" style="background: var(--accent-soft); color: var(--accent);">CTV</span>
        </button>
      </div>

      <div class="space-y-2">
        ${selectedIds.map(mid => {
          const m = getMember(mid);
          const curRoles = Array.isArray(f.roles?.[mid]) ? f.roles[mid] : [];
          const busyShows = busyMap[mid] || [];
          const memDates = Array.isArray(f.memberDates?.[mid]) && f.memberDates[mid].length > 0
            ? f.memberDates[mid].filter(d => activeDates.includes(d))
            : activeDates;
          const isPartialDays = activeDates.length > 1 && memDates.length < activeDates.length;
          const isDateOpen = activeDates.length > 1 && (f.memberDateOpen?.[mid] !== undefined ? Boolean(f.memberDateOpen[mid]) : isPartialDays);
          return `
            <div class="rounded-[13px] p-2.5 sm:p-3 space-y-2" style="background-color: var(--bg-subtle);">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <span class="font-extrabold text-[12px]" style="color: var(--text-primary);">${escapeHtml(m.name)}</span>
                  ${isPartialDays ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold" style="background-color: var(--accent-soft); color: var(--accent);">${memDates.length}/${activeDates.length} ngày</span>` : ''}
                  ${busyShows.length > 0 ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-[#fff1f2] text-[#be123c] truncate">Trùng: ${escapeHtml(busyShows.join(', '))}</span>` : ''}
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  ${activeDates.length > 1 ? `<button type="button" onclick="appActions.toggleMemberDateSwitch('${escapeHtml(mid)}', ${!isDateOpen})" class="px-2 py-0.5 rounded-full border-0 text-[9.5px] font-bold cursor-pointer" style="background:${isDateOpen ? 'var(--hero-bg, #141416)' : 'var(--bg-surface)'}; color:${isDateOpen ? '#fff' : 'var(--text-secondary)'};">Đổi ngày</button>` : ''}
                  <button type="button" onclick="appActions.toggleFormMember('${escapeHtml(mid)}')" class="bg-transparent border-0 text-[10.5px] font-bold cursor-pointer" style="color: var(--text-muted);">Bỏ</button>
                </div>
              </div>
              <div class="flex flex-wrap gap-1">
                ${(ROLE_OPTIONS || []).map(r => {
                  const roleId = typeof r === 'string' ? r : r.id;
                  const roleLabel = stripLeadingEmoji(typeof r === 'string' ? r : r.label);
                  const active = curRoles.includes(roleId);
                  return `<button type="button" onclick="appActions.toggleMemberRole('${escapeHtml(mid)}', '${escapeHtml(roleId)}')" class="px-2 py-1 rounded-[7px] border-0 text-[10px] font-bold cursor-pointer" style="background:${active ? 'var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%))' : 'var(--bg-surface)'}; color:${active ? '#fff' : 'var(--text-secondary)'};">${escapeHtml(roleLabel)}</button>`;
                }).join('')}
              </div>
              ${isDateOpen ? `
                <div class="pt-1.5 flex flex-wrap items-center gap-1 border-t border-dashed" style="border-color: var(--border-subtle);">
                  <span class="text-[9.5px] font-bold mr-1" style="color: var(--text-muted);">Ngày đi:</span>
                  ${activeDates.map(iso => {
                    const on = memDates.includes(iso);
                    return `<button type="button" onclick="appActions.toggleMemberDateInForm('${escapeHtml(mid)}', '${iso}')" class="px-2 py-0.5 rounded-[6px] border-0 text-[9.5px] font-bold cursor-pointer" style="background:${on ? 'var(--hero-bg, #141416)' : 'var(--bg-surface)'}; color:${on ? '#fff' : 'var(--text-muted)'}; text-decoration:${on ? 'none' : 'line-through'};">${escapeHtml(formatDayMonth(iso))}</button>`;
                  }).join('')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  const step4Html = `
    <div class="space-y-4">
      ${errHtml}
      <div>
        <div class="text-[10.5px] font-bold uppercase tracking-[0.14em]" style="color: var(--accent);">Bước 4 — Xác nhận</div>
        <h2 class="text-[20px] sm:text-[22px] font-extrabold tracking-tight mt-0.5" style="color: var(--text-primary);">Sẵn sàng ${isEdit ? 'lưu thay đổi' : 'nổ show'}?</h2>
        <p class="text-[11.5px] mt-0.5" style="color: var(--text-secondary);">Xem lại toàn bộ thông tin trước khi đồng bộ lên Cloud.</p>
      </div>

      <div class="rounded-[16px] p-4 space-y-2.5" style="background-color: var(--bg-subtle);">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[17px] font-extrabold truncate" style="color: var(--text-primary);">${escapeHtml(f.location || 'Chưa nhập tên show')}</span>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0" style="background:${conflictCount > 0 ? '#fff1f2' : 'rgba(22,163,74,0.12)'}; color:${conflictCount > 0 ? '#be123c' : '#16a34a'};">${conflictCount > 0 ? `Trùng ${conflictCount} người` : 'Sẵn sàng'}</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[12px]">
          <div><span style="color: var(--text-muted);">Đối tác:</span> <b>${escapeHtml(f.partner || '-')}${f.hidePartner ? ' (Ẩn)' : ''}</b></div>
          <div><span style="color: var(--text-muted);">Chủ show:</span> <b>${escapeHtml(ownerObj.name)}</b></div>
          <div class="sm:col-span-2"><span style="color: var(--text-muted);">Thời gian:</span> <b style="color: var(--accent);">${escapeHtml(formatShowDatesSmart({ startDate: f.startDate, endDate: f.endDate, activeDates }))} (${activeDates.length} ngày)</b></div>
        </div>
      </div>

      <div class="rounded-[16px] p-4 space-y-2" style="background-color: var(--bg-subtle);">
        <div class="text-[10.5px] font-bold uppercase tracking-wider" style="color: var(--text-muted);">Ekip (${selectedIds.length}${externalCrewList.length ? ` + ${externalCrewList.length} CTV` : ''})</div>
        ${selectedIds.map(mid => {
          const m = getMember(mid);
          const rStr = (Array.isArray(f.roles?.[mid]) ? f.roles[mid].map(stripLeadingEmoji).join(', ') : '') || 'Chưa gắn vai trò';
          return `<div class="flex justify-between gap-2 text-[12px]"><span class="font-bold">${escapeHtml(m.name)}</span><span class="text-right" style="color: var(--text-secondary);">${escapeHtml(rStr)}</span></div>`;
        }).join('')}
      </div>
    </div>
  `;

   const activeBodyHtml = step === 1 ? step1Html : step === 2 ? step2Html : step === 3 ? step3Html : step4Html;

  return renderModalShellHtml({
    onBackdropClick: 'appActions.closeFormModal()',
    maxWidthCls: 'max-w-[960px]',
    bodyNoPadding: true,
    fixedMobileHeight: true,
    noAnim,
    headerHtml: '',
    bodyHtml: `
      <div class="grid grid-cols-1 md:grid-cols-[268px_minmax(0,1fr)] flex-1 min-h-0 overflow-hidden">
        <aside class="hidden md:flex flex-col justify-between p-5 border-r overflow-y-auto custom-scroll" style="background-color: var(--bg-subtle); border-color: var(--border-subtle);">
          <div class="space-y-5">
            <div class="flex items-center gap-2.5 px-1">
              <div class="w-9 h-9 rounded-[11px] font-extrabold text-[11px] flex items-center justify-center text-white shrink-0" style="background: var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%));">A×S</div>
              <div class="min-w-0 leading-tight">
                <div class="text-[13.5px] font-extrabold truncate" style="color: var(--text-primary);">${isEdit ? 'Sửa Lịch Show' : 'Nổ Show Mới'}</div>
                <div class="text-[10px] font-semibold" style="color: var(--text-muted);">ACTION × SAY</div>
              </div>
            </div>
            <div class="space-y-1.5">${verticalStepperHtml}</div>
          </div>
          <div class="pt-4 space-y-2 border-t" style="border-color: var(--border-subtle);">
            <div class="flex items-center justify-between text-[10.5px] font-semibold" style="color: var(--text-muted);">
              <span>Tiến độ</span>
              <span style="color: var(--accent);">${pct}%</span>
            </div>
            <div class="h-1.5 rounded-full overflow-hidden" style="background-color: var(--bg-surface);">
              <div class="h-full rounded-full transition-all duration-300" style="width:${pct}%; background: var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%));"></div>
            </div>
          </div>
        </aside>

        <div class="flex flex-col min-h-0 overflow-hidden">
          <div class="px-5 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-2 border-b shrink-0" style="border-color: var(--border-subtle);">
            <span class="text-[10.5px] font-bold uppercase tracking-[0.14em]" style="color: var(--text-muted);">${isEdit ? 'CHỈNH SỬA SHOW' : 'TẠO LỊCH SHOW'}</span>
            <div class="flex items-center gap-2">
              <span class="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold" style="background-color: var(--bg-subtle); color: var(--text-secondary);">0${step} / 04</span>
              <button type="button" onclick="appActions.closeFormModal()" aria-label="Đóng" style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="w-7 h-7 rounded-full border-0 inline-flex items-center justify-center cursor-pointer">${M_SVG.close}</button>
            </div>
          </div>
          <div class="md:hidden px-5 pt-3 grid grid-cols-4 gap-1.5 shrink-0">${mobileStepperHtml}</div>
          <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll px-5 sm:px-6 py-4">${activeBodyHtml}</div>
        </div>
      </div>
    `,
    footerHtml: `
      <div class="flex items-center justify-between gap-2.5">
        <button type="button" onclick="${step === 1 ? 'appActions.closeFormModal()' : setStepJs(step - 1)}" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 px-4 rounded-[12px] border-0 font-bold text-[12px] cursor-pointer">${step === 1 ? 'Hủy' : '← Quay lại'}</button>
        <button type="button" onclick="${step === 4 ? 'appActions.saveShowForm()' : setStepJs(step + 1)}" style="background: var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%));" class="h-10 px-6 rounded-[12px] border-0 text-white font-extrabold text-[12px] cursor-pointer">${step === 4 ? (isEdit ? 'Lưu thay đổi ✓' : 'Xác nhận Nổ Show ✓') : 'Tiếp theo →'}</button>
      </div>
    `
  });
}

/**
 * Thẻ VIP 2 mặt (Obsidian QR Pass) + Form Sửa Hồ Sơ
 */
export function renderCrewPassModalHtml() {
  if (!state.crewPassModal) return '';
  const uid = state.currentUserId;
  const m = getMember(uid) || { id: uid, name: 'Nhân sự', bg: '#141416', text: '#ffffff' };
  const prof = state.memberProfiles?.[uid] || {};
  const fullName = (state.officialLegalNames?.[uid] || prof.fullName || m.name || '').trim();
  const savedAvatars = readSavedAvatarsMap();
  const avatarSrc = prof.avatarUrl || prof.avatar || savedAvatars[uid] || '';
  const hidden = Boolean(state.vipInfoHidden);
  const maskVal = (val) => (hidden ? '••••••••' : (val || 'Chưa cập nhật'));
  const isFlipped = Boolean(state.vipCardFlipped);
  const bankName = getBankName(prof.bankBin || '970407');
  const qrUrl = (!hidden && prof.bankAcc) ? buildVietQrUrl(prof.bankBin, prof.bankAcc) : '';
  const memberCode = `VIP-${String(m.order || uid || '01').toUpperCase().slice(0, 6)}`;
  const joinYear = String(m.joinYear || prof.joinYear || readSavedJoinYearsMap()[uid] || '')
    .replace(/[^0-9]/g, '')
    .slice(0, 4);

  const VIP_SVG = {
    flip: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`,
    users: `<svg width="10.5" height="10.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    key: `<svg width="10.5" height="10.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>`,
    pen: `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
    logout: `<svg width="10.5" height="10.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>`,
    eye: hidden
      ? `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/></svg>`
      : `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`
  };

  const editFormModalHtml = `
    <div
      onclick="event.stopPropagation()"
      style="background-color: var(--bg-elevated); color: var(--text-primary); border: 1px solid var(--border-default); box-shadow: 0 28px 70px -20px rgba(0, 0, 0, 0.55);"
      class="as-sheet-slide-up ios-sheet w-full max-w-[400px] max-h-[90dvh] rounded-[22px] overflow-hidden flex flex-col text-[11.5px]"
    >
      <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="flex items-center justify-between gap-2 px-4 py-3 border-b shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <span style="background: var(--accent-grad);" class="w-[3px] h-4 rounded-full shrink-0"></span>
          <h3 class="font-extrabold text-[13px] truncate">Cập nhật hồ sơ ${escapeHtml(m.name)}</h3>
        </div>
        <button
          type="button"
          onclick="appActions.toggleEditCrewProfile(false)"
          aria-label="Đóng"
          style="background-color: var(--bg-surface); color: var(--text-secondary);"
          class="w-7 h-7 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer"
        >${M_SVG.close}</button>
      </div>

      <div style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-4 space-y-2.5">
        <div class="space-y-1">
          <label style="color: var(--accent);" class="block text-[9.5px] font-extrabold uppercase tracking-wider">Họ và tên (in trên bill / CCCD)</label>
          <input id="prof-fullname" type="text" value="${escapeHtml(prof.fullName || fullName)}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-3 rounded-[10px] border-0 text-[11.5px] font-semibold focus:outline-none" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div class="space-y-1">
            <label style="color: var(--text-muted);" class="block text-[9.5px] font-bold uppercase tracking-wider">Số CCCD</label>
            <input id="prof-cccd" type="text" value="${escapeHtml(prof.cccd || '')}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-3 rounded-[10px] border-0 text-[11.5px] font-mono focus:outline-none" />
          </div>
          <div class="space-y-1">
            <label style="color: var(--text-muted);" class="block text-[9.5px] font-bold uppercase tracking-wider">Ngày sinh</label>
            <input id="prof-dob" type="text" value="${escapeHtml(prof.dob || '')}" placeholder="DD/MM/YYYY" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-3 rounded-[10px] border-0 text-[11.5px] font-mono focus:outline-none" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div class="space-y-1">
            <label style="color: var(--text-muted);" class="block text-[9.5px] font-bold uppercase tracking-wider">Số điện thoại</label>
            <input id="prof-phone" type="text" value="${escapeHtml(prof.phone || '')}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-3 rounded-[10px] border-0 text-[11.5px] font-mono focus:outline-none" />
          </div>
          <div class="space-y-1">
            <label style="color: var(--text-muted);" class="block text-[9.5px] font-bold uppercase tracking-wider">Vị trí / Chức danh</label>
            <input id="prof-title" type="text" value="${escapeHtml(prof.title || '')}" placeholder="Media Crew" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-3 rounded-[10px] border-0 text-[11.5px] focus:outline-none" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div class="space-y-1">
            <label style="color: var(--text-muted);" class="block text-[9.5px] font-bold uppercase tracking-wider">Ngân hàng (BIN)</label>
            <select id="prof-bank-bin" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-2.5 rounded-[10px] border-0 text-[11.5px] font-semibold focus:outline-none">
              ${[['970436','Vietcombank'],['970415','VietinBank'],['970418','BIDV'],['970407','Techcombank'],['970422','MB Bank'],['970416','ACB'],['970432','VPBank'],['970423','TPBank'],['970403','Sacombank'],['970441','VIB']].map(([bin, bName]) => `<option value="${bin}" ${(prof.bankBin || '970407') === bin ? 'selected' : ''}>${bName}</option>`).join('')}
            </select>
          </div>
          <div class="space-y-1">
            <label style="color: var(--text-muted);" class="block text-[9.5px] font-bold uppercase tracking-wider">Số tài khoản</label>
            <input id="prof-bank-acc" type="text" value="${escapeHtml(prof.bankAcc || '')}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-9 px-3 rounded-[10px] border-0 text-[11.5px] font-mono font-bold focus:outline-none" />
          </div>
        </div>
      </div>

      <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle); padding-bottom: max(12px, env(safe-area-inset-bottom));" class="px-4 pt-3 border-t flex items-center gap-2 shrink-0">
        <button type="button" onclick="appActions.toggleEditCrewProfile(false)" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 px-4 rounded-[12px] border-0 text-[11.5px] font-bold cursor-pointer">Hủy</button>
        <button type="button" onclick="appActions.saveMyMemberProfile()" style="background: var(--accent-grad);" class="flex-1 h-10 rounded-[12px] border-0 text-white font-extrabold text-[11.5px] cursor-pointer">Lưu Hồ Sơ</button>
      </div>
    </div>
  `;

  const vipCardStageHtml = `
    <div onclick="event.stopPropagation()" class="as-sheet-slide-up w-full max-w-[404px] flex flex-col items-center gap-2.5">
      <div class="w-full flex items-center justify-between px-1">
        <span class="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-white/75">Crew VIP Pass</span>
        <button
          type="button"
          onclick="appActions.closeCrewPassModal()"
          aria-label="Đóng"
          style="background-color: rgba(255, 255, 255, 0.12); color: #ffffff;"
          class="w-7 h-7 rounded-full border-0 inline-flex items-center justify-center cursor-pointer transition hover:bg-white/20"
        >${M_SVG.close}</button>
      </div>

      <div class="as-vip-scene">
        <div id="as-vip-flip-inner" onclick="appActions.toggleVipCardFlip()" class="as-vip-card-inner ${isFlipped ? 'is-flipped' : ''}" role="button" tabindex="0">

          <!-- MẶT TRƯỚC: Obsidian QR Pass + Watermark A×S in chìm chéo -->
          <section class="as-vip-face as-vip-front p-4 sm:p-5 flex flex-col justify-between cursor-pointer select-none">
            <span class="as-vip-watermark-axs" aria-hidden="true">A×S</span>

            <div class="relative z-10 flex items-center justify-between gap-2">
              <div class="leading-tight">
                <div class="text-[11.5px] font-extrabold tracking-wide text-white">ACTION × SAY</div>
                <div class="text-[8.5px] font-bold uppercase tracking-[0.14em]" style="color: #fb923c;">Crew VIP Pass</div>
              </div>
            </div>

            <div class="relative z-10 flex items-center justify-between gap-3.5 my-1">
              <!-- Cột trái: Avatar to hơn + Tên thật + Nickname & Vai trò + Member since -->
              <div class="min-w-0 flex-1 flex items-center gap-3">
                <div class="relative shrink-0" onclick="event.stopPropagation()">
                  <div class="w-[58px] h-[58px] rounded-full p-[2.5px]" style="background: var(--accent-grad);">
                    ${avatarSrc
                      ? `<img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(m.name)}" class="w-full h-full rounded-full object-cover block" />`
                      : `<div class="w-full h-full rounded-full bg-zinc-900 flex items-center justify-center text-[15.5px] font-black text-white">${escapeHtml(getMemberInitials(m))}</div>`
                    }
                  </div>
                  <button
                    type="button"
                    onclick="appActions.triggerVipAvatarUpload()"
                    title="Đổi ảnh đại diện"
                    class="w-5 h-5 rounded-full bg-zinc-900 text-white border border-white/25 flex items-center justify-center absolute -bottom-0.5 -right-0.5 cursor-pointer"
                  >${M_SVG.camera}</button>
                  <input id="vip-avatar-file-input" type="file" accept="image/*" onchange="appActions.handleVipAvatarUpload(this)" class="hidden" />
                </div>
                <div class="min-w-0">
                  <div class="text-[15px] font-black tracking-tight leading-snug text-white uppercase line-clamp-2">${escapeHtml(fullName || m.name)}</div>
                  <div class="text-[10.5px] font-semibold text-zinc-400 mt-0.5 flex items-center gap-1 min-w-0">
                    <span style="color: #fb923c;" class="font-bold shrink-0">${escapeHtml(m.name)}</span>
                    <span class="opacity-50 shrink-0">·</span>
                    <span class="truncate">${escapeHtml(prof.title || 'Media Crew')}</span>
                  </div>
                  ${joinYear ? `
                    <div class="text-[9px] font-bold uppercase tracking-[0.12em] text-zinc-400 mt-1 truncate">
                      Member since <b class="text-white">${escapeHtml(joinYear)}</b>
                    </div>
                  ` : ''}
                </div>
              </div>

              <!-- Cột phải: VietQR + Ngân hàng & STK (chạm copy nhanh) -->
              <div onclick="event.stopPropagation(); appActions.copyVipInfoText();" title="Chạm để copy thông tin chuyển khoản" class="shrink-0 flex flex-col items-center gap-1.5">
                <div class="w-[86px] bg-white rounded-[12px] p-1.5 flex flex-col items-center gap-1 shadow-lg">
                  <div class="w-[74px] h-[74px] shrink-0 flex items-center justify-center">
                    ${qrUrl
                      ? `<img src="${qrUrl}" alt="VietQR" class="w-full h-full object-contain block" />`
                      : `<span class="text-[9px] font-extrabold text-zinc-500 text-center leading-tight px-1">${hidden ? 'QR ĐANG ẨN' : 'CHƯA CÓ STK'}</span>`
                    }
                  </div>
                  <span class="text-[7px] font-black tracking-[0.12em] text-zinc-700 uppercase leading-none">VietQR</span>
                </div>
                <div class="text-center leading-tight max-w-[116px]">
                  <div class="text-[7.5px] font-bold uppercase tracking-[0.1em] text-zinc-400 truncate">${escapeHtml(bankName)}</div>
                  <div class="text-[10.5px] font-extrabold tracking-[0.04em] text-white mt-0.5 truncate">${escapeHtml(maskVal(prof.bankAcc))}</div>
                </div>
              </div>
            </div>

            <div class="relative z-10 flex items-center justify-between gap-2 pt-2" style="border-top: 1px solid rgba(255, 255, 255, 0.09);">
              <span class="text-[9.5px] font-semibold text-zinc-400 truncate">ID: <b class="text-white">${escapeHtml(memberCode)}</b></span>
              <span class="text-[9.5px] font-bold inline-flex items-center gap-1 shrink-0" style="color: #fb923c;">
                <span>Lật xem hồ sơ</span>${VIP_SVG.flip}
              </span>
            </div>
          </section>

          <!-- MẶT SAU: Thông tin hồ sơ + 4 tác vụ text nhỏ & icon -->
          <section class="as-vip-face as-vip-back flex flex-col justify-between cursor-pointer select-none">
            <div class="as-vip-mag-stripe mt-3"></div>

            <div class="px-4 py-2.5 flex-1 flex flex-col justify-between gap-2 min-h-0">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="text-[9.5px] font-extrabold uppercase tracking-wider truncate" style="color: var(--text-muted);">Hồ sơ &amp; Bảo mật</span>
                  <button
                    type="button"
                    onclick="event.stopPropagation(); appActions.toggleVipInfoHidden();"
                    style="color: var(--text-secondary);"
                    class="inline-flex items-center gap-1 text-[9.5px] font-bold bg-transparent border-0 p-0 cursor-pointer shrink-0"
                  >${VIP_SVG.eye}<span>${hidden ? 'Hiện' : 'Ẩn'}</span></button>
                </div>
                <span class="text-[9.5px] font-bold inline-flex items-center gap-1 shrink-0" style="color: var(--accent);">${VIP_SVG.flip}<span>Mặt trước</span></span>
              </div>

              <div class="grid grid-cols-2 gap-1.5 text-[10.5px]">
                <div class="rounded-[10px] px-2.5 py-1.5 min-w-0" style="background-color: var(--bg-subtle);">
                  <div class="text-[8px] font-bold uppercase" style="color: var(--text-muted);">Họ tên</div>
                  <div class="font-extrabold truncate uppercase">${escapeHtml(fullName || m.name)}</div>
                </div>
                <div class="rounded-[10px] px-2.5 py-1.5 min-w-0" style="background-color: var(--bg-subtle);">
                  <div class="text-[8px] font-bold uppercase" style="color: var(--text-muted);">Điện thoại</div>
                  <div class="font-extrabold truncate font-mono">${escapeHtml(maskVal(prof.phone))}</div>
                </div>
                <div class="rounded-[10px] px-2.5 py-1.5 min-w-0" style="background-color: var(--bg-subtle);">
                  <div class="text-[8px] font-bold uppercase truncate" style="color: var(--text-muted);">CCCD${prof.dob ? ` · ${escapeHtml(hidden ? '••/••' : prof.dob)}` : ''}</div>
                  <div class="font-extrabold truncate font-mono">${escapeHtml(maskVal(prof.cccd))}</div>
                </div>
                <div
                  onclick="event.stopPropagation(); appActions.copyVipInfoText();"
                  title="Copy thông tin &amp; STK"
                  class="rounded-[10px] px-2.5 py-1.5 flex items-center justify-between gap-1 min-w-0 cursor-pointer"
                  style="background-color: var(--accent-soft);"
                >
                  <div class="min-w-0">
                    <div class="text-[8px] font-bold uppercase truncate" style="color: var(--accent);">${escapeHtml(bankName)}</div>
                    <div class="font-extrabold truncate font-mono" style="color: var(--accent);">${escapeHtml(maskVal(prof.bankAcc))}</div>
                  </div>
                  <span class="shrink-0" style="color: var(--accent);">${M_SVG.copy}</span>
                </div>
              </div>

              <div class="as-vip-back-actions">
                <button type="button" onclick="event.stopPropagation(); appActions.switchMemberFromVipCard();" class="as-vip-back-link" style="color: var(--text-secondary);">
                  <span style="color: var(--accent);">${VIP_SVG.users}</span><span>Đổi NS</span>
                </button>
                <button type="button" onclick="event.stopPropagation(); appActions.openSelfChangePinModal();" class="as-vip-back-link" style="color: var(--text-secondary);">
                  <span style="color: var(--accent);">${VIP_SVG.key}</span><span>Đổi PIN</span>
                </button>
                <button type="button" onclick="event.stopPropagation(); appActions.toggleEditCrewProfile(true);" class="as-vip-back-link" style="color: var(--accent);">
                  ${VIP_SVG.pen}<span>Sửa</span>
                </button>
                <button type="button" onclick="event.stopPropagation(); appActions.logoutMember();" class="as-vip-back-link" style="color: var(--danger);">
                  ${VIP_SVG.logout}<span>Đăng xuất</span>
                </button>
              </div>
            </div>
          </section>

        </div>
      </div>
    </div>
  `;

  return `
    <style>
      .as-vip-scene {
        perspective: 1200px;
        width: 100%;
      }
      .as-vip-card-inner {
        position: relative;
        width: 100%;
        height: 268px;
        min-height: 268px;
        transform-style: preserve-3d;
        -webkit-transform-style: preserve-3d;
        transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .as-vip-card-inner.is-flipped {
        transform: rotateY(180deg);
      }
      .as-vip-face {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 28px 65px -20px rgba(0, 0, 0, 0.72);
      }
      .as-vip-front {
        transform: rotateY(0deg) translateZ(1px);
        background:
          radial-gradient(circle at 90% 10%, rgba(249, 115, 22, 0.32), transparent 44%),
          radial-gradient(circle at 8% 92%, rgba(220, 38, 38, 0.22), transparent 42%),
          linear-gradient(145deg, #1d1d22 0%, #101013 62%, #191416 100%);
        color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.14);
      }
      .as-vip-back {
        transform: rotateY(180deg) translateZ(1px);
        background:
          radial-gradient(circle at 12% 0%, rgba(249, 115, 22, 0.14), transparent 46%),
          var(--bg-elevated);
        color: var(--text-primary);
        border: 1px solid var(--border-default);
      }
      .as-vip-card-inner.is-flipped .as-vip-front { pointer-events: none; }
      .as-vip-card-inner:not(.is-flipped) .as-vip-back { pointer-events: none; }
      .as-vip-watermark-axs {
        position: absolute;
        top: -18px;
        right: -24px;
        font-size: 98px;
        font-weight: 900;
        letter-spacing: -0.06em;
        line-height: 0.9;
        color: rgba(255, 255, 255, 0.048);
        transform: rotate(18deg);
        pointer-events: none;
        user-select: none;
        white-space: nowrap;
        z-index: 0;
      }
      .as-vip-mag-stripe {
        height: 22px;
        background: linear-gradient(90deg, #09090b 0%, #27272a 50%, #09090b 100%);
        position: relative;
        flex-shrink: 0;
      }
      .as-vip-mag-stripe::after {
        content: "ACTION × SAY CREW PASS";
        position: absolute;
        right: 14px;
        top: 50%;
        transform: translateY(-50%);
        font-size: 7.5px;
        font-weight: 800;
        letter-spacing: 0.18em;
        color: rgba(255, 255, 255, 0.35);
      }
      .as-vip-back-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding-top: 8px;
        border-top: 1px solid var(--border-subtle);
      }
      .as-vip-back-link {
        padding: 2px 0;
        border: 0;
        background: transparent;
        font-size: 10px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
        white-space: nowrap;
        transition: opacity 0.14s ease, transform 0.14s ease;
      }
      .as-vip-back-link:hover { opacity: 0.78; }
      .as-vip-back-link:active { transform: scale(0.96); }
    </style>

    <div
      onclick="appActions.closeCrewPassModal()"
      style="font-family: var(--app-font);"
      class="as-backdrop-anim fixed inset-0 z-50 bg-black/70 backdrop-blur-[4px] flex items-center justify-center p-3.5 sm:p-5 tabular-nums"
    >
      ${state.isEditingCrewProfile ? editFormModalHtml : vipCardStageHtml}
    </div>
  `;
}

export function renderCtpCustomShowModalHtml() {
  const m = state.ctpCustomShowModal;
  if (!m) return '';
  const startVal = m.startDate || '';
  const endVal = m.endDate || m.startDate || '';

  const bodyHtml = `
    <div class="space-y-1.5">
      <label style="color: var(--text-secondary);" class="block text-[11px] font-bold">Địa điểm / Tên Show *</label>
      <input id="ctp-ext-loc" type="text" value="${escapeHtml(m.location || '')}" placeholder="VD: Quay lẻ Sài Gòn..." style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 rounded-[12px] text-[12.5px] font-semibold border-0 focus:outline-none" />
    </div>
    <div class="space-y-1.5">
      <label style="color: var(--text-secondary);" class="block text-[11px] font-bold">Ghi chú / Đối tác</label>
      <input id="ctp-ext-partner" type="text" value="${escapeHtml(m.partner || '')}" placeholder="Tên đối tác..." style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 rounded-[12px] text-[12.5px] border-0 focus:outline-none" />
    </div>
    <div class="grid grid-cols-2 gap-2.5">
      <label title="Chọn ngày bắt đầu" style="background-color: var(--bg-subtle);" class="relative flex items-center justify-between h-11 px-3 rounded-[12px] min-w-0 cursor-pointer select-none">
        <span class="min-w-0">
          <span style="color: var(--text-muted);" class="block text-[9px] font-extrabold uppercase leading-none">Từ ngày</span>
          <span id="ctp-ext-start-dmy" style="color: var(--text-primary);" class="text-[12px] font-extrabold tracking-tight tabular-nums whitespace-nowrap">${escapeHtml(formatIsoToDmy(startVal))}</span>
        </span>
        ${M_SVG.calendar}
        <input
          id="ctp-ext-start"
          type="date"
          value="${escapeHtml(startVal)}"
          onchange="const p=this.value.split('-');const el=document.getElementById('ctp-ext-start-dmy');if(el&&p.length===3)el.textContent=p[2]+'/'+p[1]+'/'+p[0];"
          class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
        />
      </label>
      <label title="Chọn ngày kết thúc" style="background-color: var(--bg-subtle);" class="relative flex items-center justify-between h-11 px-3 rounded-[12px] min-w-0 cursor-pointer select-none">
        <span class="min-w-0">
          <span style="color: var(--text-muted);" class="block text-[9px] font-extrabold uppercase leading-none">Đến ngày</span>
          <span id="ctp-ext-end-dmy" style="color: var(--text-primary);" class="text-[12px] font-extrabold tracking-tight tabular-nums whitespace-nowrap">${escapeHtml(formatIsoToDmy(endVal))}</span>
        </span>
        ${M_SVG.calendar}
        <input
          id="ctp-ext-end"
          type="date"
          value="${escapeHtml(endVal)}"
          onchange="const p=this.value.split('-');const el=document.getElementById('ctp-ext-end-dmy');if(el&&p.length===3)el.textContent=p[2]+'/'+p[1]+'/'+p[0];"
          class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
        />
      </label>
    </div>
    <div class="space-y-1.5">
      <label style="color: var(--text-secondary);" class="block text-[11px] font-bold">Chủ show</label>
      <select id="ctp-ext-owner" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] text-[12px] font-bold border-0 focus:outline-none">
        ${(state.members || []).map(mem => `<option value="${escapeHtml(mem.id)}" ${m.ownerId === mem.id ? 'selected' : ''}>${escapeHtml(mem.name)}</option>`).join('')}
      </select>
    </div>
  `;

  return renderModalShellHtml({
    onBackdropClick: 'ctpActions.closeAddCustomShowModal()',
    maxWidthCls: 'max-w-md',
    alwaysCenter: true,
    headerHtml: renderModalHeaderHtml({
      badge: 'SHOW NGOÀI',
      title: 'Thêm show ngoài lịch',
      onClose: 'ctpActions.closeAddCustomShowModal()'
    }),
    bodyHtml,
    footerHtml: `
      <div class="flex items-center gap-2">
        <button type="button" onclick="ctpActions.closeAddCustomShowModal()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 px-4 rounded-[12px] text-[12px] font-bold cursor-pointer border-0">Hủy</button>
        <button type="button" onclick="ctpActions.submitAddCustomShow()" style="background: var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%));" class="flex-1 h-10 rounded-[12px] text-white font-extrabold text-[12px] cursor-pointer border-0">Thêm vào bảng CTP</button>
      </div>
    `
  });
}

export function renderHoldComposerModalHtml() {
  const hm = state.holdComposerModal;
  if (!hm) return '';
  const selectedIds = Array.isArray(hm.memberIds) ? hm.memberIds : [];
  const savedAvatars = readSavedAvatarsMap();
  const sortedMembers = [...(state.members || [])].sort((a, b) =>
    String(a?.name || '').localeCompare(String(b?.name || ''), 'vi')
  );
  const startVal = hm.startDate || '';
  const endVal = hm.endDate || hm.startDate || '';

  const bodyHtml = `
    <div class="space-y-1.5">
      <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Thời gian giữ chỗ</label>
      <div class="grid grid-cols-2 gap-2">
        <label title="Chọn ngày bắt đầu" style="background-color: var(--bg-subtle);" class="relative flex items-center justify-between h-10 px-3 rounded-[12px] min-w-0 cursor-pointer transition select-none">
          <span class="min-w-0">
            <span style="color: var(--text-muted);" class="block text-[9px] font-bold uppercase leading-none">Từ ngày</span>
            <span id="hold-start-dmy" style="color: var(--text-primary);" class="text-[12px] font-extrabold tracking-tight tabular-nums whitespace-nowrap">${escapeHtml(formatIsoToDmy(startVal))}</span>
          </span>
          ${M_SVG.calendar}
          <input
            id="hold-start-date"
            type="date"
            value="${escapeHtml(startVal)}"
            onchange="const p=this.value.split('-');const el=document.getElementById('hold-start-dmy');if(el&&p.length===3)el.textContent=p[2]+'/'+p[1]+'/'+p[0];"
            class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          />
        </label>

        <label title="Chọn ngày kết thúc" style="background-color: var(--bg-subtle);" class="relative flex items-center justify-between h-10 px-3 rounded-[12px] min-w-0 cursor-pointer transition select-none">
          <span class="min-w-0">
            <span style="color: var(--text-muted);" class="block text-[9px] font-bold uppercase leading-none">Đến ngày</span>
            <span id="hold-end-dmy" style="color: var(--text-primary);" class="text-[12px] font-extrabold tracking-tight tabular-nums whitespace-nowrap">${escapeHtml(formatIsoToDmy(endVal))}</span>
          </span>
          ${M_SVG.calendar}
          <input
            id="hold-end-date"
            type="date"
            value="${escapeHtml(endVal)}"
            onchange="const p=this.value.split('-');const el=document.getElementById('hold-end-dmy');if(el&&p.length===3)el.textContent=p[2]+'/'+p[1]+'/'+p[0];"
            class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          />
        </label>
      </div>
    </div>

    <div class="space-y-1.5">
      <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Chủ show</label>
      <select id="hold-owner-id" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] border-0 text-[12px] font-bold focus:outline-none">
        ${sortedMembers.map(m => `<option value="${escapeHtml(m.id)}" ${hm.ownerId === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
      </select>
    </div>

    <div class="space-y-1.5">
      <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Nhân sự giữ chỗ (${selectedIds.length})</label>
      <div style="background-color: var(--bg-subtle);" class="grid grid-cols-5 sm:grid-cols-7 gap-1.5 p-2.5 rounded-[14px]">
        ${sortedMembers.map(m => {
          const picked = selectedIds.includes(m.id);
          const prof = state.memberProfiles?.[m.id] || {};
          const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
          const shortName = getShortMemberLabel(m.name);
          return `
            <button
              type="button"
              onclick="holdBellActions.toggleHoldMember('${escapeHtml(m.id)}')"
              title="${escapeHtml(m.name)}"
              style="background-color: ${picked ? 'var(--hero-bg, #141416)' : 'var(--bg-surface)'}; color: ${picked ? '#ffffff' : 'var(--text-secondary)'};"
              class="relative py-1.5 px-0.5 rounded-[10px] flex flex-col items-center gap-1 cursor-pointer border-0 min-w-0 transition"
            >
              <span
                style="${av ? '' : `background:${m.bg || '#f59e0b'};color:${m.text || '#ffffff'};`}"
                class="inline-flex items-center justify-center w-6 h-6 rounded-full text-[9px] font-extrabold overflow-hidden shrink-0"
              >
                ${av
                  ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover" />`
                  : `${escapeHtml(getMemberInitials(m))}`
                }
              </span>
              <span class="text-[9px] font-bold leading-none truncate w-full text-center">${escapeHtml(shortName)}</span>
              ${picked ? `<span class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#f59e0b] text-white flex items-center justify-center">${M_SVG.check}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    </div>

    <div class="space-y-1.5">
      <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Ghi chú giữ lịch</label>
      <input id="hold-note-inp" type="text" value="${escapeHtml(hm.note || '')}" placeholder="VD: Đang chốt lịch quay Đà Lạt..." style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 rounded-[12px] border-0 text-[12px] font-semibold focus:outline-none" />
    </div>
  `;

  return renderModalShellHtml({
    onBackdropClick: 'holdBellActions.closeHoldComposer()',
    maxWidthCls: 'max-w-md',
    alwaysCenter: true,
    headerHtml: renderModalHeaderHtml({
      badge: 'GIỮ LỊCH',
      title: 'Tạo lịch giữ chỗ tạm',
      onClose: 'holdBellActions.closeHoldComposer()',
      tone: 'amber'
    }),
    bodyHtml,
    footerHtml: `
      <div class="flex items-center gap-2">
        <button type="button" onclick="holdBellActions.closeHoldComposer()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 px-4 rounded-[12px] border-0 text-[12px] font-bold cursor-pointer">Hủy</button>
        <button type="button" onclick="holdBellActions.submitQuickHold()" style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);" class="flex-1 h-10 rounded-[12px] border-0 text-white font-extrabold text-[12px] cursor-pointer">Lưu Giữ Lịch</button>
      </div>
    `
  });
}

export function renderHoldBellModalHtml() {
  if (!state.holdBellModalOpen) return '';
  const uid = state.currentUserId;
  const activeHolds = (state.shows || []).filter(s =>
    s && s.isHold && !s.isPersonalBusy && !s.isCancelled &&
    (s.ownerId === uid || (s.memberIds || []).includes(uid))
  );

  const bodyHtml = activeHolds.length === 0 ? `
    <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="py-10 text-center text-[12px] rounded-[16px]">
      Không có lịch giữ chỗ nào đang mở.
    </div>
  ` : activeHolds.map(h => {
    const owner = getMember(h.ownerId);
    const crewNames = (h.memberIds || []).map(mid => getMember(mid).name).join(', ');
    return `
      <div style="background-color: var(--bg-subtle);" class="p-3.5 rounded-[14px] flex items-start justify-between gap-2.5">
        <div class="min-w-0">
          <div style="color: var(--text-primary);" class="font-extrabold text-[12.5px] truncate">${escapeHtml(String(h.location || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim() || h.location)}</div>
          <div style="color: var(--text-secondary);" class="text-[11px] mt-0.5">${escapeHtml(formatShowDatesSmart(h))} • Chủ: <b style="color: var(--text-primary);">${escapeHtml(owner.name)}</b></div>
          ${crewNames ? `<div style="color: var(--accent);" class="text-[10.5px] font-bold mt-0.5 truncate">NS: ${escapeHtml(crewNames)}</div>` : ''}
        </div>
        <button type="button" onclick="holdBellActions.releaseHold('${escapeHtml(h.id)}')" style="background-color: var(--bg-surface); color: var(--danger);" class="h-7 px-3 rounded-[9px] text-[10.5px] font-bold shrink-0 cursor-pointer border-0">Gỡ</button>
      </div>
    `;
  }).join('');

  return renderModalShellHtml({
    onBackdropClick: 'holdBellActions.closeBellDrawer()',
    maxWidthCls: 'max-w-md',
    alwaysCenter: true,
    headerHtml: renderModalHeaderHtml({
      badge: 'THÔNG BÁO',
      title: `Lịch giữ chỗ (${activeHolds.length})`,
      onClose: 'holdBellActions.closeBellDrawer()',
      tone: 'amber'
    }),
    bodyHtml,
    footerHtml: `
      <div class="flex items-center gap-2">
        <button type="button" onclick="holdBellActions.createQuickHold()" style="background: var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%));" class="flex-1 h-10 rounded-[12px] text-white font-extrabold text-[12px] cursor-pointer border-0">+ Giữ lịch nhanh</button>
        <button type="button" onclick="holdBellActions.closeBellDrawer()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 px-4 rounded-[12px] text-[12px] font-bold cursor-pointer border-0">Đóng</button>
      </div>
    `
  });
}

export function renderCrewManifestModalHtml() {
  if (!state.crewManifestShowId) return '';
  const sh = (state.shows || []).find(s => s.id === state.crewManifestShowId);
  if (!sh) return '';

  const defaultText = [
    ...(sh.memberIds || []).map((mid, i) => {
      const p = state.memberProfiles?.[mid] || {};
      const name = (state.officialLegalNames?.[mid] || p.fullName || getMember(mid).name).toUpperCase();
      return `${i + 1}. ${name} | CCCD: ${p.cccd || 'Chưa cập nhật'} | SĐT: ${p.phone || '-'}`;
    }),
    ...(sh.externalCrew || []).map((ext, j) => {
      const extName = String(ext?.name || '').trim().toUpperCase() || `NS ${j + 1}`;
      const roleText = Array.isArray(ext?.roles) && ext.roles.length > 0 ? ` (${ext.roles.join(', ')})` : '';
      return `${(sh.memberIds || []).length + j + 1}. ${extName}${roleText} | CCCD: ${ext?.cccd || 'Chưa cập nhật'} | SĐT: ${ext?.phone || '-'}`;
    })
  ].join('\n');

  const draftVal = typeof state.crewManifestDraft === 'string' ? state.crewManifestDraft : defaultText;

  const bodyHtml = `
    <div style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="px-3.5 py-2 rounded-[12px] text-[11.5px] flex items-center justify-between gap-2">
      <span class="truncate">Show: <b style="color: var(--text-primary);">${escapeHtml(sh.location)}</b></span>
      <span style="color: var(--accent);" class="font-bold shrink-0">${escapeHtml(formatShowDatesSmart(sh))}</span>
    </div>
    <textarea
      id="crew-manifest-textarea"
      rows="7"
      oninput="appActions.updateCrewManifestDraft(this.value)"
      style="background-color: var(--bg-subtle); color: var(--text-primary);"
      class="w-full p-3.5 rounded-[14px] border-0 text-[11.5px] leading-relaxed focus:outline-none"
    >${escapeHtml(draftVal)}</textarea>
  `;

  return renderModalShellHtml({
    onBackdropClick: 'appActions.closeCrewManifestModal()',
    maxWidthCls: 'max-w-md',
    alwaysCenter: true,
    headerHtml: renderModalHeaderHtml({
      badge: 'NHÂN SỰ',
      title: 'Danh sách nhân sự (CCCD / SĐT)',
      onClose: 'appActions.closeCrewManifestModal()'
    }),
    bodyHtml,
    footerHtml: `
      <div class="flex items-center gap-2">
        <button type="button" onclick="appActions.resetCrewManifestDraft('${escapeHtml(sh.id)}')" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 px-4 rounded-[12px] border-0 text-[12px] font-bold cursor-pointer">Khôi phục</button>
        <button type="button" onclick="appActions.copyCrewManifestText('${escapeHtml(sh.id)}')" style="background: var(--accent-grad);" class="flex-1 h-10 rounded-[12px] border-0 text-white font-extrabold text-[12px] cursor-pointer">Copy danh sách</button>
      </div>
    `
  });
}

export function renderClientDebtBillModalHtml() {
  const dbm = state.clientDebtBillModal;
  if (!dbm) return '';
  const clientFilter = dbm.clientFilter || 'all';
  const allRows = Array.isArray(dbm.rows) ? dbm.rows : [];
  const visibleRows = clientFilter === 'all' ? allRows : allRows.filter(r => r.clientKey === clientFilter);
  const totalPrice = visibleRows.reduce((s, r) => s + (Number(r.clientPrice) || 0), 0);
  const totalPaid = visibleRows.reduce((s, r) => s + (Number(r.depositPaid) || 0), 0);
  const totalRemaining = visibleRows.reduce((s, r) => s + (Number(r.remaining) || 0), 0);

  const prof = state.memberProfiles?.[state.currentUserId] || {};
  const bankHolderName = (state.officialLegalNames?.[state.currentUserId] || prof.fullName || dbm.ownerName || '').trim().toUpperCase();
  const qrUrl = prof.bankAcc ? buildVietQrUrl(prof.bankBin, prof.bankAcc) : '';
  const noAnim = Boolean(dbm._skipAnim);
  const clients = Array.isArray(dbm.clients) ? dbm.clients : [];
  const fmt = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;

  return `
    <div
      onclick="ownerActions.closeClientDebtBill()"
      style="font-family: var(--app-font);${noAnim ? ' animation: none !important;' : ''}"
      class="as-backdrop-anim fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 tabular-nums"
    >
      <div
        onclick="event.stopPropagation()"
        id="client-debt-bill-capture-area"
        style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.55);${noAnim ? ' animation: none !important;' : ''}"
        class="as-sheet-slide-up w-full max-w-2xl rounded-t-[26px] sm:rounded-[22px] text-[11.5px] flex flex-col max-h-[90dvh] overflow-hidden"
      >
        <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="as-debt-bill-head px-4 sm:px-5 py-3.5 border-b space-y-2.5 shrink-0">
          <div class="flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              <span style="background: var(--accent-grad);" class="px-2.5 py-1 rounded-full text-[9.5px] font-extrabold text-white uppercase shrink-0">CÔNG NỢ</span>
              <div class="min-w-0">
                <h3 class="font-extrabold text-[14px] leading-tight truncate">Công nợ khách hàng (${escapeHtml(dbm.periodLabel || '')})</h3>
                <p style="color: var(--text-secondary);" class="text-[10.5px] font-medium mt-0.5 truncate">Phụ trách: <b style="color: var(--text-primary);">${escapeHtml(dbm.ownerName || '')}</b></p>
              </div>
            </div>
            <button
              type="button"
              onclick="ownerActions.closeClientDebtBill()"
              aria-label="Đóng"
              style="background-color: var(--bg-surface); color: var(--text-secondary);"
              class="w-8 h-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer transition"
            >${M_SVG.close}</button>
          </div>

          ${clients.length > 1 ? `
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar" style="-webkit-overflow-scrolling: touch; touch-action: pan-x;">
              <button
                type="button"
                onclick="ownerActions.setClientDebtFilter('all')"
                style="background: ${clientFilter === 'all' ? 'var(--accent-grad)' : 'var(--bg-surface)'}; color: ${clientFilter === 'all' ? '#ffffff' : 'var(--text-secondary)'};"
                class="h-7 px-3 rounded-full border-0 text-[10.5px] font-bold shrink-0 cursor-pointer transition"
              >Tất cả (${allRows.length})</button>
              ${clients.map(c => {
                const active = clientFilter === c.key;
                const safeKey = escapeHtml(String(c.key || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
                return `
                  <button
                    type="button"
                    onclick="ownerActions.setClientDebtFilter('${safeKey}')"
                    style="background: ${active ? 'var(--accent-grad)' : 'var(--bg-surface)'}; color: ${active ? '#ffffff' : 'var(--text-secondary)'};"
                    class="h-7 px-3 rounded-full border-0 text-[10.5px] font-bold shrink-0 cursor-pointer transition"
                  >${escapeHtml(c.label)} (${c.count})</button>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>

        <div style="-webkit-overflow-scrolling: touch;" class="as-debt-bill-body flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-4 sm:p-5 space-y-3">
          ${visibleRows.length === 0 ? `
            <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="py-8 text-center rounded-[14px] text-[12px]">
              Chưa có show công nợ nào trong danh mục này.
            </div>
          ` : `
            <div class="sm:hidden space-y-2">
              ${visibleRows.map(r => {
                const rem = Number(r.remaining) || 0;
                return `
                  <div style="background-color: var(--bg-subtle);" class="p-3 rounded-[14px] space-y-2">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <div class="text-[10.5px] font-bold" style="color: var(--accent);">${escapeHtml(r.dateLabel || '')}</div>
                        <div class="text-[12.5px] font-extrabold leading-snug mt-0.5 break-words" style="color: var(--text-primary);">${escapeHtml(r.title || '')}</div>
                      </div>
                      <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold shrink-0" style="background-color: ${rem > 0 ? 'var(--danger-soft)' : 'var(--ok-soft)'}; color: ${rem > 0 ? 'var(--danger)' : 'var(--ok)'};">
                        ${rem > 0 ? `Nợ ${fmt(rem)}` : 'Đã xong ✓'}
                      </span>
                    </div>

                    <input
                      type="text"
                      value="${escapeHtml(r.content || '')}"
                      oninput="ownerActions.updateClientDebtRowContent('${escapeHtml(r.showId)}', this.value)"
                      placeholder="Ghi nội dung gửi khách..."
                      style="background-color: var(--bg-surface); color: var(--text-primary);"
                      class="w-full h-8 px-2.5 rounded-[9px] border-0 text-[11px] font-medium focus:outline-none"
                    />

                    <div class="grid grid-cols-3 gap-1.5 text-[10.5px] pt-0.5">
                      <div>
                        <span class="block text-[9px] font-bold uppercase" style="color: var(--text-muted);">Báo giá</span>
                        <b style="color: var(--text-primary);">${fmt(r.clientPrice)}</b>
                      </div>
                      <div>
                        <span class="block text-[9px] font-bold uppercase" style="color: var(--text-muted);">Đã thu</span>
                        <b style="color: var(--ok);">${fmt(r.depositPaid)}</b>
                      </div>
                      <div class="text-right">
                        <span class="block text-[9px] font-bold uppercase" style="color: var(--text-muted);">Còn lại</span>
                        <b style="color: ${rem > 0 ? 'var(--danger)' : 'var(--ok)'};">${fmt(rem)}</b>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div style="background-color: var(--bg-subtle);" class="hidden sm:block rounded-[14px] overflow-hidden">
              <table class="w-full border-collapse text-[11.5px]">
                <thead style="color: var(--text-muted); border-bottom: 1px solid var(--border-subtle);" class="font-bold">
                  <tr>
                    <th class="py-2.5 px-3 text-left">Show / Khách</th>
                    <th class="py-2.5 px-2.5 text-left">Nội dung</th>
                    <th class="py-2.5 px-2.5 text-right">Báo giá</th>
                    <th class="py-2.5 px-2.5 text-right">Đã thu</th>
                    <th class="py-2.5 px-3 text-right">Còn lại</th>
                  </tr>
                </thead>
                <tbody style="background-color: var(--bg-surface);">
                  ${visibleRows.map(r => {
                    const rem = Number(r.remaining) || 0;
                    return `
                      <tr style="border-top: 1px solid var(--border-subtle);">
                        <td class="py-2 px-3 font-bold align-middle">${escapeHtml(r.dateLabel || '')} • ${escapeHtml(r.title || '')}</td>
                        <td class="py-1.5 px-2.5 align-middle">
                          <input
                            type="text"
                            value="${escapeHtml(r.content || '')}"
                            oninput="ownerActions.updateClientDebtRowContent('${escapeHtml(r.showId)}', this.value)"
                            placeholder="Ghi nội dung..."
                            style="background-color: var(--bg-subtle); color: var(--text-primary);"
                            class="w-full h-7 px-2 rounded-[7px] border-0 text-[11px] focus:outline-none"
                          />
                        </td>
                        <td class="py-2 px-2.5 text-right font-semibold whitespace-nowrap align-middle">${fmt(r.clientPrice)}</td>
                        <td class="py-2 px-2.5 text-right font-semibold whitespace-nowrap align-middle" style="color: var(--ok);">${fmt(r.depositPaid)}</td>
                        <td class="py-2 px-3 text-right font-extrabold whitespace-nowrap align-middle" style="color: ${rem > 0 ? 'var(--danger)' : 'var(--ok)'};">${fmt(rem)}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}

          <div class="grid grid-cols-3 gap-2">
            <div style="background-color: var(--bg-subtle);" class="px-2.5 py-2 rounded-[12px]">
              <div class="text-[9.5px] font-bold uppercase" style="color: var(--text-muted);">Báo giá</div>
              <div class="text-[12.5px] sm:text-[13.5px] font-extrabold mt-0.5 truncate" style="color: var(--text-primary);">${fmt(totalPrice)}</div>
            </div>
            <div style="background-color: var(--ok-soft);" class="px-2.5 py-2 rounded-[12px]">
              <div class="text-[9.5px] font-bold uppercase" style="color: var(--ok);">Đã thu</div>
              <div class="text-[12.5px] sm:text-[13.5px] font-extrabold mt-0.5 truncate" style="color: var(--ok);">${fmt(totalPaid)}</div>
            </div>
            <div style="background-color: ${totalRemaining > 0 ? 'var(--danger-soft)' : 'var(--ok-soft)'};" class="px-2.5 py-2 rounded-[12px]">
              <div class="text-[9.5px] font-bold uppercase" style="color: ${totalRemaining > 0 ? 'var(--danger)' : 'var(--ok)'};">Còn nợ</div>
              <div class="text-[12.5px] sm:text-[13.5px] font-extrabold mt-0.5 truncate" style="color: ${totalRemaining > 0 ? 'var(--danger)' : 'var(--ok)'};">${fmt(totalRemaining)}</div>
            </div>
          </div>

          ${qrUrl ? `
            <div style="background-color: var(--bg-subtle);" class="as-debt-bill-qr flex items-center justify-between gap-3 p-3 rounded-[16px]">
              <div class="text-[11px] space-y-0.5 min-w-0">
                <div class="font-extrabold uppercase tracking-wide text-[10px] whitespace-nowrap" style="color: var(--text-muted);">Chuyển khoản VietQR</div>
                <div style="color: var(--text-secondary);" class="truncate">Ngân hàng: <b style="color: var(--text-primary);">${escapeHtml(getBankName(prof.bankBin))}</b></div>
                <div style="color: var(--text-secondary);" class="truncate">Chủ TK: <b class="uppercase" style="color: var(--text-primary);">${escapeHtml(bankHolderName)}</b></div>
                <div style="color: var(--text-secondary);" class="truncate">Số TK: <b style="color: var(--accent);">${escapeHtml(prof.bankAcc)}</b></div>
              </div>
              <img src="${qrUrl}" alt="VietQR" class="vietqr-img-el w-20 h-20 sm:w-24 sm:h-24 object-contain bg-white p-1.5 rounded-[12px] shrink-0" />
            </div>
          ` : ''}
        </div>

        <div style="padding-bottom: max(12px, env(safe-area-inset-bottom)); background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="as-debt-bill-actions px-4 sm:px-5 pt-3 border-t grid grid-cols-2 gap-2 shrink-0">
          <button type="button" onclick="ownerActions.captureClientDebtBill()" style="background-color: var(--warning-soft); color: var(--warning);" class="h-10 rounded-[12px] border-0 font-extrabold text-[12px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition">${M_SVG.camera}<span>Xuất Ảnh Bill</span></button>
          <button type="button" onclick="ownerActions.copyClientDebtText()" style="background: var(--accent-grad);" class="h-10 rounded-[12px] border-0 text-white font-extrabold text-[12px] cursor-pointer transition">Copy Gửi Khách</button>
        </div>
      </div>
    </div>
  `;
}

export function renderQuickExpenseModalHtml() {
  const q = state.quickExpenseModal;
  if (!q) return '';
  const uid = state.currentUserId;
  const d = new Date();
  const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = (iso, n) => {
    const m = String(iso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return iso;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };

  const activeShows = (state.shows || []).filter(sh => {
    if (!sh || sh.isCancelled || sh.isHold || !sh.startDate) return false;
    return sh.startDate <= todayIso && addDays(sh.endDate || sh.startDate, 1) >= todayIso &&
      (sh.ownerId === uid || (Array.isArray(sh.memberIds) && sh.memberIds.includes(uid)));
  });

  const drafts = Array.isArray(q.drafts) && q.drafts.length ? q.drafts : [{ id: '', title: '', amountRaw: '' }];
  const selectedShow = activeShows.find(s => s.id === q.showId) || activeShows[0] || null;
  const participantIds = Array.from(new Set([
    ...(Array.isArray(selectedShow?.memberIds) ? selectedShow.memberIds : []),
    ...(selectedShow?.ownerId ? [selectedShow.ownerId] : []),
    ...(uid ? [uid] : [])
  ].filter(Boolean)));
  const activePayerId = participantIds.includes(q.payerId)
    ? q.payerId
    : (participantIds.includes(uid) ? uid : (participantIds[0] || uid));

  const bodyHtml = activeShows.length === 0 ? `
    <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="py-8 px-4 text-center text-[12px] rounded-[16px]">
      Hiện không có show nào đang chạy trong hôm nay/quá hạn 1 ngày để ghi phát sinh nhanh.
    </div>
  ` : `
    <div class="space-y-1.5">
      <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Chọn show</label>
      <select onchange="appActions.selectQuickExpenseShow(this.value)" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] border-0 text-[12px] font-bold focus:outline-none">
        ${activeShows.map(sh => `<option value="${escapeHtml(sh.id)}" ${q.showId === sh.id ? 'selected' : ''}>${escapeHtml(sh.location)} (${escapeHtml(formatShowDatesSmart(sh))})</option>`).join('')}
      </select>
    </div>

    <div class="space-y-1.5">
      <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Người chi</label>
      <div style="background-color: var(--bg-subtle);" class="flex flex-wrap gap-1.5 p-2.5 rounded-[14px]">
        ${participantIds.map(pid => {
          const pm = getMember(pid);
          if (!pm) return '';
          const picked = activePayerId === pid;
          return `
            <button
              type="button"
              onclick="appActions.selectQuickExpensePayer('${escapeHtml(pid)}')"
              style="${picked ? 'background: var(--accent-grad); color: #ffffff;' : 'background-color: var(--bg-surface); color: var(--text-primary);'}"
              class="h-7 px-3 rounded-full text-[11px] font-bold border-0 transition cursor-pointer inline-flex items-center"
            >${escapeHtml(pm.name)}</button>
          `;
        }).join('')}
      </div>
    </div>

    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span style="color: var(--text-muted);" class="text-[10.5px] font-extrabold uppercase tracking-wider">Khoản chi phát sinh</span>
        <button type="button" onclick="appActions.addQuickExpenseDraft()" style="background-color: var(--accent-soft); color: var(--accent);" class="h-7 px-2.5 rounded-full border-0 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer">${M_SVG.plus}<span>Thêm dòng</span></button>
      </div>
      ${drafts.map((row, idx) => `
        <div class="flex items-center gap-1.5">
          <input
            id="quick-exp-title-${idx}"
            type="text"
            value="${escapeHtml(row.title || '')}"
            oninput="appActions.updateQuickExpenseDraft(${idx}, 'title', this.value)"
            placeholder="Nội dung (VD: Gửi xe, Ăn trưa...)"
            style="background-color: var(--bg-subtle); color: var(--text-primary);"
            class="flex-1 min-w-0 h-10 px-3 rounded-[12px] border-0 text-[12px] font-semibold focus:outline-none"
          />
          <input
            id="quick-exp-amount-${idx}"
            type="text"
            inputmode="decimal"
            value="${escapeHtml(row.amountRaw || '')}"
            oninput="appActions.updateQuickExpenseDraft(${idx}, 'amountRaw', this.value)"
            placeholder="100k"
            style="background-color: var(--bg-subtle); color: var(--accent);"
            class="w-24 shrink-0 h-10 px-3 rounded-[12px] border-0 text-[12px] font-extrabold text-right focus:outline-none"
          />
          ${drafts.length > 1 || row.id ? `<button type="button" onclick="appActions.removeQuickExpenseDraft(${idx})" style="background-color: var(--danger-soft); color: var(--danger);" class="w-9 h-10 rounded-[12px] border-0 font-bold text-[12px] cursor-pointer shrink-0">✕</button>` : ''}
        </div>
      `).join('')}
    </div>
  `;

  return renderModalShellHtml({
    onBackdropClick: 'appActions.closeQuickExpenseModal()',
    maxWidthCls: 'max-w-md',
    alwaysCenter: true,
    headerHtml: renderModalHeaderHtml({
      badge: 'PHÁT SINH',
      title: 'Note chi phí phát sinh',
      onClose: 'appActions.closeQuickExpenseModal()'
    }),
    bodyHtml,
    footerHtml: `
      <div class="flex items-center gap-2">
        <button type="button" onclick="appActions.closeQuickExpenseModal()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 px-4 rounded-[12px] text-[12px] font-bold cursor-pointer border-0">Đóng</button>
        <button type="button" ${q.isSubmitting ? 'disabled' : ''} onclick="appActions.submitQuickExpense()" style="background: var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%));" class="flex-1 h-10 rounded-[12px] text-white font-extrabold text-[12px] cursor-pointer border-0 disabled:opacity-60">
          ${q.isSubmitting ? 'Đang lưu...' : 'Lưu Phát Sinh'}
        </button>
      </div>
    `
  });
}

export function renderDayShowsPickerModalHtml() {
  const picker = state.dayShowsPickerModal;
  if (!picker || !Array.isArray(picker.showIds) || !picker.showIds.length) return '';
  const list = picker.showIds
    .map(id => (state.shows || []).find(s => s && s.id === id))
    .filter(Boolean);
  if (!list.length) return '';

  const memLabel = picker.memberId ? getMember(picker.memberId).name : '';

  const bodyHtml = list.map((sh, idx) => {
    const partner = getVisiblePartnerText(sh);
    const owner = getMember(sh.ownerId);

    const crewChipsHtml = [
      ...(sh.memberIds || []).map(mid => {
        const m = getMember(mid);
        const rolesArr = Array.isArray(sh.roles?.[mid]) ? sh.roles[mid].filter(Boolean) : [];
        const isFocus = picker.memberId && mid === picker.memberId;
        return `
          <span style="background-color: ${isFocus ? 'var(--accent-soft)' : 'var(--bg-surface)'};" class="rounded-[8px] px-2 py-1 inline-flex items-center gap-1.5 text-[10.5px]">
            <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${escapeHtml(m.bg || 'var(--accent)')};"></span>
            <span style="color: ${isFocus ? 'var(--accent)' : 'var(--text-primary)'};" class="font-bold">${escapeHtml(m.name)}</span>
            ${rolesArr.length ? `<span style="color: var(--text-secondary);" class="font-medium">${escapeHtml(rolesArr.join(' · '))}</span>` : ''}
          </span>
        `;
      }),
      ...(sh.externalCrew || []).map((p, eIdx) => {
        const label = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
        const rolesArr = Array.isArray(p?.roles) ? p.roles.filter(Boolean) : [];
        return `
          <span style="background-color: var(--bg-surface);" class="rounded-[8px] px-2 py-1 inline-flex items-center gap-1.5 text-[10.5px]">
            <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--warning);"></span>
            <span style="color: var(--text-primary);" class="font-bold">${escapeHtml(label)}</span>
            ${rolesArr.length ? `<span style="color: var(--text-secondary);" class="font-medium">${escapeHtml(rolesArr.join(' · '))}</span>` : ''}
          </span>
        `;
      })
    ].join('');

    return `
      <div
        onclick="appActions.closeDayShowsPicker(); appActions.openShowDetail('${escapeHtml(sh.id)}');"
        style="background-color: var(--bg-subtle);"
        class="w-full p-3.5 rounded-[16px] text-left space-y-2.5 cursor-pointer transition hover:opacity-90"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-start gap-2.5 min-w-0">
            <span style="background: var(--accent-grad);" class="w-6 h-6 mt-0.5 rounded-[8px] text-white text-[10.5px] font-extrabold inline-flex items-center justify-center shrink-0">${idx + 1}</span>
            <div class="min-w-0">
              <div style="color: var(--text-primary);" class="font-extrabold text-[13px] leading-snug truncate">
                ${escapeHtml(sh.location)}${partner ? ` <span class="font-medium" style="color: var(--text-muted);">(${escapeHtml(partner)})</span>` : ''}
              </div>
              <div style="color: var(--text-secondary);" class="text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span class="font-bold" style="color: var(--accent);">${escapeHtml(formatShowDatesSmart(sh))}</span>
                <span class="opacity-45">•</span>
                <span>Chủ: <b style="color: var(--text-primary);">${escapeHtml(owner.name)}</b></span>
              </div>
            </div>
          </div>
          <span style="color: var(--accent);" class="text-[11px] font-bold shrink-0 mt-0.5">Chi tiết →</span>
        </div>

        <div class="flex flex-wrap gap-1.5">
          ${crewChipsHtml || `<span style="color: var(--text-muted);" class="text-[11px] italic">Chưa phân công nhân sự</span>`}
        </div>
      </div>
    `;
  }).join('');

  return renderModalShellHtml({
    onBackdropClick: 'appActions.closeDayShowsPicker()',
    maxWidthCls: 'max-w-md',
    alwaysCenter: true,
    headerHtml: renderModalHeaderHtml({
      badge: formatDayMonth(picker.dateStr),
      title: memLabel ? `Show của ${memLabel}` : 'Danh sách show trong ngày',
      subtitle: `${list.length} show trùng ngày • Chạm thẻ để mở chi tiết`,
      onClose: 'appActions.closeDayShowsPicker()'
    }),
    bodyHtml,
    footerHtml: `
      <button type="button" onclick="appActions.closeDayShowsPicker()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="w-full h-10 rounded-[12px] border-0 text-[12px] font-bold cursor-pointer transition">Đóng</button>
    `
  });
}

/**
 * Màn hình Bảo trì hệ thống (Maintenance)
 * Đồng bộ hoàn toàn hệ màu Obsidian + Sunset Coral và Light/Dark Mode
 */
export function renderMaintenanceScreenHtml() {
  const customLogo =
    state.customLogoDataUrl ||
    state.customLogoUrl ||
    state.studioLogoUrl ||
    (() => {
      try {
        return localStorage.getItem('as_custom_logo_2026') || '';
      } catch {
        return '';
      }
    })();

  const logoSrc =
    customLogo &&
    (customLogo.startsWith('data:image/') ||
      customLogo.startsWith('http://') ||
      customLogo.startsWith('https://') ||
      customLogo.startsWith('./') ||
      customLogo.startsWith('/'))
      ? customLogo
      : './assets/logo.png';

  const fallbackSvg = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%23141416%27/%3E%3Ctext x=%2732%27 y=%2740%27 text-anchor=%27middle%27 font-family=%27Arial,sans-serif%27 font-weight=%27900%27 font-size=%2722%27 fill=%27%23fb923c%27%3EA%C3%97S%3C/text%3E%3C/svg%3E";
  const customMaintNote = String(state.studioBroadcast?.maintenanceNote || '').trim();
  const broadcastNote = state.studioBroadcast?.enabled && state.studioBroadcast?.text
    ? String(state.studioBroadcast.text).trim()
    : '';
  const noteText = customMaintNote || broadcastNote;

  return `
    <style>
      .as-maint-stage {
        background-color: var(--bg-canvas);
        background-image:
          radial-gradient(circle at 86% 16%, rgba(249, 115, 22, 0.14), transparent 44%),
          radial-gradient(circle at 12% 86%, rgba(220, 38, 38, 0.09), transparent 44%);
      }
      @keyframes asMaintBlink {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.35; transform: scale(0.84); }
      }
      .as-maint-dot-blink {
        animation: asMaintBlink 1.35s ease-in-out infinite;
      }
    </style>

    <div
      style="font-family: var(--app-font); color: var(--text-primary); padding-top: max(20px, env(safe-area-inset-top)); padding-bottom: max(20px, env(safe-area-inset-bottom));"
      class="as-maint-stage fixed inset-0 z-[65] flex flex-col justify-between px-5 sm:px-10 overflow-hidden select-none tabular-nums"
    >
      <div
        aria-hidden="true"
        class="pointer-events-none absolute -right-6 top-1/2 -translate-y-1/2 font-black text-[104px] sm:text-[176px] leading-none tracking-tighter whitespace-nowrap opacity-[0.04]"
        style="color: var(--text-primary);"
      >STANDBY</div>

      <!-- Top Header -->
      <div class="relative z-10 w-full max-w-4xl mx-auto flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-[11px] overflow-hidden flex items-center justify-center shrink-0 shadow-sm" style="background-color: var(--hero-bg);">
            <img
              data-brand-logo="true"
              src="${escapeHtml(logoSrc)}"
              onerror="this.onerror=null;this.src='${fallbackSvg}';"
              alt="Action x Say"
              class="w-full h-full object-cover block"
            />
          </div>
          <div class="leading-tight">
            <div class="text-[12.5px] font-extrabold tracking-tight uppercase">Action × Say</div>
            <div class="text-[9.5px] font-bold uppercase tracking-[0.12em]" style="color: var(--text-muted);">System Standby</div>
          </div>
        </div>

        <span style="background-color: var(--accent-soft); color: var(--accent);" class="px-3 py-1 rounded-full inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
          <span style="background-color: var(--accent);" class="w-2 h-2 rounded-full as-maint-dot-blink"></span>
          <span>Maintenance</span>
        </span>
      </div>

      <!-- Center Card -->
      <div class="relative z-10 w-full max-w-4xl mx-auto my-auto flex justify-center sm:justify-start">
        <div
          style="background-color: var(--bg-elevated); border: 1px solid var(--border-default); box-shadow: var(--shadow-card);"
          class="w-full max-w-[480px] rounded-[26px] p-6 sm:p-8 space-y-5 relative overflow-hidden"
        >
          <span aria-hidden="true" class="pointer-events-none select-none absolute -right-4 -top-4 text-[96px] font-black tracking-tighter leading-none opacity-[0.045] rotate-[16deg]" style="color: var(--text-primary);">A×S</span>

          <div class="relative z-10 space-y-3">
            <div class="w-10 h-[3.5px] rounded-full" style="background: var(--accent-grad);"></div>

            <h1 class="text-[28px] sm:text-[36px] font-black tracking-tight leading-[1.08]">
              Hệ thống đang<br/>
              <span style="color: var(--accent);">tạm nghỉ chút</span>.
            </h1>

            <p style="color: var(--text-secondary);" class="text-[13px] sm:text-[13.5px] font-medium leading-relaxed">
              Đang nâng cấp và đồng bộ dữ liệu — Vui lòng quay lại sau vài phút.
            </p>
          </div>

          ${noteText ? `
            <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="relative z-10 flex items-start gap-2.5 px-3.5 py-2.5 rounded-[14px] border text-[12px] font-semibold">
              <span style="background: var(--accent-grad);" class="w-2 h-2 rounded-full mt-1.5 shrink-0"></span>
              <span class="break-words leading-snug" style="color: var(--text-primary);">${escapeHtml(noteText)}</span>
            </div>
          ` : ''}

          <div class="relative z-10 pt-1 flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onclick="appActions.checkMaintenanceStatus()"
              style="background: var(--accent-grad); box-shadow: 0 10px 24px -10px rgba(234, 88, 12, 0.55);"
              class="h-10 px-5 rounded-[13px] border-0 text-white font-extrabold text-[12px] cursor-pointer transition active:scale-[0.98]"
            >Kiểm tra lại</button>
            <button
              type="button"
              onclick="appActions.enterBackendPortal()"
              style="background-color: var(--bg-subtle); color: var(--text-secondary);"
              class="h-10 px-4 rounded-[13px] border-0 font-bold text-[11.5px] cursor-pointer transition hover:opacity-85"
            >Quản trị viên →</button>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="relative z-10 w-full max-w-4xl mx-auto flex items-center justify-between text-[10.5px] font-semibold" style="color: var(--text-muted);">
        <span>Action × Say Studio</span>
        <span>${state.selectedYear || 2026}</span>
      </div>
    </div>
  `;
}
