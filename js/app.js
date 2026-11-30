import { state, registerRenderer } from './state/store.js';
import { initAuthListener, loginMemberWithPin, loginAdminWithEmail, changeMyPin, logoutCurrentUser } from './services/auth.service.js';
import { attachShowListeners, detachShowListeners, syncShowsToCloud, saveMyProfileToCloud, canEditShow, isYearMonthLocked, getVisiblePartnerText, cleanupMatchingHoldsForOfficialShow, getActiveNonCancelledShows } from './services/show.service.js';
import {
  attachFinanceListeners,
  detachFinanceListeners,
  syncSharedExpenseListenersForActiveShows,
  saveCtpState,
  saveOwnerFinanceState,
  getDefaultRateForTask,
  findAnyCtpShow,
  getCombinedCtpShows,
  ensureOwnerFinRecord,
  calculateOwnerShowMetrics,
  calculateCrewShowMetrics,
  saveQuickShowExpensesBatch,
  getMemberExtrasForShow
} from './services/finance.service.js';
import { pushAdminConfigToCloud, logStudioActivity, applyColorsToAllShows, saveOfficialLegalName, exportFullJsonBackup } from './services/admin.service.js';
import { getTodayISO, getMember, resolveDynamicLocationColor, playStudioSound, showToast, formatDayMonth, formatCompactMoneyPlain, buildVietQrUrl, escapeHtml } from './utils/helpers.js';
import { exportShowToAppleCalendar } from './utils/export.js';
import { initPullToRefresh } from './utils/pullToRefresh.js';
import { getMatrixData } from './ui/matrix.ui.js';

import { renderHeaderHtml, renderBottomNavHtml } from './ui/header.ui.js';
import { renderShowsTabHtml, renderDetailModalHtml } from './ui/shows.ui.js';
import { renderMatrixTabHtml } from './ui/matrix.ui.js';
import { renderCrewBoardTabHtml } from './ui/crewBoard.ui.js';
import { renderCtpTabHtml, renderCtpBillModalHtml } from './ui/ctp.ui.js';
import { renderDebtTabHtml } from './ui/debt.ui.js';
import {
  renderPinModalHtml,
  renderCrewPassModalHtml,
  renderFormModalHtml,
  renderToastHtml,
  renderCtpCustomShowModalHtml,
  renderHoldComposerModalHtml,
  renderHoldBellModalHtml,
  renderCrewManifestModalHtml,
  renderClientDebtBillModalHtml,
  renderQuickExpenseModalHtml,
  renderDayShowsPickerModalHtml
} from './ui/modals.ui.js';
import { renderAdminPortalHtml } from './ui/admin.ui.js';

const DEFAULT_STUDIO_LOGO = './assets/logo.png';
const FALLBACK_LOGO_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f172a'/%3E%3Ctext x='32' y='40' text-anchor='middle' font-family='Arial,sans-serif' font-weight='900' font-size='22' fill='%23fbbf24'%3EA%C3%97S%3C/text%3E%3C/svg%3E";

function addDaysToIso(isoStr, daysToAdd = 1) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return String(isoStr || '');
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(daysToAdd || 0));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getTomorrowISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getTomorrowShowsList() {
  const tomorrowIso = getTomorrowISO();
  return (state.shows || []).filter(s =>
    s && !s.isCancelled && !s.isHold &&
    s.startDate && s.startDate <= tomorrowIso && (s.endDate || s.startDate) >= tomorrowIso
  );
}

function parseFlexibleMoneyInput(rawInput) {
  const cleaned = String(rawInput ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/đ|vnd|vnđ/g, '');

  if (!cleaned) return 0;

  const suffixMatch = cleaned.match(/^([0-9]+(?:[.,][0-9]+)?)(k|tr|m)$/);
  if (suffixMatch) {
    const num = parseFloat(suffixMatch[1].replace(',', '.'));
    if (Number.isNaN(num) || num <= 0) return 0;
    return Math.round(num * (suffixMatch[2] === 'k' ? 1000 : 1000000));
  }

  const digitsOnly = cleaned.replace(/[^0-9]/g, '');
  if (!digitsOnly) return 0;
  const val = parseInt(digitsOnly, 10) || 0;
  if (val <= 0) return 0;
  return val < 1000 ? val * 1000 : val;
}

function buildZaloTomorrowText() {
  const tomorrowIso = getTomorrowISO();
  const activeShows = getTomorrowShowsList();

  const lines = [
    `📋 ĐIỂM DANH NGÀY MAI (${formatDayMonth(tomorrowIso)})`,
    '────────────────────'
  ];

  if (!activeShows.length) {
    lines.push('Chưa có show chính thức nào cho ngày mai.');
    return lines.join('\n');
  }

  activeShows.forEach((sh, idx) => {
    const partner = getVisiblePartnerText(sh);
    const owner = getMember(sh.ownerId);
    const crewText = (sh.memberIds || []).map(mid => {
      const m = getMember(mid);
      const roles = Array.isArray(sh.roles?.[mid]) ? sh.roles[mid].filter(Boolean).join(', ') : '';
      return roles ? `${m.name} (${roles})` : m.name;
    });
    (sh.externalCrew || []).forEach((p, eIdx) => {
      const label = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
      const roles = Array.isArray(p?.roles) ? p.roles.filter(Boolean).join(', ') : '';
      crewText.push(roles ? `🤝 ${label} (${roles})` : `🤝 ${label}`);
    });

    lines.push(`${idx + 1}. 📍 ${sh.location}${partner ? ` (${partner})` : ''} • Chủ: ${owner.name}`);
    lines.push(`   • NS: ${crewText.length ? crewText.join(', ') : 'Chưa gán'}`);
  });

  return lines.join('\n');
}

function renderZaloTomorrowModalHtml() {
  if (!state.zaloTomorrowModal) return '';
  const tomorrowIso = getTomorrowISO();
  const activeShows = getTomorrowShowsList();

  return `
    <div onclick="appActions.closeZaloTomorrowModal()" class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4">
      <div onclick="event.stopPropagation()" class="ios-sheet bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 text-xs shadow-2xl max-h-[88dvh] flex flex-col">
        <div class="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 shrink-0">
          <div>
            <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase">
              <span>📅 Ngày mai • ${escapeHtml(formatDayMonth(tomorrowIso))}</span>
            </div>
            <h3 class="font-black text-base text-slate-900 mt-1">📋 Điểm danh ngày mai</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">${activeShows.length} show chính thức đang chạy</p>
          </div>
          <button type="button" onclick="appActions.closeZaloTomorrowModal()" class="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-bold text-slate-600 flex items-center justify-center shrink-0">✕</button>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto custom-scroll space-y-2.5 pr-0.5">
          ${activeShows.length === 0 ? `
            <div class="py-10 px-4 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 space-y-1.5">
              <div class="text-2xl">🌤️</div>
              <div class="font-bold text-slate-700">Chưa có show chính thức nào cho ngày mai</div>
              <div class="text-[11px] text-slate-400">Các lịch giữ chỗ tạm thời không tính vào điểm danh chính thức</div>
            </div>
          ` : activeShows.map((sh, idx) => {
            const partner = getVisiblePartnerText(sh);
            const owner = getMember(sh.ownerId);
            const membersHtml = (sh.memberIds || []).map(mid => {
              const m = getMember(mid);
              const roles = Array.isArray(sh.roles?.[mid]) ? sh.roles[mid].filter(Boolean).join(', ') : '';
              return `
                <div class="flex items-center justify-between gap-2 py-1 px-2.5 rounded-xl bg-white border border-slate-200/80">
                  <span class="font-extrabold text-slate-800">${escapeHtml(m.name)}</span>
                  <span class="text-[10.5px] font-semibold text-indigo-700 text-right">${escapeHtml(roles || 'Chưa gắn vai trò')}</span>
                </div>
              `;
            }).join('');

            const extHtml = (sh.externalCrew || []).map((p, eIdx) => {
              const label = String(p?.name || '').trim() || `NS ${eIdx + 1}`;
              const roles = Array.isArray(p?.roles) ? p.roles.filter(Boolean).join(', ') : '';
              return `
                <div class="flex items-center justify-between gap-2 py-1 px-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80">
                  <span class="font-extrabold text-indigo-900">🤝 ${escapeHtml(label)}</span>
                  <span class="text-[10.5px] font-semibold text-indigo-700 text-right">${escapeHtml(roles || 'Freelancer')}</span>
                </div>
              `;
            }).join('');

            return `
              <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="px-2 py-0.5 rounded-full bg-slate-900 text-white font-mono font-black text-[10px]">#${idx + 1}</span>
                      <span class="text-[10.5px] font-bold text-slate-500">Chủ show: <b class="text-slate-800">${escapeHtml(owner.name)}</b></span>
                    </div>
                    <div class="font-black text-slate-900 text-sm mt-1">
                      ${escapeHtml(sh.location)}
                      ${partner ? `<span class="text-slate-500 font-bold text-xs">(${escapeHtml(partner)})</span>` : ''}
                    </div>
                  </div>
                </div>

                <div class="space-y-1.5">
                  ${membersHtml}${extHtml}
                  ${(!membersHtml && !extHtml) ? `<div class="text-[11px] text-slate-400 italic">Chưa phân công nhân sự</div>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="grid grid-cols-2 gap-2 pt-1 shrink-0">
          <button type="button" onclick="appActions.copyZaloTomorrowText()" class="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-xs transition">📋 Copy gửi Zalo</button>
          <button type="button" onclick="appActions.closeZaloTomorrowModal()" class="py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs transition">Đóng</button>
        </div>
      </div>
    </div>
  `;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function getPreviewFonts() {
  try {
    if (document.fonts?.ready) await document.fonts.ready;
  } catch {}
  const ui = getComputedStyle(document.body).fontFamily || '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const mono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  return { ui, mono };
}

function getBankName(bin) {
  const map = {
    '970436': 'Vietcombank',
    '970415': 'VietinBank',
    '970418': 'BIDV',
    '970407': 'Techcombank',
    '970422': 'MB Bank',
    '970416': 'ACB',
    '970432': 'VPBank',
    '970423': 'TPBank',
    '970403': 'Sacombank',
    '970441': 'VIB'
  };
  return map[String(bin || '').trim()] || (bin ? `BIN ${bin}` : 'Ngân hàng');
}

function getEffectiveLogoSrc() {
  const custom =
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

  if (
    custom &&
    (custom.startsWith('data:image/') ||
      custom.startsWith('http://') ||
      custom.startsWith('https://') ||
      custom.startsWith('./') ||
      custom.startsWith('/'))
  ) {
    return custom;
  }
  return DEFAULT_STUDIO_LOGO;
}

function applyCustomLogoToDom() {
  const logoSrc = getEffectiveLogoSrc();
  document.querySelectorAll('img[data-brand-logo="true"], img[alt="Action x Say"], img[src*="logo.png"]').forEach(img => {
    img.onerror = () => {
      img.onerror = null;
      img.src = FALLBACK_LOGO_SVG;
    };
    if (img.getAttribute('src') !== logoSrc) {
      img.src = logoSrc;
    }
  });
  const fav = document.getElementById('favicon-link');
  const appleIcon = document.getElementById('apple-touch-icon-link');
  if (fav && fav.getAttribute('href') !== logoSrc) fav.href = logoSrc;
  if (appleIcon && appleIcon.getAttribute('href') !== logoSrc) appleIcon.href = logoSrc;
}

function scrollActiveMonthIntoView() {
  const activeBtn = document.querySelector('.as-month-scroller .as-month-btn.active');
  if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
    activeBtn.scrollIntoView({ behavior: 'instant', inline: 'center', block: 'nearest' });
  }
}

function getBellAlertsCount() {
  const uid = state.currentUserId;
  if (!uid) return 0;
  return (state.shows || []).filter(s =>
    s && s.isHold && !s.isCancelled &&
    (s.ownerId === uid || (s.memberIds || []).includes(uid))
  ).length;
}

async function loadQrBitmapIfAvailable(prof, fullName) {
  if (!prof?.bankAcc) return null;
  const bankLabel = getBankName(prof.bankBin);
  const acc = String(prof.bankAcc).trim();
  const holder = (fullName || '').toUpperCase();
  const baseQrUrl = buildVietQrUrl(prof.bankBin, acc);
  if (!baseQrUrl) return null;

  const candidateUrls = [
    `https://wsrv.nl/?url=${encodeURIComponent(baseQrUrl)}&output=png`,
    baseQrUrl
  ];

  for (const url of candidateUrls) {
    try {
      const resp = await fetch(url, { mode: 'cors', cache: 'no-store' });
      if (!resp.ok) continue;
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);

      const img = await new Promise((resolve) => {
        const el = new Image();
        el.onload = () => {
          URL.revokeObjectURL(objUrl);
          resolve(el);
        };
        el.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve(null);
        };
        el.src = objUrl;
      });

      if (img) return { img, qrUrl: baseQrUrl, bankLabel, acc, holder };
    } catch {
      // Thử URL tiếp theo
    }
  }

  return { img: null, qrUrl: baseQrUrl, bankLabel, acc, holder };
}

function downloadCanvasWithVietQrFallback(canvas, filename) {
  try {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.download = filename;
    a.href = dataUrl;
    a.click();
    return true;
  } catch {
    return false;
  }
}

let _broadcastHideTimer = null;
const BROADCAST_DISMISSED_STORAGE_KEY = 'as_studio_broadcast_dismissed_2026';

function getBroadcastSignature(bc) {
  if (!bc) return '';
  return `${Number(bc.updatedAt || 0)}::${String(bc.text || '').trim()}`;
}

