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
  noAnim = false
}) {
  const bodyWrapCls = bodyNoPadding
    ? 'flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll'
    : 'flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-4 sm:p-5 space-y-3.5';

  const backdropAlignCls = alwaysCenter
    ? 'items-center p-3 sm:p-4'
    : 'items-end sm:items-center p-0 sm:p-4';

  const sheetRadiusCls = alwaysCenter
    ? 'rounded-[22px] max-h-[88dvh]'
    : 'rounded-t-[26px] sm:rounded-[22px] max-h-[92dvh]';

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
        style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.45);${noAnim ? ' animation: none !important;' : ''}"
        class="as-sheet-slide-up ios-sheet w-full ${maxWidthCls} ${sheetRadiusCls} flex flex-col overflow-hidden text-[12px]"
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
    <div style="font-family: var(--app-font); top: max(14px, env(safe-area-inset-top));" class="fixed left-1/2 -translate-x-1/2 z-[70] pointer-events-none px-3 w-full max-w-sm flex justify-center">
      <div style="${isErr ? 'background-color: #dc2626; color: #ffffff;' : 'background-color: var(--hero-bg, #141416); color: #ffffff;'}" class="px-4 py-2 rounded-full text-[11.5px] font-bold shadow-xl">
        ${escapeHtml(state.toast.message || '')}
      </div>
    </div>
  `;
}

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

  // Mã hóa dấu nháy đơn thành %27 để không làm vỡ chuỗi JS trong thuộc tính onerror
  const fallbackLogoSvg = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2710%27 fill=%27%230f172a%27/%3E%3Ctext x=%2732%27 y=%2740%27 text-anchor=%27middle%27 font-family=%27Arial,sans-serif%27 font-weight=%27900%27 font-size=%2722%27 fill=%27%23fbbf24%27%3EA%C3%97S%3C/text%3E%3C/svg%3E";

  // Nền ảnh kiểu 2 (Máy quay) phủ sương sáng dịu để avatar luôn nổi bật và nhẹ máy
  const cameraBgUrl = 'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1600&q=75';
  const photoStageStyle = `background-color: #eef2f6; background-image: linear-gradient(135deg, rgba(244, 246, 249, 0.84) 0%, rgba(238, 243, 248, 0.74) 55%, rgba(226, 242, 239, 0.80) 100%), url('${cameraBgUrl}'); background-size: cover; background-position: center; background-repeat: no-repeat;`;

  const renderTileArt = (m, isPinCard = false) => {
    const prof = state.memberProfiles?.[m.id] || {};
    const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
    if (av) {
      return `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" loading="lazy" decoding="async" class="w-full h-full object-cover block" />`;
    }
    const bgTop = m.bg || '#334155';
    return `
      <div style="background: linear-gradient(155deg, ${bgTop} 0%, #0b0f17 145%); color: ${m.text || '#ffffff'};" class="w-full h-full flex items-center justify-center">
        <span class="${isPinCard ? 'text-xl' : 'text-[14px] md:text-[17px] -mt-2'} font-extrabold tracking-tight">${escapeHtml(getMemberInitials(m))}</span>
      </div>
    `;
  };

  const renderMemberTile = (m, idx, sizeCls) => `
    <button
      type="button"
      onclick="appActions.chooseMemberForPin('${escapeHtml(m.id)}')"
      class="as-pin-crew-tile ${sizeCls} shrink-0 cursor-pointer text-left group"
    >
      ${renderTileArt(m, false)}
      <span class="pointer-events-none absolute top-1.5 left-1.5 px-1 py-[1px] rounded-[3px] bg-black/50 text-white/90 text-[7px] md:text-[8px] font-mono font-bold leading-none">#${String(idx + 1).padStart(2, '0')}</span>
      <div class="pointer-events-none absolute inset-x-0 bottom-0 pt-5 pb-1.5 px-1.5 md:px-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
        <span class="block text-[9.5px] md:text-[11px] font-extrabold text-white tracking-tight truncate">${escapeHtml(m.name)}</span>
      </div>
    </button>
  `;

  // Giao diện nhập mã PIN trực tiếp ngay trong cùng khung panel (không nhảy kích thước)
  const renderInlinePinHtml = () => {
    const m = getMember(pm.selectedId) || { id: pm.selectedId, name: 'Nhân sự', bg: '#334155', text: '#ffffff' };
    const memIdx = membersList.findIndex(item => item.id === pm.selectedId);
    const curPin = String(pm.pinInput || '');
    const len = curPin.length;

    return `
      <div class="as-pin-fade flex-1 flex flex-col justify-between min-h-[280px] md:min-h-0">
        <!-- Thanh tiêu đề đồng bộ với bước chọn lưới (chỉ hiện trên Desktop) -->
        <div class="hidden md:flex items-center justify-between gap-3 pb-3.5 mb-4 border-b border-slate-900/10">
          <button
            type="button"
            onclick="appActions.backToSelectMemberPin()"
            class="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-slate-600 hover:text-[#0f766e] cursor-pointer transition bg-transparent border-0 p-0"
          >
            <span>←</span>
            <span>Chọn nhân sự khác</span>
          </button>
          ${memIdx >= 0 ? `<span class="text-[10.5px] font-mono font-bold text-slate-500">#${String(memIdx + 1).padStart(2, '0')}</span>` : ''}
        </div>

        <!-- Nội dung nhập PIN căn giữa cân đối -->
        <div class="my-auto py-3 flex flex-col items-center text-center space-y-5">
          <div class="flex flex-col items-center gap-2.5">
            <div class="w-[76px] h-[76px] md:w-[88px] md:h-[88px] rounded-[8px] overflow-hidden shadow-[0_14px_28px_-12px_rgba(15,23,42,0.35)] shrink-0">
              ${renderTileArt(m, true)}
            </div>
            <div class="space-y-0.5">
              <div class="font-black text-[17px] md:text-[19px] text-[#181a20] uppercase tracking-tight leading-tight">${escapeHtml(m.name)}</div>
              <div class="text-[11.5px] text-slate-500 font-medium">Nhập mã PIN 4 số để tiếp tục</div>
            </div>
          </div>

          <!-- 4 ô mã PIN trực quan + input số phủ lên để gõ/chạm mượt trên cả Desktop & Mobile -->
          <div class="relative inline-flex items-center gap-2.5 md:gap-3">
            ${[0, 1, 2, 3].map(i => {
              const filled = i < len;
              const isCurrent = i === Math.min(len, 3);
              return `
                <div
                  data-pin-slot="${i}"
                  class="w-12 h-12 md:w-14 md:h-14 rounded-[8px] bg-white/95 border flex items-center justify-center shadow-[0_2px_8px_-3px_rgba(15,23,42,0.12)] transition-all ${
                    pm.error
                      ? 'border-rose-400 bg-rose-50/70'
                      : filled
                        ? 'border-[#0f766e] ring-2 ring-[#0f766e]/15'
                        : isCurrent
                          ? 'border-slate-400'
                          : 'border-slate-200/90'
                  }"
                >
                  <span data-pin-dot="1" class="w-2.5 h-2.5 rounded-full transition-all ${filled ? 'bg-[#0f766e] scale-100' : 'bg-slate-200 scale-75'}"></span>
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
              oninput="const c=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=c;document.querySelectorAll('[data-pin-slot]').forEach((slot,i)=>{const f=i<c.length;const cur=i===Math.min(c.length,3);slot.className='w-12 h-12 md:w-14 md:h-14 rounded-[8px] bg-white/95 border flex items-center justify-center shadow-[0_2px_8px_-3px_rgba(15,23,42,0.12)] transition-all '+(f?'border-[#0f766e] ring-2 ring-[#0f766e]/15':cur?'border-slate-400':'border-slate-200/90');const dot=slot.querySelector('[data-pin-dot]');if(dot)dot.className='w-2.5 h-2.5 rounded-full transition-all '+(f?'bg-[#0f766e] scale-100':'bg-slate-200 scale-75');});appActions.handleNativePinInput(c);"
              autofocus
              class="absolute inset-0 w-full h-full opacity-0 cursor-text"
            />
          </div>

          <div class="min-h-[20px] flex items-center justify-center">
            ${pm.error
              ? `<span class="px-2.5 py-1 rounded-[5px] bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-600">${escapeHtml(pm.error)}</span>`
              : pm.loading
                ? `<span class="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#0f766e]"><span class="w-2 h-2 rounded-full bg-[#0f766e] animate-pulse"></span>Đang xác thực mã PIN...</span>`
                : `<span class="text-[11px] text-slate-600 font-medium">Chạm vào các ô để nhập mật khẩu</span>`
            }
          </div>

          <!-- Nút bấm Chọn nhân sự khác riêng cho Mobile, nằm ngay dưới ô nhập PIN -->
          <div class="md:hidden w-full max-w-[240px] pt-1">
            <button
              type="button"
              onclick="appActions.backToSelectMemberPin()"
              class="w-full h-10 px-4 rounded-[8px] bg-white/90 hover:bg-white active:scale-[0.98] border border-slate-900/12 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.28)] text-[#181a20] font-bold text-[12px] inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <span class="text-[#0f766e]">←</span>
              <span>Chọn nhân sự khác</span>
            </button>
          </div>
        </div>

        <div class="hidden md:flex pt-3 border-t border-slate-900/10 items-center justify-center">
          <span class="text-[10.5px] text-slate-500 font-medium">Tự động đăng nhập khi đủ 4 chữ số</span>
        </div>
      </div>
    `;
  };

  // Mobile: chia hàng Sóng Ziczac #10: 3(trái) - 3(phải) - 3(trái) - 4(giữa)
  const mobileZigzagRows = [
    { startIdx: 0, items: membersList.slice(0, 3), alignCls: 'justify-start' },
    { startIdx: 3, items: membersList.slice(3, 6), alignCls: 'justify-end' },
    { startIdx: 6, items: membersList.slice(6, 9), alignCls: 'justify-start' },
    { startIdx: 9, items: membersList.slice(9, 13), alignCls: 'justify-center' }
  ].filter(row => row.items.length > 0);
  // Hỗ trợ thêm nếu ekip phát sinh trên 13 người
  for (let i = 13; i < membersList.length; i += 4) {
    mobileZigzagRows.push({
      startIdx: i,
      items: membersList.slice(i, i + 4),
      alignCls: 'justify-center'
    });
  }

  // Desktop: chia hàng 5 - 5 - 3 căn trái
  const desktopRows = [];
  for (let i = 0; i < membersList.length; i += 5) {
    desktopRows.push({
      startIdx: i,
      items: membersList.slice(i, i + 5)
    });
  }

  const isPinStep = pm.step === 'pin' && Boolean(pm.selectedId);

  return `
    <style>
      .as-pin-sidebar-dark {
        background:
          radial-gradient(circle at 12% 10%, rgba(56, 202, 179, 0.18), transparent 48%),
          radial-gradient(circle at 88% 92%, rgba(251, 191, 36, 0.07), transparent 44%),
          linear-gradient(165deg, #0b0f17 0%, #111827 100%);
      }
      .as-pin-art-stroke {
        color: transparent;
        -webkit-text-stroke: 1.5px rgba(15, 23, 42, 0.13);
      }
      .as-pin-crew-tile {
        position: relative;
        border-radius: 6px;
        overflow: hidden;
        border: 0;
        background-color: transparent;
        box-shadow: 0 6px 16px -6px rgba(15, 23, 42, 0.28);
        transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .as-pin-crew-tile:hover {
        transform: translateY(-2px);
        box-shadow: 0 14px 26px -10px rgba(15, 23, 42, 0.42), 0 0 0 2px rgba(15, 118, 110, 0.35);
      }
      .as-pin-crew-tile:active {
        transform: scale(0.96);
      }
      @keyframes asPinFadeSlide {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .as-pin-fade {
        animation: asPinFadeSlide 0.18s ease-out both;
      }
    </style>

    <div
      style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif; padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom);"
      class="fixed inset-0 w-screen h-[100dvh] z-50 flex flex-col md:grid md:grid-cols-[360px_minmax(0,1fr)] lg:grid-cols-[440px_minmax(0,1fr)] xl:grid-cols-[480px_minmax(0,1fr)] bg-[#0b0f17] overflow-hidden tabular-nums"
    >
      <!-- Sidebar trái (Desktop) / Header trên (Mobile) -->
      <aside class="as-pin-sidebar-dark relative z-10 text-white px-5 pt-5 pb-4 md:p-9 lg:p-12 flex flex-col justify-between gap-3.5 md:gap-6 border-b md:border-b-0 md:border-r border-slate-800 shrink-0">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-3 md:gap-3.5 min-w-0">
            <img
              data-brand-logo="true"
              src="${escapeHtml(logoSrc)}"
              onerror="this.onerror=null;this.src='${fallbackLogoSvg}';"
              alt="Action x Say"
              class="w-10 h-10 md:w-12 md:h-12 lg:w-14 lg:h-14 rounded-[8px] border border-white/15 object-cover shrink-0 bg-slate-900 shadow-sm"
            />
            <span class="text-[11.5px] md:text-[13px] font-extrabold uppercase tracking-[0.2em] text-[#38cab3] truncate">ACTION × SAY</span>
          </div>
        </div>

        <div class="space-y-1.5 md:space-y-4 md:my-auto">
          <div class="w-7 md:w-9 h-[2.5px] md:h-[3px] bg-[#38cab3]"></div>
          <h1 class="text-[20px] md:text-[34px] lg:text-[38px] font-black tracking-tight leading-[1.1] text-white">
            <span class="md:hidden">Chọn hồ sơ của bạn.</span>
            <span class="hidden md:inline">Chọn hồ sơ<br/>của bạn.</span>
          </h1>
          <p class="text-[11.5px] md:text-[13.5px] text-slate-300/80 leading-relaxed md:max-w-[320px]">
            Chạm trực tiếp vào avatar và nhập mã PIN để đăng nhập.
          </p>
        </div>

        <div class="hidden md:flex items-center justify-between pt-4 border-t border-white/10 text-[11.5px] text-slate-400">
          <span>Ekip ${membersList.length} thành viên</span>
          <button
            type="button"
            onclick="appActions.enterBackendPortal()"
            class="h-7 px-3 rounded-[5px] bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-[#5eead4] cursor-pointer transition"
          >Admin →</button>
        </div>
      </aside>

      <!-- Vùng phải (Desktop) / Dưới (Mobile): Nền ảnh Máy quay + Viewfinder Corners + Chữ CREW 2 lớp -->
      <section style="${photoStageStyle}" class="relative flex-1 min-h-0 flex flex-col justify-between overflow-y-auto custom-scroll text-[#181a20]">
        <!-- 4 góc khung ngắm Viewfinder mảnh trên Desktop -->
        <span class="hidden md:block pointer-events-none absolute top-6 left-6 w-5 h-5 border-t-2 border-l-2 border-slate-900/20"></span>
        <span class="hidden md:block pointer-events-none absolute top-6 right-6 w-5 h-5 border-t-2 border-r-2 border-slate-900/20"></span>
        <span class="hidden md:block pointer-events-none absolute bottom-6 left-6 w-5 h-5 border-b-2 border-l-2 border-slate-900/20"></span>
        <span class="hidden md:block pointer-events-none absolute bottom-6 right-6 w-5 h-5 border-b-2 border-r-2 border-slate-900/20"></span>

        <!-- Dấu hiệu góc trên trái (Desktop) -->
        <div class="hidden md:flex pointer-events-none select-none absolute top-7 left-10 items-center gap-2 text-[10px] font-mono font-bold tracking-[0.22em] text-slate-900/35 uppercase">
          <span class="w-4 h-[1.5px] bg-[#0f766e]/50"></span>
          <span>CREW ROSTER // ${state.selectedYear || 2026}</span>
        </div>

        <!-- Cụm chữ CREW nghệ thuật 2 lớp -->
        <div class="pointer-events-none select-none absolute -right-2 md:right-12 bottom-7 md:bottom-5 leading-none tracking-tighter">
          <div class="relative">
            <span class="block text-[74px] md:text-[156px] lg:text-[184px] font-black uppercase text-slate-900/[0.048]">CREW</span>
            <span class="as-pin-art-stroke absolute -top-2 -left-1.5 md:-top-3.5 md:-left-2.5 text-[74px] md:text-[156px] lg:text-[184px] font-black uppercase">CREW</span>
          </div>
        </div>

        <div class="relative z-10 flex-1 flex flex-col justify-center md:items-center px-5 md:px-10 py-4 md:py-10">
          <!-- Khung kính mờ cố định kích thước trên Desktop để không bị nhảy size khi chuyển sang bước nhập PIN -->
          <div class="w-full md:w-[554px] lg:w-[630px] xl:w-[670px] md:min-h-[396px] lg:min-h-[446px] xl:min-h-[472px] flex flex-col md:bg-white/60 md:backdrop-blur-md md:border md:border-white/80 md:rounded-[12px] md:px-7 md:py-6 lg:px-8 lg:py-7 md:shadow-[0_24px_60px_-24px_rgba(15,23,42,0.18)]">
            ${isPinStep ? renderInlinePinHtml() : `
              <!-- Thanh tiêu đề nhỏ phía trên lưới (chỉ hiện trên Desktop) -->
              <div class="hidden md:flex items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-900/10">
                <div class="flex items-center gap-2">
                  <span class="w-2 h-2 rounded-full bg-[#0f766e]"></span>
                  <span class="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#181a20]">Danh sách nhân sự</span>
                </div>
                <span class="text-[11px] font-semibold text-slate-500">${membersList.length} hồ sơ</span>
              </div>

              <!-- Mobile: xếp Sóng Ziczac #10 (3 trái - 3 phải - 3 trái - 4 giữa), bỏ nút Admin -->
              <div class="flex md:hidden flex-col gap-2.5 w-[312px] max-w-full mx-auto">
                ${mobileZigzagRows.map(row => `
                  <div class="flex items-center ${row.alignCls} gap-2 w-full">
                    ${row.items.map((m, idx) => renderMemberTile(m, row.startIdx + idx, 'w-[72px] h-[72px]')).join('')}
                  </div>
                `).join('')}
              </div>

              <!-- Desktop: lưới 5-5-3 căn trái -->
              <div class="hidden md:flex flex-col gap-3.5 lg:gap-4 w-fit my-auto">
                ${desktopRows.map(row => `
                  <div class="flex items-center gap-3.5 lg:gap-4">
                    ${row.items.map((m, idx) => renderMemberTile(m, row.startIdx + idx, 'w-[88px] h-[88px] lg:w-[100px] lg:h-[100px] xl:w-[108px] xl:h-[108px]')).join('')}
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>

        <!-- Chân trang Mobile gọn sạch -->
        <div class="md:hidden relative z-10 px-5 py-3 border-t border-slate-900/10 flex items-center justify-between text-[10.5px] text-slate-600 font-medium shrink-0">
          <span>Ekip ${membersList.length} thành viên</span>
        </div>
      </section>
    </div>
  `;
}

function renderSwitchHtml({ checked = false, onclick = '', label = '', activeBg = 'bg-[#38cab3]' }) {
  return `
    <button
      type="button"
      role="switch"
      aria-checked="${checked ? 'true' : 'false'}"
      onclick="${onclick}"
      class="inline-flex items-center gap-1.5 cursor-pointer select-none shrink-0 bg-transparent border-0 p-0"
    >
      ${label ? `<span class="text-[10.5px] ${checked ? 'text-[#181a20] font-semibold' : 'text-slate-500 font-medium'}">${escapeHtml(label)}</span>` : ''}
      <span class="relative inline-flex items-center w-7 h-4 rounded-full transition-colors ${checked ? activeBg : 'bg-[#cbd5e1]'}">
        <span class="w-3 h-3 rounded-full bg-white shadow-xs transition-transform ${checked ? 'translate-x-3.5' : 'translate-x-0.5'}"></span>
      </span>
    </button>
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

  const setStepJs = (target) => `if(state.formModal){state.formModal.step=${target};appActions.updateFormField('ownerId',state.formModal.ownerId);}`;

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
    <div class="px-3 py-2 rounded-[10px] bg-[#fff1f2] text-[#be123c] font-semibold text-[11px] flex items-center gap-1.5">
      <span class="shrink-0">${M_SVG.warn}</span>
      <span class="truncate">${escapeHtml(f.error)}</span>
    </div>
  ` : '';

  const step1Html = `
    <div class="space-y-4">
      ${errHtml}
      <div>
        <div class="text-[10.5px] font-bold uppercase tracking-[0.14em]" style="color: var(--accent);">Bước 1 — Thông tin</div>
        <h2 class="text-[20px] sm:text-[22px] font-extrabold tracking-tight mt-0.5" style="color: var(--text-primary);">${isEdit ? 'Sửa thông tin show.' : 'Tạo show mới nào.'}</h2>
        <p class="text-[11.5px] mt-0.5" style="color: var(--text-secondary);">Nhập địa điểm, đối tác và chọn người đứng tên chủ show.</p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="space-y-1.5">
          <div class="h-5 flex items-center">
            <label class="text-[11px] font-bold" style="color: var(--text-secondary);">Địa điểm / Tên show <span class="text-[#e11d48]">*</span></label>
          </div>
          <input
            type="text"
            value="${escapeHtml(f.location || '')}"
            oninput="appActions.updateFormField('location', this.value)"
            placeholder="VD: Hồ Tràm, Đà Nẵng..."
            style="background-color: var(--bg-subtle); color: var(--text-primary);"
            class="w-full h-10 px-3.5 rounded-[12px] text-[12.5px] font-semibold border-0 focus:outline-none"
          />
        </div>

        <div class="space-y-1.5">
          <div class="h-5 flex items-center justify-between gap-2">
            <label class="text-[11px] font-bold truncate" style="color: var(--text-secondary);">Đối tác / Khách hàng</label>
            <label class="inline-flex items-center gap-1.5 text-[10.5px] font-semibold cursor-pointer select-none whitespace-nowrap shrink-0" style="color: var(--text-muted);">
              <input type="checkbox" ${f.hidePartner ? 'checked' : ''} onchange="appActions.updateFormField('hidePartner', this.checked)" class="rounded accent-[#ea580c]" />
              <span>Ẩn đối tác</span>
            </label>
          </div>
          <input
            type="text"
            value="${escapeHtml(f.partner || '')}"
            oninput="appActions.updateFormField('partner', this.value)"
            placeholder="Tên công ty hoặc khách hàng..."
            style="background-color: var(--bg-subtle); color: var(--text-primary);"
            class="w-full h-10 px-3.5 rounded-[12px] text-[12.5px] font-semibold border-0 focus:outline-none"
          />
        </div>
      </div>

      <div class="space-y-2 pt-1">
        <div class="flex items-center justify-between">
          <label class="text-[11px] font-bold" style="color: var(--text-secondary);">Chủ show (${sortedMembers.length})</label>
          <span class="text-[10.5px] font-bold" style="color: var(--accent);">Đang chọn: ${escapeHtml(ownerObj.name)}</span>
        </div>
        <div class="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
          ${sortedMembers.map(m => {
            const active = f.ownerId === m.id;
            const prof = state.memberProfiles?.[m.id] || {};
            const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
            return `
              <button
                type="button"
                onclick="appActions.updateFormField('ownerId', '${escapeHtml(m.id)}')"
                class="relative py-2 px-0.5 rounded-[12px] flex flex-col items-center gap-1 cursor-pointer transition border-0"
                style="background:${active ? 'var(--hero-bg, #141416)' : 'var(--bg-subtle)'}; color:${active ? '#ffffff' : 'var(--text-secondary)'};"
              >
                <span class="w-7 h-7 rounded-full overflow-hidden text-white text-[9.5px] font-extrabold inline-flex items-center justify-center shrink-0" style="background:${m.bg || '#334155'};color:${m.text || '#fff'};">
                  ${av ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover" />` : escapeHtml(getMemberInitials(m))}
                </span>
                <span class="text-[9.5px] font-bold truncate max-w-full leading-tight">${escapeHtml(getShortMemberLabel(m.name))}</span>
                ${active ? `<span class="w-3.5 h-3.5 rounded-full text-white flex items-center justify-center absolute -top-1 -right-1" style="background: var(--accent-grad, linear-gradient(135deg, #f97316 0%, #dc2626 100%));">${M_SVG.check}</span>` : ''}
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
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label class="text-[11px] font-bold" style="color: var(--text-secondary);">Từ ngày</label>
            <input type="date" value="${escapeHtml(f.startDate || '')}" onchange="appActions.updateFormField('startDate', this.value)" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 rounded-[12px] text-[12.5px] font-bold border-0 focus:outline-none" />
          </div>
          <div class="space-y-1.5">
            <label class="text-[11px] font-bold" style="color: var(--text-secondary);">Đến ngày</label>
            <input type="date" min="${escapeHtml(f.startDate || '')}" value="${escapeHtml(f.endDate || f.startDate || '')}" onchange="appActions.updateFormField('endDate', this.value)" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 rounded-[12px] text-[12.5px] font-bold border-0 focus:outline-none" />
          </div>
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

      <div class="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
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
              class="relative py-1.5 px-0.5 rounded-[11px] flex flex-col items-center gap-0.5 cursor-pointer border-0 transition"
              style="background:${picked ? 'var(--hero-bg, #141416)' : 'var(--bg-subtle)'}; color:${picked ? '#ffffff' : 'var(--text-secondary)'};"
            >
              <span class="w-6 h-6 rounded-full overflow-hidden text-white text-[8.5px] font-extrabold inline-flex items-center justify-center shrink-0" style="background:${m.bg || '#334155'};color:${m.text || '#fff'};">
                ${av ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover" />` : escapeHtml(getMemberInitials(m))}
              </span>
              <span class="text-[9.5px] font-bold truncate max-w-full leading-tight">${escapeHtml(getShortMemberLabel(m.name))}</span>
              ${hasConflict ? `<span class="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#ef4444]"></span>` : ''}
            </button>
          `;
        }).join('')}
        <button
          type="button"
          onclick="appActions.addExternalCrewDraft()"
          class="py-1.5 px-0.5 rounded-[11px] flex flex-col items-center justify-center gap-0.5 cursor-pointer border-0 transition"
          style="background-color: var(--bg-subtle); color: var(--accent);"
        >
          <span class="w-6 h-6 rounded-full flex items-center justify-center" style="background-color: var(--accent-soft);">${M_SVG.plus}</span>
          <span class="text-[9.5px] font-bold leading-tight">CTV</span>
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
    maxWidthCls: 'max-w-[820px]',
    bodyNoPadding: true,
    headerHtml: '',
    bodyHtml: `
      <div class="grid grid-cols-1 md:grid-cols-[248px_minmax(0,1fr)] min-h-[520px]">
        <aside class="hidden md:flex flex-col justify-between p-5 border-r" style="background-color: var(--bg-subtle); border-color: var(--border-subtle);">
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

        <div class="flex flex-col min-h-0">
          <div class="px-5 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-2 border-b shrink-0" style="border-color: var(--border-subtle);">
            <span class="text-[10.5px] font-bold uppercase tracking-[0.14em]" style="color: var(--text-muted);">${isEdit ? 'CHỈNH SỬA SHOW' : 'TẠO LỊCH SHOW'}</span>
            <div class="flex items-center gap-2">
              <span class="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold" style="background-color: var(--bg-subtle); color: var(--text-secondary);">0${step} / 04</span>
              <button type="button" onclick="appActions.closeFormModal()" aria-label="Đóng" style="background-color: var(--bg-subtle); color: var(--text-secondary);" class="w-7 h-7 rounded-full border-0 inline-flex items-center justify-center cursor-pointer">${M_SVG.close}</button>
            </div>
          </div>
          <div class="md:hidden px-5 pt-3 grid grid-cols-4 gap-1.5 shrink-0">${mobileStepperHtml}</div>
          <div class="flex-1 min-h-0 overflow-y-auto custom-scroll px-5 sm:px-6 py-4">${activeBodyHtml}</div>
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

export function renderCrewPassModalHtml() {
  if (!state.crewPassModal) return '';
  const uid = state.currentUserId;
  const m = getMember(uid) || { id: uid, name: 'Nhân sự', bg: '#334155', text: '#ffffff' };
  const prof = state.memberProfiles?.[uid] || {};
  const fullName = (state.officialLegalNames?.[uid] || prof.fullName || m.name || '').trim();
  const savedAvatars = readSavedAvatarsMap();
  const avatarSrc = prof.avatarUrl || prof.avatar || savedAvatars[uid] || '';
  const cardBg = m.bg || '#334155';
  const cardText = m.text || '#ffffff';
  const hidden = Boolean(state.vipInfoHidden);
  const maskVal = (val) => (hidden ? '••••••••' : (val || 'Chưa cập nhật'));
  const isFlipped = Boolean(state.vipCardFlipped);
  const periodMode = state.vipLeaderboardPeriod === 'year' ? 'year' : 'month';
  const targetYear = Number(state.selectedYear) || new Date().getFullYear();
  const targetMonth = Number(state.selectedMonth) || (new Date().getMonth() + 1);

  // Tính bảng xếp hạng Năm để xác định hạng thẻ (Top 1-3: Titanium, 4-8: Gold, 9+: Silver)
  const membersArr = Array.isArray(state.members) ? state.members : [];
  const showsArr = Array.isArray(state.shows) ? state.shows : [];

  const buildBoard = (mode) => membersArr.map((mem, idx) => {
    const cnt = showsArr.filter(s => {
      if (!s || s.isCancelled || s.isHold || !(s.memberIds || []).includes(mem.id) || !s.startDate) return false;
      const [y, mo] = String(s.startDate).split('-').map(Number);
      if (mode === 'year') return y === targetYear;
      return y === targetYear && mo === targetMonth;
    }).length;
    return {
      id: mem.id,
      name: mem.name,
      bg: mem.bg || '#334155',
      text: mem.text || '#ffffff',
      order: Number(mem.order) || (idx + 1),
      count: cnt
    };
  }).sort((a, b) => b.count - a.count || a.order - b.order);

  const yearBoard = buildBoard('year');
  const boardMembers = periodMode === 'year' ? yearBoard : buildBoard('month');
  const maxBoardCount = Math.max(1, ...boardMembers.map(x => x.count));

  const myYearIdx = yearBoard.findIndex(x => x.id === uid);
  const myYearRank = myYearIdx >= 0 ? myYearIdx + 1 : membersArr.length || 1;
  const myYearShows = myYearIdx >= 0 ? yearBoard[myYearIdx].count : 0;

  const myBoardIdx = boardMembers.findIndex(x => x.id === uid);
  const myBoardRank = myBoardIdx >= 0 ? myBoardIdx + 1 : 1;
  const myBoardShows = myBoardIdx >= 0 ? boardMembers[myBoardIdx].count : 0;

  // Phân hạng thẻ tự động theo thứ hạng năm: 1-3 Titanium, 4-8 Gold, 9+ Silver
  const tierKey = myYearRank <= 3 ? 'titanium' : myYearRank <= 8 ? 'gold' : 'silver';
  const isTitanium = tierKey === 'titanium';

  const TIER_THEMES = {
    titanium: {
      isLight: false,
      badge: 'TITANIUM TIER',
      passTitle: 'Brushed Black Titanium',
      accent: '#e2e8f0',
      accentTextDark: '#0b0c10',
      accentRgb: '226, 232, 240',
      titleColor: '#f8fafc',
      subColor: '#cbd5e1',
      mutedColor: '#8b95a5',
      valueColor: '#ffffff',
      chipStroke: 'rgba(226, 232, 240, 0.52)',
      watermarkColor: 'rgba(255, 255, 255, 0.032)',
      shellBg: 'linear-gradient(170deg, #121418 0%, #090a0d 100%)',
      shellBorder: 'rgba(255, 255, 255, 0.13)',
      headerBg: '#0e1014',
      footerBg: '#0b0c10',
      dividerColor: 'rgba(255, 255, 255, 0.08)',
      surfaceBg: 'rgba(255, 255, 255, 0.03)',
      surfaceBorder: 'rgba(255, 255, 255, 0.09)',
      btnBg: 'rgba(255, 255, 255, 0.05)',
      btnBorder: 'rgba(255, 255, 255, 0.12)',
      btnText: '#e2e8f0',
      inputBg: '#07080b',
      fieldBg: '#07080b',
      fieldBorder: 'rgba(255, 255, 255, 0.16)',
      fieldText: '#ffffff',
      optionBg: '#0f172a',
      frontBg: 'radial-gradient(circle at 16% 12%, rgba(255, 255, 255, 0.065), transparent 46%), repeating-linear-gradient(115deg, rgba(255, 255, 255, 0.018) 0px, rgba(255, 255, 255, 0.018) 1px, transparent 1px, transparent 3.5px), linear-gradient(135deg, #17191f 0%, #0b0c10 52%, #13151b 100%)',
      frontBorder: 'rgba(255, 255, 255, 0.16)',
      backBg: 'radial-gradient(circle at 15% 10%, rgba(255, 255, 255, 0.045), transparent 48%), linear-gradient(155deg, #14161c 0%, #0a0b0e 60%, #111318 100%)',
      qrBoxBg: 'rgba(255, 255, 255, 0.035)',
      barTint: 'rgba(255, 255, 255, 0.06)',
      showCountColor: '#e2e8f0',
      sheenColor: 'rgba(255, 255, 255, 0.10)',
      scrollThumb: 'rgba(255, 255, 255, 0.24)'
    },
    gold: {
      isLight: true,
      badge: 'GOLD TIER',
      passTitle: 'Brushed Champagne Gold',
      accent: '#6b5020',
      accentTextDark: '#fffdf7',
      accentRgb: '138, 107, 50',
      titleColor: '#1c1917',
      subColor: '#57411c',
      mutedColor: '#785c2b',
      valueColor: '#1c1917',
      chipStroke: 'rgba(107, 80, 32, 0.65)',
      watermarkColor: 'rgba(87, 65, 28, 0.075)',
      shellBg: 'linear-gradient(170deg, #fbf7ec 0%, #f3e8ce 100%)',
      shellBorder: 'rgba(161, 126, 61, 0.45)',
      headerBg: 'rgba(247, 239, 219, 0.96)',
      footerBg: 'rgba(244, 233, 208, 0.96)',
      dividerColor: 'rgba(138, 107, 50, 0.22)',
      surfaceBg: 'rgba(255, 255, 255, 0.65)',
      surfaceBorder: 'rgba(161, 126, 61, 0.30)',
      btnBg: 'rgba(255, 255, 255, 0.86)',
      btnBorder: 'rgba(161, 126, 61, 0.32)',
      btnText: '#3b2b10',
      inputBg: 'rgba(138, 107, 50, 0.14)',
      fieldBg: '#ffffff',
      fieldBorder: 'rgba(161, 126, 61, 0.38)',
      fieldText: '#1c1917',
      optionBg: '#ffffff',
      frontBg: 'radial-gradient(circle at 15% 12%, rgba(255, 252, 240, 0.68), transparent 52%), repeating-linear-gradient(115deg, rgba(120, 88, 30, 0.038) 0px, rgba(120, 88, 30, 0.038) 1px, transparent 1px, transparent 4px), linear-gradient(135deg, #e7d4aa 0%, #d2b47c 48%, #e5cfa0 100%)',
      frontBorder: 'rgba(161, 126, 61, 0.50)',
      backBg: 'radial-gradient(circle at 15% 10%, rgba(255, 252, 242, 0.72), transparent 52%), linear-gradient(155deg, #efe0bc 0%, #dec48e 60%, #ead8ae 100%)',
      qrBoxBg: 'rgba(255, 255, 255, 0.42)',
      barTint: 'rgba(107, 80, 32, 0.10)',
      showCountColor: '#57411c',
      sheenColor: 'rgba(255, 255, 255, 0.45)',
      scrollThumb: 'rgba(107, 80, 32, 0.32)'
    },
    silver: {
      isLight: true,
      badge: 'SILVER TIER',
      passTitle: 'Satin Pearl Silver',
      accent: '#0f766e',
      accentTextDark: '#ffffff',
      accentRgb: '15, 118, 110',
      titleColor: '#111827',
      subColor: '#475569',
      mutedColor: '#64748b',
      valueColor: '#0f766e',
      chipStroke: 'rgba(100, 116, 139, 0.55)',
      watermarkColor: 'rgba(15, 23, 42, 0.055)',
      shellBg: 'linear-gradient(170deg, #ffffff 0%, #f1f5f9 100%)',
      shellBorder: '#cbd5e1',
      headerBg: 'rgba(248, 250, 252, 0.96)',
      footerBg: 'rgba(241, 245, 249, 0.96)',
      dividerColor: '#e2e8f0',
      surfaceBg: 'rgba(255, 255, 255, 0.92)',
      surfaceBorder: '#dce2ea',
      btnBg: '#ffffff',
      btnBorder: '#dce2ea',
      btnText: '#1e293b',
      inputBg: '#e2e8f0',
      fieldBg: '#ffffff',
      fieldBorder: '#cbd5e1',
      fieldText: '#111827',
      optionBg: '#ffffff',
      frontBg: 'radial-gradient(circle at 15% 10%, rgba(255, 255, 255, 0.96), transparent 55%), radial-gradient(circle at 90% 90%, rgba(56, 202, 179, 0.15), transparent 50%), linear-gradient(135deg, #f8fafc 0%, #e9eef5 52%, #f1f5f9 100%)',
      frontBorder: '#cbd5e1',
      backBg: 'radial-gradient(circle at 12% 10%, rgba(255, 255, 255, 0.96), transparent 52%), linear-gradient(155deg, #f8fafc 0%, #ebf0f6 60%, #f3f6fa 100%)',
      qrBoxBg: 'rgba(255, 255, 255, 0.65)',
      barTint: 'rgba(15, 118, 110, 0.08)',
      showCountColor: '#0f766e',
      sheenColor: 'rgba(255, 255, 255, 0.50)',
      scrollThumb: 'rgba(15, 118, 110, 0.28)'
    }
  };

  const th = TIER_THEMES[tierKey];
  const isLight = Boolean(th.isLight);
  const periodMonthLabel = `Tháng ${targetMonth}/${targetYear}`;
  const periodYearLabel = `Năm ${targetYear}`;

  const chipSvg = isTitanium
    ? `
      <svg width="24" height="17" viewBox="0 0 28 20" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0">
        <defs>
          <linearGradient id="asTitanChipGrad" x1="0" y1="0" x2="28" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#3a3f4b"/>
            <stop offset="50%" stop-color="#232730"/>
            <stop offset="100%" stop-color="#171920"/>
          </linearGradient>
        </defs>
        <rect x="0.75" y="0.75" width="26.5" height="18.5" rx="3.25" fill="url(#asTitanChipGrad)" stroke="${th.chipStroke}" stroke-width="1.1"/>
        <path d="M9.5 1V19M18.5 1V19M1 7.5H9.5M18.5 7.5H27M1 12.5H9.5M18.5 12.5H27" stroke="${th.chipStroke}" stroke-width="0.9" opacity="0.65"/>
      </svg>
    `
    : `
      <svg width="24" height="17" viewBox="0 0 28 20" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0 opacity-85">
        <rect x="0.75" y="0.75" width="26.5" height="18.5" rx="3.25" stroke="${th.chipStroke}" stroke-width="1.2"/>
        <path d="M9.5 1V19M18.5 1V19M1 7.5H9.5M18.5 7.5H27M1 12.5H9.5M18.5 12.5H27" stroke="${th.chipStroke}" stroke-width="1"/>
      </svg>
    `;

  const inpStyle = `background:${th.fieldBg} !important; border-color:${th.fieldBorder} !important; color:${th.fieldText} !important;`;
  const lblStyle = `color:${th.mutedColor} !important;`;
  const cardShadow = isLight
    ? 'inset 0 1px 0 rgba(255,255,255,0.85), 0 16px 32px -18px rgba(15,23,42,0.30)'
    : 'inset 0 1px 0 rgba(255,255,255,0.10), 0 20px 40px -18px rgba(0,0,0,0.85)';

  const editFormHtml = `
    <div style="color:${th.titleColor} !important;" class="space-y-2.5">
      <div class="space-y-1">
        <label style="color:${th.accent} !important;" class="block text-[9.5px] font-bold uppercase tracking-wider">Họ và tên (in trên bill / CCCD)</label>
        <input id="prof-fullname" type="text" value="${escapeHtml(prof.fullName || fullName)}" style="${inpStyle}" class="w-full h-8 px-2.5 rounded-[5px] border text-[11px] font-semibold focus:outline-none" />
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div class="space-y-1">
          <label style="${lblStyle}" class="block text-[9.5px] font-bold uppercase tracking-wider">Số CCCD</label>
          <input id="prof-cccd" type="text" value="${escapeHtml(prof.cccd || '')}" style="${inpStyle}" class="w-full h-8 px-2.5 rounded-[5px] border text-[11px] font-mono focus:outline-none" />
        </div>
        <div class="space-y-1">
          <label style="${lblStyle}" class="block text-[9.5px] font-bold uppercase tracking-wider">Ngày sinh</label>
          <input id="prof-dob" type="text" value="${escapeHtml(prof.dob || '')}" placeholder="DD/MM/YYYY" style="${inpStyle}" class="w-full h-8 px-2.5 rounded-[5px] border text-[11px] font-mono focus:outline-none" />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div class="space-y-1">
          <label style="${lblStyle}" class="block text-[9.5px] font-bold uppercase tracking-wider">Số điện thoại</label>
          <input id="prof-phone" type="text" value="${escapeHtml(prof.phone || '')}" style="${inpStyle}" class="w-full h-8 px-2.5 rounded-[5px] border text-[11px] font-mono focus:outline-none" />
        </div>
        <div class="space-y-1">
          <label style="${lblStyle}" class="block text-[9.5px] font-bold uppercase tracking-wider">Vị trí / Chức danh</label>
          <input id="prof-title" type="text" value="${escapeHtml(prof.title || '')}" placeholder="Media Crew" style="${inpStyle}" class="w-full h-8 px-2.5 rounded-[5px] border text-[11px] focus:outline-none" />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div class="space-y-1">
          <label style="${lblStyle}" class="block text-[9.5px] font-bold uppercase tracking-wider">Ngân hàng (BIN)</label>
          <select id="prof-bank-bin" style="${inpStyle}" class="w-full h-8 px-2 rounded-[5px] border text-[11px] font-semibold focus:outline-none">
            ${[['970436','Vietcombank'],['970415','VietinBank'],['970418','BIDV'],['970407','Techcombank'],['970422','MB Bank'],['970416','ACB'],['970432','VPBank'],['970423','TPBank'],['970403','Sacombank'],['970441','VIB']].map(([bin, bName]) => `<option value="${bin}" style="background:${th.optionBg};color:${th.fieldText};" ${(prof.bankBin || '970407') === bin ? 'selected' : ''}>${bName}</option>`).join('')}
          </select>
        </div>
        <div class="space-y-1">
          <label style="${lblStyle}" class="block text-[9.5px] font-bold uppercase tracking-wider">Số tài khoản</label>
          <input id="prof-bank-acc" type="text" value="${escapeHtml(prof.bankAcc || '')}" style="${inpStyle}" class="w-full h-8 px-2.5 rounded-[5px] border text-[11px] font-mono font-semibold focus:outline-none" />
        </div>
      </div>
    </div>
  `;

  const cardFrontHtml = `
    <div
      onclick="appActions.toggleVipCardFlip()"
      title="Chạm vào thẻ để lật xem Bảng Vàng Thi Đua"
      style="background:${th.frontBg}; border:1px solid ${th.frontBorder}; box-shadow:${cardShadow}; color:${th.titleColor} !important;"
      class="as-vip-sheen relative overflow-hidden rounded-[12px] p-4 cursor-pointer select-none min-h-[296px] flex flex-col justify-between"
    >
      <!-- Vòng cung trang trí -->
      <div style="border-color:rgba(${th.accentRgb},${isLight ? '0.14' : '0.07'});" class="pointer-events-none absolute -right-14 -bottom-14 w-48 h-48 rounded-full border"></div>
      <div style="border-color:rgba(${th.accentRgb},${isLight ? '0.09' : '0.045'});" class="pointer-events-none absolute -right-8 -bottom-8 w-36 h-36 rounded-full border"></div>

      <!-- Chữ chìm A×S góc trên phải -->
      <div style="color:${th.watermarkColor};" class="pointer-events-none select-none absolute -right-2 -top-3 text-[72px] font-black tracking-tighter leading-none">A×S</div>

      <!-- Chữ chìm CREW ngay sau cụm VietQR -->
      <div style="color:${th.watermarkColor};" class="pointer-events-none select-none absolute right-2 bottom-7 text-[60px] font-black tracking-tighter leading-none uppercase">CREW</div>

      <!-- Hàng trên: Chip + Thương hiệu + Hạng năm -->
      <div class="relative z-10 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          ${chipSvg}
          <div class="min-w-0">
            <div style="color:${th.accent} !important;" class="text-[8.5px] font-extrabold uppercase tracking-[0.22em] truncate">ACTION × SAY</div>
            <div style="color:${th.mutedColor} !important;" class="text-[7.5px] uppercase tracking-[0.16em] font-semibold truncate">${escapeHtml(th.passTitle)}</div>
          </div>
        </div>
        <span style="border-color:${th.frontBorder}; color:${th.accent} !important; background:${isLight ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.05)'};" class="px-2 py-0.5 rounded-full border font-mono text-[9.5px] font-bold shrink-0">
          #${myYearRank} · ${myYearShows} SHOWS
        </span>
      </div>

      <!-- Thông tin thành viên -->
      <div class="relative z-10 flex items-center gap-3 my-3">
        <div class="relative shrink-0" onclick="event.stopPropagation()">
          ${avatarSrc
            ? `<img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(m.name)}" style="box-shadow:${isLight ? '0 0 0 2px rgba(255,255,255,0.85), 0 4px 10px -4px rgba(15,23,42,0.25)' : '0 0 0 1px rgba(255,255,255,0.22)'};" class="w-12 h-12 rounded-[9px] object-cover" />`
            : `<span style="background:${cardBg};color:${cardText};box-shadow:${isLight ? '0 0 0 2px rgba(255,255,255,0.85)' : '0 0 0 1px rgba(255,255,255,0.22)'};" class="w-12 h-12 rounded-[9px] text-xs font-black uppercase flex items-center justify-center">${escapeHtml(getMemberInitials(m))}</span>`
          }
          <button
            type="button"
            onclick="appActions.triggerVipAvatarUpload()"
            title="Đổi ảnh đại diện"
            style="background:${isLight ? '#181a20' : '#0b0c10'} !important; border-color:${isLight ? '#ffffff' : 'rgba(255,255,255,0.24)'} !important; color:${isLight ? '#ffffff' : '#e2e8f0'} !important;"
            class="w-5 h-5 rounded-[4px] flex items-center justify-center absolute -bottom-1 -right-1 border cursor-pointer"
          >${M_SVG.camera}</button>
          <input id="vip-avatar-file-input" type="file" accept="image/*" onchange="appActions.handleVipAvatarUpload(this)" class="hidden" />
        </div>
        <div class="min-w-0 flex-1">
          <div style="color:${th.titleColor} !important;" class="text-[14.5px] font-black tracking-tight uppercase truncate">${escapeHtml(fullName)}</div>
          <div style="color:${th.subColor} !important;" class="flex items-center gap-1.5 text-[10.5px] font-semibold mt-0.5 min-w-0">
            <span style="color:${th.accent} !important;" class="font-bold shrink-0">${escapeHtml(m.name)}</span>
            <span class="opacity-50">•</span>
            <span class="truncate">${escapeHtml(prof.title || 'Media Crew')}</span>
          </div>
        </div>
      </div>

      <!-- Đường kẻ chuyển sắc mảnh -->
      <div style="background:linear-gradient(90deg, rgba(${th.accentRgb},${isLight ? '0.38' : '0.18'}), rgba(${th.accentRgb},0.06), transparent);" class="relative z-10 h-[1px]"></div>

      <!-- Cụm VietQR + STK -->
      <div
        style="${tierKey === 'gold' ? `background:${th.qrBoxBg}; border:1px solid rgba(138,107,50,0.22);` : isTitanium ? `background:${th.qrBoxBg}; border:1px solid rgba(255,255,255,0.09);` : ''}"
        class="relative z-10 flex items-center justify-between gap-3 mt-3 ${(tierKey === 'gold' || isTitanium) ? 'p-2.5 rounded-[9px]' : ''}"
      >
        <div class="min-w-0 space-y-1">
          <div style="color:${th.mutedColor} !important;" class="text-[8.5px] font-extrabold uppercase tracking-[0.16em] truncate">VIETQR • ${escapeHtml(getBankName(prof.bankBin))}</div>
          <div style="color:${th.valueColor} !important;" class="font-mono text-[13.5px] font-extrabold tracking-[0.05em] truncate">${escapeHtml(maskVal(prof.bankAcc))}</div>
          <div style="color:${th.subColor} !important;" class="text-[9.5px] uppercase font-semibold truncate">${escapeHtml(fullName)}</div>
        </div>
        ${(!hidden && prof.bankAcc) ? `
          <div style="box-shadow:${isLight ? '0 8px 18px -8px rgba(15,23,42,0.22), 0 0 0 1px rgba(15,23,42,0.08)' : '0 10px 24px -8px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.16)'};" class="w-[78px] h-[78px] p-1.5 rounded-[8px] bg-white shrink-0">
            <img src="${buildVietQrUrl(prof.bankBin, prof.bankAcc)}" alt="VietQR" class="w-full h-full object-contain block" />
          </div>
        ` : `
          <div style="border-color:${th.frontBorder}; color:${th.mutedColor} !important; background:${th.qrBoxBg};" class="w-[78px] h-[78px] rounded-[8px] border flex items-center justify-center text-[9.5px] font-bold shrink-0">QR ẨN</div>
        `}
      </div>

      <!-- Gợi ý lật thẻ -->
      <div style="border-color:${th.dividerColor}; color:${th.mutedColor} !important;" class="relative z-10 pt-2.5 mt-2 border-t flex items-center justify-between text-[9.5px] font-medium">
        <span>Chạm vào thẻ để lật xem Bảng Xếp Hạng</span>
        <span style="color:${th.accent} !important;" class="font-bold shrink-0">Lật 3D ↻</span>
      </div>
    </div>
  `;

  const cardBackHtml = `
    <div
      style="background:${th.backBg}; border:1px solid ${th.frontBorder}; box-shadow:${cardShadow}; color:${th.titleColor} !important;"
      class="relative overflow-hidden rounded-[12px] p-3.5 h-full flex flex-col justify-between"
    >
      <div style="color:${th.watermarkColor};" class="pointer-events-none select-none absolute -right-3 bottom-2 text-[68px] font-black tracking-tighter leading-none">A×S</div>

      <!-- Header BXH -->
      <div style="border-color:${th.dividerColor};" class="relative z-10 flex items-center justify-between gap-2 pb-2 border-b shrink-0">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span style="background:${th.accent};" class="w-1.5 h-1.5 rounded-full shrink-0"></span>
            <span style="color:${th.accent} !important;" class="text-[11px] font-black uppercase tracking-[0.14em] truncate">Bảng Vàng Thi Đua</span>
          </div>
          <div style="color:${th.mutedColor} !important;" class="text-[9.5px] mt-0.5 font-medium">
            Hạng của bạn: <b style="color:${th.titleColor} !important;">#${myBoardRank}</b> · <b style="color:${th.showCountColor} !important;">${myBoardShows} show</b>
          </div>
        </div>
        <button
          type="button"
          onclick="event.stopPropagation(); appActions.toggleVipCardFlip()"
          style="border-color:${th.btnBorder} !important; color:${th.accent} !important; background:${th.btnBg} !important;"
          class="h-6 px-2.5 rounded-[5px] border text-[10px] font-bold cursor-pointer shrink-0 transition"
        >← Thẻ VIP</button>
      </div>

      <!-- Bộ lọc Tháng / Năm -->
      <div class="relative z-10 flex items-center justify-between gap-2 py-2 shrink-0">
        <div style="background:${th.inputBg}; border-color:${th.dividerColor};" class="inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border">
          <button
            type="button"
            onclick="event.stopPropagation(); appActions.setVipLeaderboardPeriod('month')"
            style="${periodMode === 'month' ? `background:${th.accent} !important;color:${th.accentTextDark} !important;` : `color:${th.mutedColor} !important;`}"
            class="h-5 px-2.5 rounded-[4px] text-[10px] font-bold cursor-pointer transition"
          >${escapeHtml(periodMonthLabel)}</button>
          <button
            type="button"
            onclick="event.stopPropagation(); appActions.setVipLeaderboardPeriod('year')"
            style="${periodMode === 'year' ? `background:${th.accent} !important;color:${th.accentTextDark} !important;` : `color:${th.mutedColor} !important;`}"
            class="h-5 px-2.5 rounded-[4px] text-[10px] font-bold cursor-pointer transition"
          >${escapeHtml(periodYearLabel)}</button>
        </div>
        <span style="color:${th.mutedColor} !important;" class="font-mono text-[9.5px] font-semibold shrink-0">${boardMembers.length} thành viên</span>
      </div>

      <!-- Danh sách Xếp hạng có thanh tiến độ & nhãn phân hạng -->
      <div class="as-vip-scroll relative z-10 flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
        ${boardMembers.map((item, idx) => {
          const rankNo = idx + 1;
          const isMe = item.id === uid;
          const pct = Math.max(8, Math.round((item.count / maxBoardCount) * 100));
          const rankColor = isLight
            ? (rankNo <= 3 ? '#181a20' : rankNo <= 8 ? '#6b5020' : '#64748b')
            : (rankNo <= 3 ? '#e4dac8' : rankNo <= 8 ? '#e5be6d' : '#94a3b8');

          const rowBg = isMe
            ? `rgba(${th.accentRgb}, ${isLight ? '0.16' : '0.18'})`
            : (isLight ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.035)');
          const rowBorder = isMe
            ? `rgba(${th.accentRgb}, 0.50)`
            : (isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.07)');

          return `
            <div
              style="background:${rowBg}; border-color:${rowBorder};"
              class="relative overflow-hidden px-2.5 py-1.5 rounded-[6px] border"
            >
              <div style="width:${pct}%; background:${isMe ? `rgba(${th.accentRgb},0.16)` : th.barTint};" class="pointer-events-none absolute inset-y-0 left-0"></div>
              <div class="relative z-10 flex items-center justify-between gap-2 text-[11px]">
                <div class="flex items-center gap-2 min-w-0">
                  <span style="color:${rankColor} !important;" class="font-mono font-black text-[10px] w-5 text-center shrink-0">#${rankNo}</span>
                  <span style="background:${item.bg};color:${item.text}" class="px-1.5 py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase truncate">${escapeHtml(item.name)}</span>
                  ${rankNo === 1 ? `<span style="background:${th.accent};color:${th.accentTextDark};" class="px-1.5 py-[1px] rounded text-[8px] font-black uppercase shrink-0">MVP</span>` : ''}
                  ${isMe ? `<span style="color:${th.accent} !important;" class="text-[9px] font-bold shrink-0">(Bạn)</span>` : ''}
                </div>
                <span style="color:${isMe ? th.accent : th.showCountColor} !important;" class="font-mono font-extrabold text-[11px] shrink-0">${item.count} show</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  return `
    <style>
      .as-vip-flip-scene { perspective: 1200px; }
      .as-vip-flip-inner {
        position: relative;
        width: 100%;
        transform-style: preserve-3d;
        transition: transform 0.66s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .as-vip-flip-inner.is-flipped { transform: rotateY(180deg); }
      .as-vip-flip-face {
        width: 100%;
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
      }
      .as-vip-flip-back {
        position: absolute;
        inset: 0;
        transform: rotateY(180deg);
      }
      .as-vip-flip-inner.is-flipped .as-vip-flip-front { pointer-events: none; }
      .as-vip-flip-inner:not(.is-flipped) .as-vip-flip-back { pointer-events: none; }
      .as-vip-sheen::after {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(115deg, transparent 22%, ${th.sheenColor} 48%, transparent 74%);
        transform: translateX(-125%);
        transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1);
        pointer-events: none;
      }
      .as-vip-sheen:hover::after { transform: translateX(125%); }
      .as-vip-scroll::-webkit-scrollbar { width: 4px; }
      .as-vip-scroll::-webkit-scrollbar-track { background: transparent; border-radius: 4px; }
      .as-vip-scroll::-webkit-scrollbar-thumb { background: ${th.scrollThumb}; border-radius: 4px; }
    </style>

    <div
      onclick="appActions.closeCrewPassModal()"
      style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;"
      class="as-backdrop-anim fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 tabular-nums"
    >
      <div
        onclick="event.stopPropagation()"
        style="background:${th.shellBg}; border:1px solid ${th.shellBorder}; box-shadow:0 32px 72px -20px rgba(0,0,0,0.82); color:${th.titleColor} !important;"
        class="as-sheet-slide-up ios-sheet w-full max-w-[392px] max-h-[90dvh] rounded-[12px] overflow-hidden flex flex-col text-[11.5px]"
      >
        <!-- Header đồng bộ theo hạng thẻ -->
        <div style="background:${th.headerBg}; border-color:${th.dividerColor};" class="flex items-center justify-between gap-2.5 px-4 py-3 border-b shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <span style="background:${th.accent};" class="w-[3.5px] h-6 rounded-[2px] shrink-0"></span>
            <span style="background:rgba(${th.accentRgb},0.14); border-color:rgba(${th.accentRgb},0.35); color:${th.accent} !important;" class="px-1.5 py-0.5 rounded-[4px] border text-[8.5px] font-black uppercase tracking-wider shrink-0">${escapeHtml(th.badge)}</span>
            <h3 style="color:${th.titleColor} !important;" class="font-bold text-[13px] leading-tight truncate">Hồ sơ ${escapeHtml(m.name)}</h3>
          </div>
          <button
            type="button"
            onclick="appActions.closeCrewPassModal()"
            aria-label="Đóng"
            style="border-radius: 6px !important; background:${th.btnBg} !important; border-color:${th.btnBorder} !important; color:${th.subColor} !important;"
            class="w-7 h-7 border inline-flex items-center justify-center shrink-0 cursor-pointer transition"
          >${M_SVG.close}</button>
        </div>

        <!-- Body -->
        <div style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto overscroll-contain as-vip-scroll p-3.5 space-y-3">
          ${state.isEditingCrewProfile ? editFormHtml : `
            <div class="as-vip-flip-scene">
              <div id="as-vip-flip-inner" class="as-vip-flip-inner ${isFlipped ? 'is-flipped' : ''}">
                <div class="as-vip-flip-face as-vip-flip-front">${cardFrontHtml}</div>
                <div class="as-vip-flip-face as-vip-flip-back">${cardBackHtml}</div>
              </div>
            </div>

            <!-- Khối INFO đồng bộ theo hạng thẻ -->
            <div style="background:${th.surfaceBg}; border-color:${th.surfaceBorder};" class="p-3 rounded-[10px] border space-y-2 text-[11px]">
              <div style="border-color:${th.dividerColor};" class="flex items-center justify-between gap-1.5 pb-2 border-b">
                <div class="flex items-center gap-1.5">
                  <span style="color:${th.accent} !important;" class="text-[9.5px] font-extrabold uppercase tracking-[0.14em]">INFO</span>
                  <button type="button" onclick="appActions.toggleVipInfoHidden()" style="background:${th.btnBg} !important; border-color:${th.btnBorder} !important; color:${th.btnText} !important;" class="h-5 px-2 rounded-[4px] border text-[9.5px] font-semibold cursor-pointer transition">${hidden ? 'Hiện' : 'Ẩn'}</button>
                </div>
                <div class="flex items-center gap-1">
                  <button type="button" onclick="appActions.copyVipInfoText()" style="background:${th.btnBg} !important; border-color:${th.btnBorder} !important; color:${th.btnText} !important;" class="h-6 px-2 rounded-[5px] border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition">${M_SVG.copy}<span>Copy</span></button>
                  <button type="button" onclick="appActions.toggleEditCrewProfile(true)" style="background:rgba(${th.accentRgb},0.16) !important; border-color:rgba(${th.accentRgb},0.38) !important; color:${th.accent} !important;" class="h-6 px-2 rounded-[5px] border text-[10px] font-bold cursor-pointer transition">Sửa</button>
                  <button type="button" onclick="appActions.openSelfChangePinModal()" style="background:${th.btnBg} !important; border-color:${th.btnBorder} !important; color:${th.btnText} !important;" class="h-6 px-2 rounded-[5px] border text-[10px] font-semibold cursor-pointer transition">Đổi PIN</button>
                </div>
              </div>
              <div class="flex justify-between gap-2"><span style="color:${th.mutedColor} !important;" class="shrink-0">CCCD</span><span style="color:${th.titleColor} !important;" class="font-mono font-semibold truncate">${escapeHtml(maskVal(prof.cccd))}</span></div>
              <div class="flex justify-between gap-2"><span style="color:${th.mutedColor} !important;" class="shrink-0">Ngày sinh</span><span style="color:${th.titleColor} !important;" class="font-mono font-semibold truncate">${escapeHtml(maskVal(prof.dob))}</span></div>
              <div class="flex justify-between gap-2"><span style="color:${th.mutedColor} !important;" class="shrink-0">Điện thoại</span><span style="color:${th.titleColor} !important;" class="font-mono font-semibold truncate">${escapeHtml(maskVal(prof.phone))}</span></div>
            </div>
          `}
        </div>

        <!-- Footer đồng bộ -->
        <div style="background:${th.footerBg}; border-color:${th.dividerColor}; padding-bottom: max(10px, env(safe-area-inset-bottom));" class="px-3.5 pt-2.5 border-t shrink-0">
          ${state.isEditingCrewProfile ? `
            <div class="flex items-center gap-2">
              <button type="button" onclick="appActions.toggleEditCrewProfile(false)" style="background:${th.btnBg} !important; border-color:${th.btnBorder} !important; color:${th.btnText} !important;" class="px-3.5 py-2 rounded-[6px] border text-[11px] font-semibold cursor-pointer transition">Hủy</button>
              <button type="button" onclick="appActions.saveMyMemberProfile()" style="background:${th.accent} !important; color:${th.accentTextDark} !important;" class="flex-1 py-2 rounded-[6px] font-extrabold text-[11px] cursor-pointer transition">Lưu Hồ Sơ</button>
            </div>
          ` : `
            <div class="grid grid-cols-2 gap-2">
              <button type="button" onclick="appActions.switchMemberFromVipCard()" style="background:${th.btnBg} !important; border-color:${th.btnBorder} !important; color:${th.btnText} !important;" class="py-2 px-2.5 rounded-[6px] border text-[11px] font-bold cursor-pointer transition">Đổi Nhân Sự</button>
              <button type="button" onclick="appActions.logoutMember()" style="${isLight ? 'background:#fff1f2 !important; border-color:#fda4af !important; color:#be123c !important;' : 'background:rgba(244,63,94,0.15) !important; border-color:rgba(251,113,133,0.35) !important; color:#fda4af !important;'}" class="py-2 px-2.5 rounded-[6px] border text-[11px] font-bold cursor-pointer transition">Đăng xuất</button>
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}

export function renderCtpCustomShowModalHtml() {
  const m = state.ctpCustomShowModal;
  if (!m) return '';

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
      <div class="space-y-1.5">
        <label style="color: var(--text-secondary);" class="block text-[11px] font-bold">Từ ngày</label>
        <input id="ctp-ext-start" type="date" value="${escapeHtml(m.startDate || '')}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] text-[12px] font-bold border-0 focus:outline-none" />
      </div>
      <div class="space-y-1.5">
        <label style="color: var(--text-secondary);" class="block text-[11px] font-bold">Đến ngày</label>
        <input id="ctp-ext-end" type="date" value="${escapeHtml(m.endDate || m.startDate || '')}" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] text-[12px] font-bold border-0 focus:outline-none" />
      </div>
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
  const visibleRows = clientFilter === 'all' ? (dbm.rows || []) : (dbm.rows || []).filter(r => r.clientKey === clientFilter);
  const totalPrice = visibleRows.reduce((s, r) => s + (Number(r.clientPrice) || 0), 0);
  const totalPaid = visibleRows.reduce((s, r) => s + (Number(r.depositPaid) || 0), 0);
  const totalRemaining = visibleRows.reduce((s, r) => s + (Number(r.remaining) || 0), 0);

  const prof = state.memberProfiles?.[state.currentUserId] || {};
  const bankHolderName = (state.officialLegalNames?.[state.currentUserId] || prof.fullName || dbm.ownerName || '').trim().toUpperCase();
  const qrUrl = prof.bankAcc ? buildVietQrUrl(prof.bankBin, prof.bankAcc) : '';
  const noAnim = Boolean(dbm._skipAnim);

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
        <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="as-debt-bill-head flex items-center justify-between gap-2.5 px-5 py-3.5 border-b shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span style="background: var(--accent-grad);" class="px-2.5 py-1 rounded-full text-[9.5px] font-extrabold text-white uppercase shrink-0">CÔNG NỢ</span>
            <div class="min-w-0">
              <h3 class="font-extrabold text-[14px] leading-tight truncate">Công nợ khách hàng (${escapeHtml(dbm.periodLabel || '')})</h3>
              <p style="color: var(--text-secondary);" class="text-[10.5px] font-medium mt-0.5 truncate">Phụ trách: <b style="color: var(--text-primary);">${escapeHtml(dbm.ownerName || '')}</b></p>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${(dbm.clients || []).length > 1 ? `
              <select
                onchange="ownerActions.setClientDebtFilter(this.value)"
                style="background-color: var(--bg-surface); color: var(--text-primary);"
                class="h-8 px-2.5 rounded-[10px] border-0 text-[11px] font-bold max-w-[165px] sm:max-w-[220px] focus:outline-none"
              >
                <option value="all" ${clientFilter === 'all' ? 'selected' : ''}>Tất cả khách (${(dbm.rows || []).length} show)</option>
                ${(dbm.clients || []).map(c => `<option value="${escapeHtml(c.key)}" ${clientFilter === c.key ? 'selected' : ''}>${escapeHtml(c.label)} (${c.count} show)</option>`).join('')}
              </select>
            ` : ''}
            <button
              type="button"
              onclick="ownerActions.closeClientDebtBill()"
              aria-label="Đóng"
              style="background-color: var(--bg-surface); color: var(--text-secondary);"
              class="w-8 h-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer transition"
            >${M_SVG.close}</button>
          </div>
        </div>

        <div class="as-debt-bill-body flex-1 min-h-0 flex flex-col p-4 sm:p-5 gap-3 overflow-hidden">
          <div class="as-debt-bill-left flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            <div style="-webkit-overflow-scrolling: touch; background-color: var(--bg-subtle);" class="as-debt-bill-table-wrap flex-1 min-h-0 overflow-auto custom-scroll rounded-[14px]">
              <table class="w-full min-w-[520px] border-collapse text-[11px]">
                <thead style="background-color: var(--bg-subtle); color: var(--text-muted); border-color: var(--border-subtle);" class="sticky top-0 font-bold border-b">
                  <tr>
                    <th class="py-2 px-3 text-left">Show / Khách</th>
                    <th class="py-2 px-2 text-left">Nội dung</th>
                    <th class="py-2 px-2 text-right">Báo giá</th>
                    <th class="py-2 px-2 text-right">Đã thu</th>
                    <th class="py-2 px-3 text-right">Còn lại</th>
                  </tr>
                </thead>
                <tbody style="background-color: var(--bg-surface);">
                  ${visibleRows.map(r => `
                    <tr style="border-top: 1px solid var(--border-subtle);">
                      <td class="py-2 px-3 font-bold">${escapeHtml(r.dateLabel)} • ${escapeHtml(r.title)}</td>
                      <td class="py-1.5 px-2">
                        <input type="text" value="${escapeHtml(r.content || '')}" oninput="ownerActions.updateClientDebtRowContent('${escapeHtml(r.showId)}', this.value)" placeholder="Ghi nội dung..." style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-7 px-2 rounded-[8px] border-0 text-[10.5px] focus:outline-none" />
                      </td>
                      <td class="py-2 px-2 text-right font-semibold whitespace-nowrap">${Number(r.clientPrice || 0).toLocaleString('vi-VN')}đ</td>
                      <td class="py-2 px-2 text-right font-semibold whitespace-nowrap" style="color: #10b981;">${Number(r.depositPaid || 0).toLocaleString('vi-VN')}đ</td>
                      <td class="py-2 px-3 text-right font-extrabold whitespace-nowrap" style="color: var(--danger);">${Number(r.remaining || 0).toLocaleString('vi-VN')}đ</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div style="background-color: var(--bg-subtle);" class="px-3.5 py-2.5 rounded-[14px] flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-bold shrink-0">
              <span>Báo giá: ${totalPrice.toLocaleString('vi-VN')}đ</span>
              <span style="color: #10b981;">Đã thu: ${totalPaid.toLocaleString('vi-VN')}đ</span>
              <span style="color: var(--danger);">Còn nợ: ${totalRemaining.toLocaleString('vi-VN')}đ</span>
            </div>
          </div>

          <div class="as-debt-bill-right flex flex-col gap-3 shrink-0">
            ${qrUrl ? `
              <div style="background-color: var(--bg-subtle);" class="as-debt-bill-qr flex items-center justify-between gap-3 p-3 rounded-[16px] shrink-0">
                <div class="text-[11px] space-y-0.5 min-w-0">
                  <div class="font-extrabold uppercase whitespace-nowrap">Quét mã VietQR</div>
                  <div style="color: var(--text-secondary);" class="truncate">Ngân hàng: <b style="color: var(--text-primary);">${escapeHtml(getBankName(prof.bankBin))}</b></div>
                  <div style="color: var(--text-secondary);" class="truncate">Chủ TK: <b class="uppercase" style="color: var(--text-primary);">${escapeHtml(bankHolderName)}</b></div>
                  <div style="color: var(--text-secondary);" class="truncate">Số TK: <b style="color: var(--accent);">${escapeHtml(prof.bankAcc)}</b></div>
                </div>
                <img src="${qrUrl}" alt="VietQR" class="vietqr-img-el w-20 h-20 sm:w-24 sm:h-24 object-contain bg-white p-1.5 rounded-[12px] shrink-0" />
              </div>
            ` : ''}

            <div style="padding-bottom: max(4px, env(safe-area-inset-bottom));" class="as-debt-bill-actions grid grid-cols-2 gap-2 shrink-0">
              <button type="button" onclick="ownerActions.captureClientDebtBill()" style="background-color: var(--warning-soft); color: var(--warning);" class="h-10 rounded-[12px] border-0 font-extrabold text-[12px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition">${M_SVG.camera}<span>Xuất Ảnh Bill</span></button>
              <button type="button" onclick="ownerActions.copyClientDebtText()" style="background: var(--accent-grad);" class="h-10 rounded-[12px] border-0 text-white font-extrabold text-[12px] cursor-pointer transition">Copy Gửi Khách</button>
            </div>
          </div>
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

export function renderClientDebtBillModalHtml() {
  const dbm = state.clientDebtBillModal;
  if (!dbm) return '';
  const clientFilter = dbm.clientFilter || 'all';
  const visibleRows = clientFilter === 'all' ? (dbm.rows || []) : (dbm.rows || []).filter(r => r.clientKey === clientFilter);
  const totalPrice = visibleRows.reduce((s, r) => s + (Number(r.clientPrice) || 0), 0);
  const totalPaid = visibleRows.reduce((s, r) => s + (Number(r.depositPaid) || 0), 0);
  const totalRemaining = visibleRows.reduce((s, r) => s + (Number(r.remaining) || 0), 0);

  const prof = state.memberProfiles?.[state.currentUserId] || {};
  const bankHolderName = (state.officialLegalNames?.[state.currentUserId] || prof.fullName || dbm.ownerName || '').trim().toUpperCase();
  const qrUrl = prof.bankAcc ? buildVietQrUrl(prof.bankBin, prof.bankAcc) : '';
  const noAnim = Boolean(dbm._skipAnim);

  return `
    <div
      onclick="ownerActions.closeClientDebtBill()"
      style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;${noAnim ? ' animation: none !important;' : ''}"
      class="as-backdrop-anim fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4 tabular-nums"
    >
      <div
        onclick="event.stopPropagation()"
        id="client-debt-bill-capture-area"
        ${noAnim ? 'style="animation: none !important;"' : ''}
        class="as-sheet-slide-up bg-white w-full max-w-2xl rounded-[8px] sm:rounded-[6px] border border-[#dce2ea] text-[11.5px] text-[#22252f] shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden"
      >
        <div class="as-debt-bill-head flex items-center justify-between gap-2.5 px-4 py-2.5 bg-[#f4f6f9] border-b border-[#dce2ea] shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-[3.5px] h-7 rounded-[2px] bg-[#38cab3] shrink-0"></span>
            <div class="min-w-0">
              <h3 class="font-bold text-[13px] sm:text-[13.5px] text-[#181a20] leading-tight truncate">Công nợ khách hàng (${escapeHtml(dbm.periodLabel || '')})</h3>
              <p class="text-[10.5px] font-medium text-slate-500 mt-0.5 truncate">Phụ trách: <b class="text-[#181a20]">${escapeHtml(dbm.ownerName || '')}</b></p>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${(dbm.clients || []).length > 1 ? `
              <select
                onchange="ownerActions.setClientDebtFilter(this.value)"
                class="h-7 px-2 rounded-[5px] bg-white border border-[#dce2ea] text-[10.5px] font-semibold text-[#181a20] max-w-[165px] sm:max-w-[220px] focus:outline-none focus:border-[#38cab3]"
              >
                <option value="all" ${clientFilter === 'all' ? 'selected' : ''}>Tất cả khách (${(dbm.rows || []).length} show)</option>
                ${(dbm.clients || []).map(c => `<option value="${escapeHtml(c.key)}" ${clientFilter === c.key ? 'selected' : ''}>${escapeHtml(c.label)} (${c.count} show)</option>`).join('')}
              </select>
            ` : ''}
            <button
              type="button"
              onclick="ownerActions.closeClientDebtBill()"
              aria-label="Đóng"
              style="border-radius: 5px !important;"
              class="w-7 h-7 bg-white hover:bg-slate-100 border border-[#dce2ea] text-[#181a20] inline-flex items-center justify-center shrink-0 cursor-pointer transition"
            >${M_SVG.close}</button>
          </div>
        </div>

        <div class="as-debt-bill-body flex-1 min-h-0 flex flex-col p-3.5 sm:p-4 gap-3 overflow-hidden bg-white">
          <div class="as-debt-bill-left flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            <div style="-webkit-overflow-scrolling: touch;" class="as-debt-bill-table-wrap flex-1 min-h-0 overflow-auto custom-scroll border border-[#dce2ea] rounded-[5px]">
              <table class="w-full min-w-[520px] border-collapse text-[10.5px]">
                <thead class="sticky top-0 bg-[#f1f4f9] text-[#22252f] font-bold border-b border-[#dce2ea]">
                  <tr>
                    <th class="py-1.5 px-2 text-left">Show / Khách</th>
                    <th class="py-1.5 px-2 text-left">Nội dung</th>
                    <th class="py-1.5 px-2 text-right">Báo giá</th>
                    <th class="py-1.5 px-2 text-right">Đã thu</th>
                    <th class="py-1.5 px-2 text-right">Còn lại</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#eaedf1] bg-white">
                  ${visibleRows.map(r => `
                    <tr>
                      <td class="py-1.5 px-2 font-semibold text-[#181a20]">${escapeHtml(r.dateLabel)} • ${escapeHtml(r.title)}</td>
                      <td class="py-1.5 px-1.5">
                        <input type="text" value="${escapeHtml(r.content || '')}" oninput="ownerActions.updateClientDebtRowContent('${escapeHtml(r.showId)}', this.value)" placeholder="Ghi nội dung..." class="w-full h-6 px-1.5 rounded-[4px] bg-[#f8f9fa] border border-[#eaedf1] text-[10.5px]" />
                      </td>
                      <td class="py-1.5 px-2 text-right font-semibold whitespace-nowrap">${Number(r.clientPrice || 0).toLocaleString('vi-VN')}đ</td>
                      <td class="py-1.5 px-2 text-right text-[#1d8f7d] font-semibold whitespace-nowrap">${Number(r.depositPaid || 0).toLocaleString('vi-VN')}đ</td>
                      <td class="py-1.5 px-2 text-right text-[#dc2626] font-bold whitespace-nowrap">${Number(r.remaining || 0).toLocaleString('vi-VN')}đ</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <div class="p-2.5 rounded-[5px] bg-[#f8f9fa] border border-[#dce2ea] flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold shrink-0">
              <span>Báo giá: ${totalPrice.toLocaleString('vi-VN')}đ</span>
              <span class="text-[#1d8f7d]">Đã thu: ${totalPaid.toLocaleString('vi-VN')}đ</span>
              <span class="text-[#dc2626]">Còn nợ: ${totalRemaining.toLocaleString('vi-VN')}đ</span>
            </div>
          </div>

          <div class="as-debt-bill-right flex flex-col gap-2.5 shrink-0">
            ${qrUrl ? `
              <div class="as-debt-bill-qr flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-[6px] bg-[#f8f9fa] border border-[#dce2ea] shrink-0">
                <div class="text-[10.5px] sm:text-[11px] space-y-0.5 min-w-0">
                  <div class="font-bold text-[#181a20] uppercase whitespace-nowrap">Quét mã VietQR</div>
                  <div class="truncate text-slate-600">Ngân hàng: <b class="text-[#181a20]">${escapeHtml(getBankName(prof.bankBin))}</b></div>
                  <div class="truncate text-slate-600">Chủ TK: <b class="uppercase text-[#181a20]">${escapeHtml(bankHolderName)}</b></div>
                  <div class="truncate text-slate-600">Số TK: <b class="text-[#0f766e]">${escapeHtml(prof.bankAcc)}</b></div>
                </div>
                <img src="${qrUrl}" alt="VietQR" class="vietqr-img-el w-20 h-20 sm:w-24 sm:h-24 object-contain bg-white p-1 rounded-[5px] border border-[#dce2ea] shrink-0" />
              </div>
            ` : ''}

            <div style="padding-bottom: max(4px, env(safe-area-inset-bottom));" class="as-debt-bill-actions pt-2 border-t border-[#eaedf1] grid grid-cols-2 gap-2 shrink-0">
              <button type="button" onclick="ownerActions.captureClientDebtBill()" class="h-8 rounded-[5px] bg-[#f7b731] hover:bg-[#e5a620] text-[#181a20] font-bold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer transition">${M_SVG.camera}<span>Xuất Ảnh Bill</span></button>
              <button type="button" onclick="ownerActions.copyClientDebtText()" class="h-8 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-bold text-[11px] cursor-pointer transition">Copy Gửi Khách</button>
            </div>
          </div>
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
    <div class="py-8 text-center text-[11px] text-slate-500 bg-[#f8f9fa] rounded-[5px] border border-[#eaedf1]">
      Hiện không có show nào đang chạy trong hôm nay/quá hạn 1 ngày để ghi phát sinh nhanh.
    </div>
  ` : `
    <div class="space-y-1">
      <label class="block text-[10px] font-bold uppercase text-slate-500">Chọn show</label>
      <select onchange="appActions.selectQuickExpenseShow(this.value)" class="w-full h-8 px-2.5 rounded-[5px] bg-[#f8f9fa] border border-[#dce2ea] text-[11px] font-semibold">
        ${activeShows.map(sh => `<option value="${escapeHtml(sh.id)}" ${q.showId === sh.id ? 'selected' : ''}>${escapeHtml(sh.location)} (${escapeHtml(formatShowDatesSmart(sh))})</option>`).join('')}
      </select>
    </div>

    <div class="space-y-1.5">
      <label class="block text-[10px] font-bold uppercase tracking-wide text-slate-500">Người chi</label>
      <div class="flex flex-wrap gap-1.5 p-2 rounded-[5px] bg-[#f8f9fa] border border-[#dce2ea]">
        ${participantIds.map(pid => {
          const pm = getMember(pid);
          if (!pm) return '';
          const picked = activePayerId === pid;
          const bg = pm.bg || '#22252f';
          const text = pm.text || '#ffffff';
          return `
            <button
              type="button"
              onclick="appActions.selectQuickExpensePayer('${escapeHtml(pid)}')"
              style="${picked ? `background:${bg};color:${text};border-color:${bg};` : ''}"
              class="h-[26px] px-2.5 rounded-[5px] text-[10.5px] font-bold uppercase border transition cursor-pointer inline-flex items-center ${picked ? 'shadow-xs' : 'bg-white text-[#22252f] border-[#dce2ea] hover:bg-slate-50'}"
            >${escapeHtml(pm.name)}</button>
          `;
        }).join('')}
      </div>
    </div>

    <div class="space-y-1.5">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold uppercase text-slate-500">Khoản chi phát sinh</span>
        <button type="button" onclick="appActions.addQuickExpenseDraft()" class="h-6 px-2 rounded-[5px] bg-[#f1f4f9] border border-[#dce2ea] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer">${M_SVG.plus}<span>Thêm dòng</span></button>
      </div>
      ${drafts.map((row, idx) => `
        <div class="flex items-center gap-1.5">
          <input
            id="quick-exp-title-${idx}"
            type="text"
            value="${escapeHtml(row.title || '')}"
            oninput="appActions.updateQuickExpenseDraft(${idx}, 'title', this.value)"
            placeholder="Nội dung (VD: Gửi xe, Ăn trưa...)"
            class="flex-1 min-w-0 h-8 px-2 rounded-[5px] bg-[#f8f9fa] border border-[#dce2ea] text-[11px] font-semibold focus:outline-none focus:border-[#38cab3]"
          />
          <input
            id="quick-exp-amount-${idx}"
            type="text"
            inputmode="decimal"
            value="${escapeHtml(row.amountRaw || '')}"
            oninput="appActions.updateQuickExpenseDraft(${idx}, 'amountRaw', this.value)"
            placeholder="100k"
            class="w-24 shrink-0 h-8 px-2 rounded-[5px] bg-[#f8f9fa] border border-[#dce2ea] text-[11px] font-bold text-right focus:outline-none focus:border-[#38cab3]"
          />
          ${drafts.length > 1 || row.id ? `<button type="button" onclick="appActions.removeQuickExpenseDraft(${idx})" class="w-7 h-8 rounded-[5px] bg-[#fff5f5] text-[#dc2626] font-bold text-[11px] cursor-pointer">✕</button>` : ''}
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
    const crewRowsHtml = (sh.memberIds || []).map(mid => {
      const m = getMember(mid);
      const rolesArr = Array.isArray(sh.roles?.[mid]) ? sh.roles[mid].filter(Boolean) : [];
      const isFocusMem = picker.memberId && mid === picker.memberId;
      return `
        <div class="flex items-center justify-between gap-2 py-1 border-t border-[#f1f5f9] first:border-t-0">
          <span class="text-[11px] truncate ${isFocusMem ? 'font-bold text-[#0f766e]' : 'font-medium text-[#1e293b]'}">${escapeHtml(m.name)}</span>
          ${rolesArr.length
            ? `<div class="flex items-center gap-1 flex-wrap justify-end">${rolesArr.map(r => `<span class="px-1.5 py-[2px] rounded-[4px] bg-[#f0fdfa] border border-[#ccfbf1] text-[#0f766e] text-[9.5px] font-semibold leading-none">${escapeHtml(r)}</span>`).join('')}</div>`
            : `<span class="text-[10px] text-slate-400">Chưa gắn vai trò</span>`
          }
        </div>
      `;
    }).join('');

    const extRowsHtml = (sh.externalCrew || []).map((p, eIdx) => {
      const label = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
      const rolesArr = Array.isArray(p?.roles) ? p.roles.filter(Boolean) : [];
      return `
        <div class="flex items-center justify-between gap-2 py-1 border-t border-[#f1f5f9]">
          <span class="text-[11px] font-medium text-[#0f766e] truncate">CTV: ${escapeHtml(label)}</span>
          ${rolesArr.length
            ? `<div class="flex items-center gap-1 flex-wrap justify-end">${rolesArr.map(r => `<span class="px-1.5 py-[2px] rounded-[4px] bg-[#f1f5f9] border border-[#e2e8f0] text-slate-600 text-[9.5px] font-semibold leading-none">${escapeHtml(r)}</span>`).join('')}</div>`
            : `<span class="text-[10px] text-slate-400">Freelancer</span>`
          }
        </div>
      `;
    }).join('');

    return `
      <div
        onclick="appActions.closeDayShowsPicker(); appActions.openShowDetail('${escapeHtml(sh.id)}');"
        class="w-full p-2.5 rounded-[6px] bg-white hover:bg-[#f8fafc] border border-[#e2e8f0] hover:border-[#38cab3] text-left space-y-1.5 cursor-pointer transition"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-start gap-2 min-w-0">
            <span class="w-5 h-5 mt-0.5 rounded-[4px] bg-[#f1f5f9] border border-[#e2e8f0] text-slate-600 text-[10px] font-bold inline-flex items-center justify-center shrink-0">${idx + 1}</span>
            <div class="min-w-0">
              <div class="font-bold text-[12px] text-[#181a20] leading-snug truncate">
                ${escapeHtml(sh.location)}${partner ? ` <span class="font-normal text-slate-400">(${escapeHtml(partner)})</span>` : ''}
              </div>
              <div class="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span class="font-semibold text-[#0f766e]">${escapeHtml(formatShowDatesSmart(sh))}</span>
                <span class="text-slate-300">•</span>
                <span>Chủ: <b class="text-[#181a20] font-semibold">${escapeHtml(owner.name)}</b></span>
              </div>
            </div>
          </div>
          <span class="text-[10px] font-semibold text-[#0f766e] shrink-0 mt-0.5">Chi tiết →</span>
        </div>

        <div class="pl-7 pt-1 border-t border-[#f1f5f9]">
          ${crewRowsHtml}${extRowsHtml}
          ${(!crewRowsHtml && !extRowsHtml) ? `<div class="text-[10.5px] text-slate-400 italic">Chưa phân công nhân sự</div>` : ''}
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
      <button type="button" onclick="appActions.closeDayShowsPicker()" class="w-full py-2 rounded-[5px] bg-white hover:bg-slate-100 border border-[#dce2ea] text-[11px] font-semibold cursor-pointer transition">Đóng</button>
    `
  });
}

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

  // Mã hóa dấu nháy đơn thành %27 để tránh lỗi cú pháp JS khi onerror kích hoạt
  const fallbackSvg = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2714%27 fill=%27%230f172a%27/%3E%3Ctext x=%2732%27 y=%2740%27 text-anchor=%27middle%27 font-family=%27Arial,sans-serif%27 font-weight=%27900%27 font-size=%2722%27 fill=%27%23fbbf24%27%3EA%C3%97S%3C/text%3E%3C/svg%3E";
  const customMaintNote = String(state.studioBroadcast?.maintenanceNote || '').trim();
  const broadcastNote = state.studioBroadcast?.enabled && state.studioBroadcast?.text
    ? String(state.studioBroadcast.text).trim()
    : '';
  const noteText = customMaintNote || broadcastNote;

  return `
    <style>
      .as-maint-poster-grid {
        background-color: #f6f7f9;
        background-image:
          linear-gradient(to right, rgba(15, 23, 42, 0.045) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(15, 23, 42, 0.045) 1px, transparent 1px);
        background-size: 28px 28px;
      }
      @keyframes asMaintBlink {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.3; transform: scale(0.85); }
      }
      .as-maint-dot-blink {
        animation: asMaintBlink 1.3s ease-in-out infinite;
      }
    </style>
    <div
      style="font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif; padding-top: max(20px, env(safe-area-inset-top)); padding-bottom: max(20px, env(safe-area-inset-bottom));"
      class="as-maint-poster-grid fixed inset-0 z-[65] text-[#181a20] flex flex-col justify-between px-6 sm:px-10 overflow-hidden select-none tabular-nums"
    >
      <!-- Watermark chữ lớn chìm nền -->
      <div class="pointer-events-none absolute -right-6 top-1/2 -translate-y-1/2 font-black text-[110px] sm:text-[170px] leading-none text-slate-900/[0.04] tracking-tighter whitespace-nowrap">
        STANDBY
      </div>

      <!-- Top brand -->
      <div class="relative z-10 w-full max-w-5xl mx-auto flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-[6px] bg-[#181a20] border border-[#dce2ea] overflow-hidden flex items-center justify-center shrink-0">
            <img
              data-brand-logo="true"
              src="${escapeHtml(logoSrc)}"
              onerror="this.onerror=null;this.src='${fallbackSvg}';"
              alt="Action x Say"
              class="w-full h-full object-cover"
            />
          </div>
          <span class="text-[11px] font-extrabold tracking-[0.12em] uppercase text-[#181a20]">Action × Say</span>
        </div>

        <span class="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#b45309]">
          <span class="w-2 h-2 rounded-full bg-[#f59e0b] as-maint-dot-blink"></span>
          <span>Maintenance</span>
        </span>
      </div>

      <!-- Nội dung chính kiểu Studio Poster -->
      <div class="relative z-10 w-full max-w-5xl mx-auto my-auto">
        <div class="max-w-lg space-y-4">
          <div class="w-10 h-1 bg-[#0f766e]"></div>

          <h1 class="text-[30px] sm:text-[42px] font-black tracking-tight leading-[1.06] text-[#181a20]">
            Hệ thống đang<br/>tạm nghỉ chút.
          </h1>

          <p class="text-[13px] sm:text-[14px] text-slate-500 font-medium leading-relaxed">
            Đang cập nhật hệ thống - Vui lòng quay lại sau vài phút.
          </p>

          ${noteText ? `
            <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-[5px] bg-white border border-[#dce2ea] text-[11.5px] font-semibold text-[#181a20] shadow-2xs max-w-full">
              <span class="w-1.5 h-1.5 rounded-full bg-[#0f766e] shrink-0"></span>
              <span class="break-words">${escapeHtml(noteText)}</span>
            </div>
          ` : ''}

          <div class="pt-1 flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onclick="appActions.checkMaintenanceStatus()"
              class="h-9 px-5 rounded-[5px] bg-[#181a20] hover:bg-slate-800 text-white font-bold text-[11.5px] cursor-pointer transition"
            >Kiểm tra lại</button>
            <button
              type="button"
              onclick="appActions.enterBackendPortal()"
              class="h-9 px-3.5 rounded-[5px] bg-white hover:bg-slate-50 border border-[#dce2ea] text-slate-600 hover:text-[#181a20] font-semibold text-[11px] cursor-pointer transition"
            >Quản trị viên →</button>
          </div>
        </div>
            <div style="padding-bottom: max(4px, env(safe-area-inset-bottom));" class="as-debt-bill-actions pt-2 border-t border-[#eaedf1] grid grid-cols-2 gap-2 shrink-0">
              <button type="button" onclick="ownerActions.captureClientDebtBill()" class="h-8 rounded-[5px] bg-[#f7b731] hover:bg-[#e5a620] text-[#181a20] font-bold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer transition">${M_SVG.camera}<span>Xuất Ảnh Bill</span></button>
              <button type="button" onclick="ownerActions.copyClientDebtText()" class="h-8 rounded-[5px] bg-[#38cab3] hover:bg-[#2eb8a2] text-white font-bold text-[11px] cursor-pointer transition">Copy Gửi Khách</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