function readDismissedBroadcastSig() {
  try {
    return localStorage.getItem(BROADCAST_DISMISSED_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeDismissedBroadcastSig(sig) {
  if (!sig) return;
  try {
    localStorage.setItem(BROADCAST_DISMISSED_STORAGE_KEY, sig);
  } catch {}
}

function syncBroadcastDismissedState() {
  const bc = state.studioBroadcast;
  if (!bc || !bc.enabled) return;
  const sig = getBroadcastSignature(bc);
  if (sig && sig === readDismissedBroadcastSig()) {
    bc.enabled = false;
  }
}

function hideBroadcastBannerNow(sig = '') {
  if (_broadcastHideTimer) {
    clearTimeout(_broadcastHideTimer);
    _broadcastHideTimer = null;
  }
  const cur = state.studioBroadcast;
  const finalSig = sig || getBroadcastSignature(cur);
  if (cur) {
    cur.enabled = false;
    if (finalSig) writeDismissedBroadcastSig(finalSig);
    try {
      localStorage.setItem('as_studio_broadcast_2026', JSON.stringify(cur));
    } catch {}
  }
  document.querySelectorAll('[data-studio-broadcast], .as-studio-broadcast, #studio-broadcast-banner').forEach(el => {
    el.style.display = 'none';
  });
}

function scheduleBroadcastAutoHide() {
  if (_broadcastHideTimer) {
    clearTimeout(_broadcastHideTimer);
    _broadcastHideTimer = null;
  }

  syncBroadcastDismissedState();

  const bc = state.studioBroadcast;
  if (!bc || !bc.enabled || !String(bc.text || '').trim()) return;

  const sig = getBroadcastSignature(bc);
  const autoHideMs = 15000;
  const updatedAt = Number(bc.updatedAt || 0);
  const elapsed = updatedAt > 0 ? Math.max(0, Date.now() - updatedAt) : 0;
  const remaining = elapsed < autoHideMs ? (autoHideMs - elapsed) : autoHideMs;

  _broadcastHideTimer = setTimeout(() => {
    hideBroadcastBannerNow(sig);
  }, remaining);
}

let _liveMarqueeHideTimer = null;

function dismissLiveMarqueeNow() {
  if (_liveMarqueeHideTimer) {
    clearTimeout(_liveMarqueeHideTimer);
    _liveMarqueeHideTimer = null;
  }
  const el = document.querySelector('[data-live-marquee="true"]');
  const key = el?.getAttribute('data-marquee-key') || '';
  if (key) {
    try {
      localStorage.setItem('as_live_marquee_dismissed_2026', key);
    } catch {}
  }
  document.querySelectorAll('[data-live-marquee="true"]').forEach(node => {
    node.style.display = 'none';
  });
}

function scheduleLiveMarqueeAutoHide() {
  if (_liveMarqueeHideTimer) {
    clearTimeout(_liveMarqueeHideTimer);
    _liveMarqueeHideTimer = null;
  }
  const el = document.querySelector('[data-live-marquee="true"]');
  if (!el) return;

  const key = el.getAttribute('data-marquee-key') || '';
  if (key) {
    try {
      if (localStorage.getItem('as_live_marquee_dismissed_2026') === key) {
        el.style.display = 'none';
        return;
      }
    } catch {}
  }

  _liveMarqueeHideTimer = setTimeout(() => {
    dismissLiveMarqueeNow();
  }, 15000);
}

function renderApp() {
  const root = document.getElementById('app');
  if (!root) return;

  syncBroadcastDismissedState();
  state.welcomeSplashVisible = false;

  if (!state.authReady) {
    root.innerHTML = `<div class="h-[100dvh] flex items-center justify-center bg-slate-950 text-white text-xs font-bold">⏳ Đang kết nối Action &amp; Say Cloud...</div>`;
    scheduleBroadcastAutoHide();
    return;
  }

  if (state.isBackendPortal) {
    root.innerHTML = `${renderAdminPortalHtml()}${renderToastHtml()}`;
    applyCustomLogoToDom();
    scheduleBroadcastAutoHide();
    return;
  }

  if (!state.currentUserId) {
    root.innerHTML = `${renderPinModalHtml()}${renderToastHtml()}`;
    applyCustomLogoToDom();
    scheduleBroadcastAutoHide();
    return;
  }

  let main = '';
  if (state.activeTab === 'shows') main = renderShowsTabHtml();
  else if (state.activeTab === 'matrix' || state.activeTab === 'free_finder') {
    const isCrewView = state.activeTab === 'free_finder';
    const subBody = isCrewView ? renderCrewBoardTabHtml() : renderMatrixTabHtml();
    main = `
      <div class="flex-1 flex flex-col min-h-0 bg-[#f8fafc]">
        <div class="px-3 pt-2 pb-1.5 bg-[#f8fafc] shrink-0 flex items-center justify-center">
          <div class="inline-flex items-center p-1 rounded-full bg-slate-200/75 border border-slate-200/90 shadow-inner w-full max-w-[300px]">
            <button
              type="button"
              onclick="appActions.setTab('matrix')"
              class="flex-1 py-1 px-3 rounded-full text-[11px] tracking-tight transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
                !isCrewView
                  ? 'bg-white text-slate-900 font-black shadow-xs ring-1 ring-slate-900/5'
                  : 'text-slate-500 hover:text-slate-800 font-semibold'
              }"
            >
              <i class="fa-solid fa-calendar-days text-[10px] ${!isCrewView ? 'text-indigo-600' : 'text-slate-400'}"></i>
              <span>Bảng công tác</span>
            </button>
            <button
              type="button"
              onclick="appActions.setTab('free_finder')"
              class="flex-1 py-1 px-3 rounded-full text-[11px] tracking-tight transition-all duration-200 flex items-center justify-center gap-1.5 cursor-pointer ${
                isCrewView
                  ? 'bg-white text-slate-900 font-black shadow-xs ring-1 ring-slate-900/5'
                  : 'text-slate-500 hover:text-slate-800 font-semibold'
              }"
            >
              <span class="w-1.5 h-1.5 rounded-full ${isCrewView ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500/70'}"></span>
              <span>Nhân sự rảnh</span>
            </button>
          </div>
        </div>
        ${subBody}
      </div>
    `;
  }
  else if (state.activeTab === 'ctp') main = renderCtpTabHtml();
  else if (state.activeTab === 'owner_stats') main = renderDebtTabHtml();

  const prevCtpScroll = document.getElementById('ctp-shows-scroll-list')?.scrollTop || 0;
  const prevDebtScroll = document.getElementById('owner-debt-scroll-list')?.scrollTop || 0;
  const prevModalScroll = document.querySelector('.ios-sheet')?.scrollTop || 0;

  root.innerHTML = `
    ${renderHeaderHtml(getBellAlertsCount())}
    ${main}
    ${renderBottomNavHtml()}
    ${renderDetailModalHtml()}
    ${renderFormModalHtml()}
    ${renderZaloTomorrowModalHtml()}
    ${renderCrewPassModalHtml()}
    ${renderCtpBillModalHtml()}
    ${renderCtpCustomShowModalHtml()}
    ${renderHoldComposerModalHtml()}
    ${renderHoldBellModalHtml()}
    ${renderCrewManifestModalHtml()}
    ${renderClientDebtBillModalHtml()}
    ${renderQuickExpenseModalHtml()}
    ${renderDayShowsPickerModalHtml()}
    ${renderToastHtml()}
  `;
  applyCustomLogoToDom();
  scrollActiveMonthIntoView();

  if (prevCtpScroll > 0) {
    const nextCtpScroll = document.getElementById('ctp-shows-scroll-list');
    if (nextCtpScroll) nextCtpScroll.scrollTop = prevCtpScroll;
  }
  if (prevDebtScroll > 0) {
    const nextDebtScroll = document.getElementById('owner-debt-scroll-list');
    if (nextDebtScroll) nextDebtScroll.scrollTop = prevDebtScroll;
  }
  if (prevModalScroll > 0) {
    const nextModalScroll = document.querySelector('.ios-sheet');
    if (nextModalScroll) nextModalScroll.scrollTop = prevModalScroll;
  }

  scheduleBroadcastAutoHide();
  if (typeof scheduleLiveMarqueeAutoHide === 'function') {
    scheduleLiveMarqueeAutoHide();
  }
}

registerRenderer(renderApp);

window.state = state;
window.appActions = {
  closeDayShowsPicker() {
    state.dayShowsPickerModal = null;
    renderApp();
  },
  openDayShowsPicker(dateStr, memberId = '') {
    const showsInDay = getActiveNonCancelledShows().filter(sh => {
      if (!sh || !sh.startDate) return false;
      const end = sh.endDate || sh.startDate;
      if (!(sh.startDate <= dateStr && end >= dateStr)) return false;
      if (memberId) return Array.isArray(sh.memberIds) && sh.memberIds.includes(memberId);
      return true;
    });

    if (!showsInDay.length) return;
    if (showsInDay.length === 1) {
      this.openShowDetail(showsInDay[0].id);
      return;
    }

    state.dayShowsPickerModal = {
      dateStr,
      memberId,
      showIds: showsInDay.map(s => s.id)
    };
    renderApp();
  },
  dismissLiveMarquee() {
    if (typeof dismissLiveMarqueeNow === 'function') {
      dismissLiveMarqueeNow();
    }
    try {
      document.querySelectorAll('[data-live-marquee]').forEach(el => {
        el.style.display = 'none';
      });
    } catch {}
  },
  dismissBroadcast() {
    hideBroadcastBannerNow();
  },
 openMatrixCell(day, memId) {
    const dateStr = `${state.selectedYear}-${String(state.selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    this.openDayShowsPicker(dateStr, memId);
  },
  openQuickExpenseModal() {
    try {
      syncSharedExpenseListenersForActiveShows();
    } catch (e) {
      console.warn('SYNC_SHARED_EXP_LISTENERS_WARN:', e);
    }

    const d = new Date();
    const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const uid = state.currentUserId;
    const activeShows = (state.shows || []).filter(sh => {
      if (!sh || sh.isCancelled || sh.isHold || !sh.startDate) return false;
      const graceEndIso = addDaysToIso(sh.endDate || sh.startDate, 1);
      return sh.startDate <= todayIso && graceEndIso >= todayIso &&
        (sh.ownerId === uid || (Array.isArray(sh.memberIds) && sh.memberIds.includes(uid)));
    });

    const firstShow = activeShows[0] || null;
    const defaultPayer = firstShow && (firstShow.memberIds || []).includes(uid)
      ? uid
      : (firstShow?.ownerId || uid);

    state.quickExpenseModal = {
      showId: firstShow?.id || '',
      payerId: defaultPayer,
      drafts: [{ id: '', title: '', amountRaw: '' }],
      deletedIds: [],
      isSubmitting: false
    };
    renderApp();
  },
  closeQuickExpenseModal() {
    state.quickExpenseModal = null;
    renderApp();
  },
  selectQuickExpenseShow(showId) {
    if (!state.quickExpenseModal) return;
    const sh = (state.shows || []).find(s => s.id === showId);
    const uid = state.currentUserId;
    const nextPayer = sh && (sh.memberIds || []).includes(uid) ? uid : (sh?.ownerId || uid);
    state.quickExpenseModal.showId = showId;
    state.quickExpenseModal.payerId = nextPayer;
    state.quickExpenseModal.drafts = [{ id: '', title: '', amountRaw: '' }];
    state.quickExpenseModal.deletedIds = [];
    renderApp();
  },
  selectQuickExpensePayer(payerId) {
    if (!state.quickExpenseModal) return;
    state.quickExpenseModal.payerId = payerId;
    renderApp();
  },
  updateQuickExpenseDraft(idx, field, val) {
    const q = state.quickExpenseModal;
    if (!q || !Array.isArray(q.drafts) || !q.drafts[idx]) return;
    q.drafts[idx][field] = val;
  },
  addQuickExpenseDraft() {
    const q = state.quickExpenseModal;
    if (!q) return;
    if (!Array.isArray(q.drafts)) q.drafts = [];
    q.drafts.push({ id: '', title: '', amountRaw: '' });
    renderApp();
  },
  removeQuickExpenseDraft(idx) {
    const q = state.quickExpenseModal;
    if (!q || !Array.isArray(q.drafts)) return;
    const removed = q.drafts[idx];
    if (removed?.id) {
      q.deletedIds = Array.from(new Set([...(q.deletedIds || []), removed.id]));
    }
    q.drafts.splice(idx, 1);
    if (!q.drafts.length) q.drafts.push({ id: '', title: '', amountRaw: '' });
    renderApp();
  },
  editSavedQuickExpense(expId) {
    const q = state.quickExpenseModal;
    if (!q || !q.showId || !expId) return;
    const ctpList = state.ctpItems?.[q.showId]?.extras || [];
    const ownerList = state.ownerFinanceMap?.[q.showId]?.otherExpenses || [];
    const target = ctpList.find(x => x && x.id === expId) || ownerList.find(x => x && x.id === expId);
    if (!target) return;
    q.drafts = [{
      id: target.id,
      title: target.name || '',
      amountRaw: String(target.amount || '')
    }];
    if (target.payerId) q.payerId = target.payerId;
    renderApp();
  },
  async deleteSavedQuickExpense(expId) {
    const q = state.quickExpenseModal;
    if (!q || !q.showId || !expId) return;
    try {
      await saveQuickShowExpensesBatch({
        showId: q.showId,
        entries: [],
        deletedIds: [expId]
      });
      renderApp();
      showToast('🗑️ Đã xóa khoản chi!');
    } catch (err) {
      showToast('Lỗi xóa chi phí: ' + (err?.message || err), 'error');
    }
  },
  async submitQuickExpense() {
    const q = state.quickExpenseModal;
    if (!q || q.isSubmitting) return;
    if (!q.showId) return showToast('Không có show gần đây để ghi!', 'error');

    const sh = findAnyCtpShow(q.showId);
    const drafts = Array.isArray(q.drafts) ? q.drafts : [];
    let hasAnyNonEmptyRow = false;
    let hasHalfFilledRow = false;

    const entries = drafts.map((row, idx) => {
      const titleVal = (document.getElementById(`quick-exp-title-${idx}`)?.value ?? row.title ?? '').trim();
      const amountRawVal = String(document.getElementById(`quick-exp-amount-${idx}`)?.value ?? row.amountRaw ?? '').trim();
      const parsedAmount = parseFlexibleMoneyInput(amountRawVal);
      if (titleVal || amountRawVal) hasAnyNonEmptyRow = true;
      if ((titleVal && !(parsedAmount > 0)) || (!titleVal && amountRawVal)) {
        hasHalfFilledRow = true;
      }
      const entryId = row.id || `exp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
      row.id = entryId;
      row.title = titleVal;
      row.amountRaw = amountRawVal;
      return {
        id: entryId,
        title: titleVal,
        amount: parsedAmount,
        payerId: q.payerId || state.currentUserId
      };
    });

    const validEntries = entries.filter(e => e.title && e.amount > 0);
    const hasDeleted = Array.isArray(q.deletedIds) && q.deletedIds.length > 0;

    if (!validEntries.length && !hasDeleted) {
      if (!hasAnyNonEmptyRow) {
        state.quickExpenseModal = null;
        renderApp();
        return;
      }
      if (hasHalfFilledRow) {
        return showToast('Nhập đủ cả nội dung và số tiền hợp lệ (VD: 100k)!', 'error');
      }
      return;
    }

    q.isSubmitting = true;
    renderApp();
    try {
      await saveQuickShowExpensesBatch({
        showId: q.showId,
        entries: validEntries,
        deletedIds: q.deletedIds || []
      });
      const payerId = q.payerId || state.currentUserId;
      const payerName = getMember(payerId).name;
      const destLabel = sh && sh.ownerId === payerId ? 'Công nợ show' : `CTP ${payerName}`;
      if (state.quickExpenseModal) {
        state.quickExpenseModal.drafts = [{ id: '', title: '', amountRaw: '' }];
        state.quickExpenseModal.deletedIds = [];
      }
      showToast(`✅ Đã lưu vào ${destLabel}!`);
    } catch (err) {
      showToast('Lỗi lưu chi phí: ' + (err?.message || err), 'error');
    } finally {
      if (state.quickExpenseModal) {
        state.quickExpenseModal.isSubmitting = false;
      }
      renderApp();
    }
  },
  openZaloTomorrowModal() {
    state.zaloTomorrowModal = true;
    renderApp();
  },
  closeZaloTomorrowModal() {
    state.zaloTomorrowModal = false;
    renderApp();
  },
  async copyZaloTomorrowText() {
    const txt = buildZaloTomorrowText();
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      showToast('✅ Đã copy danh sách điểm danh ngày mai!', 'info');
    } catch {
      showToast('Không thể copy tự động, anh chọn tay giúp em nhé!', 'error');
    }
  },
  async mergeHoldGroup(idsCsv) {
    const ids = String(idsCsv || '').split(',').filter(Boolean);
    if (ids.length < 2) return;
    const targets = state.shows.filter(s => ids.includes(s.id));
    if (targets.length < 2) return;

    const primary = targets[0];
    const mergedMembers = Array.from(new Set(targets.flatMap(t => t.memberIds || [])));
    const minStart = targets.map(t => t.startDate).filter(Boolean).sort()[0] || primary.startDate;
    const maxEnd = targets.map(t => t.endDate || t.startDate).filter(Boolean).sort().pop() || primary.endDate;

    primary.memberIds = mergedMembers;
    primary.startDate = minStart;
    primary.endDate = maxEnd;
    primary.holdSplitConfirmed = false;

    const removeSet = new Set(ids.slice(1));
    state.shows = state.shows.filter(s => !removeSet.has(s.id));
    await syncShowsToCloud?.();
    renderApp();
    showToast('✅ Đã gộp chung thành 1 lịch giữ chỗ!', 'info');
  },
  async keepHoldGroupSeparate(idsCsv) {
    const ids = new Set(String(idsCsv || '').split(',').filter(Boolean));
    state.shows.forEach(s => {
      if (ids.has(s.id)) s.holdSplitConfirmed = true;
    });
    await syncShowsToCloud?.();
    renderApp();
    showToast('Đã giữ riêng các lịch giữ chỗ này.', 'info');
  },
  triggerVipAvatarUpload() {
    document.getElementById('vip-avatar-file-input')?.click();
  },
  async handleVipAvatarUpload(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    try {
      const cleanUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = () => {
          const img = new Image();
          img.onerror = reject;
          img.onload = () => {
            const size = 256;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });

      const savedAvatars = JSON.parse(localStorage.getItem('as_member_avatars_2026') || '{}');
      savedAvatars[state.currentUserId] = cleanUrl;
      try {
        localStorage.setItem('as_member_avatars_2026', JSON.stringify(savedAvatars));
      } catch {}

      const cur = state.memberProfiles?.[state.currentUserId] || {};
      await saveMyProfileToCloud(state.currentUserId, {
        ...cur,
        avatar: cleanUrl,
        avatarUrl: cleanUrl
      });
      renderApp();
      showToast('📷 Đã cập nhật & đồng bộ ảnh đại diện!');
    } catch (err) {
      showToast('Lỗi tải ảnh avatar: ' + err.message, 'error');
    } finally {
      inputEl.value = '';
    }
  },
  copyVipInfoText() {
    const prof = state.memberProfiles?.[state.currentUserId] || {};
    const m = getMember(state.currentUserId);
    const name = (state.officialLegalNames?.[state.currentUserId] || prof.fullName || m.name || '').toUpperCase();
    const lines = [
      `${name} (${m.name})`,
      `CCCD: ${prof.cccd || '-'}`,
      `Ngày sinh: ${prof.dob || '-'}`,
      `SĐT: ${prof.phone || '-'}`,
      `STK: ${prof.bankAcc || '-'}`
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    showToast('📋 Đã copy thông tin thẻ VIP!');
  },
  async switchMemberFromVipCard() {
    state.crewPassModal = false;
    state.welcomeSplashVisible = false;
    await logoutCurrentUser();
    state.pinModal = { step: 'select', selectedId: null, pinInput: '', error: '', loading: false };
    renderApp();
  },
  setTab(tab) { state.activeTab = tab; renderApp(); },
  setYear(y) {
    state.selectedYear = Number(y);
    const m = Number(y) === 2026 ? new Date().getMonth() + 1 : 1;
    state.selectedMonth = state.ctpMonth = state.ownerMonth = m;
    renderApp();
  },
  setMonth(m) { state.selectedMonth = state.ctpMonth = state.ownerMonth = Number(m); state.filterAllMonthsInList = false; renderApp(); },
  toggleAllMonths() { state.filterAllMonthsInList = !state.filterAllMonthsInList; renderApp(); },
  toggleZenFullscreen() { state.zenFullscreen = !state.zenFullscreen; renderApp(); },
  toggleCompactMatrix() { state.compactMatrix = !state.compactMatrix; renderApp(); },
  toggleHideMoneyMode() { state.hideMoneyMode = !state.hideMoneyMode; localStorage.setItem('as_hide_money_2026', String(state.hideMoneyMode)); renderApp(); },
  setFilterMember(id) { state.filterMemberId = state.filterMemberId === id ? 'all' : id; renderApp(); },
  onSearchInput(v) { state.searchQuery = v; renderApp(); },
  setCheckDate(f, v) { state[f] = v; if (f === 'checkStart' && state.checkEnd < v) state.checkEnd = v; renderApp(); },

  openShowDetail(id) { state.detailShowId = id; renderApp(); },
  closeShowDetail() { state.detailShowId = null; renderApp(); },
  openAddModal(date = null, memId = null) {
    if (state.readonlyMaintenanceMode && !state.isAdminMode) return showToast('🛡️ Hệ thống đang khóa bảo trì!', 'error');
    const d = date || getTodayISO();
    state.formModal = { mode: 'add', showId: null, location: '', partner: '', hidePartner: false, startDate: d, endDate: d, memberIds: [memId || state.currentUserId], roles: {}, externalCrew: [], ownerId: state.currentUserId, creatorId: state.currentUserId, error: '' };
    renderApp();
  },
  openEditModal(id) {
    const sh = state.shows.find(s => s.id === id);
    if (!sh || !canEditShow(sh)) return showToast('Không có quyền sửa show này!', 'error');
    state.detailShowId = null;
    state.formModal = {
      mode: 'edit',
      showId: sh.id,
      stt: sh.stt,
      location: sh.location,
      partner: sh.partner || '',
      hidePartner: !!sh.hidePartner,
      startDate: sh.startDate,
      endDate: sh.endDate,
      memberIds: [...(sh.memberIds || [])],
      roles: JSON.parse(JSON.stringify(sh.roles || {})),
      externalCrew: (sh.externalCrew || []).map((p, i) => ({
        name: p?.name || `NS ${i + 1}`,
        roles: Array.isArray(p?.roles) ? [...p.roles] : []
      })),
      ownerId: sh.ownerId,
      creatorId: sh.creatorId || sh.ownerId,
      error: ''
    };
    renderApp();
  },
  closeFormModal() { state.formModal = null; renderApp(); },
  updateFormField(k, v) {
    const f = state.formModal;
    if (!f) return;
    f[k] = v;

    if (k === 'startDate' && v) {
      if (!f.endDate || f.endDate < v) {
        f.endDate = v;
      } else if (f._prevStartDate && f.endDate >= f._prevStartDate) {
        const prevStart = new Date(`${f._prevStartDate}T00:00:00`).getTime();
        const prevEnd = new Date(`${f.endDate}T00:00:00`).getTime();
        const nextStart = new Date(`${v}T00:00:00`).getTime();
        if (!Number.isNaN(prevStart) && !Number.isNaN(prevEnd) && !Number.isNaN(nextStart)) {
          const spanDays = Math.round((prevEnd - prevStart) / 86400000);
          const d = new Date(nextStart + spanDays * 86400000);
          f.endDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
      }
      f._prevStartDate = v;
    } else if (k === 'endDate' && v) {
      if (f.startDate && v < f.startDate) {
        f.startDate = v;
        f._prevStartDate = v;
      }
    }

    if (k === 'startDate' || k === 'endDate' || k === 'ownerId') {
      renderApp();
    }
  },
  selectOnlyMeInForm() {
    const f = state.formModal;
    if (!f) return;
    f.memberIds = state.currentUserId ? [state.currentUserId] : [];
    renderApp();
  },
  selectAllMembersInForm() {
    const f = state.formModal;
    if (!f) return;
    f.memberIds = (state.members || []).map(m => m.id);
    renderApp();
  },
  toggleFormMember(mid) {
    const f = state.formModal; if (!f) return;
    const i = f.memberIds.indexOf(mid);
    if (i >= 0) f.memberIds.splice(i, 1); else f.memberIds.push(mid);
    renderApp();
  },
  toggleMemberRole(mid, roleId) {
    const f = state.formModal; if (!f) return;
    const arr = Array.isArray(f.roles[mid]) ? f.roles[mid] : [];
    const i = arr.indexOf(roleId);
    if (i >= 0) arr.splice(i, 1); else arr.push(roleId);
    f.roles[mid] = arr;
    renderApp();
  },
  addExternalCrewDraft() {
    if (state.formModal) {
      state.formModal.externalCrew.push({ name: '', roles: [] });
      renderApp();
    }
  },
  updateExternalCrewName(idx, val) { if (state.formModal?.externalCrew[idx]) state.formModal.externalCrew[idx].name = val; },
  removeExternalCrewDraft(idx) { if (state.formModal) { state.formModal.externalCrew.splice(idx, 1); renderApp(); } },
  toggleExternalCrewRole(idx, roleId) {
    const f = state.formModal;
    if (!f || !Array.isArray(f.externalCrew) || !f.externalCrew[idx]) return;
    const cur = Array.isArray(f.externalCrew[idx].roles) ? [...f.externalCrew[idx].roles] : [];
    const existsIdx = cur.indexOf(roleId);
    if (existsIdx >= 0) cur.splice(existsIdx, 1);
    else cur.push(roleId);
    f.externalCrew[idx].roles = cur;
    renderApp();
  },
  async saveShowForm() {
    const f = state.formModal; if (!f) return;
    const loc = String(f.location || '').trim();
    if (!loc) { f.error = 'Vui lòng nhập địa điểm!'; return renderApp(); }
    f.location = loc;
    f.error = '';

    const dateStr = String(f.startDate || '').trim();
    if (dateStr) {
      const [y, m] = dateStr.split('-').map(Number);
      if (y && m && isYearMonthLocked(y, m)) {
        return showToast(`🔒 Tháng ${m}/${y} đã khóa sổ!`, 'error');
      }
    }

    const cleanExt = (f.externalCrew || [])
      .filter(p => p && (String(p.name || '').trim() || (Array.isArray(p.roles) && p.roles.length > 0)))
      .map((p, i) => ({
        name: String(p.name || '').trim() || `NS ${i + 1}`,
        roles: Array.isArray(p.roles) ? [...p.roles] : []
      }));

    try {
      let savedShow = null;
      const isEdit = f.mode === 'edit';

      if (isEdit) {
        state.shows = state.shows.map(s => {
          if (s.id !== f.showId) return s;
          savedShow = {
            ...s,
            ...f,
            location: loc,
            isHold: false,
            externalCrew: cleanExt,
            color: resolveDynamicLocationColor(loc, f.partner),
            updatedAt: Date.now()
          };
          return savedShow;
        });
      } else {
        const nextStt = Math.max(300, ...state.shows.map(s => Number(s.stt) || 0)) + 1;
        savedShow = {
          id: 'sh_' + Date.now(),
          stt: nextStt,
          ...f,
          location: loc,
          isHold: false,
          externalCrew: cleanExt,
          postStatus: 'pending',
          color: resolveDynamicLocationColor(loc, f.partner),
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        state.shows.push(savedShow);
        playStudioSound('noshow');
      }

      const removedHolds = cleanupMatchingHoldsForOfficialShow(savedShow);
      state.formModal = null;

      await syncShowsToCloud();
      await logStudioActivity(isEdit ? `Sửa show: ${loc}` : `Nổ show mới: ${loc}`);

      renderApp();
      showToast(removedHolds > 0
        ? `✅ Đã lưu show & tự dọn ${removedHolds} lịch giữ chỗ trùng ngày!`
        : '✅ Đã lưu & đồng bộ Cloud!');
    } catch (err) {
      console.error('SAVE_SHOW_ERROR:', err);
      f.error = 'Lỗi lưu show: ' + (err?.message || err);
      renderApp();
      showToast('❌ Lưu show thất bại: ' + (err?.message || err), 'error');
    }
  },
  async updatePostStatus(id, stVal) {
    const sh = state.shows.find(s => s.id === id);
    if (!sh || !canEditShow(sh)) return;
    sh.postStatus = stVal;
    await syncShowsToCloud();
    renderApp();
  },
  async toggleCancelShow(id) {
    const sh = state.shows.find(s => s.id === id);
    if (!sh || !canEditShow(sh)) return;
    sh.isCancelled = !sh.isCancelled;
    if (sh.isCancelled) sh.cancelReason = prompt('Lý do hủy show:', 'Khách báo hủy') || 'Đã hủy';
    state.detailShowId = null;
    await syncShowsToCloud();
    renderApp();
  },
  async deleteShow(id) {
    const sh = state.shows.find(s => s.id === id);
    if (!sh || !canEditShow(sh) || !confirm(`Xóa vĩnh viễn show "${sh.location}"?`)) return;
    state.deletedShowsTrash.unshift({ ...sh, deletedAt: Date.now() });
    state.shows = state.shows.filter(s => s.id !== id);
    state.detailShowId = null;
    await syncShowsToCloud();
    await logStudioActivity(`Xóa show: ${sh.location}`);
    renderApp();
  },

  chooseMemberForPin(mid) { state.pinModal = { step: 'pin', selectedId: mid, pinInput: '', error: '', loading: false }; renderApp(); },
  backToSelectMemberPin() { state.pinModal = { step: 'select', selectedId: null, pinInput: '', error: '', loading: false }; renderApp(); },
  async handleNativePinInput(val) {
    const clean = String(val).replace(/\D/g, '').slice(0, 4);
    state.pinModal.pinInput = clean;
    if (clean.length === 4) {
      state.pinModal.loading = true; renderApp();
      try {
        await loginMemberWithPin(state.pinModal.selectedId, clean);
        state.welcomeSplashVisible = false;
        renderApp();
        showToast(`Xin chào ${getMember(state.pinModal.selectedId).name}!`);
      } catch (err) {
        state.pinModal.pinInput = ''; state.pinModal.loading = false; state.pinModal.error = err.message; renderApp();
      }
    }
  },
  async logoutMember() { state.crewPassModal = false; state.welcomeSplashVisible = false; await logoutCurrentUser(); showToast('🔒 Đã đăng xuất!'); },
  async logoutAdminToNormalUser() {
    state.isAdminMode = false;
    state.isBackendPortal = false;
    window.location.hash = '';
    try {
      await logoutCurrentUser();
    } catch {}
    renderApp();
    showToast('Đã đăng xuất quyền Admin!');
  },
  openCrewPassModal() { state.crewPassModal = true; state.isEditingCrewProfile = false; renderApp(); },
  closeCrewPassModal() { state.crewPassModal = false; renderApp(); },
  toggleEditCrewProfile(v) { state.isEditingCrewProfile = v; renderApp(); },
  toggleVipInfoHidden() { state.vipInfoHidden = !state.vipInfoHidden; localStorage.setItem('as_vip_info_hidden', state.vipInfoHidden ? '1' : '0'); renderApp(); },
  async saveMyMemberProfile() {
    const fullName = document.getElementById('prof-fullname')?.value.trim() || '';
    await saveMyProfileToCloud(state.currentUserId, {
      ...state.memberProfiles[state.currentUserId],
      fullName,
      cccd: document.getElementById('prof-cccd')?.value.trim() || '',
      dob: document.getElementById('prof-dob')?.value.trim() || '',
      phone: document.getElementById('prof-phone')?.value.trim() || '',
      title: document.getElementById('prof-title')?.value.trim() || '',
      bankBin: document.getElementById('prof-bank-bin')?.value || '970436',
      bankAcc: (document.getElementById('prof-bank-acc')?.value || '').replace(/\s+/g, '')
    });
    if (fullName) {
      state.officialLegalNames = { ...(state.officialLegalNames || {}), [state.currentUserId]: fullName.toUpperCase() };
      await saveOfficialLegalName(state.currentUserId, fullName.toUpperCase());
    }
    state.isEditingCrewProfile = false;
    renderApp();
    showToast('✅ Đã lưu Hồ sơ & VietQR lên Cloud!');
  },
  async openSelfChangePinModal() {
    const oldP = prompt('Nhập mã PIN 4 số hiện tại:'); if (!oldP) return;
    const newP = prompt('Nhập mã PIN 4 số mới:'); if (!newP) return;
    try { await changeMyPin(oldP, newP); showToast('✅ Đã đổi mã PIN thành công!'); }
    catch (e) { showToast(e.message, 'error'); }
  },
  exportShowToAppleCalendar(id) { exportShowToAppleCalendar(id, getVisiblePartnerText); },
  openCrewManifestModal(id) {
    const sh = state.shows.find(s => s.id === id); if (!sh) return;
    state.crewManifestShowId = id;
    state.crewManifestDraft = null;
    renderApp();
  },
  closeCrewManifestModal() {
    state.crewManifestShowId = null;
    state.crewManifestDraft = null;
    renderApp();
  },
  updateCrewManifestDraft(val) {
    state.crewManifestDraft = val;
  },
  resetCrewManifestDraft(id) {
    state.crewManifestDraft = null;
    renderApp();
    showToast('Đã khôi phục danh sách gốc!');
  },
  copyCrewManifestText(id) {
    const sh = state.shows.find(s => s.id === id);
    const taVal = document.getElementById('crew-manifest-textarea')?.value;
    const textToCopy = typeof taVal === 'string'
      ? taVal
      : (sh ? [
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
        ].join('\n') : '');
    if (!textToCopy) return;
    navigator.clipboard?.writeText(textToCopy)
      .then(() => showToast('📋 Đã copy Danh sách nhân sự!'))
      .catch(() => showToast('Không thể copy, vui lòng thử lại!', 'error'));
  },
  tapLogoSecret() {
    window._logoTaps = (window._logoTaps || 0) + 1;
    if (window._logoTaps >= 5) { window._logoTaps = 0; this.enterBackendPortal(); }
  },
  enterBackendPortal() { state.isBackendPortal = true; window.location.hash = 'admin'; renderApp(); },
  exitBackendPortal() { state.isBackendPortal = false; window.location.hash = ''; renderApp(); },
  async submitBackendAdminLogin() {
    try {
      await loginAdminWithEmail(state.adminLoginInput.email, state.adminLoginInput.password);
      showToast('✅ Đăng nhập Admin thành công!');
    } catch (e) { state.adminLoginInput.error = e.message; renderApp(); }
  }
};

window.ctpActions = {
  async removeCustomShow(showId) {
    if (!showId || !Array.isArray(state.ctpCustomShows)) return;
    const idx = state.ctpCustomShows.findIndex(s => s && s.id === showId);
    if (idx < 0) return;
    if (!confirm('Xóa show tự note này khỏi bảng CTP?')) return;

    state.ctpCustomShows.splice(idx, 1);
    if (state.ctpItems?.[showId]) {
      delete state.ctpItems[showId];
    }
    state.hasDirtyFinanceChanges = false;
    await saveCtpState(true);
    renderApp();
    showToast('🗑️ Đã xóa show ngoài lịch!');
  },
  async toggleHoldBilling(showId) {
    const sh = state.shows.find(s => s.id === showId);
    if (!sh) return;
    sh.countHoldForBilling = !sh.countHoldForBilling;
    await syncShowsToCloud?.();
    renderApp();
    showToast(
      sh.countHoldForBilling ? '💰 Đã bật tính tiền cho show giữ chỗ này!' : '⏳ Đã tắt tính tiền show giữ chỗ.',
      'info'
    );
  },
  setMonth(m) { state.ctpMonth = Number(m); renderApp(); },
  setOwner(o) { state.ctpOwnerId = o; renderApp(); },
  toggleTask(id, k) {
    if (!state.ctpItems[id]) state.ctpItems[id] = { tasks: {}, extras: [] };
    if (!state.ctpItems[id].tasks) state.ctpItems[id].tasks = {};
    const cur = state.ctpItems[id].tasks[k];
    if (cur !== undefined && cur !== null) {
      state.ctpItems[id].tasks[k] = null;
    } else {
      state.ctpItems[id].tasks[k] = getDefaultRateForTask(k, findAnyCtpShow(id));
    }
    state.hasDirtyFinanceChanges = true;
    saveCtpState();
    renderApp();
  },
  handleTaskPriceInput(id, k, el) {
    const num = parseFlexibleMoneyInput(el.value);
    if (!state.ctpItems[id]) state.ctpItems[id] = { tasks: {}, extras: [] };
    state.ctpItems[id].tasks[k] = num;
    state.hasDirtyFinanceChanges = true;
    this._refreshLiveTotals(id);
    saveCtpState();
  },
  startEditExtra(key, shId = '', expId = '') {
    state.ctpEditingExtraKey = key;
    if (shId) state._ctpEditingExtraMeta = { shId, expId };
    renderApp();
    requestAnimationFrame(() => {
      const inp = document.getElementById(`ctp-extra-name-${key}`);
      if (inp) inp.focus();
    });
  },
  async finishEditExtra() {
    const activeKey = state.ctpEditingExtraKey;
    const meta = state._ctpEditingExtraMeta;

    if (activeKey) {
      const nameInp = document.getElementById(`ctp-extra-name-${activeKey}`);
      const rowContainer = nameInp?.closest('li') || nameInp?.parentElement?.parentElement;
      const inputs = rowContainer ? Array.from(rowContainer.querySelectorAll('input')) : [];
      const amountInp = inputs.find(inp => inp !== nameInp) || null;

      let shId = meta?.shId || '';
      let expId = meta?.expId || '';
      if (!shId && activeKey.includes('_exp_')) {
        const splitAt = activeKey.indexOf('_exp_');
        shId = activeKey.slice(0, splitAt);
        expId = activeKey.slice(splitAt + 1);
      } else if (!shId) {
        const lastIdx = activeKey.lastIndexOf('_');
        if (lastIdx > 0) {
          shId = activeKey.slice(0, lastIdx);
        }
      }

      if (shId) {
        const myList = getMemberExtrasForShow(shId, state.currentUserId);
        const target = expId
          ? myList.find(x => x && x.id === expId)
          : myList[myList.length - 1];
        if (target) {
          if (nameInp) target.name = String(nameInp.value || '').trim();
          if (amountInp) target.amount = parseFlexibleMoneyInput(amountInp.value);
        }
      }
    }

    state.ctpEditingExtraKey = null;
    state._ctpEditingExtraMeta = null;
    state.hasDirtyFinanceChanges = false;
    renderApp();
    try {
      await saveCtpState(true);
      showToast('✅ Đã lưu phát sinh!');
    } catch (err) {
      console.error('SAVE_CTP_EXTRA_ERR:', err);
      state.hasDirtyFinanceChanges = true;
      showToast('❌ Lỗi lưu phát sinh: ' + (err?.message || err), 'error');
    }
  },
  addExtraItem(id) {
    if (!state.ctpItems[id]) state.ctpItems[id] = { tasks: {}, extras: [] };
    if (!Array.isArray(state.ctpItems[id].extras)) state.ctpItems[id].extras = [];
    const newId = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    state.ctpItems[id].extras.push({ id: newId, name: '', amount: 0, payerId: state.currentUserId });
    state.ctpEditingExtraKey = `${id}_${newId}`;
    state._ctpEditingExtraMeta = { shId: id, expId: newId };
    state.hasDirtyFinanceChanges = true;
    renderApp();
    requestAnimationFrame(() => {
      const inp = document.getElementById(`ctp-extra-name-${id}_${newId}`);
      if (inp) inp.focus();
    });
  },
  saveExtraField(id, idx, f, el, expId = '') {
    const myList = getMemberExtrasForShow(id, state.currentUserId);
    const target = expId ? myList.find(x => x.id === expId) : myList[idx];
    if (!target) return;
    state.hasDirtyFinanceChanges = true;

    if (f === 'amount') {
      const val = parseFlexibleMoneyInput(el.value);
      target.amount = val;
      this._refreshLiveTotals(id);
    } else {
      target.name = el.value;
    }
  },
  removeExtraItem(id, idx, expId = '') {
    if (!Array.isArray(state.ctpItems[id]?.extras)) return;
    if (expId) {
      const fullIdx = state.ctpItems[id].extras.findIndex(x => x && x.id === expId);
      if (fullIdx >= 0) state.ctpItems[id].extras.splice(fullIdx, 1);
    } else {
      const myList = getMemberExtrasForShow(id, state.currentUserId);
      const target = myList[idx];
      if (target) {
        const fullIdx = state.ctpItems[id].extras.indexOf(target);
        if (fullIdx >= 0) state.ctpItems[id].extras.splice(fullIdx, 1);
      }
    }
    state.ctpEditingExtraKey = null;
    state.hasDirtyFinanceChanges = true;
    saveCtpState(true);
    renderApp();
  },
  _refreshLiveTotals(showId) {
    const uid = state.currentUserId;
    const it = state.ctpItems[showId] || { tasks: {}, extras: [] };
    const myExtras = getMemberExtrasForShow(showId, uid);
    const taskSum = Object.entries(it.tasks || {}).reduce((s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
    const extraSum = myExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
    const sub = taskSum + extraSum;
    const showEl = document.getElementById(`ctp-show-total-${showId}`);
    if (showEl) showEl.textContent = sub.toLocaleString('vi-VN') + 'đ';

    const showExtraBadge = document.getElementById(`ctp-show-extra-sum-${showId}`);
    if (showExtraBadge) showExtraBadge.textContent = extraSum.toLocaleString('vi-VN') + 'đ';

    let grand = 0;
    let totalExtra = 0;
    let unpaid = 0;
    let settled = 0;
    getCombinedCtpShows().forEach(sh => {
      if (sh?.isHold && !sh?.countHoldForBilling) return;
      const x = state.ctpItems[sh.id] || { tasks: {}, extras: [] };
      const shExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
      const shExtraSum = shExtras.reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
      const shTaskSum = Object.entries(x.tasks || {}).reduce((s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
      const rowTotal = shTaskSum + shExtraSum;
      grand += rowTotal;
      totalExtra += shExtraSum;
      const isSettled = ensureOwnerFinRecord(sh)?.crewMemberMeta?.[uid]?.ctpStatus === 'settled';
      if (isSettled) settled += rowTotal;
      else unpaid += rowTotal;
    });

    if (!state.hideMoneyMode) {
      const grandEl = document.getElementById('ctp-grand-total-display');
      if (grandEl) grandEl.textContent = grand.toLocaleString('vi-VN') + 'đ';
      const extraEl = document.getElementById('ctp-extra-total-display');
      if (extraEl) extraEl.textContent = totalExtra.toLocaleString('vi-VN') + 'đ';
      const unpaidEl = document.getElementById('ctp-unpaid-total-display');
      if (unpaidEl) unpaidEl.textContent = unpaid.toLocaleString('vi-VN') + 'đ';
      const settledEl = document.getElementById('ctp-settled-total-display');
      if (settledEl) settledEl.textContent = settled.toLocaleString('vi-VN') + 'đ';
    }
  },
  openAddCustomShowModal() {
    const defaultDate = `${state.selectedYear}-${String(state.ctpMonth).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
    state.ctpCustomShowModal = {
      location: '',
      partner: '',
      startDate: defaultDate,
      endDate: defaultDate,
      ownerId: state.ctpOwnerId !== 'all' ? state.ctpOwnerId : state.currentUserId
    };
    renderApp();
  },
  closeAddCustomShowModal() {
    state.ctpCustomShowModal = null;
    renderApp();
  },
  submitAddCustomShow() {
    const location = (document.getElementById('ctp-ext-loc')?.value || '').trim();
    const partner = (document.getElementById('ctp-ext-partner')?.value || '').trim();
    const startDate = document.getElementById('ctp-ext-start')?.value || `${state.selectedYear}-${String(state.ctpMonth).padStart(2, '0')}-01`;
    const endDate = document.getElementById('ctp-ext-end')?.value || startDate;
    const ownerId = document.getElementById('ctp-ext-owner')?.value || state.currentUserId;
    if (!location) return showToast('Vui lòng nhập Địa điểm / Tên Show!', 'error');

    if (!Array.isArray(state.ctpCustomShows)) state.ctpCustomShows = [];
    state.ctpCustomShows.push({
      id: 'ctp_ext_' + Date.now(),
      location,
      partner,
      hidePartner: Boolean(partner),
      startDate,
      endDate,
      ownerId,
      memberIds: [state.currentUserId],
      isCustomCtp: true
    });
    state.ctpCustomShowModal = null;
    state.hasDirtyFinanceChanges = false;
    saveCtpState(true);
    renderApp();
    showToast('✅ Đã thêm show ngoài lịch vào cuối danh sách!');
  },
  autoFillFromRoles() {
    const shows = getCombinedCtpShows();
    let count = 0;
    const detectTaskKey = (raw) => {
      const s = String(raw || '').toLowerCase().trim();
      if (!s) return null;
      if (s.includes('quay') || s.includes('cam') || s.includes('video')) return 'quay';
      if (s.includes('dựng') || s.includes('dung') || s.includes('edit')) return 'dung';
      if (s.includes('chụp') || s.includes('chup') || s.includes('photo') || s.includes('ảnh')) return 'chup';
      if (s.includes('làm hình') || s.includes('lam hinh') || s.includes('hậu kỳ') || s.includes('retouch')) return 'lamhinh';
      if (s.includes('flycam') || s.includes('drone')) return 'flycam';
      if (s.includes('gimbal') || s.includes('stabilizer')) return 'gimbal';
      return null;
    };

    shows.forEach(sh => {
      const rawRoles = sh.roles?.[state.currentUserId];
      const list = Array.isArray(rawRoles) ? rawRoles : (rawRoles ? [rawRoles] : []);
      if (!list.length) return;
      if (!state.ctpItems[sh.id]) state.ctpItems[sh.id] = { tasks: {}, extras: [] };
      if (!state.ctpItems[sh.id].tasks) state.ctpItems[sh.id].tasks = {};
      list.forEach(r => {
        const key = detectTaskKey(r);
        if (key && (state.ctpItems[sh.id].tasks[key] === undefined || state.ctpItems[sh.id].tasks[key] === null)) {
          state.ctpItems[sh.id].tasks[key] = getDefaultRateForTask(key, sh);
          count++;
        }
      });
    });
    if (count > 0) state.hasDirtyFinanceChanges = true;
    saveCtpState(true);
    renderApp();
    showToast(count > 0 ? `⚡ Đã tự điền ${count} nhiệm vụ theo vai trò!` : 'ℹ️ Không có nhiệm vụ mới nào cần điền thêm.');
  },
  saveNow() {
    state.ctpEditingExtraKey = null;
    state.hasDirtyFinanceChanges = false;
    saveCtpState(true);
    renderApp();
    showToast('💾 Đã lưu CTP lên Cloud!');
  },
  generateBill() {
    playStudioSound('lum');
    const uid = state.currentUserId;
    const shows = getCombinedCtpShows();
    const labelMap = { quay: 'Quay', dung: 'Dựng', chup: 'Chụp', lamhinh: 'Làm hình', flycam: 'Flycam', gimbal: 'Gimbal' };
    let total = 0;
    const rows = shows.map((sh, i) => {
      const it = state.ctpItems[sh.id] || { tasks: {}, extras: [] };
      const myExtras = sh.ownerId === uid ? [] : getMemberExtrasForShow(sh.id, uid);
      const activeTasks = Object.entries(it.tasks || {}).filter(([, v]) => v !== null && v !== undefined);
      const taskBulletsCompact = activeTasks.map(([k, v]) => `- ${labelMap[k] || k}: ${formatCompactMoneyPlain(v)}`);
      const extraBulletsCompact = myExtras.filter(e => Number(e.amount) > 0).map(e => `- ${e.name || 'Phí'}: ${formatCompactMoneyPlain(e.amount)}`);
      const showSum = activeTasks.reduce((s, [, v]) => s + (Number(v) || 0), 0)
        + myExtras.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      total += showSum;
      return { stt: i + 1, dateLabel: formatDayMonth(sh.startDate), location: sh.location, taskBulletsCompact, extraBulletsCompact, showSum };
    });
    state.ctpBillModal = {
      month: state.ctpMonth,
      memberName: getMember(uid).name,
      ownerTitle: state.ctpOwnerId === 'all' ? 'Tất cả' : getMember(state.ctpOwnerId).name,
      rows,
      total
    };
    renderApp();
  },
  closeBillModal() { state.ctpBillModal = null; renderApp(); },
  async captureBillImage() {
    const bm = state.ctpBillModal;
    if (!bm) return showToast('Không có dữ liệu Bill để chụp!', 'error');
    const prof = state.memberProfiles?.[state.currentUserId] || {};
    const bankHolderName = (state.officialLegalNames?.[state.currentUserId] || prof.fullName || bm.memberName || '').trim().toUpperCase();
    const qrData = await loadQrBitmapIfAvailable(prof, bankHolderName);
    const { ui, mono } = await getPreviewFonts();

    const wrapTextLines = (ctx, text, maxWidth) => {
      const words = String(text || '').split(/\s+/).filter(Boolean);
      if (!words.length) return ['-'];
      const lines = [];
      let cur = '';
      words.forEach(w => {
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width <= maxWidth) {
          cur = test;
        } else {
          if (cur) lines.push(cur);
          cur = w;
        }
      });
      if (cur) lines.push(cur);
      return lines;
    };

    const W = 940;
    const tableX = 28;
    const tableW = W - 56;
    const cols = [52, 82, 185, 250, 171, tableW - 52 - 82 - 185 - 250 - 171];
    const headers = ['STT', 'NGÀY', 'SHOW', 'NHIỆM VỤ', 'PHÁT SINH', 'TỔNG'];

    const measCanvas = document.createElement('canvas');
    const mCtx = measCanvas.getContext('2d');
    const rowMetrics = (bm.rows || []).map((r, i) => {
      const taskRawList = Array.isArray(r.taskBullets) && r.taskBullets.length ? r.taskBullets : (r.taskBulletsCompact || []);
      const extraRawList = Array.isArray(r.extraBullets) && r.extraBullets.length ? r.extraBullets : (r.extraBulletsCompact || []);

      mCtx.font = `500 12px ${ui}`;
      const taskLines = taskRawList.length
        ? taskRawList.flatMap(t => wrapTextLines(mCtx, t, cols[3] - 16))
        : ['-'];
      const extraLines = extraRawList.length
        ? extraRawList.flatMap(e => wrapTextLines(mCtx, e, cols[4] - 16))
        : ['-'];
      const showLines = wrapTextLines(mCtx, String(r.location || '-'), cols[2] - 16);

      const maxLines = Math.max(1, showLines.length, taskLines.length, extraLines.length);
      const h = Math.max(40, maxLines * 17 + 14);
      return {
        stt: String(r.stt ?? i + 1),
        dateLabel: String(r.dateLabel || ''),
        showLines,
        taskLines,
        extraLines,
        totalText: Number(r.showSum || 0).toLocaleString('vi-VN') + 'đ',
        h
      };
    });

    const headerH = 34;
    const footerH = 38;
    const rowsH = rowMetrics.reduce((s, m) => s + m.h, 0) || 40;
    const tableTotalH = headerH + rowsH + footerH;
    const H = 86 + tableTotalH + (qrData ? 148 : 24);

    const canvas = document.createElement('canvas');
    canvas.width = W * 2;
    canvas.height = H * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#0f172a';
    ctx.font = `800 20px ${ui}`;
    ctx.fillText(`BẢNG CTP THÁNG ${bm.month}/${state.selectedYear}`, 28, 42);
    ctx.fillStyle = '#475569';
    ctx.font = `500 13px ${ui}`;
    ctx.fillText(`Nhân sự: ${bm.memberName}   •   Sếp: ${bm.ownerTitle}`, 28, 66);

    const tableY = 86;
    ctx.save();
    drawRoundedRect(ctx, tableX, tableY, tableW, tableTotalH, 16);
    ctx.clip();

    ctx.fillStyle = '#107c41';
    ctx.fillRect(tableX, tableY, tableW, headerH);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 11px ${ui}`;
    let cx = tableX;
    headers.forEach((h, idx) => {
      if (idx > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.moveTo(cx, tableY);
        ctx.lineTo(cx, tableY + headerH);
        ctx.stroke();
      }
      if (idx === 5) {
        ctx.textAlign = 'right';
        ctx.fillText(h, cx + cols[idx] - 10, tableY + 21);
        ctx.textAlign = 'left';
      } else if (idx === 0 || idx === 1) {
        ctx.textAlign = 'center';
        ctx.fillText(h, cx + cols[idx] / 2, tableY + 21);
        ctx.textAlign = 'left';
      } else {
        ctx.fillText(h, cx + 8, tableY + 21);
      }
      cx += cols[idx];
    });

    let ry = tableY + headerH;
    rowMetrics.forEach((rm, i) => {
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#f8fafc';
      ctx.fillRect(tableX, ry, tableW, rm.h);

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tableX, ry + rm.h);
      ctx.lineTo(tableX + tableW, ry + rm.h);
      ctx.stroke();

      let xPos = tableX;
      cols.forEach((colW, cIdx) => {
        if (cIdx > 0) {
          ctx.strokeStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.moveTo(xPos, ry);
          ctx.lineTo(xPos, ry + rm.h);
          ctx.stroke();
        }

        if (cIdx === 0) {
          ctx.fillStyle = '#334155';
          ctx.font = `600 12px ${mono}`;
          ctx.textAlign = 'center';
          ctx.fillText(rm.stt, xPos + colW / 2, ry + 22);
          ctx.textAlign = 'left';
        } else if (cIdx === 1) {
          ctx.fillStyle = '#0f172a';
          ctx.font = `600 12px ${mono}`;
          ctx.textAlign = 'center';
          ctx.fillText(rm.dateLabel, xPos + colW / 2, ry + 22);
          ctx.textAlign = 'left';
        } else if (cIdx === 2) {
          ctx.fillStyle = '#0f172a';
          ctx.font = `700 12px ${ui}`;
          rm.showLines.forEach((line, lIdx) => {
            ctx.fillText(line, xPos + 8, ry + 22 + lIdx * 17);
          });
        } else if (cIdx === 3) {
          ctx.fillStyle = '#1e293b';
          ctx.font = `500 12px ${ui}`;
          rm.taskLines.forEach((line, lIdx) => {
            ctx.fillText(line, xPos + 8, ry + 22 + lIdx * 17);
          });
        } else if (cIdx === 4) {
          ctx.fillStyle = '#1e293b';
          ctx.font = `500 12px ${ui}`;
          rm.extraLines.forEach((line, lIdx) => {
            ctx.fillText(line, xPos + 8, ry + 22 + lIdx * 17);
          });
        } else if (cIdx === 5) {
          ctx.fillStyle = '#047857';
          ctx.font = `700 12px ${mono}`;
          ctx.textAlign = 'right';
          ctx.fillText(rm.totalText, xPos + colW - 10, ry + 22);
          ctx.textAlign = 'left';
        }

        xPos += colW;
      });

      ry += rm.h;
    });

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(tableX, ry, tableW, footerH);
    ctx.fillStyle = '#fbbf24';
    ctx.font = `700 13px ${mono}`;
    ctx.textAlign = 'right';
    ctx.fillText('TỔNG CỘNG:', tableX + tableW - cols[5] - 12, ry + 24);
    ctx.fillStyle = '#34d399';
    ctx.fillText(Number(bm.total || 0).toLocaleString('vi-VN') + 'đ', tableX + tableW - 10, ry + 24);
    ctx.textAlign = 'left';
    ctx.restore();

    drawRoundedRect(ctx, tableX, tableY, tableW, tableTotalH, 16);
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();

    if (qrData) {
      const qrBoxY = tableY + tableTotalH + 14;
      const qrBoxH = 116;

      ctx.save();
      drawRoundedRect(ctx, tableX, qrBoxY, tableW, qrBoxH, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#0f172a';
      ctx.font = `800 12.5px ${ui}`;
      ctx.fillText('QUÉT MÃ VIETQR THANH TOÁN CTP', tableX + 18, qrBoxY + 25);

      ctx.fillStyle = '#334155';
      ctx.font = `500 12px ${ui}`;
      ctx.fillText('Ngân hàng: ', tableX + 18, qrBoxY + 50);
      ctx.font = `700 12px ${ui}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(qrData.bankLabel, tableX + 86, qrBoxY + 50);

      ctx.fillStyle = '#334155';
      ctx.font = `500 12px ${ui}`;
      ctx.fillText('Chủ TK: ', tableX + 18, qrBoxY + 73);
      ctx.font = `700 12px ${ui}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(qrData.holder, tableX + 68, qrBoxY + 73);

      ctx.fillStyle = '#334155';
      ctx.font = `500 12px ${ui}`;
      ctx.fillText('Số TK: ', tableX + 18, qrBoxY + 96);
      ctx.font = `700 12.5px ${mono}`;
      ctx.fillStyle = '#4338ca';
      ctx.fillText(qrData.acc, tableX + 60, qrBoxY + 96);

      const qrCardSize = 96;
      const qrCardX = tableX + tableW - qrCardSize - 14;
      const qrCardY = qrBoxY + 10;

      ctx.save();
      drawRoundedRect(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();
      ctx.clip();
      if (qrData.img) {
        ctx.drawImage(qrData.img, qrCardX + 4, qrCardY + 4, qrCardSize - 8, qrCardSize - 8);
      }
      ctx.restore();
    }

    const fileName = `CTP_T${state.ctpMonth}_${state.selectedYear}.png`;
try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
      if (blob && isMobile && typeof File !== 'undefined' && navigator.canShare) {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: fileName });
          showToast('✅ Đã mở menu chia sẻ — chọn Lưu hình ảnh vào Photos!', 'info');
          return;
        }
      }
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast('✅ Đã xuất ảnh Bill CTP (.PNG) thành công!', 'info');
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }

    const ok = downloadCanvasWithVietQrFallback(canvas, fileName);
    showToast(ok ? '✅ Đã xuất ảnh Bill CTP (.PNG) thành công!' : 'Lỗi xuất ảnh Bill CTP!', ok ? 'info' : 'error');
  },
  copyBillText() {
    const bm = state.ctpBillModal;
    if (!bm) return;
    const lines = [
      `BẢNG CTP THÁNG ${bm.month}/${state.selectedYear} - ${bm.memberName.toUpperCase()}`,
      `Chủ show: ${bm.ownerTitle}`,
      '-----------------------'
    ];
    bm.rows.forEach(r => {
      if (r.showSum <= 0 && !r.taskBulletsCompact.length) return;
      lines.push(`${r.stt}. [${r.dateLabel}] ${r.location}: ${r.showSum.toLocaleString('vi-VN')}đ`);
      r.taskBulletsCompact.forEach(t => lines.push(`   ${t}`));
      r.extraBulletsCompact.forEach(e => lines.push(`   ${e}`));
    });
    lines.push('-----------------------');
    lines.push(`TỔNG CỘNG: ${bm.total.toLocaleString('vi-VN')}đ`);
    navigator.clipboard?.writeText(lines.join('\n'))
      .then(() => showToast('📋 Đã copy nội dung gửi Zalo!'))
      .catch(() => showToast('Không thể copy, vui lòng thử lại!', 'error'));
  },
  copyExcelTable() {
    const bm = state.ctpBillModal;
    if (!bm) return;
    const header = ['STT', 'NGÀY', 'SHOW', 'NHIỆM VỤ', 'PHÁT SINH', 'TỔNG'].join('\t');
    const body = bm.rows.map(r => [
      r.stt,
      r.dateLabel,
      r.location,
      r.taskBulletsCompact.join('; '),
      r.extraBulletsCompact.join('; '),
      r.showSum
    ].join('\t'));
    const footer = ['', '', '', '', 'TỔNG CỘNG', bm.total].join('\t');
    navigator.clipboard?.writeText([header, ...body, footer].join('\n'))
      .then(() => showToast('📋 Đã copy bảng (dán thẳng vào Excel/Sheets)!'))
      .catch(() => showToast('Không thể copy bảng!', 'error'));
  },
  exportBillExcelFile() {
    const bm = state.ctpBillModal;
    if (!bm) return;
    const rowsHtml = bm.rows.map(r => `
      <tr>
        <td>${r.stt}</td>
        <td>${r.dateLabel}</td>
        <td>${r.location}</td>
        <td>${r.taskBulletsCompact.join('<br/>')}</td>
        <td>${r.extraBulletsCompact.join('<br/>')}</td>
        <td>${r.showSum}</td>
      </tr>
    `).join('');
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="utf-8" /></head>
      <body>
        <table border="1">
          <tr><th colspan="6">BẢNG CTP THÁNG ${bm.month}/${state.selectedYear} - ${bm.memberName}</th></tr>
          <tr><th>STT</th><th>NGÀY</th><th>SHOW</th><th>NHIỆM VỤ</th><th>PHÁT SINH</th><th>TỔNG</th></tr>
          ${rowsHtml}
          <tr><td colspan="5"><b>TỔNG CỘNG</b></td><td><b>${bm.total}</b></td></tr>
        </table>
      </body></html>
    `;
    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `CTP_T${bm.month}_${state.selectedYear}_${bm.memberName}.xls`;
    a.click();
    showToast('📊 Đã tải file Excel về máy!');
  }
};

window.ownerActions = {
  toggleCrewRowExpand(shId, mid) {
    if (!state.ownerExpandedCrewRows || typeof state.ownerExpandedCrewRows !== 'object') {
      state.ownerExpandedCrewRows = {};
    }
    const key = `${shId}_${mid}`;
    state.ownerExpandedCrewRows[key] = !state.ownerExpandedCrewRows[key];
    renderApp();
  },
  toggleAllCrewRowsForShow(shId, crewIdsCsv) {
    if (!state.ownerExpandedCrewRows || typeof state.ownerExpandedCrewRows !== 'object') {
      state.ownerExpandedCrewRows = {};
    }
    const ids = String(crewIdsCsv || '').split(',').filter(Boolean);
    const anyClosed = ids.some(mid => !state.ownerExpandedCrewRows[`${shId}_${mid}`]);
    ids.forEach(mid => {
      state.ownerExpandedCrewRows[`${shId}_${mid}`] = anyClosed;
    });
    renderApp();
  },
  setBossFilter(bossKey) {
    const nextKey = bossKey || 'all';
    state.ownerBossFilterKey = state.ownerBossFilterKey === nextKey ? 'all' : nextKey;
    renderApp();
  },
  setMonth(m) { state.ownerMonth = Number(m); state.ownerAllMonths = false; renderApp(); },
  toggleAllMonths() { state.ownerAllMonths = !state.ownerAllMonths; renderApp(); },
  setFilterStatus(s) { state.ownerFilterStatus = s; renderApp(); },
  toggleExpandShow(id) { state.ownerExpandedShowId = state.ownerExpandedShowId === id ? null : id; renderApp(); },
  focusShow(id) {
    state.ownerExpandedShowId = id;
    renderApp();
    requestAnimationFrame(() => {
      const container = document.getElementById('owner-debt-scroll-list');
      const target = document.getElementById(`debt-show-card-${id}`);
      if (container && target) {
        container.scrollTo({ top: Math.max(0, target.offsetTop - container.offsetTop - 92), behavior: 'smooth' });
      }
    });
  },
  setStatus(id, s) { ensureOwnerFinRecord(id).status = s; saveOwnerFinanceState(); renderApp(); },
  setCrewCtpStatus(id, s) {
    const r = ensureOwnerFinRecord(id);
    if (!r.crewMemberMeta[state.currentUserId]) r.crewMemberMeta[state.currentUserId] = { ctpStatus: 'unpaid', selfExpense: 0, selfExpenseNote: '' };
    r.crewMemberMeta[state.currentUserId].ctpStatus = s;
    saveOwnerFinanceState();
    renderApp();
  },
  handleMoneyInput(id, f, el) {
    const n = parseInt(String(el.value).replace(/\D/g, ''), 10) || 0;
    ensureOwnerFinRecord(id)[f] = n;
    el.value = n ? n.toLocaleString('vi-VN') : '';
    state.hasDirtyFinanceChanges = true;
    saveOwnerFinanceState();
  },
  handleCrewSelfExpenseInput(id, el) {
    const n = parseInt(String(el.value).replace(/\D/g, ''), 10) || 0;
    const r = ensureOwnerFinRecord(id);
    if (!r.crewMemberMeta[state.currentUserId]) r.crewMemberMeta[state.currentUserId] = { ctpStatus: 'unpaid', selfExpense: 0, selfExpenseNote: '' };
    r.crewMemberMeta[state.currentUserId].selfExpense = n;
    el.value = n ? n.toLocaleString('vi-VN') : '';
    state.hasDirtyFinanceChanges = true;
    saveOwnerFinanceState();
  },
  handleCrewNoteInput(id, val) {
    const r = ensureOwnerFinRecord(id);
    if (!r.crewMemberMeta[state.currentUserId]) r.crewMemberMeta[state.currentUserId] = { ctpStatus: 'unpaid', selfExpense: 0, selfExpenseNote: '' };
    r.crewMemberMeta[state.currentUserId].selfExpenseNote = val;
    state.hasDirtyFinanceChanges = true;
    saveOwnerFinanceState();
  },
  _recalcMemberCost(shId, mid) {
    const rec = ensureOwnerFinRecord(shId);
    const tMap = rec.crewTasks[mid] || {};
    const sum = Object.entries(tMap).reduce((s, [, v]) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
    rec.crewCosts[mid] = sum;
  },
  toggleOwnerCrewTask(shId, mid, taskKey) {
    const sh = state.shows.find(s => s.id === shId);
    const rec = ensureOwnerFinRecord(shId);
    if (!rec.crewTasks[mid]) rec.crewTasks[mid] = {};
    const cur = rec.crewTasks[mid][taskKey];
    if (cur !== undefined && cur !== null) {
      rec.crewTasks[mid][taskKey] = null;
    } else {
      rec.crewTasks[mid][taskKey] = getDefaultRateForTask(taskKey, sh);
    }
    this._recalcMemberCost(shId, mid);
    state.hasDirtyFinanceChanges = true;
    saveOwnerFinanceState();
    renderApp();
  },
  handleOwnerCrewTaskInput(shId, mid, taskKey, el) {
    const num = parseFlexibleMoneyInput(el.value);
    const rec = ensureOwnerFinRecord(shId);
    if (!rec.crewTasks[mid]) rec.crewTasks[mid] = {};
    rec.crewTasks[mid][taskKey] = num;
    this._recalcMemberCost(shId, mid);
    state.hasDirtyFinanceChanges = true;
    saveOwnerFinanceState();
  },
  toggleSyncedCtpTask(shId, taskKey) {
    const sh = findAnyCtpShow(shId);
    if (!state.ctpItems[shId]) state.ctpItems[shId] = { tasks: {}, extras: [] };
    if (!state.ctpItems[shId].tasks) state.ctpItems[shId].tasks = {};
    const cur = state.ctpItems[shId].tasks[taskKey];
    if (cur !== undefined && cur !== null) {
      state.ctpItems[shId].tasks[taskKey] = null;
    } else {
      state.ctpItems[shId].tasks[taskKey] = getDefaultRateForTask(taskKey, sh);
    }
    state.hasDirtyFinanceChanges = true;
    saveCtpState();
    renderApp();
  },
  handleSyncedCtpTaskInput(shId, taskKey, el) {
    const num = parseFlexibleMoneyInput(el.value);
    if (!state.ctpItems[shId]) state.ctpItems[shId] = { tasks: {}, extras: [] };
    if (!state.ctpItems[shId].tasks) state.ctpItems[shId].tasks = {};
    state.ctpItems[shId].tasks[taskKey] = num;
    state.hasDirtyFinanceChanges = true;
    saveCtpState();
  },
  startEditOwnerExpense(key, shId = '', expId = '') {
    state.ownerEditingExpenseKey = key;
    if (shId) state._ownerEditingExpenseMeta = { shId, expId };
    renderApp();
    requestAnimationFrame(() => {
      const inp = document.getElementById(`debt-exp-name-${key}`);
      if (inp) inp.focus();
    });
  },
  async finishEditOwnerExpense() {
    const activeKey = state.ownerEditingExpenseKey;
    const meta = state._ownerEditingExpenseMeta;

    if (activeKey) {
      const nameInp = document.getElementById(`debt-exp-name-${activeKey}`);
      const rowContainer = nameInp?.closest('li') || nameInp?.parentElement?.parentElement;
      const inputs = rowContainer ? Array.from(rowContainer.querySelectorAll('input')) : [];
      const amountInp = inputs.find(inp => inp !== nameInp) || null;

      let shId = meta?.shId || '';
      let expId = meta?.expId || '';
      if (!shId && activeKey.includes('_exp_')) {
        const splitAt = activeKey.indexOf('_exp_');
        shId = activeKey.slice(0, splitAt);
        expId = activeKey.slice(splitAt + 1);
      } else if (!shId) {
        const lastIdx = activeKey.lastIndexOf('_');
        if (lastIdx > 0) shId = activeKey.slice(0, lastIdx);
      }

      if (shId) {
        const rec = ensureOwnerFinRecord(shId);
        if (rec && Array.isArray(rec.otherExpenses)) {
          const target = expId
            ? rec.otherExpenses.find(x => x && x.id === expId)
            : rec.otherExpenses[rec.otherExpenses.length - 1];
          if (target) {
            if (nameInp) target.name = String(nameInp.value || '').trim();
            if (amountInp) target.amount = parseFlexibleMoneyInput(amountInp.value);
          }
        }
      }
    }

    state.ownerEditingExpenseKey = null;
    state._ownerEditingExpenseMeta = null;
    state.hasDirtyFinanceChanges = false;
    state.isTypingFinanceInput = false;
    renderApp();
    try {
      await saveOwnerFinanceState(true);
      showToast('✅ Đã lưu khoản chi!');
    } catch (err) {
      console.error('SAVE_OWNER_EXP_ERR:', err);
      state.hasDirtyFinanceChanges = true;
      showToast('❌ Lỗi lưu khoản chi: ' + (err?.message || err), 'error');
    }
  },
  addOwnerExpense(shId) {
    const rec = ensureOwnerFinRecord(shId);
    if (!rec) return;
    if (!Array.isArray(rec.otherExpenses)) rec.otherExpenses = [];
    const newId = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    rec.otherExpenses.push({ id: newId, name: '', amount: 0, payerId: state.currentUserId });
    state.ownerEditingExpenseKey = `${shId}_${newId}`;
    state._ownerEditingExpenseMeta = { shId, expId: newId };
    state.hasDirtyFinanceChanges = true;
    renderApp();
    requestAnimationFrame(() => {
      const inp = document.getElementById(`debt-exp-name-${shId}_${newId}`);
      if (inp) inp.focus();
    });
  },
  saveOwnerExpenseField(shId, idx, field, el, expId = '') {
    const rec = ensureOwnerFinRecord(shId);
    const target = expId ? rec.otherExpenses.find(x => x && x.id === expId) : rec.otherExpenses[idx];
    if (!target) return;
    state.hasDirtyFinanceChanges = true;

    if (field === 'amount') {
      const val = parseFlexibleMoneyInput(el.value);
      target.amount = val;
      const sh = state.shows.find(s => s.id === shId);
      if (sh) {
        const m = calculateOwnerShowMetrics(sh);
        const otherSum = (rec.otherExpenses || []).reduce((s, ex) => s + (Number(ex.amount) || 0), 0);
        const otherSumEl = document.getElementById(`debt-show-other-sum-${shId}`);
        if (otherSumEl) otherSumEl.textContent = otherSum.toLocaleString('vi-VN') + 'đ';
        const expEl = document.getElementById(`debt-show-total-exp-${shId}`);
        if (expEl) expEl.textContent = m.totalExpense.toLocaleString('vi-VN') + 'đ';
        const profEl = document.getElementById(`debt-show-net-profit-${shId}`);
        if (profEl) profEl.textContent = `${m.netProfit >= 0 ? '+' : ''}${m.netProfit.toLocaleString('vi-VN')}đ`;
      }
    } else {
      target.name = el.value;
    }
  },
  removeOwnerExpense(shId, idx, expId = '') {
    const rec = ensureOwnerFinRecord(shId);
    if (expId) {
      const realIdx = rec.otherExpenses.findIndex(x => x && x.id === expId);
      if (realIdx >= 0) rec.otherExpenses.splice(realIdx, 1);
    } else {
      rec.otherExpenses.splice(idx, 1);
    }
    state.ownerEditingExpenseKey = null;
    state.hasDirtyFinanceChanges = true;
    saveOwnerFinanceState(true);
    renderApp();
  },
  async saveShowFinanceNow() {
    if (state.ownerEditingExpenseKey) {
      await this.finishEditOwnerExpense();
    }
    if (state.ctpEditingExtraKey && window.ctpActions?.finishEditExtra) {
      await window.ctpActions.finishEditExtra();
    }
    state.ownerEditingExpenseKey = null;
    state._ownerEditingExpenseMeta = null;
    state.ctpEditingExtraKey = null;
    state._ctpEditingExtraMeta = null;
    state.hasDirtyFinanceChanges = false;
    state.isTypingFinanceInput = false;
    state.ownerExpandedShowId = null;
    renderApp();
    try {
      await Promise.all([saveCtpState(true), saveOwnerFinanceState(true)]);
      showToast('💾 Đã lưu & đồng bộ thông tin Công nợ + CTP!');
    } catch (err) {
      console.error('SAVE_SHOW_FIN_ERR:', err);
      state.hasDirtyFinanceChanges = true;
      showToast('❌ Lỗi đồng bộ Cloud: ' + (err?.message || err), 'error');
    }
  },
  openClientDebtBill() {
    const uid = state.currentUserId;
    const curMem = getMember(uid);
    const prof = state.memberProfiles?.[uid] || {};
    const ownerFullName = (state.officialLegalNames?.[uid] || prof.fullName || curMem.name || '').trim().toUpperCase();

    const ownedShows = (state.shows || []).filter(sh => {
      if (!sh || sh.isCancelled || sh.isHold || !sh.startDate) return false;
      if (sh.ownerId !== uid) return false;
      const [y, m] = sh.startDate.split('-').map(Number);
      if (y !== state.selectedYear) return false;
      if (!state.ownerAllMonths && m !== state.ownerMonth) return false;
      return true;
    }).sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

    const clientCounts = {};
    const rows = ownedShows.map((sh, i) => {
      const m = calculateOwnerShowMetrics(sh);
      const rawPartner = String(sh.partner || '').trim();
      const clientKey = rawPartner ? rawPartner.toLowerCase() : `_show_${sh.id}`;
      const clientLabel = rawPartner || sh.location || `Show #${i + 1}`;
      clientCounts[clientKey] = clientCounts[clientKey] || { key: clientKey, label: clientLabel, count: 0 };
      clientCounts[clientKey].count++;

      const defaultContent = m.rec.debtContent || m.rec.note || '';

      return {
        showId: sh.id,
        stt: i + 1,
        dateLabel: formatDayMonth(sh.startDate),
        title: `${sh.location}${rawPartner ? ` (${rawPartner})` : ''}`,
        content: defaultContent,
        clientKey,
        clientPrice: m.clientPrice,
        depositPaid: m.depositPaid,
        remaining: m.remainingClientDebt
      };
    });

    state.clientDebtBillModal = {
      periodLabel: state.ownerAllMonths ? `Cả năm ${state.selectedYear}` : `Tháng ${state.ownerMonth}/${state.selectedYear}`,
      ownerName: ownerFullName,
      clientFilter: 'all',
      clients: Object.values(clientCounts),
      rows
    };
    renderApp();
  },
  updateClientDebtRowContent(showId, val) {
    if (!state.clientDebtBillModal) return;
    const row = (state.clientDebtBillModal.rows || []).find(r => r.showId === showId);
    if (row) row.content = val;
    const rec = ensureOwnerFinRecord(showId);
    rec.debtContent = val;
    saveOwnerFinanceState();
  },
  setClientDebtFilter(clientKey) {
    if (!state.clientDebtBillModal) return;
    state.clientDebtBillModal.clientFilter = clientKey || 'all';
    renderApp();
  },
  closeClientDebtBill() {
    state.clientDebtBillModal = null;
    renderApp();
  },
  copyClientDebtText() {
    const dbm = state.clientDebtBillModal;
    if (!dbm) return;
    const clientFilter = dbm.clientFilter || 'all';
    const visibleRows = clientFilter === 'all' ? dbm.rows : dbm.rows.filter(r => r.clientKey === clientFilter);
    const chosenObj = (dbm.clients || []).find(c => c.key === clientFilter);
    const headerClient = clientFilter === 'all' ? 'Tất cả khách hàng' : (chosenObj?.label || clientFilter);

    const totalPrice = visibleRows.reduce((s, r) => s + (Number(r.clientPrice) || 0), 0);
    const totalPaid = visibleRows.reduce((s, r) => s + (Number(r.depositPaid) || 0), 0);
    const totalRemaining = visibleRows.reduce((s, r) => s + (Number(r.remaining) || 0), 0);

    const lines = [
      `BẢNG CÔNG NỢ KHÁCH HÀNG (${dbm.periodLabel}) - ${headerClient.toUpperCase()}`,
      `Người phụ trách: ${dbm.ownerName.toUpperCase()}`,
      '-----------------------'
    ];
    visibleRows.forEach((r, idx) => {
      const desc = r.content ? ` [${r.content}]` : '';
      lines.push(`${idx + 1}. [${r.dateLabel}] ${r.title}${desc}: Báo ${Number(r.clientPrice || 0).toLocaleString('vi-VN')}đ | Đã trả ${Number(r.depositPaid || 0).toLocaleString('vi-VN')}đ | Còn nợ ${Number(r.remaining || 0).toLocaleString('vi-VN')}đ`);
    });
    lines.push('-----------------------');
    lines.push(`TỔNG BÁO GIÁ: ${totalPrice.toLocaleString('vi-VN')}đ`);
    lines.push(`ĐÃ THU: ${totalPaid.toLocaleString('vi-VN')}đ`);
    lines.push(`CÒN NỢ: ${totalRemaining.toLocaleString('vi-VN')}đ`);
    navigator.clipboard?.writeText(lines.join('\n'))
      .then(() => showToast('📋 Đã copy bảng công nợ gửi khách hàng!'))
      .catch(() => showToast('Không thể copy, vui lòng thử lại!', 'error'));
  },
  async captureClientDebtBill() {
    const dbm = state.clientDebtBillModal;
    if (!dbm) return;
    const clientFilter = dbm.clientFilter || 'all';
    const visibleRows = clientFilter === 'all' ? dbm.rows : dbm.rows.filter(r => r.clientKey === clientFilter);
    const chosenObj = (dbm.clients || []).find(c => c.key === clientFilter);
    const headerClient = clientFilter === 'all' ? 'Tất cả khách hàng' : (chosenObj?.label || clientFilter);

    const totalPrice = visibleRows.reduce((s, r) => s + (Number(r.clientPrice) || 0), 0);
    const totalPaid = visibleRows.reduce((s, r) => s + (Number(r.depositPaid) || 0), 0);
    const totalRemaining = visibleRows.reduce((s, r) => s + (Number(r.remaining) || 0), 0);

    const prof = state.memberProfiles?.[state.currentUserId] || {};
    const ownerFullName = (state.officialLegalNames?.[state.currentUserId] || prof.fullName || dbm.ownerName || '').trim().toUpperCase();
    const qrData = await loadQrBitmapIfAvailable(prof, ownerFullName);
    const { ui, mono } = await getPreviewFonts();

    const canvas = document.createElement('canvas');
    const W = 1080;
    const rowH = 44;
    const tableTotalH = 34 + Math.max(1, visibleRows.length) * rowH + 38;
    const H = 86 + tableTotalH + (qrData ? 148 : 28);
    canvas.width = W * 2;
    canvas.height = H * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#0f172a';
    ctx.font = `800 20px ${ui}`;
    ctx.fillText(`BẢNG CÔNG NỢ KHÁCH HÀNG — ${dbm.periodLabel}`, 28, 42);
    ctx.fillStyle = '#475569';
    ctx.font = `500 12.5px ${ui}`;
    ctx.fillText(`Khách hàng: ${headerClient}   •   Người phụ trách: ${ownerFullName}   •   Còn thiếu: ${totalRemaining.toLocaleString('vi-VN')}đ`, 28, 66);

    const tableX = 28, tableY = 86, tableW = W - 56;
    const cols = [48, 72, 210, 250, 148, 128, tableW - 48 - 72 - 210 - 250 - 148 - 128];
    const headers = ['STT', 'NGÀY', 'SHOW / KHÁCH HÀNG', 'NỘI DUNG', 'BÁO GIÁ', 'ĐÃ TRẢ', 'CÒN NỢ'];

    ctx.save();
    drawRoundedRect(ctx, tableX, tableY, tableW, tableTotalH, 16);
    ctx.clip();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(tableX, tableY, tableW, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 10.5px ${ui}`;
    let cx = tableX;
    headers.forEach((h, idx) => {
      if (idx >= 4) {
        ctx.textAlign = 'right';
        ctx.fillText(h, cx + cols[idx] - 10, tableY + 21);
        ctx.textAlign = 'left';
      } else {
        ctx.fillText(h, cx + 8, tableY + 21);
      }
      cx += cols[idx];
    });

    let ry = tableY + 34;
    visibleRows.forEach((r, i) => {
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#f8fafc';
      ctx.fillRect(tableX, ry, tableW, rowH);
      ctx.strokeStyle = '#e2e8f0';
      ctx.strokeRect(tableX, ry, tableW, rowH);

      const vals = [
        String(i + 1),
        String(r.dateLabel || ''),
        String(r.title || ''),
        String(r.content || '-'),
        Number(r.clientPrice || 0).toLocaleString('vi-VN') + 'đ',
        Number(r.depositPaid || 0).toLocaleString('vi-VN') + 'đ',
        Number(r.remaining || 0).toLocaleString('vi-VN') + 'đ'
      ];

      let xPos = tableX;
      vals.forEach((txt, cIdx) => {
        if (cIdx === 6) {
          ctx.fillStyle = '#dc2626';
          ctx.font = `700 11.5px ${mono}`;
          ctx.textAlign = 'right';
          ctx.fillText(txt, xPos + cols[cIdx] - 10, ry + 27);
          ctx.textAlign = 'left';
        } else if (cIdx === 5) {
          ctx.fillStyle = '#047857';
          ctx.font = `700 11.5px ${mono}`;
          ctx.textAlign = 'right';
          ctx.fillText(txt, xPos + cols[cIdx] - 10, ry + 27);
          ctx.textAlign = 'left';
        } else if (cIdx === 4) {
          ctx.fillStyle = '#0f172a';
          ctx.font = `700 11.5px ${mono}`;
          ctx.textAlign = 'right';
          ctx.fillText(txt, xPos + cols[cIdx] - 10, ry + 27);
          ctx.textAlign = 'left';
        } else {
          ctx.fillStyle = cIdx === 2 ? '#0f172a' : '#334155';
          ctx.font = cIdx === 2 ? `700 11.5px ${ui}` : `500 11.5px ${ui}`;
          const maxLen = cIdx === 3 ? 38 : cIdx === 2 ? 32 : 16;
          const clipped = txt.length > maxLen ? txt.slice(0, maxLen - 1) + '…' : txt;
          ctx.fillText(clipped, xPos + 8, ry + 27);
        }
        xPos += cols[cIdx];
      });
      ry += rowH;
    });

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(tableX, ry, tableW, 38);
    ctx.fillStyle = '#fbbf24';
    ctx.font = `700 12px ${mono}`;
    ctx.textAlign = 'right';
    ctx.fillText('TỔNG CỘNG:', tableX + cols[0] + cols[1] + cols[2] + cols[3] - 12, ry + 24);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(totalPrice.toLocaleString('vi-VN') + 'đ', tableX + cols[0] + cols[1] + cols[2] + cols[3] + cols[4] - 10, ry + 24);
    ctx.fillStyle = '#34d399';
    ctx.fillText(totalPaid.toLocaleString('vi-VN') + 'đ', tableX + cols[0] + cols[1] + cols[2] + cols[3] + cols[4] + cols[5] - 10, ry + 24);
    ctx.fillStyle = '#fb7185';
    ctx.fillText(totalRemaining.toLocaleString('vi-VN') + 'đ', tableX + tableW - 10, ry + 24);
    ctx.textAlign = 'left';
    ctx.restore();

    drawRoundedRect(ctx, tableX, tableY, tableW, tableTotalH, 16);
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();

    if (qrData) {
      const qrBoxY = tableY + tableTotalH + 14;
      const qrBoxH = 116;

      ctx.save();
      drawRoundedRect(ctx, tableX, qrBoxY, tableW, qrBoxH, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#0f172a';
      ctx.font = `800 12.5px ${ui}`;
      ctx.fillText('QUÉT MÃ VIETQR THANH TOÁN', tableX + 18, qrBoxY + 25);

      ctx.fillStyle = '#334155';
      ctx.font = `500 12px ${ui}`;
      ctx.fillText('Ngân hàng: ', tableX + 18, qrBoxY + 50);
      ctx.font = `700 12px ${ui}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(qrData.bankLabel, tableX + 86, qrBoxY + 50);

      ctx.fillStyle = '#334155';
      ctx.font = `500 12px ${ui}`;
      ctx.fillText('Chủ TK: ', tableX + 18, qrBoxY + 73);
      ctx.font = `700 12px ${ui}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(qrData.holder, tableX + 68, qrBoxY + 73);

      ctx.fillStyle = '#334155';
      ctx.font = `500 12px ${ui}`;
      ctx.fillText('Số TK: ', tableX + 18, qrBoxY + 96);
      ctx.font = `700 12.5px ${mono}`;
      ctx.fillStyle = '#4338ca';
      ctx.fillText(qrData.acc, tableX + 60, qrBoxY + 96);

      const qrCardSize = 96;
      const qrCardX = tableX + tableW - qrCardSize - 14;
      const qrCardY = qrBoxY + 10;

      ctx.save();
      drawRoundedRect(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();
      ctx.clip();
      if (qrData.img) {
        ctx.drawImage(qrData.img, qrCardX + 4, qrCardY + 4, qrCardSize - 8, qrCardSize - 8);
      }
      ctx.restore();
    }

    const ok = downloadCanvasWithVietQrFallback(canvas, `CongNo_KhachHang_${state.selectedYear}.png`);
    showToast(ok ? '✅ Đã xuất ảnh bảng công nợ khách hàng!' : 'Lỗi xuất ảnh bảng công nợ!', ok ? 'info' : 'error');
  },
  exportOwnerExcel() {
    const uid = state.currentUserId;
    const curMem = getMember(uid);
    const list = (state.shows || []).filter(sh => {
      if (!sh || sh.isCancelled || sh.isHold || !sh.startDate) return false;
      if (sh.ownerId !== uid && !(sh.memberIds || []).includes(uid)) return false;
      const [y, m] = sh.startDate.split('-').map(Number);
      if (y !== state.selectedYear) return false;
      if (!state.ownerAllMonths && m !== state.ownerMonth) return false;
      return true;
    });
    const rowsHtml = list.map((sh, i) => {
      const isOwner = sh.ownerId === uid;
      if (isOwner) {
        const m = calculateOwnerShowMetrics(sh);
        return `<tr><td>${i + 1}</td><td>${sh.startDate}</td><td>${sh.location}</td><td>Người phụ trách</td><td>${m.clientPrice}</td><td>${m.totalExpense}</td><td>${m.netProfit}</td></tr>`;
      }
      const cm = calculateCrewShowMetrics(sh);
      return `<tr><td>${i + 1}</td><td>${sh.startDate}</td><td>${sh.location}</td><td>CTP</td><td>${cm.grossCtp}</td><td>${cm.selfExpense}</td><td>${cm.netPocket}</td></tr>`;
    }).join('');
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="utf-8" /></head>
      <body>
        <table border="1">
          <tr><th colspan="7">CÔNG NỢ ${curMem.name} - NĂM ${state.selectedYear}</th></tr>
          <tr><th>STT</th><th>NGÀY</th><th>SHOW</th><th>VAI TRÒ</th><th>THU / CTP</th><th>CHI / TỰ TÚC</th><th>RÒNG</th></tr>
          ${rowsHtml}
        </table>
      </body></html>
    `;
    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `CongNo_${curMem.name}_${state.selectedYear}.xls`;
    a.click();
    showToast('📊 Đã xuất file Excel Công nợ!');
  }
};

window.adminProActions = {
  updateDefaultColorGroup(defId, field, val, fallbackKw, fallbackColor) {
    if (!Array.isArray(state.customColorRules)) state.customColorRules = [];
    let item = state.customColorRules.find(r => r?.id === defId);
    if (!item) {
      item = { id: defId, keyword: fallbackKw, color: fallbackColor };
      state.customColorRules.push(item);
    }
    item[field] = val;
    if (field === 'color') renderApp();
  },
  async resetDefaultColorGroup(defId) {
    if (!Array.isArray(state.customColorRules)) return;
    state.customColorRules = state.customColorRules.filter(r => r?.id !== defId);
    await pushAdminConfigToCloud();
    renderApp();
    showToast('↩ Đã khôi phục màu mặc định!');
  },
  toggleAddMemberForm() {
    state.adminAddMemberOpen = !state.adminAddMemberOpen;
    renderApp();
  },
  async addNewMember() {
    const name = (document.getElementById('adm-add-name')?.value || '').trim();
    const legal = (document.getElementById('adm-add-legal')?.value || '').trim().toUpperCase();
    const bg = document.getElementById('adm-add-color')?.value || '#334155';
    const order = Number(document.getElementById('adm-add-order')?.value) || (state.members.length + 1);
    if (!name) return showToast('Vui lòng nhập tên nhân sự!', 'error');

    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = state.members.some(m => m.id === slug) ? `${slug}_${Date.now().toString().slice(-3)}` : (slug || `mem_${Date.now()}`);

    state.members.push({ id, name, shortLabel: name, bg, text: '#ffffff', order });
    if (legal) await saveOfficialLegalName(id, legal);
    state.adminAddMemberOpen = false;
    await pushAdminConfigToCloud();
    await logStudioActivity(`Thêm nhân sự mới: ${name}`);
    renderApp();
    showToast(`✅ Đã thêm nhân sự ${name}!`);
  },
  toggleEditMember(mid) {
    state.adminEditMemberId = state.adminEditMemberId === mid ? null : mid;
    renderApp();
  },
  async saveMemberAllInOne(mid) {
    const m = state.members.find(x => x.id === mid);
    if (!m) return;
    const name = (document.getElementById(`adm-ed-name-${mid}`)?.value || '').trim();
    const legal = (document.getElementById(`adm-ed-legal-${mid}`)?.value || '').trim().toUpperCase();
    const order = Number(document.getElementById(`adm-ed-ord-${mid}`)?.value) || m.order || 99;
    const bg = document.getElementById(`adm-ed-col-${mid}`)?.value || m.bg;
    const pin = (document.getElementById(`adm-ed-pin-${mid}`)?.value || '').replace(/\D/g, '').slice(0, 4);

    if (name) { m.name = name; m.shortLabel = name; }
    m.order = order;
    m.bg = bg;
    if (pin.length === 4) {
      state.memberPinHints = { ...(state.memberPinHints || {}), [mid]: pin };
      localStorage.setItem('as_member_pin_hints_2026', JSON.stringify(state.memberPinHints));
    }
    await saveOfficialLegalName(mid, legal);
    await pushAdminConfigToCloud();
    await logStudioActivity(`Cập nhật nhân sự: ${m.name}`);
    state.adminEditMemberId = null;
    renderApp();
    showToast(`💾 Đã lưu thông tin ${m.name}!`);
  },
  async deleteMemberFromAdmin(mid) {
    const m = state.members.find(x => x.id === mid);
    if (!m || !confirm(`Xóa nhân sự "${m.name}" khỏi danh sách ekip?`)) return;
    state.members = state.members.filter(x => x.id !== mid);
    if (state.adminEditMemberId === mid) state.adminEditMemberId = null;
    await pushAdminConfigToCloud();
    await logStudioActivity(`Xóa nhân sự: ${m.name}`);
    renderApp();
    showToast(`🗑️ Đã xóa ${m.name}!`);
  },
  setAdminTab(tab) { state.adminTab = tab; renderApp(); },
  setPerfPeriodMode(mode) {
    state.adminPerfMode = mode === 'year' ? 'year' : 'month';
    renderApp();
  },
  setPerfPeriodValue(val) {
    if ((state.adminPerfMode || 'month') === 'year') {
      state.adminPerfYear = Number(val) || 2026;
    } else {
      state.adminPerfMonth = Number(val) || (new Date().getMonth() + 1);
    }
    renderApp();
  },
  pickNewColorSwatch(hex) {
    state.adminNewColorHex = hex;
    const inp = document.getElementById('adm-new-col-hex');
    if (inp) inp.value = hex;
    renderApp();
  },
  triggerLogoUpload() {
    document.getElementById('adm-logo-file-input')?.click();
  },
  async handleLogoUpload(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    try {
      const cleanLogo = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = () => {
          const img = new Image();
          img.onerror = reject;
          img.onload = () => {
            const maxSide = 256;
            const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
            const w = Math.max(1, Math.round((img.width || 256) * scale));
            const h = Math.max(1, Math.round((img.height || 256) * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/png'));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });

      state.customLogoDataUrl = cleanLogo;
      state.customLogoUrl = cleanLogo;
      try {
        localStorage.setItem('as_custom_logo_2026', cleanLogo);
      } catch {}
      applyCustomLogoToDom();
      await pushAdminConfigToCloud?.();
      await logStudioActivity('Cập nhật Logo Studio mới');
      renderApp();
      showToast('🖼️ Đã đổi & đồng bộ Logo thành công!');
    } catch (err) {
      showToast('Lỗi tải ảnh logo: ' + err.message, 'error');
    } finally {
      inputEl.value = '';
    }
  },
  async resetLogoDefault() {
    state.customLogoDataUrl = '';
    state.customLogoUrl = '';
    try {
      localStorage.removeItem('as_custom_logo_2026');
    } catch {}
    applyCustomLogoToDom();
    await pushAdminConfigToCloud?.();
    await logStudioActivity('Khôi phục Logo mặc định');
    renderApp();
    showToast('↩ Đã khôi phục Logo mặc định!');
  },
  async setMemberPin(mid) {
    const raw = (document.getElementById(`adm-ed-pin-${mid}`)?.value || '').replace(/\D/g, '').slice(0, 4);
    if (raw.length !== 4) return showToast('Mã PIN phải đủ 4 chữ số!', 'error');
    state.memberPinHints = { ...(state.memberPinHints || {}), [mid]: raw };
    localStorage.setItem('as_member_pin_hints_2026', JSON.stringify(state.memberPinHints));
    await logStudioActivity(`Cập nhật mã PIN cho ${getMember(mid).name} -> ${raw} (Pass Auth: AS2026#${raw})`);
    renderApp();
    showToast(`🔐 Đã lưu PIN ${raw} cho ${getMember(mid).name}! Nhớ đổi pass AS2026#${raw} trên Firebase Auth.`);
  },
  async resetMemberPinDefault(mid) {
    const inp = document.getElementById(`adm-ed-pin-${mid}`);
    if (inp) inp.value = '1234';
    state.memberPinHints = { ...(state.memberPinHints || {}), [mid]: '1234' };
    localStorage.setItem('as_member_pin_hints_2026', JSON.stringify(state.memberPinHints));
    await logStudioActivity(`Reset PIN mặc định 1234 cho ${getMember(mid).name}`);
    renderApp();
    showToast(`🔄 Đã đặt lại PIN 1234 cho ${getMember(mid).name}`);
  },
  copyAuthPassForMember(mid) {
    const pin = (document.getElementById(`adm-ed-pin-${mid}`)?.value || state.memberPinHints?.[mid] || '1234').replace(/\D/g, '').slice(0, 4) || '1234';
    const passStr = `AS2026#${pin}`;
    navigator.clipboard?.writeText(passStr);
    showToast(`📋 Đã copy mật khẩu Auth: ${passStr}`);
  },
  triggerRestoreJsonFile() {
    document.getElementById('adm-restore-json-input')?.click();
  },
  async handleRestoreJsonFile(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data.shows)) return showToast('File JSON thiếu mảng shows!', 'error');
      if (!confirm(`Khôi phục ${data.shows.length} shows và cấu hình từ file "${file.name}"?`)) return;
      state.shows = data.shows;
      if (Array.isArray(data.visibleYears) && data.visibleYears.length) state.visibleYears = data.visibleYears;
      if (data.lockedMonths && typeof data.lockedMonths === 'object') state.lockedMonths = data.lockedMonths;
      if (data.ctpRatesConfig && typeof data.ctpRatesConfig === 'object') state.ctpRatesConfig = { ...state.ctpRatesConfig, ...data.ctpRatesConfig };
      if (Array.isArray(data.customColorRules)) state.customColorRules = data.customColorRules;
      if (data.memberProfiles && typeof data.memberProfiles === 'object') state.memberProfiles = { ...state.memberProfiles, ...data.memberProfiles };
      if (data.officialLegalNames && typeof data.officialLegalNames === 'object') state.officialLegalNames = { ...state.officialLegalNames, ...data.officialLegalNames };
      await syncShowsToCloud();
      await pushAdminConfigToCloud();
      await logStudioActivity(`Khôi phục dữ liệu từ file JSON (${data.shows.length} shows)`);
      renderApp();
      showToast('✅ Đã khôi phục dữ liệu từ file .JSON!');
    } catch (err) {
      showToast('Lỗi đọc file JSON: ' + err.message, 'error');
    } finally {
      inputEl.value = '';
    }
  },
  copyFullJsonToClipboard() {
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      shows: state.shows,
      visibleYears: state.visibleYears,
      lockedMonths: state.lockedMonths,
      ctpRatesConfig: state.ctpRatesConfig,
      customColorRules: state.customColorRules,
      officialLegalNames: state.officialLegalNames
    }, null, 2);
    navigator.clipboard?.writeText(payload);
    showToast('📋 Đã copy toàn bộ JSON ra clipboard!');
  },
  async toggleMaintenanceMode() {
    state.readonlyMaintenanceMode = !state.readonlyMaintenanceMode;
    await pushAdminConfigToCloud();
    await logStudioActivity(state.readonlyMaintenanceMode ? 'Bật Khóa bảo trì' : 'Tắt Khóa bảo trì');
    renderApp();
  },
  async toggleYear(y) {
    const i = state.visibleYears.indexOf(y);
    if (i >= 0 && state.visibleYears.length > 1) state.visibleYears.splice(i, 1);
    else if (i < 0) state.visibleYears.push(y);
    state.visibleYears.sort((a, b) => a - b);
    await pushAdminConfigToCloud();
    renderApp();
  },
  setLockViewYear(y) {
    state.adminLockViewYear = Number(y);
    renderApp();
  },
  async toggleLockMonthAdmin(m) {
    const y = Number(state.adminLockViewYear) || Number(state.selectedYear) || 2026;
    const monthNum = Number(m);
    const key = `${y}-${monthNum}`;
    if (!state.lockedMonths || typeof state.lockedMonths !== 'object') {
      state.lockedMonths = {};
    }
    const nextLocked = !Boolean(state.lockedMonths[key]);
    state.lockedMonths[key] = nextLocked;
    try {
      localStorage.setItem('as_locked_months_2026', JSON.stringify(state.lockedMonths));
    } catch {}
    renderApp();
    showToast(nextLocked ? `🔒 Đã khóa sổ Tháng ${monthNum}/${y}` : `🔓 Đã mở khóa Tháng ${monthNum}/${y}`);
    try {
      await pushAdminConfigToCloud();
      await logStudioActivity(`${nextLocked ? 'Khóa sổ' : 'Mở khóa'} Tháng ${monthNum}/${y}`);
    } catch (err) {
      showToast(`⚠️ Đã đổi cục bộ, lỗi Cloud: ${err?.message || err}`, 'error');
    }
  },
  async publishBroadcast() {
    const txt = (document.getElementById('adm-broadcast-inp')?.value || '').trim();
    if (!txt) return showToast('Vui lòng nhập nội dung thông báo!', 'error');
    state.studioBroadcast = { enabled: true, text: txt, updatedAt: Date.now() };
    localStorage.setItem('as_studio_broadcast_2026', JSON.stringify(state.studioBroadcast));
    await pushAdminConfigToCloud();
    await logStudioActivity(`Phát thông báo đầu app: "${txt}"`);
    renderApp();
    showToast('📢 Đã phát thông báo!');
  },
  async disableBroadcast() {
    state.studioBroadcast = { enabled: false, text: state.studioBroadcast?.text || '', updatedAt: Date.now() };
    localStorage.setItem('as_studio_broadcast_2026', JSON.stringify(state.studioBroadcast));
    await pushAdminConfigToCloud();
    renderApp();
  },
  async saveCtpRates() {
    const num = (id, def) => parseInt(String(document.getElementById(id)?.value || '').replace(/\D/g, ''), 10) || def;
    state.ctpRatesConfig = {
      quay1Day: num('adm-r-quay1', 1500000),
      quayMultiDay: num('adm-r-quayN', 1200000),
      chup1Day: num('adm-r-chup1', 1500000),
      chupMultiDay: num('adm-r-chupN', 1200000),
      dung: num('adm-r-dung', 1000000),
      flycam: num('adm-r-flycam', 1000000),
      lamhinh: num('adm-r-lamhinh', 300000),
      gimbal: num('adm-r-gimbal', 200000)
    };
    localStorage.setItem('as_ctp_rates_config_2026', JSON.stringify(state.ctpRatesConfig));
    await pushAdminConfigToCloud();
    await logStudioActivity('Cập nhật Đơn giá CTP mặc định');
    showToast('💰 Đã lưu Đơn giá CTP!');
  },
  async updateMemberColor(mid, hex) {
    const m = state.members.find(x => x.id === mid);
    if (!m) return;
    m.bg = hex;
    await pushAdminConfigToCloud();
    renderApp();
  },
  async updateMemberOrder(mid, ord) {
    const m = state.members.find(x => x.id === mid);
    if (!m) return;
    m.order = Number(ord) || 99;
    await pushAdminConfigToCloud();
    renderApp();
  },
  async addColorRule() {
    const kwEl = document.getElementById('adm-new-col-kw');
    const hexEl = document.getElementById('adm-new-col-hex');
    const keyword = (kwEl?.value || '').trim();
    const color = hexEl?.value || state.adminNewColorHex || '#f2d0c9';
    if (!keyword) return showToast('Vui lòng nhập tên địa điểm!', 'error');

    if (!Array.isArray(state.customColorRules)) state.customColorRules = [];
    state.customColorRules.push({
      id: 'col_' + Date.now(),
      keyword,
      color
    });
    if (kwEl) kwEl.value = '';
    await pushAdminConfigToCloud();
    renderApp();
    showToast(`🎨 Đã thêm màu cho "${keyword}"!`);
  },
  updateColorRule(idx, field, val) {
    if (!state.customColorRules?.[idx]) return;
    state.customColorRules[idx][field] = val;
    if (field === 'color') renderApp();
  },
  async removeColorRule(idx) {
    if (!state.customColorRules?.[idx]) return;
    const removed = state.customColorRules[idx].keyword || 'màu';
    state.customColorRules.splice(idx, 1);
    await pushAdminConfigToCloud();
    renderApp();
    showToast(`🗑️ Đã xóa "${removed}"!`);
  },
  async saveAndApplyColors() {
    try {
      localStorage.setItem('as_custom_color_rules_2026', JSON.stringify(state.customColorRules || []));
      await pushAdminConfigToCloud();
      const updated = await applyColorsToAllShows();
      renderApp();
      showToast(`🎨 Đã lưu màu & cập nhật ${updated} show!`);
    } catch (err) {
      showToast('Lỗi lưu màu: ' + err.message, 'error');
    }
  },
  setAdminSearch(v) { state.adminSearch = v; renderApp(); },
  openInspectShow(id) { state.adminInspectShowId = id; renderApp(); },
  closeInspectShow() { state.adminInspectShowId = null; renderApp(); },
  async deleteShowFromAdmin(id) {
    const sh = state.shows.find(s => s && s.id === id);
    if (!sh || !confirm(`Xóa show "${sh.location}"?`)) return;
    state.deletedShowsTrash.unshift({ ...sh, deletedAt: Date.now() });
    state.shows = state.shows.filter(s => s && s.id !== id);
    state.adminInspectShowId = null;
    await syncShowsToCloud();
    await pushAdminConfigToCloud();
    await logStudioActivity(`Admin xóa show: ${sh.location}`);
    renderApp();
    showToast('🗑️ Đã xóa show!');
  },
  async restoreDeletedShow(id) {
    const idx = state.deletedShowsTrash.findIndex(s => s && s.id === id);
    if (idx < 0) return;
    const [restored] = state.deletedShowsTrash.splice(idx, 1);
    delete restored.deletedAt;
    state.shows.push(restored);
    await syncShowsToCloud();
    await pushAdminConfigToCloud();
    await logStudioActivity(`Khôi phục show: ${restored.location}`);
    renderApp();
    showToast('♻️ Đã khôi phục show!');
  },
  async saveLegalNameFromInput(mid) {
    const val = document.getElementById(`adm-legal-${mid}`)?.value || '';
    await saveOfficialLegalName(mid, val);
  },
  exportFullJsonBackup
};

window.holdBellActions = {
  openBellDrawer() {
    state.holdBellModalOpen = true;
    renderApp();
  },
  closeBellDrawer() {
    state.holdBellModalOpen = false;
    renderApp();
  },
  createQuickHold() {
    const today = getTodayISO();
    state.holdBellModalOpen = false;
    state.holdComposerModal = {
      startDate: today,
      endDate: today,
      ownerId: state.currentUserId,
      memberIds: [state.currentUserId],
      note: ''
    };
    renderApp();
  },
  closeHoldComposer() {
    state.holdComposerModal = null;
    renderApp();
  },
  toggleHoldMember(mid) {
    if (!state.holdComposerModal) return;
    if (!Array.isArray(state.holdComposerModal.memberIds)) state.holdComposerModal.memberIds = [];
    const idx = state.holdComposerModal.memberIds.indexOf(mid);
    if (idx >= 0) state.holdComposerModal.memberIds.splice(idx, 1);
    else state.holdComposerModal.memberIds.push(mid);
    renderApp();
  },
  async submitQuickHold() {
    const hm = state.holdComposerModal;
    if (!hm) return;
    const startDate = document.getElementById('hold-start-date')?.value || getTodayISO();
    const endDate = document.getElementById('hold-end-date')?.value || startDate;
    const ownerId = document.getElementById('hold-owner-id')?.value || state.currentUserId;
    const note = (document.getElementById('hold-note-inp')?.value || '').trim();
    const memberIds = Array.isArray(hm.memberIds) && hm.memberIds.length ? hm.memberIds : [state.currentUserId];
    const location = note || `Giữ lịch (${startDate})`;

    const newHold = {
      id: 'hold_' + Date.now(),
      stt: Math.max(300, ...state.shows.map(s => Number(s.stt) || 0)) + 1,
      location,
      note,
      startDate,
      endDate,
      memberIds,
      ownerId,
      creatorId: state.currentUserId,
      isHold: true,
      color: resolveDynamicLocationColor(location, ''),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    state.shows.push(newHold);
    state.holdComposerModal = null;
    await syncShowsToCloud();
    await logStudioActivity(`Giữ lịch: ${location}`);
    renderApp();
    showToast('⏳ Đã lưu giữ lịch & gửi thông báo!');
  },
  async releaseHold(id) {
    const idx = state.shows.findIndex(s => s && s.id === id);
    if (idx < 0) return;
    if (!confirm('Gỡ lịch giữ chỗ này?')) return;
    state.shows.splice(idx, 1);
    await syncShowsToCloud();
    renderApp();
    showToast('🗑️ Đã gỡ lịch giữ chỗ!');
  },
  openQuickHoldSheet(dateStr) {
    const d = dateStr || getTodayISO();
    state.holdBellModalOpen = false;
    state.holdComposerModal = {
      startDate: d,
      endDate: d,
      ownerId: state.currentUserId,
      memberIds: [state.currentUserId],
      note: ''
    };
    renderApp();
  }
};

initPullToRefresh();
initAuthListener(
  () => {
    attachShowListeners();
    attachFinanceListeners(state.currentUserId);
  },
  () => {
    detachShowListeners();
    detachFinanceListeners();
  }
);

if (window.appActions && typeof dismissLiveMarqueeNow === 'function') {
  window.appActions.dismissLiveMarquee = dismissLiveMarqueeNow;
}

(() => {
  let lastY = window.scrollY || 0;
  let ticking = false;

  function setNavHidden(hidden) {
    const nav = document.querySelector('nav.fixed.bottom-0');
    if (!nav) return;
    nav.classList.toggle('as-nav-hidden-landscape', Boolean(hidden));
  }

  function onScrollOrTouch() {
    const isLandscapeLow = window.innerWidth > window.innerHeight && window.innerHeight <= 520;
    if (!isLandscapeLow) {
      setNavHidden(false);
      lastY = window.scrollY || 0;
      return;
    }

    const currentY = window.scrollY || document.documentElement.scrollTop || 0;
    const delta = currentY - lastY;

    if (currentY <= 8) {
      setNavHidden(false);
    } else if (delta > 6) {
      setNavHidden(true);
    } else if (delta < -6) {
      setNavHidden(false);
    }
    lastY = currentY;
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(() => {
        onScrollOrTouch();
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });

  window.addEventListener('resize', () => setNavHidden(false), { passive: true });
})();
