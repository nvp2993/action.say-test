import { state, registerRenderer } from './state/store.js';
import { OWNER_STATUS_OPTIONS } from './config/constants.js';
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
import { getTodayISO, getMember, getShowDays, resolveDynamicLocationColor, playStudioSound, showToast, formatDayMonth, formatCompactMoneyPlain, buildVietQrUrl, escapeHtml, expandContiguousDates, isContiguousIsoList, getShowActiveDates } from './utils/helpers.js';
import { exportShowToAppleCalendar } from './utils/export.js';
import { initPullToRefresh } from './utils/pullToRefresh.js';
import { getMatrixData } from './ui/matrix.ui.js';
import { renderHeaderHtml, renderBottomNavHtml } from './ui/header.ui.js?v=2026m3';
import { renderHomeTabHtml } from './ui/home.ui.js?v=2026m3';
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
  renderDayShowsPickerModalHtml,
  renderMaintenanceScreenHtml
} from './ui/modals.ui.js?v=2026m2';
import { renderAdminPortalHtml } from './ui/admin.ui.js?v=2026m2';

const DEFAULT_STUDIO_LOGO = './assets/logo.png';
const FALLBACK_LOGO_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f172a'/%3E%3Ctext x='32' y='40' text-anchor='middle' font-family='Arial,sans-serif' font-weight='900' font-size='22' fill='%23fbbf24'%3EA%C3%97S%3C/text%3E%3C/svg%3E";

/**
 * Định dạng chuỗi ISO YYYY-MM-DD sang DD/MM/YYYY (1 dòng gọn cho ô chọn ngày)
 */
function formatIsoToDmyStr(isoStr) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '--/--/----';
  return `${String(m[3]).padStart(2, '0')}/${String(m[2]).padStart(2, '0')}/${m[1]}`;
}

/**
 * Cộng thêm số ngày vào chuỗi ISO YYYY-MM-DD
 */
function addDaysToIso(isoStr, daysToAdd = 1) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return String(isoStr || '');
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(daysToAdd || 0));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * Định dạng khoảng ngày chạy show (VD: 2/12, 3-5/12, 30/11-2/12) cho Bảng CTP & Công nợ
 */
function formatBillShowDateRange(sh) {
  const parseIso = (raw) => {
    const m = String(raw || '').trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  };
  const start = parseIso(sh?.startDate);
  if (!start) return formatDayMonth(sh?.startDate);
  const days = Math.max(1, Number(getShowDays(sh) || 1));
  let end = parseIso(sh?.endDate);
  if (!end) {
    const dt = new Date(start.y, start.m - 1, start.d + days - 1);
    end = { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
  }
  if (days <= 1 || (start.d === end.d && start.m === end.m && start.y === end.y)) {
    return `${start.d}/${start.m}`;
  }
  if (start.m === end.m && start.y === end.y) {
    return `${start.d}-${end.d}/${start.m}`;
  }
  return `${start.d}/${start.m}-${end.d}/${end.m}`;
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
    s && !s.isCancelled && !s.isHold && getShowActiveDates(s).includes(tomorrowIso)
  );
}

// Bảng tọa độ địa danh phổ biến của ekip (fallback TP.HCM nếu không khớp)
const STUDIO_GEO_COORDS = [
  { keys: ['ho tram', 'hồ tràm', 'xuyen moc', 'xuyên mộc'], name: 'Hồ Tràm', lat: 10.528, lon: 107.486 },
  { keys: ['da lat', 'đà lạt', 'lien khuong', 'liên khương', 'dalat'], name: 'Đà Lạt', lat: 11.940, lon: 108.458 },
  { keys: ['mui ne', 'mũi né', 'phan thiet', 'phan thiết'], name: 'Mũi Né', lat: 10.933, lon: 108.287 },
  { keys: ['nha trang', 'cam ranh'], name: 'Nha Trang', lat: 12.238, lon: 109.196 },
  { keys: ['da nang', 'đà nẵng'], name: 'Đà Nẵng', lat: 16.054, lon: 108.202 },
  { keys: ['phu quoc', 'phú quốc'], name: 'Phú Quốc', lat: 10.227, lon: 103.963 },
  { keys: ['dong thap', 'đồng tháp', 'cao lanh', 'sa dec', 'sa đéc'], name: 'Đồng Tháp', lat: 10.493, lon: 105.633 },
  { keys: ['long khanh', 'long khánh'], name: 'Long Khánh', lat: 10.931, lon: 107.241 },
  { keys: ['vung tau', 'vũng tàu', 'ba ria', 'bà rịa'], name: 'Vũng Tàu', lat: 10.411, lon: 107.136 },
  { keys: ['can tho', 'cần thơ'], name: 'Cần Thơ', lat: 10.045, lon: 105.746 },
  { keys: ['buon ma thuot', 'buôn ma thuột', 'bmt', 'dak lak', 'đắk lắk'], name: 'Buôn Ma Thuột', lat: 12.666, lon: 108.038 },
  { keys: ['binh duong', 'bình dương', 'thu dau mot', 'thủ dầu một'], name: 'Bình Dương', lat: 10.980, lon: 106.651 },
  { keys: ['ben tre', 'bến tre'], name: 'Bến Tre', lat: 10.243, lon: 106.375 },
  { keys: ['vinh long', 'vĩnh long'], name: 'Vĩnh Long', lat: 10.253, lon: 105.972 },
  { keys: ['tay ninh', 'tây ninh'], name: 'Tây Ninh', lat: 11.310, lon: 106.098 },
  { keys: ['phu yen', 'phú yên', 'tuy hoa', 'tuy hòa'], name: 'Phú Yên', lat: 13.088, lon: 109.308 },
  { keys: ['quy nhon', 'quy nhơn', 'binh dinh', 'bình định'], name: 'Quy Nhơn', lat: 13.783, lon: 109.219 },
  { keys: ['hue', 'huế'], name: 'Huế', lat: 16.463, lon: 107.590 },
  { keys: ['ha noi', 'hà nội'], name: 'Hà Nội', lat: 21.028, lon: 105.834 },
  { keys: ['sg', 'sai gon', 'sài gòn', 'hcm', 'tp.hcm', 'tphcm', 'quan 1', 'quận 1', 'quan 7', 'quận 7', 'tan binh', 'tân bình'], name: 'TP.HCM', lat: 10.823, lon: 106.629 }
];

const _weatherCache = new Map();
const _weatherPending = new Set();

function resolveWeatherCoords(locationRaw) {
  const norm = String(locationRaw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  for (const item of STUDIO_GEO_COORDS) {
    if (item.keys.some(k => norm.includes(k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')))) {
      return item;
    }
  }
  return null;
}

function mapWeatherCodeMeta(code) {
  const c = Number(code);
  if (c === 0) return { icon: 'fa-sun', text: 'Trời quang' };
  if (c <= 2) return { icon: 'fa-cloud-sun', text: 'Nắng nhẹ' };
  if (c === 3) return { icon: 'fa-cloud', text: 'Nhiều mây' };
  if (c >= 45 && c <= 48) return { icon: 'fa-smog', text: 'Sương mù' };
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return { icon: 'fa-cloud-rain', text: 'Có mưa' };
  if (c >= 95) return { icon: 'fa-bolt', text: 'Dông' };
  return { icon: 'fa-cloud-sun', text: 'Ổn định' };
}

function formatHmFromIso(isoStr) {
  const m = String(isoStr || '').match(/T(\d{2}:\d{2})/);
  return m ? m[1] : '';
}

function shiftHmMinutes(hm, deltaMin) {
  if (!hm || !hm.includes(':')) return '';
  const [h, min] = hm.split(':').map(Number);
  const total = ((h * 60 + min + deltaMin) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function ensureHeroWeatherFetched(locationRaw, dateIso) {
  if (!locationRaw || !dateIso || typeof fetch === 'undefined') return;
  const coords = resolveWeatherCoords(locationRaw);
  if (!coords) return;
  const cacheKey = `${coords.name}|${dateIso}`;
  if (_weatherCache.has(cacheKey) || _weatherPending.has(cacheKey)) return;

  _weatherPending.add(cacheKey);
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&daily=weather_code,temperature_2m_max,precipitation_probability_max,sunrise,sunset&timezone=Asia%2FBangkok&start_date=${encodeURIComponent(dateIso)}&end_date=${encodeURIComponent(dateIso)}`;

  fetch(url)
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      const daily = data?.daily;
      if (!daily || !Array.isArray(daily.time) || !daily.time.length) return;
      const meta = mapWeatherCodeMeta(daily.weather_code?.[0]);
      const temp = daily.temperature_2m_max?.[0];
      const rain = daily.precipitation_probability_max?.[0];
      const sr = formatHmFromIso(daily.sunrise?.[0]);
      const ss = formatHmFromIso(daily.sunset?.[0]);
      const golden = (sr && ss)
        ? `Golden Hour ${shiftHmMinutes(sr, -15)}–${shiftHmMinutes(sr, 35)} · ${shiftHmMinutes(ss, -35)}–${shiftHmMinutes(ss, 15)}`
        : '';

      _weatherCache.set(cacheKey, {
        place: coords.name,
        icon: meta.icon,
        text: `${temp != null ? `${Math.round(temp)}°C · ` : ''}${meta.text}`,
        rain: rain != null ? `Mưa ${Math.round(rain)}%` : '',
        golden
      });

      if (state.activeTab === 'home' && !state.isTypingFinanceInput) {
        renderApp();
      }
    })
    .catch(() => {})
    .finally(() => {
      _weatherPending.delete(cacheKey);
    });
}

if (typeof window !== 'undefined') {
  window.asGetShowWeather = function (locationRaw, dateIso) {
    const coords = resolveWeatherCoords(locationRaw);
    if (!coords || !dateIso) return null;
    const key = `${coords.name}|${dateIso}`;
    if (_weatherCache.has(key)) return _weatherCache.get(key);
    ensureHeroWeatherFetched(locationRaw, dateIso);
    return null;
  };
}

/**
 * Chuyển đổi chuỗi nhập tiền linh hoạt (100k, 1.5tr, 2m, 500 -> 500000)
 */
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
      crewText.push(roles ? `CTV ${label} (${roles})` : `CTV ${label}`);
    });

    lines.push(`${idx + 1}. ${sh.location}${partner ? ` (${partner})` : ''} • Chủ: ${owner.name}`);
    lines.push(`   • NS: ${crewText.length ? crewText.join(', ') : 'Chưa gán'}`);
  });

  return lines.join('\n');
}

/**
 * Modal Điểm danh ngày mai — phiên bản thanh thoát (Studio Pass nhẹ, không khối đen nặng)
 */
function renderZaloTomorrowModalHtml() {
  if (!state.zaloTomorrowModal) return '';
  const tomorrowIso = getTomorrowISO();
  const activeShows = getTomorrowShowsList();

  return `
    <div
      onclick="appActions.closeZaloTomorrowModal()"
      style="font-family: var(--app-font);"
      class="as-backdrop-anim fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 tabular-nums"
    >
      <div
        onclick="event.stopPropagation()"
        style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.55);"
        class="as-sheet-slide-up w-full max-w-md rounded-t-[26px] sm:rounded-[22px] flex flex-col max-h-[86dvh] overflow-hidden text-[12px]"
      >
        <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="flex items-center justify-between gap-2.5 px-5 py-3.5 border-b shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span style="background: var(--accent-grad);" class="px-2.5 py-1 rounded-full text-[9.5px] font-extrabold text-white uppercase shrink-0">${escapeHtml(formatDayMonth(tomorrowIso))}</span>
            <div class="min-w-0">
              <h3 class="font-extrabold text-[14.5px] leading-tight truncate">Điểm danh ngày mai</h3>
              <p style="color: var(--text-secondary);" class="text-[11px] font-medium mt-0.5 truncate">${activeShows.length} show chính thức đang chạy</p>
            </div>
          </div>
          <button
            type="button"
            onclick="appActions.closeZaloTomorrowModal()"
            aria-label="Đóng"
            style="background-color: var(--bg-surface); color: var(--text-secondary);"
            class="w-8 h-8 rounded-full border-0 inline-flex items-center justify-center shrink-0 cursor-pointer transition"
          >✕</button>
        </div>

        <div style="-webkit-overflow-scrolling: touch;" class="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scroll p-4 sm:p-5 space-y-2.5">
          ${activeShows.length === 0 ? `
            <div style="background-color: var(--bg-subtle);" class="py-10 px-4 text-center rounded-[16px] space-y-1">
              <div class="font-bold text-[12.5px]">Chưa có show chính thức nào cho ngày mai</div>
              <div style="color: var(--text-muted);" class="text-[11px]">Các lịch giữ chỗ tạm thời không tính vào điểm danh chính thức</div>
            </div>
          ` : activeShows.map((sh, idx) => {
            const partner = getVisiblePartnerText(sh);
            const owner = getMember(sh.ownerId);
            const chipsHtml = [
              ...(sh.memberIds || []).map(mid => {
                const m = getMember(mid);
                const rolesArr = Array.isArray(sh.roles?.[mid]) ? sh.roles[mid].filter(Boolean) : [];
                return `
                  <span style="background-color: var(--bg-surface);" class="rounded-[8px] px-2 py-1 inline-flex items-center gap-1.5 text-[10.5px]">
                    <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${escapeHtml(m.bg || 'var(--accent)')};"></span>
                    <span style="color: var(--text-primary);" class="font-bold">${escapeHtml(m.name)}</span>
                    ${rolesArr.length ? `<span style="color: var(--text-secondary);">${escapeHtml(rolesArr.join(' · '))}</span>` : ''}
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
                    ${rolesArr.length ? `<span style="color: var(--text-secondary);">${escapeHtml(rolesArr.join(' · '))}</span>` : ''}
                  </span>
                `;
              })
            ].join('');

            return `
              <div style="background-color: var(--bg-subtle);" class="p-3.5 rounded-[16px] space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span style="background: var(--accent-grad);" class="w-5 h-5 rounded-[6px] text-white text-[10px] font-extrabold inline-flex items-center justify-center shrink-0">${idx + 1}</span>
                    <span class="font-extrabold text-[13px] truncate">
                      ${escapeHtml(sh.location)}${partner ? ` <span class="font-normal" style="color: var(--text-muted);">(${escapeHtml(partner)})</span>` : ''}
                    </span>
                  </div>
                  <span style="color: var(--text-secondary);" class="text-[10.5px] shrink-0">Chủ: <b style="color: var(--text-primary);">${escapeHtml(owner.name)}</b></span>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  ${chipsHtml || `<span style="color: var(--text-muted);" class="text-[11px] italic">Chưa phân công nhân sự</span>`}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div style="padding-bottom: max(12px, env(safe-area-inset-bottom)); background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-4 sm:px-5 pt-3 border-t shrink-0 flex items-center gap-2">
          <button
            type="button"
            onclick="appActions.copyZaloTomorrowText()"
            style="background: var(--accent-grad);"
            class="flex-1 h-10 rounded-[12px] border-0 text-white font-extrabold text-[12px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
          >Copy gửi Zalo</button>
          <button
            type="button"
            onclick="appActions.closeZaloTomorrowModal()"
            style="background-color: var(--bg-surface); color: var(--text-primary);"
            class="h-10 px-4 rounded-[12px] border-0 font-bold text-[12px] cursor-pointer transition shrink-0"
          >Đóng</button>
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

/**
 * Nạp trước font Be Vietnam Pro các độ đậm để ảnh Canvas xuất ra sắc nét trên mọi trình duyệt
 */
async function getPreviewFonts() {
  try {
    if (document.fonts?.load) {
      await Promise.allSettled([
        document.fonts.load('400 12px "Be Vietnam Pro"'),
        document.fonts.load('500 12px "Be Vietnam Pro"'),
        document.fonts.load('600 12px "Be Vietnam Pro"'),
        document.fonts.load('700 12px "Be Vietnam Pro"'),
        document.fonts.load('800 12px "Be Vietnam Pro"')
      ]);
    }
    if (document.fonts?.ready) await document.fonts.ready;
  } catch {}
  const baseUi = getComputedStyle(document.body).fontFamily || '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const ui = baseUi.includes('Be Vietnam Pro') ? baseUi : `'Be Vietnam Pro', ${baseUi}`;
  return { ui, mono: ui };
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

/**
 * Khóa màu chuẩn Safari (Light: #ea580c / Dark: #fb923c trong css/style.css)
 * Không cho themeConfig.primaryColor cũ (#0f766e) trên Cloud ghi đè inline lên --accent
 */
function applyThemeConfigToDom() {
  const tc = state.themeConfig || {};
  const root = document.documentElement;
  root.style.removeProperty('--accent');
  root.style.removeProperty('--danger');
  root.style.removeProperty('--secondary');

  if (tc.fontFamily) {
    const fontStack = tc.fontFamily === 'System UI'
      ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      : `'${tc.fontFamily}', -apple-system, BlinkMacSystemFont, sans-serif`;
    root.style.setProperty('--app-font', fontStack);
    document.body.style.fontFamily = fontStack;
  }
  if (tc.baseFontSize) {
    root.style.setProperty('--app-font-size', `${Number(tc.baseFontSize) || 13}px`);
  }
}

function scrollActiveMonthIntoView() {
  const activeBtn = document.querySelector('.as-month-scroller .as-month-btn.active');
  if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
    activeBtn.scrollIntoView({ behavior: 'instant', inline: 'center', block: 'nearest' });
  }
}

/**
 * Fix QA: Loại bỏ lịch bận cá nhân (!s.isPersonalBusy) để số trên quả chuông khớp 100% với Home và Modal Lịch giữ chỗ
 */
function getBellAlertsCount() {
  const uid = state.currentUserId;
  if (!uid) return 0;
  return (state.shows || []).filter(s =>
    s && s.isHold && !s.isPersonalBusy && !s.isCancelled &&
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

/**
 * Đo chiều rộng chuỗi có giãn khoảng cách chữ (tương thích mọi trình duyệt/iOS Safari)
 */
function measureTrackedText(ctx, text, tracking = 0) {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return 0;
  return chars.reduce((sum, ch, idx) => sum + ctx.measureText(ch).width + (idx < chars.length - 1 ? tracking : 0), 0);
}

/**
 * Vẽ chuỗi có giãn khoảng cách chữ theo căn lề left / center / right
 */
function drawTrackedText(ctx, text, x, y, tracking = 0, align = 'left') {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return;
  const totalW = measureTrackedText(ctx, text, tracking);
  let curX = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, curX, y);
    curX += ctx.measureText(ch).width + (idx < chars.length - 1 ? tracking : 0);
  });
  ctx.textAlign = prevAlign;
}

/**
 * Vẽ chữ chạy theo cung tròn (hỗ trợ con dấu tròn khi cần đổi kiểu)
 */
function drawArcText(ctx, text, radius, centerAngle, tracking = 0.08, isBottom = false) {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return;
  const angles = chars.map(ch => (ctx.measureText(ch).width / radius) + tracking);
  const totalAngle = angles.reduce((s, a) => s + a, 0) - tracking;
  let curAngle = isBottom ? centerAngle + totalAngle / 2 : centerAngle - totalAngle / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, idx) => {
    const halfStep = (ctx.measureText(ch).width / radius) / 2;
    const drawAngle = isBottom ? curAngle - halfStep : curAngle + halfStep;
    ctx.save();
    ctx.rotate(isBottom ? drawAngle - Math.PI / 2 : drawAngle + Math.PI / 2);
    ctx.fillText(ch, 0, isBottom ? radius : -radius);
    ctx.restore();
    curAngle += isBottom ? -angles[idx] : angles[idx];
  });
  ctx.restore();
}

/**
 * Ngắt dòng tự động theo pixel tối đa, hỗ trợ cả xuống dòng và chuỗi liền không dấu cách
 */
function wrapCanvasTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text ?? '').split(/\n+/);
  const lines = [];
  paragraphs.forEach(par => {
    const words = par.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;
    let cur = '';
    words.forEach(w => {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width <= maxWidth) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        if (ctx.measureText(w).width > maxWidth) {
          let chunk = '';
          for (const ch of w) {
            const nextChunk = chunk + ch;
            if (ctx.measureText(nextChunk).width <= maxWidth) {
              chunk = nextChunk;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          cur = chunk;
        } else {
          cur = w;
        }
      }
    });
    if (cur) lines.push(cur);
  });
  return lines.length ? lines : ['-'];
}

/**
 * Lấy ngày hôm nay theo định dạng DD/MM/YYYY cho con dấu xác nhận
 */
function getTodayDmyLabel() {
  const dt = new Date();
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
}

/**
 * Vẽ badge trạng thái nhỏ dưới "Kỳ đối chiếu" ở góc phải Header
 */
function drawExportStatusPill(ctx, rightX, topY, uiFont, statusObj) {
  const h = 22;
  const padX = 9;
  const dotR = 3;
  const gap = 6;
  ctx.save();
  ctx.font = `600 10.5px ${uiFont}`;
  const textW = ctx.measureText(statusObj.label).width;
  const w = padX + dotR * 2 + gap + textW + padX;
  const x = rightX - w;

  drawRoundedRect(ctx, x, topY, w, h, 4);
  ctx.fillStyle = statusObj.bg;
  ctx.fill();
  ctx.strokeStyle = statusObj.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x + padX + dotR, topY + h / 2, dotR, 0, Math.PI * 2);
  ctx.fillStyle = statusObj.dot;
  ctx.fill();

  ctx.fillStyle = statusObj.text;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(statusObj.label, x + padX + dotR * 2 + gap, topY + h / 2 + 0.5);
  ctx.restore();
}

/**
 * Vẽ con dấu xác nhận "ĐÃ THANH TOÁN" màu xanh (mặc định kiểu chữ nhật 'rect', hỗ trợ thêm 'circle')
 */
function drawPaidStampOnCanvas(ctx, cx, cy, uiFont, dateLabel, style = 'rect') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-10.5 * Math.PI / 180);

  if (style === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(236, 253, 245, 0.88)';
    ctx.fill();
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 45.5, 0, Math.PI * 2);
    ctx.setLineDash([3.5, 2.5]);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#059669';
    ctx.font = `800 6.8px ${uiFont}`;
    drawArcText(ctx, 'ACTION MEDIA × SAY STUDIOS', 37.5, -Math.PI / 2, 0.04, false);
    ctx.font = `700 6.6px ${uiFont}`;
    drawArcText(ctx, 'XÁC NHẬN THANH TOÁN', 41.5, Math.PI / 2, 0.04, true);

    drawRoundedRect(ctx, -56, -15, 112, 30, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawRoundedRect(ctx, -53, -12, 106, 24, 2.5);
    ctx.fillStyle = 'rgba(236, 253, 245, 0.72)';
    ctx.fill();
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    ctx.fillStyle = '#059669';
    ctx.textBaseline = 'middle';
    ctx.font = `800 9.8px ${uiFont}`;
    drawTrackedText(ctx, 'ĐÃ THANH TOÁN', 0, -2.5, 0.45, 'center');
    ctx.fillStyle = '#047857';
    ctx.font = `700 6.8px ${uiFont}`;
    drawTrackedText(ctx, `✓  ${dateLabel}`, 0, 6.5, 0.5, 'center');
  } else {
    const w = 194;
    const h = 58;
    drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 6);
    ctx.fillStyle = 'rgba(236, 253, 245, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.save();
    drawRoundedRect(ctx, -w / 2 + 5.5, -h / 2 + 5.5, w - 11, h - 11, 3.5);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(5, 150, 105, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    const mainLabel = 'ĐÃ THANH TOÁN';
    const tracking = 1.1;
    ctx.font = `800 13px ${uiFont}`;
    const textW = measureTrackedText(ctx, mainLabel, tracking);
    const iconW = 13;
    const gap = 6;
    const startX = -(iconW + gap + textW) / 2;

    ctx.save();
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(startX + 1, -6.5);
    ctx.lineTo(startX + 5, -2.5);
    ctx.lineTo(startX + 12, -11.5);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#059669';
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, mainLabel, startX + iconW + gap, -7, tracking, 'left');

    ctx.strokeStyle = 'rgba(5, 150, 105, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 16, 5);
    ctx.lineTo(w / 2 - 16, 5);
    ctx.stroke();

    ctx.fillStyle = '#047857';
    ctx.font = `700 8.5px ${uiFont}`;
    drawTrackedText(ctx, `ACTION × SAY  •  ${dateLabel}`, 0, 15, 0.9, 'center');
  }

  ctx.restore();
}

/**
 * Chia sẻ trực tiếp vào menu Lưu Ảnh trên iPhone/Android hoặc tải file PNG trên Desktop
 */
async function shareOrDownloadExportCanvas(canvas, fileName, successMsg, failMsg) {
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
      showToast(successMsg, 'info');
      return;
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
  }

  const ok = downloadCanvasWithVietQrFallback(canvas, fileName);
  showToast(ok ? successMsg : failMsg, ok ? 'info' : 'error');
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
    if (node.dataset.marqueeLeaving === '1') return;
    node.dataset.marqueeLeaving = '1';
    node.classList.add('as-live-marquee-leaving');
    setTimeout(() => {
      node.style.display = 'none';
    }, 380);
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

  applyThemeConfigToDom();
  syncBroadcastDismissedState();
  state.welcomeSplashVisible = false;

  if (!state.authReady) {
    // Giữ nguyên màn hình chờ Logo mượt mà từ index.html, tránh bị chớp màn hình
    if (document.getElementById('as-boot-splash')) {
      scheduleBroadcastAutoHide();
      return;
    }
    root.innerHTML = `<div class="h-[100dvh] flex items-center justify-center bg-[#f8f9fa] text-[#181a20] text-xs font-bold">⏳ Đang kết nối Action &amp; Say Cloud...</div>`;
    scheduleBroadcastAutoHide();
    return;
  }

  if (state.isBackendPortal) {
    root.innerHTML = `${renderAdminPortalHtml()}${renderToastHtml()}`;
    applyCustomLogoToDom();
    scheduleBroadcastAutoHide();
    return;
  }

  if (state.cloudSynced && state.readonlyMaintenanceMode === true && !state.isAdminMode) {
    root.innerHTML = `${renderMaintenanceScreenHtml()}${renderToastHtml()}`;
    applyCustomLogoToDom();
    return;
  }

  if (!state.currentUserId) {
    root.innerHTML = `${renderPinModalHtml()}${renderToastHtml()}`;
    applyCustomLogoToDom();
    scheduleBroadcastAutoHide();
    return;
  }

  let main = '';
  if (state.activeTab === 'home') main = renderHomeTabHtml();
  else if (state.activeTab === 'shows') main = renderShowsTabHtml();
  else if (state.activeTab === 'matrix') main = renderMatrixTabHtml();
  else if (state.activeTab === 'free_finder') main = renderCrewBoardTabHtml();
  else if (state.activeTab === 'ctp') main = renderCtpTabHtml();
  else if (state.activeTab === 'owner_stats') main = renderDebtTabHtml();

  const tabSlideDir = state._tabSlideDir || '';
  const tabAnimClass = tabSlideDir === 'left'
    ? 'as-tab-slide-left'
    : tabSlideDir === 'right'
      ? 'as-tab-slide-right'
      : '';
  state._tabSlideDir = '';
  const prevHomeScroll = document.querySelector('.as-home-main')?.scrollTop || 0;
  const prevCtpScroll = document.getElementById('ctp-shows-scroll-list')?.scrollTop || 0;
  const prevDebtScroll = document.getElementById('owner-debt-scroll-list')?.scrollTop || 0;
  const prevModalScroll = document.querySelector('.ios-sheet')?.scrollTop || 0;

  root.innerHTML = `
    ${state.activeTab === 'home' ? '' : renderHeaderHtml(getBellAlertsCount())}
    <div class="flex-1 flex flex-col min-h-0 min-w-0 overflow-x-clip ${tabAnimClass}">${main}</div>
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
    ${renderBusyModalHtml()}
    ${renderHandoverModalHtml()}
    ${renderToastHtml()}
  `;
  if (prevHomeScroll > 0 && state.activeTab === 'home') {
    const nextHomeScroll = document.querySelector('.as-home-main');
    if (nextHomeScroll) nextHomeScroll.scrollTop = prevHomeScroll;
  }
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
  checkMaintenanceStatus() {
    if (!state.readonlyMaintenanceMode) {
      renderApp();
      showToast('✅ Hệ thống đã hoạt động trở lại!');
    } else {
      showToast('🔒 Hệ thống vẫn đang trong thời gian bảo trì.');
    }
  },
  toggleThemeMode() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const next = isDark ? 'light' : 'dark';
    if (next === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('as_theme_mode_2026', next);
    } catch {}
    const meta = document.getElementById('theme-color-meta');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#0c0c0f' : '#f3f3f5');
    renderApp();
    showToast(next === 'dark' ? '🌙 Đã bật Chế độ Tối' : '☀️ Đã chuyển về Chế độ Sáng');
  },
  toggleMemberDateSwitch(mid, isOpen) {
    const f = state.formModal;
    if (!f || !mid) return;
    if (!f.memberDateOpen || typeof f.memberDateOpen !== 'object') f.memberDateOpen = {};
    f.memberDateOpen[mid] = Boolean(isOpen);
    renderApp();
  },
  toggleMemberDateInForm(mid, isoStr) {
    const f = state.formModal;
    if (!f || !mid || !isoStr) return;
    const allDates = f.dateMode === 'split'
      ? Array.from(new Set(f.activeDates || [])).sort()
      : expandContiguousDates(f.startDate, f.endDate || f.startDate);
    if (!f.memberDates || typeof f.memberDates !== 'object') f.memberDates = {};

    const current = Array.isArray(f.memberDates[mid]) && f.memberDates[mid].length > 0
      ? f.memberDates[mid].filter(d => allDates.includes(d))
      : [...allDates];

    const set = new Set(current);
    if (set.has(isoStr)) {
      if (set.size <= 1) return showToast('Mỗi nhân sự phải đi ít nhất 1 ngày!', 'error');
      set.delete(isoStr);
    } else {
      set.add(isoStr);
    }

    const nextSorted = Array.from(set).sort();
    if (nextSorted.length === allDates.length) {
      delete f.memberDates[mid];
    } else {
      f.memberDates[mid] = nextSorted;
    }
    renderApp();
  },
  closeDayShowsPicker() {
    state.dayShowsPickerModal = null;
    renderApp();
  },
  openDayShowsPicker(dateStr, memberId = '') {
    const showsInDay = getActiveNonCancelledShows().filter(sh => {
      if (!sh || !getShowActiveDates(sh).includes(dateStr)) return false;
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
  toggleVipCardFlip() {
    state.vipCardFlipped = !state.vipCardFlipped;
    const inner = document.getElementById('as-vip-flip-inner');
    if (inner) {
      inner.classList.toggle('is-flipped', state.vipCardFlipped);
      return;
    }
    renderApp();
  },
  setVipLeaderboardPeriod(period) {
    state.vipLeaderboardPeriod = period === 'year' ? 'year' : 'month';
    renderApp();
  },
  async switchMemberFromVipCard() {
    state.crewPassModal = false;
    state.welcomeSplashVisible = false;
    await logoutCurrentUser();
    state.pinModal = { step: 'select', selectedId: null, pinInput: '', error: '', loading: false };
    renderApp();
  },
  setTab(tab) {
    document.body.classList.remove('as-ctp-nav-hidden');
    const order = ['home', 'shows', 'matrix', 'free_finder', 'ctp', 'owner_stats'];
    const prevIdx = order.indexOf(state.activeTab);
    const nextIdx = order.indexOf(tab);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      state._tabSlideDir = nextIdx > prevIdx ? 'right' : 'left';
    } else {
      state._tabSlideDir = '';
    }
    state.activeTab = tab;
    requestAnimationFrame(() => renderApp());
  },
  setHomeSelectedDate(iso) { state.homeSelectedDate = iso; renderApp(); },
  toggleHomeFreeDrawer() { state.homeFreeDrawerOpen = !state.homeFreeDrawerOpen; renderApp(); },
  toggleHomeAlertsExpanded() {
    state.homeAlertsExpanded = state.homeAlertsExpanded === false ? true : false;
    renderApp();
  },
  dismissHomeAlert(id) {
    if (!id) return;
    if (!Array.isArray(state.homeDismissedAlerts)) state.homeDismissedAlerts = [];
    if (!state.homeDismissedAlerts.includes(id)) state.homeDismissedAlerts.push(id);
    renderApp();
  },
  openCallSheetFromHome(showId) {
    if (!showId) return handoverActions.openModal();
    handoverActions.openModal(showId, true);
  },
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
    state.formModal = {
      mode: 'add', showId: null, location: '', partner: '', hidePartner: false,
      dateMode: 'range', startDate: d, endDate: d, activeDates: [d], splitPickerCursor: d,
      memberIds: [memId || state.currentUserId], roles: {}, externalCrew: [],
      ownerId: state.currentUserId, creatorId: state.currentUserId, error: '',
      step: 1, _animateIn: true
    };
    renderApp();
  },
  openEditModal(id) {
    const sh = state.shows.find(s => s.id === id);
    if (!sh || !canEditShow(sh)) return showToast('Không có quyền sửa show này!', 'error');
    state.detailShowId = null;
    const existingDates = getShowActiveDates(sh);
    const isSplit = !isContiguousIsoList(existingDates);
    state.formModal = {
      mode: 'edit', showId: sh.id, stt: sh.stt, location: sh.location,
      partner: sh.partner || '', hidePartner: !!sh.hidePartner,
      dateMode: isSplit ? 'split' : 'range',
      startDate: existingDates[0] || sh.startDate,
      endDate: existingDates[existingDates.length - 1] || sh.endDate,
      activeDates: existingDates,
      splitPickerCursor: existingDates[existingDates.length - 1] || sh.startDate,
      memberIds: [...(sh.memberIds || [])],
      roles: JSON.parse(JSON.stringify(sh.roles || {})),
      externalCrew: (sh.externalCrew || []).map((p, i) => ({
        name: p?.name || `NS ${i + 1}`,
        roles: Array.isArray(p?.roles) ? [...p.roles] : []
      })),
      ownerId: sh.ownerId, creatorId: sh.creatorId || sh.ownerId, error: '',
      step: 1, _animateIn: true
    };
    renderApp();
  },
  goToFormStep(targetStep) {
    const f = state.formModal;
    if (!f) return;
    const nextStep = Math.min(4, Math.max(1, Number(targetStep) || 1));
    if (nextStep > 1 && !String(f.location || '').trim()) {
      f.step = 1;
      f.error = 'Vui lòng nhập địa điểm!';
      renderApp();
      requestAnimationFrame(() => {
        document.getElementById('as-form-location-input')?.focus();
      });
      return;
    }
    f.error = '';
    f.step = nextStep;
    renderApp();
  },
  setFormDateMode(mode) {
    const f = state.formModal;
    if (!f) return;
    f.dateMode = mode === 'split' ? 'split' : 'range';
    if (f.dateMode === 'split') {
      if (!Array.isArray(f.activeDates) || !f.activeDates.length) {
        f.activeDates = expandContiguousDates(f.startDate, f.endDate || f.startDate);
      }
      f.splitPickerCursor = f.activeDates[f.activeDates.length - 1] || f.startDate || getTodayISO();
    } else {
      const sorted = Array.from(new Set(f.activeDates || [])).sort();
      if (sorted.length) { f.startDate = sorted[0]; f.endDate = sorted[sorted.length - 1]; }
    }
    renderApp();
  },
  toggleSplitDateInForm(isoStr) {
    const f = state.formModal;
    if (!f || !isoStr) return;
    const set = new Set(Array.isArray(f.activeDates) ? f.activeDates : []);
    if (set.has(isoStr)) {
      if (set.size <= 1) return showToast('Show phải có ít nhất 1 ngày chạy!', 'error');
      set.delete(isoStr);
    } else {
      set.add(isoStr);
    }
    const sorted = Array.from(set).sort();
    f.activeDates = sorted;
    f.startDate = sorted[0];
    f.endDate = sorted[sorted.length - 1];
    f.splitPickerCursor = isoStr;
    renderApp();
  },
  shiftSplitCalendarMonth(delta) {
    const f = state.formModal;
    if (!f) return;
    const base = f.splitPickerCursor || f.startDate || getTodayISO();
    const [y, m] = base.split('-').map(Number);
    const dt = new Date(y, (m - 1) + Number(delta || 0), 1);
    f.splitPickerCursor = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`;
    renderApp();
  },
  closeFormModal() { state.formModal = null; renderApp(); },
  updateFormField(k, v) {
    const f = state.formModal;
    if (!f) return;
    f[k] = v;

    if (k === 'location' && f.error && String(v || '').trim()) {
      f.error = '';
      const errBox = document.getElementById('as-form-error-banner');
      if (errBox) errBox.remove();
    }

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
    if (!loc) {
      f.step = 1;
      f.error = 'Vui lòng nhập địa điểm!';
      renderApp();
      requestAnimationFrame(() => {
        document.getElementById('as-form-location-input')?.focus();
      });
      return;
    }
    f.location = loc;
    f.error = '';

    const finalDates = f.dateMode === 'split'
      ? Array.from(new Set((f.activeDates || []).filter(Boolean))).sort()
      : expandContiguousDates(f.startDate, f.endDate || f.startDate);

    if (!finalDates.length) {
      f.error = 'Vui lòng chọn ít nhất 1 ngày chạy show!';
      return renderApp();
    }

    for (const dIso of finalDates) {
      const [y, m] = dIso.split('-').map(Number);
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

    const cleanMemberDates = {};
    (f.memberIds || []).forEach(mid => {
      const raw = f.memberDates?.[mid];
      if (Array.isArray(raw) && raw.length > 0) {
        const valid = Array.from(new Set(raw.filter(d => finalDates.includes(d)))).sort();
        if (valid.length > 0 && valid.length < finalDates.length) {
          cleanMemberDates[mid] = valid;
        }
      }
    });
    try {
      let savedShow = null;
      const isEdit = f.mode === 'edit';
      const payload = {
        ...f,
        location: loc,
        startDate: finalDates[0],
        endDate: finalDates[finalDates.length - 1],
        activeDates: finalDates,
        memberDates: cleanMemberDates,
        isHold: false,
        externalCrew: cleanExt,
        color: resolveDynamicLocationColor(loc, f.partner),
        updatedAt: Date.now()
      };
      delete payload.splitPickerCursor;
      delete payload._prevStartDate;
      delete payload.memberDateOpen;

      if (isEdit) {
        state.shows = state.shows.map(s => {
          if (s.id !== f.showId) return s;
          savedShow = { ...s, ...payload };
          return savedShow;
        });
      } else {
        const nextStt = Math.max(300, ...state.shows.map(s => Number(s.stt) || 0)) + 1;
        savedShow = {
          id: 'sh_' + Date.now(),
          stt: nextStt,
          ...payload,
          postStatus: 'pending',
          createdAt: Date.now()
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
        ? `✅ Đã lưu show (${finalDates.length} ngày) & tự dọn ${removedHolds} lịch giữ chỗ trùng ngày!`
        : `✅ Đã lưu show (${finalDates.length} ngày) & đồng bộ Cloud!`);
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
  openCrewPassModal() { state.crewPassModal = true; state.isEditingCrewProfile = false; state.vipCardFlipped = false; renderApp(); },
  openLeaderboardModal() {
    state.crewPassModal = true;
    state.isEditingCrewProfile = false;
    state.vipCardFlipped = true;
    state.vipLeaderboardPeriod = 'month';
    renderApp();
  },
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
  _markShowDirty(id) {
    if (!id) return;
    if (!state.ctpDirtyShows || typeof state.ctpDirtyShows !== 'object') {
      state.ctpDirtyShows = {};
    }
    state.ctpDirtyShows[id] = true;
    state.hasDirtyFinanceChanges = true;
    const bar = document.getElementById(`ctp-save-show-bar-${id}`);
    if (bar) {
      bar.classList.remove('hidden');
      bar.classList.add('flex');
    }
  },
  _clearShowDirty(id) {
    if (state.ctpDirtyShows && id) {
      delete state.ctpDirtyShows[id];
    }
    const anyCtp = Boolean(state.ctpDirtyShows && Object.keys(state.ctpDirtyShows).length > 0);
    const anyOwner = Boolean(state.ownerDirtyShows && Object.keys(state.ownerDirtyShows).length > 0);
    state.hasDirtyFinanceChanges = anyCtp || anyOwner;
  },
  async removeCustomShow(showId) {
    if (!showId || !Array.isArray(state.ctpCustomShows)) return;
    const idx = state.ctpCustomShows.findIndex(s => s && s.id === showId);
    if (idx < 0) return;
    if (!confirm('Xóa show tự note này khỏi bảng CTP?')) return;

    state.ctpCustomShows.splice(idx, 1);
    if (state.ctpItems?.[showId]) {
      delete state.ctpItems[showId];
    }
    this._clearShowDirty(showId);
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
    this._markShowDirty(id);
    renderApp();
  },
  handleTaskPriceInput(id, k, el) {
    state.isTypingFinanceInput = true;
    const num = parseFlexibleMoneyInput(el.value);
    if (!state.ctpItems[id]) state.ctpItems[id] = { tasks: {}, extras: [] };
    if (!state.ctpItems[id].tasks) state.ctpItems[id].tasks = {};
    state.ctpItems[id].tasks[k] = num;
    this._markShowDirty(id);
    this._refreshLiveTotals(id);
  },
  finishTaskPriceInput(id, k, el) {
    const num = parseFlexibleMoneyInput(el.value);
    if (!state.ctpItems[id]) state.ctpItems[id] = { tasks: {}, extras: [] };
    if (!state.ctpItems[id].tasks) state.ctpItems[id].tasks = {};
    state.ctpItems[id].tasks[k] = num;
    el.value = formatCompactMoneyPlain(num);
    this._markShowDirty(id);
    state.isTypingFinanceInput = false;
    this._refreshLiveTotals(id);
  },
  async saveShowCtp(showId) {
    if (!showId) return;
    if (state.ctpEditingExtraKey && state.ctpEditingExtraKey.startsWith(`${showId}_`)) {
      await this.finishEditExtra();
      return;
    }
    state.isTypingFinanceInput = false;
    this._clearShowDirty(showId);
    renderApp();
    try {
      await saveCtpState(true);
      const sh = findAnyCtpShow(showId);
      const label = sh?.location ? `"${sh.location}"` : 'show';
      showToast(`✅ Đã lưu CTP ${label}!`);
    } catch (err) {
      console.error('SAVE_SHOW_CTP_ERR:', err);
      this._markShowDirty(showId);
      renderApp();
      showToast('❌ Lỗi lưu CTP: ' + (err?.message || err), 'error');
    }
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
    let savedShowId = meta?.shId || '';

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
      savedShowId = shId;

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
    if (savedShowId) this._clearShowDirty(savedShowId);
    renderApp();
    try {
      await saveCtpState(true);
      showToast('✅ Đã lưu phát sinh!');
    } catch (err) {
      console.error('SAVE_CTP_EXTRA_ERR:', err);
      if (savedShowId) this._markShowDirty(savedShowId);
      renderApp();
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
    this._markShowDirty(id);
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
    this._markShowDirty(id);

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
    this._clearShowDirty(id);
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
    state.ctpDirtyShows = {};
    state.hasDirtyFinanceChanges = Boolean(state.ownerDirtyShows && Object.keys(state.ownerDirtyShows).length > 0);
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
      const isSettled = ensureOwnerFinRecord(sh)?.crewMemberMeta?.[uid]?.ctpStatus === 'settled';
      return {
        showId: sh.id,
        stt: i + 1,
        dateLabel: formatBillShowDateRange(sh),
        location: sh.location,
        taskBulletsCompact,
        extraBulletsCompact,
        showSum,
        isSettled
      };
    });
    const billableRows = rows.filter(r => r.showSum > 0);
    const isPaid = billableRows.length > 0 && billableRows.every(r => r.isSettled);
    state.ctpBillModal = {
      month: state.ctpMonth,
      memberName: getMember(uid).name,
      ownerTitle: state.ctpOwnerId === 'all' ? 'Tất cả' : getMember(state.ctpOwnerId).name,
      rows,
      total,
      isPaid
    };
    renderApp();
  },
  closeBillModal() { state.ctpBillModal = null; renderApp(); },
  async captureBillImage() {
    const bm = state.ctpBillModal;
    if (!bm) return showToast('Không có dữ liệu Bill để chụp!', 'error');

    try {
      const uid = state.currentUserId;
      const prof = state.memberProfiles?.[uid] || {};
      const bankHolderName = (state.officialLegalNames?.[uid] || prof.fullName || bm.memberName || '').trim().toUpperCase();
      const qrData = await loadQrBitmapIfAvailable(prof, bankHolderName);
      const { ui } = await getPreviewFonts();

      const hasRowSettledFlag = Array.isArray(bm.rows) && bm.rows.length > 0 && bm.rows.every(r => typeof r?.isSettled === 'boolean');
      let isPaid = false;
      if (typeof bm.isPaid === 'boolean') {
        isPaid = bm.isPaid;
      } else if (hasRowSettledFlag) {
        isPaid = bm.rows.every(r => r.isSettled);
      } else {
        const billableShows = (typeof getCombinedCtpShows === 'function' ? getCombinedCtpShows() : []).filter(sh => {
          if (!sh || (sh.isHold && !sh.countHoldForBilling)) return false;
          const it = state.ctpItems?.[sh.id] || { tasks: {} };
          const myExtras = sh.ownerId === uid ? [] : (typeof getMemberExtrasForShow === 'function' ? getMemberExtrasForShow(sh.id, uid) : []);
          const tSum = Object.values(it.tasks || {}).reduce((s, v) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
          const eSum = myExtras.reduce((s, ex) => s + (Number(ex?.amount) || 0), 0);
          return (tSum + eSum) > 0;
        });
        isPaid = billableShows.length > 0 && Number(bm.total || 0) > 0 && billableShows.every(sh => {
          try {
            return ensureOwnerFinRecord(sh)?.crewMemberMeta?.[uid]?.ctpStatus === 'settled';
          } catch {
            return false;
          }
        });
      }

      const W = 960;
      const padX = 42;
      const cols = [48, 86, 184, 248, 174, 136];
      const headers = ['STT', 'NGÀY', 'SHOW', 'NHIỆM VỤ', 'PHÁT SINH', 'TỔNG'];

      const measCtx = document.createElement('canvas').getContext('2d');
      const rowMetrics = (bm.rows || []).map((r, i) => {
        const taskRawList = Array.isArray(r.taskBullets) && r.taskBullets.length ? r.taskBullets : (r.taskBulletsCompact || []);
        const extraRawList = Array.isArray(r.extraBullets) && r.extraBullets.length ? r.extraBullets : (r.extraBulletsCompact || []);

        measCtx.font = `600 12px ${ui}`;
        const showLines = wrapCanvasTextLines(measCtx, String(r.location || '-'), cols[2] - 16);

        measCtx.font = `400 12px ${ui}`;
        const taskLines = taskRawList.length
          ? taskRawList.flatMap(t => wrapCanvasTextLines(measCtx, t, cols[3] - 16))
          : ['-'];
        const extraLines = extraRawList.length
          ? extraRawList.flatMap(e => wrapCanvasTextLines(measCtx, e, cols[4] - 16))
          : ['-'];

        const maxLines = Math.max(1, showLines.length, taskLines.length, extraLines.length);
        return {
          stt: String(r.stt ?? i + 1),
          dateLabel: String(r.dateLabel || ''),
          showLines,
          taskLines,
          extraLines,
          totalText: `${Number(r.showSum || 0).toLocaleString('vi-VN')}đ`,
          h: Math.max(42, maxLines * 17 + 18)
        };
      });

      const noticeText = 'Vui lòng kiểm tra kỹ các thông tin và số tiền. Nếu cần điều chỉnh nội dung, anh/chị phản hồi trực tiếp để ekip cập nhật lại ngay.';
      measCtx.font = `400 11px ${ui}`;
      const noticeLines = wrapCanvasTextLines(measCtx, noticeText, 275);

      const headerBottomY = 128;
      const tableY = headerBottomY + 26;
      const tableHeaderH = 34;
      const rowsTotalH = rowMetrics.length ? rowMetrics.reduce((s, m) => s + m.h, 0) : 52;
      const tableEndY = tableY + tableHeaderH + rowsTotalH;

      const summaryTopY = tableEndY + 26;
      const summaryH = Math.max(88, noticeLines.length * 17 + 18);

      const qrLineY = summaryTopY + summaryH + 24;
      const contentBottomY = qrData ? (qrLineY + 22 + 96 + 28) : (summaryTopY + summaryH + 34);
      const footerH = 40;
      const H = contentBottomY + footerH;

      const canvas = document.createElement('canvas');
      canvas.width = W * 2;
      canvas.height = H * 2;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      // HEADER: Editorial Minimal
      ctx.fillStyle = '#0f766e';
      ctx.font = `700 10px ${ui}`;
      drawTrackedText(ctx, 'ACTION MEDIA × SAY STUDIOS', padX, 46, 1.8, 'left');

      ctx.fillStyle = '#181a20';
      ctx.font = `800 23px ${ui}`;
      ctx.fillText('Bảng tổng hợp CTP', padX, 78);

      let subX = padX;
      ctx.font = `400 12px ${ui}`;
      ctx.fillStyle = '#64748b';
      const part1 = 'Nhân sự: ';
      ctx.fillText(part1, subX, 102);
      subX += ctx.measureText(part1).width;

      ctx.font = `600 12px ${ui}`;
      ctx.fillStyle = '#181a20';
      const memberStr = String(bm.memberName || '-');
      ctx.fillText(memberStr, subX, 102);
      subX += ctx.measureText(memberStr).width;

      ctx.font = `400 12px ${ui}`;
      ctx.fillStyle = '#94a3b8';
      const dotSep = '   •   ';
      ctx.fillText(dotSep, subX, 102);
      subX += ctx.measureText(dotSep).width;

      ctx.fillStyle = '#64748b';
      const part2 = 'Chủ show: ';
      ctx.fillText(part2, subX, 102);
      subX += ctx.measureText(part2).width;

      ctx.font = `600 12px ${ui}`;
      ctx.fillStyle = '#181a20';
      ctx.fillText(String(bm.ownerTitle || 'Tất cả'), subX, 102);

      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 10px ${ui}`;
      drawTrackedText(ctx, 'KỲ ĐỐI CHIẾU', W - padX, 46, 1.2, 'right');

      ctx.fillStyle = '#181a20';
      ctx.font = `700 15px ${ui}`;
      ctx.textAlign = 'right';
      ctx.fillText(`Tháng ${bm.month}/${state.selectedYear}`, W - padX, 70);
      ctx.textAlign = 'left';

      if (isPaid) {
        drawExportStatusPill(ctx, W - padX, 82, ui, {
          label: 'Đã thanh toán',
          bg: '#ecfdf5',
          border: '#a7f3d0',
          dot: '#059669',
          text: '#059669'
        });
      }

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, headerBottomY);
      ctx.lineTo(W - padX, headerBottomY);
      ctx.stroke();

      // BẢNG
      ctx.fillStyle = '#64748b';
      ctx.font = `600 10.5px ${ui}`;
      let cx = padX;
      headers.forEach((h, idx) => {
        if (idx === 0 || idx === 1) {
          drawTrackedText(ctx, h, cx + cols[idx] / 2, tableY + 20, 0.7, 'center');
        } else if (idx === 5) {
          drawTrackedText(ctx, h, cx + cols[idx] - 8, tableY + 20, 0.7, 'right');
        } else {
          drawTrackedText(ctx, h, cx + 8, tableY + 20, 0.7, 'left');
        }
        cx += cols[idx];
      });

      ctx.strokeStyle = '#181a20';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, tableY + tableHeaderH);
      ctx.lineTo(W - padX, tableY + tableHeaderH);
      ctx.stroke();

      let ry = tableY + tableHeaderH;
      if (!rowMetrics.length) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 12px ${ui}`;
        ctx.textAlign = 'center';
        ctx.fillText('Chưa có show CTP nào trong kỳ.', W / 2, ry + 30);
        ctx.textAlign = 'left';
        ry += rowsTotalH;
      } else {
        rowMetrics.forEach((rm) => {
          let xPos = padX;
          cols.forEach((colW, cIdx) => {
            if (cIdx === 0) {
              ctx.fillStyle = '#94a3b8';
              ctx.font = `500 12px ${ui}`;
              ctx.textAlign = 'center';
              ctx.fillText(rm.stt, xPos + colW / 2, ry + 23);
              ctx.textAlign = 'left';
            } else if (cIdx === 1) {
              ctx.fillStyle = '#181a20';
              ctx.font = `600 12px ${ui}`;
              ctx.textAlign = 'center';
              ctx.fillText(rm.dateLabel, xPos + colW / 2, ry + 23);
              ctx.textAlign = 'left';
            } else if (cIdx === 2) {
              ctx.fillStyle = '#181a20';
              ctx.font = `600 12px ${ui}`;
              rm.showLines.forEach((line, lIdx) => ctx.fillText(line, xPos + 8, ry + 23 + lIdx * 17));
            } else if (cIdx === 3) {
              ctx.fillStyle = '#475569';
              ctx.font = `400 12px ${ui}`;
              rm.taskLines.forEach((line, lIdx) => ctx.fillText(line, xPos + 8, ry + 23 + lIdx * 17));
            } else if (cIdx === 4) {
              ctx.fillStyle = '#64748b';
              ctx.font = `400 12px ${ui}`;
              rm.extraLines.forEach((line, lIdx) => ctx.fillText(line, xPos + 8, ry + 23 + lIdx * 17));
            } else if (cIdx === 5) {
              ctx.fillStyle = '#0f766e';
              ctx.font = `700 12px ${ui}`;
              ctx.textAlign = 'right';
              ctx.fillText(rm.totalText, xPos + colW - 8, ry + 23);
              ctx.textAlign = 'left';
            }
            xPos += colW;
          });

          ry += rm.h;
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(padX, ry);
          ctx.lineTo(W - padX, ry);
          ctx.stroke();
        });
      }

      // GHI CHÚ TRÁI + CON DẤU GIỮA + TỔNG PHẢI
      const baselineBottomY = summaryTopY + summaryH - 12;
      const noticeStartY = baselineBottomY - (noticeLines.length - 1) * 17;
      ctx.fillStyle = '#94a3b8';
      ctx.font = `400 11px ${ui}`;
      noticeLines.forEach((line, idx) => ctx.fillText(line, padX, noticeStartY + idx * 17));

      const rightW = 275;
      const rightX = W - padX - rightW;
      ctx.font = `400 12.5px ${ui}`;
      ctx.fillStyle = '#64748b';
      ctx.fillText('Số lượng show', rightX, baselineBottomY - 50);
      ctx.font = `600 12.5px ${ui}`;
      ctx.fillStyle = '#181a20';
      ctx.textAlign = 'right';
      ctx.fillText(`${rowMetrics.length} show`, W - padX, baselineBottomY - 50);
      ctx.textAlign = 'left';

      ctx.strokeStyle = '#181a20';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rightX, baselineBottomY - 34);
      ctx.lineTo(W - padX, baselineBottomY - 34);
      ctx.stroke();

      ctx.fillStyle = '#181a20';
      ctx.font = `700 11px ${ui}`;
      drawTrackedText(ctx, 'TỔNG THANH TOÁN', rightX, baselineBottomY - 3, 0.7, 'left');
      ctx.fillStyle = '#0f766e';
      ctx.font = `800 20px ${ui}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${Number(bm.total || 0).toLocaleString('vi-VN')}đ`, W - padX, baselineBottomY);
      ctx.textAlign = 'left';

      if (isPaid) {
        const stampCx = (padX + 275 + rightX) / 2;
        const stampCy = summaryTopY + summaryH / 2 - 2;
        drawPaidStampOnCanvas(ctx, stampCx, stampCy, ui, getTodayDmyLabel(), 'rect');
      }

      // VIETQR
      if (qrData) {
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(padX, qrLineY);
        ctx.lineTo(W - padX, qrLineY);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#94a3b8';
        ctx.font = `700 10px ${ui}`;
        drawTrackedText(ctx, 'CHUYỂN KHOẢN VIETQR', padX, qrLineY + 46, 1.4, 'left');

        ctx.font = `600 12.5px ${ui}`;
        ctx.fillStyle = '#181a20';
        const bankPrefix = `${qrData.bankLabel}  •  `;
        ctx.fillText(bankPrefix, padX, qrLineY + 71);
        const accX = padX + ctx.measureText(bankPrefix).width;
        ctx.font = `800 13px ${ui}`;
        ctx.fillStyle = '#0f766e';
        ctx.fillText(qrData.acc, accX, qrLineY + 71);

        ctx.font = `400 11.5px ${ui}`;
        ctx.fillStyle = '#64748b';
        const holderLbl = 'Chủ TK: ';
        ctx.fillText(holderLbl, padX, qrLineY + 94);
        ctx.font = `600 11.5px ${ui}`;
        ctx.fillStyle = '#181a20';
        ctx.fillText(qrData.holder, padX + ctx.measureText(holderLbl).width, qrLineY + 94);

        const qrSize = 96;
        const qrX = W - padX - qrSize;
        const qrY = qrLineY + 22;
        ctx.save();
        drawRoundedRect(ctx, qrX, qrY, qrSize, qrSize, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.clip();
        if (qrData.img) {
          ctx.drawImage(qrData.img, qrX + 6, qrY + 6, qrSize - 12, qrSize - 12);
        }
        ctx.restore();
      }

      // FOOTER
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, contentBottomY, W, footerH);
      ctx.strokeStyle = '#eaedf1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, contentBottomY);
      ctx.lineTo(W, contentBottomY);
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 10.5px ${ui}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Action Media × Say Studios  •  Bảng tổng hợp CTP', W / 2, contentBottomY + footerH / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      const fileName = `CTP_T${state.ctpMonth}_${state.selectedYear}.png`;
      await shareOrDownloadExportCanvas(canvas, fileName, '✅ Đã xuất ảnh Bill CTP (.PNG) thành công!', 'Lỗi xuất ảnh Bill CTP!');
    } catch (err) {
      console.error('CAPTURE_CTP_BILL_ERR:', err);
      showToast('Lỗi xuất ảnh Bill CTP: ' + (err?.message || err), 'error');
    }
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
  _markDebtShowDirty(id) {
    if (!id) return;
    if (!state.ownerDirtyShows || typeof state.ownerDirtyShows !== 'object') {
      state.ownerDirtyShows = {};
    }
    state.ownerDirtyShows[id] = true;
    state.hasDirtyFinanceChanges = true;
    const bar = document.getElementById(`debt-save-show-bar-${id}`);
    if (bar) {
      bar.classList.remove('hidden');
      bar.classList.add('flex');
    }
  },
  _clearDebtShowDirty(id) {
    if (state.ownerDirtyShows && id) delete state.ownerDirtyShows[id];
    if (state.ctpDirtyShows && id) delete state.ctpDirtyShows[id];
    const anyCtp = Boolean(state.ctpDirtyShows && Object.keys(state.ctpDirtyShows).length > 0);
    const anyOwner = Boolean(state.ownerDirtyShows && Object.keys(state.ownerDirtyShows).length > 0);
    state.hasDirtyFinanceChanges = anyCtp || anyOwner;
  },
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
  openCarryDebtFilter(bossKey = 'all') {
    state.ownerAllMonths = true;
    state.ownerFilterStatus = 'unsettled';
    state.ownerBossFilterKey = bossKey || 'all';
    renderApp();
    const listEl = document.getElementById('owner-debt-scroll-list');
    if (listEl) listEl.scrollTo({ top: 0, behavior: 'smooth' });
  },
  setMonth(m) { state.ownerMonth = Number(m); state.ownerAllMonths = false; renderApp(); },
  toggleAllMonths() { state.ownerAllMonths = !state.ownerAllMonths; renderApp(); },
  setFilterStatus(s) { state.ownerFilterStatus = s; renderApp(); },
  toggleExpandShow(id) {
    if (!state.ownerCollapsedShowIds || typeof state.ownerCollapsedShowIds !== 'object') {
      state.ownerCollapsedShowIds = {};
    }
    state.ownerCollapsedShowIds[id] = !state.ownerCollapsedShowIds[id];
    renderApp();
  },
  focusShow(id) {
    if (state.ownerCollapsedShowIds && typeof state.ownerCollapsedShowIds === 'object') {
      state.ownerCollapsedShowIds[id] = false;
    }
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
  setStatus(id, s) {
    ensureOwnerFinRecord(id).status = s;
    saveOwnerFinanceState();
    renderApp();
  },
  setCrewCtpStatus(id, s) {
    const r = ensureOwnerFinRecord(id);
    if (!r.crewMemberMeta[state.currentUserId]) r.crewMemberMeta[state.currentUserId] = { ctpStatus: 'unpaid', selfExpense: 0, selfExpenseNote: '' };
    r.crewMemberMeta[state.currentUserId].ctpStatus = s;
    saveOwnerFinanceState();
    renderApp();
  },
  handleMoneyInput(id, f, el) {
    state.isTypingFinanceInput = true;
    const n = parseInt(String(el.value).replace(/\D/g, ''), 10) || 0;
    const rec = ensureOwnerFinRecord(id);
    rec[f] = n;
    el.value = n ? n.toLocaleString('vi-VN') : '';
    this._markDebtShowDirty(id);
  },
  finishMoneyInput(id, f, el) {
    const n = parseInt(String(el.value).replace(/\D/g, ''), 10) || 0;
    const rec = ensureOwnerFinRecord(id);
    rec[f] = n;
    el.value = n ? n.toLocaleString('vi-VN') : '';
    this._markDebtShowDirty(id);

    if (f === 'depositPaid') {
      const depositOpt = OWNER_STATUS_OPTIONS.find(s => /cọc/i.test(s.label));
      const unpaidOpt = OWNER_STATUS_OPTIONS.find(s => s.id !== 'settled' && s.id !== depositOpt?.id);
      if (n > 0 && rec.status !== 'settled' && depositOpt) {
        rec.status = depositOpt.id;
      } else if (n === 0 && depositOpt && rec.status === depositOpt.id && unpaidOpt) {
        rec.status = unpaidOpt.id;
      }
    }

    state.isTypingFinanceInput = false;
    renderApp();
  },
  handleCrewSelfExpenseInput(id, el) {
    const n = parseInt(String(el.value).replace(/\D/g, ''), 10) || 0;
    const r = ensureOwnerFinRecord(id);
    if (!r.crewMemberMeta[state.currentUserId]) r.crewMemberMeta[state.currentUserId] = { ctpStatus: 'unpaid', selfExpense: 0, selfExpenseNote: '' };
    r.crewMemberMeta[state.currentUserId].selfExpense = n;
    el.value = n ? n.toLocaleString('vi-VN') : '';
    this._markDebtShowDirty(id);
  },
  handleCrewNoteInput(id, val) {
    const r = ensureOwnerFinRecord(id);
    if (!r.crewMemberMeta[state.currentUserId]) r.crewMemberMeta[state.currentUserId] = { ctpStatus: 'unpaid', selfExpense: 0, selfExpenseNote: '' };
    r.crewMemberMeta[state.currentUserId].selfExpenseNote = val;
    this._markDebtShowDirty(id);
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
    this._markDebtShowDirty(shId);
    renderApp();
  },
  handleOwnerCrewTaskInput(shId, mid, taskKey, el) {
    state.isTypingFinanceInput = true;
    const num = parseFlexibleMoneyInput(el.value);
    const rec = ensureOwnerFinRecord(shId);
    if (!rec.crewTasks[mid]) rec.crewTasks[mid] = {};
    rec.crewTasks[mid][taskKey] = num;
    this._recalcMemberCost(shId, mid);
    this._markDebtShowDirty(shId);
  },
  finishOwnerCrewTaskInput(shId, mid, taskKey, el) {
    const num = parseFlexibleMoneyInput(el.value);
    const rec = ensureOwnerFinRecord(shId);
    if (!rec.crewTasks[mid]) rec.crewTasks[mid] = {};
    rec.crewTasks[mid][taskKey] = num;
    this._recalcMemberCost(shId, mid);
    el.value = formatCompactMoneyPlain(num);
    this._markDebtShowDirty(shId);
    state.isTypingFinanceInput = false;
    renderApp();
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
    this._markDebtShowDirty(shId);
    renderApp();
  },
  handleSyncedCtpTaskInput(shId, taskKey, el) {
    state.isTypingFinanceInput = true;
    const num = parseFlexibleMoneyInput(el.value);
    if (!state.ctpItems[shId]) state.ctpItems[shId] = { tasks: {}, extras: [] };
    if (!state.ctpItems[shId].tasks) state.ctpItems[shId].tasks = {};
    state.ctpItems[shId].tasks[taskKey] = num;
    this._markDebtShowDirty(shId);
  },
  finishSyncedCtpTaskInput(shId, taskKey, el) {
    const num = parseFlexibleMoneyInput(el.value);
    if (!state.ctpItems[shId]) state.ctpItems[shId] = { tasks: {}, extras: [] };
    if (!state.ctpItems[shId].tasks) state.ctpItems[shId].tasks = {};
    state.ctpItems[shId].tasks[taskKey] = num;
    el.value = formatCompactMoneyPlain(num);
    this._markDebtShowDirty(shId);
    state.isTypingFinanceInput = false;
    renderApp();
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
    let savedShowId = meta?.shId || '';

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
      savedShowId = shId;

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
    if (savedShowId) this._clearDebtShowDirty(savedShowId);
    state.isTypingFinanceInput = false;
    renderApp();
    try {
      await saveOwnerFinanceState(true);
      showToast('✅ Đã lưu khoản chi!');
    } catch (err) {
      console.error('SAVE_OWNER_EXP_ERR:', err);
      if (savedShowId) this._markDebtShowDirty(savedShowId);
      renderApp();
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
    this._markDebtShowDirty(shId);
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
    this._markDebtShowDirty(shId);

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
    this._clearDebtShowDirty(shId);
    saveOwnerFinanceState(true);
    renderApp();
  },
  async saveShowFinanceNow(showId = '') {
    if (state.ownerEditingExpenseKey && (!showId || state.ownerEditingExpenseKey.startsWith(`${showId}_`))) {
      await this.finishEditOwnerExpense();
    }
    if (state.ctpEditingExtraKey && (!showId || state.ctpEditingExtraKey.startsWith(`${showId}_`)) && window.ctpActions?.finishEditExtra) {
      await window.ctpActions.finishEditExtra();
    }
    if (showId) {
      this._clearDebtShowDirty(showId);
    } else {
      state.ownerEditingExpenseKey = null;
      state._ownerEditingExpenseMeta = null;
      state.ctpEditingExtraKey = null;
      state._ctpEditingExtraMeta = null;
      state.ownerDirtyShows = {};
      state.ctpDirtyShows = {};
      state.hasDirtyFinanceChanges = false;
    }
    state.isTypingFinanceInput = false;
    renderApp();
    try {
      await Promise.all([saveCtpState(true), saveOwnerFinanceState(true)]);
      const sh = showId ? findAnyCtpShow(showId) : null;
      const label = sh?.location ? `"${sh.location}"` : 'Công nợ + CTP';
      showToast(`✅ Đã lưu & đồng bộ ${label}!`);
    } catch (err) {
      console.error('SAVE_SHOW_FIN_ERR:', err);
      if (showId) this._markDebtShowDirty(showId);
      else state.hasDirtyFinanceChanges = true;
      renderApp();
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
        dateLabel: formatBillShowDateRange(sh),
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
      rows,
      _skipAnim: false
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
    state.clientDebtBillModal._skipAnim = true;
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

    try {
      const clientFilter = dbm.clientFilter || 'all';
      const visibleRows = clientFilter === 'all' ? (dbm.rows || []) : (dbm.rows || []).filter(r => r.clientKey === clientFilter);
      const chosenObj = (dbm.clients || []).find(c => c.key === clientFilter);
      const headerClient = clientFilter === 'all' ? 'Tất cả khách hàng' : (chosenObj?.label || clientFilter);

      const totalPrice = visibleRows.reduce((s, r) => s + (Number(r.clientPrice) || 0), 0);
      const totalPaid = visibleRows.reduce((s, r) => s + (Number(r.depositPaid) || 0), 0);
      const totalRemaining = visibleRows.reduce((s, r) => s + (Number(r.remaining) || 0), 0);

      const allRowsSettled = visibleRows.length > 0 && visibleRows.every(r => {
        try {
          return ensureOwnerFinRecord(r.showId)?.status === 'settled';
        } catch {
          return false;
        }
      });
      const isPaid = visibleRows.length > 0 && totalRemaining <= 0 && (totalPrice > 0 || allRowsSettled);

      const prof = state.memberProfiles?.[state.currentUserId] || {};
      const ownerFullName = (state.officialLegalNames?.[state.currentUserId] || prof.fullName || dbm.ownerName || '').trim().toUpperCase();
      const qrData = await loadQrBitmapIfAvailable(prof, ownerFullName);
      const { ui } = await getPreviewFonts();

      const W = 1040;
      const padX = 42;
      const cols = [50, 86, 226, 214, 130, 120, 130];
      const headers = ['STT', 'NGÀY', 'SHOW / KHÁCH HÀNG', 'NỘI DUNG', 'BÁO GIÁ', 'ĐÃ THU', 'CÒN LẠI'];

      const measCtx = document.createElement('canvas').getContext('2d');
      const rowMetrics = visibleRows.map((r, i) => {
        measCtx.font = `600 12px ${ui}`;
        const titleLines = wrapCanvasTextLines(measCtx, String(r.title || '-'), cols[2] - 16);

        measCtx.font = `400 12px ${ui}`;
        const contentLines = wrapCanvasTextLines(measCtx, String(r.content || '-'), cols[3] - 16);

        const maxLines = Math.max(1, titleLines.length, contentLines.length);
        return {
          stt: String(i + 1),
          dateLabel: String(r.dateLabel || ''),
          titleLines,
          contentLines,
          priceText: `${Number(r.clientPrice || 0).toLocaleString('vi-VN')}đ`,
          paidText: `${Number(r.depositPaid || 0).toLocaleString('vi-VN')}đ`,
          remainVal: Number(r.remaining || 0),
          remainText: `${Number(r.remaining || 0).toLocaleString('vi-VN')}đ`,
          h: Math.max(46, maxLines * 17 + 20)
        };
      });

      const noticeText = 'Vui lòng kiểm tra kỹ các thông tin và số tiền. Nếu cần điều chỉnh nội dung, anh/chị phản hồi trực tiếp để ekip cập nhật lại ngay.';
      measCtx.font = `400 11px ${ui}`;
      const noticeLines = wrapCanvasTextLines(measCtx, noticeText, 300);

      const headerBottomY = 128;
      const tableY = headerBottomY + 26;
      const tableHeaderH = 34;
      const rowsTotalH = rowMetrics.length ? rowMetrics.reduce((s, m) => s + m.h, 0) : 54;
      const tableEndY = tableY + tableHeaderH + rowsTotalH;

      const summaryTopY = tableEndY + 26;
      const summaryH = Math.max(98, noticeLines.length * 17 + 22);

      const qrLineY = summaryTopY + summaryH + 26;
      const contentBottomY = qrData ? (qrLineY + 22 + 96 + 28) : (summaryTopY + summaryH + 34);
      const footerH = 40;
      const H = contentBottomY + footerH;

      const canvas = document.createElement('canvas');
      canvas.width = W * 2;
      canvas.height = H * 2;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      // HEADER: Editorial Minimal
      ctx.fillStyle = '#0f766e';
      ctx.font = `700 10px ${ui}`;
      drawTrackedText(ctx, 'ACTION MEDIA × SAY STUDIOS', padX, 46, 1.8, 'left');

      ctx.fillStyle = '#181a20';
      ctx.font = `800 23px ${ui}`;
      ctx.fillText('Công nợ khách hàng', padX, 78);

      let subX = padX;
      ctx.font = `400 12px ${ui}`;
      ctx.fillStyle = '#64748b';
      const p1 = 'Khách hàng: ';
      ctx.fillText(p1, subX, 102);
      subX += ctx.measureText(p1).width;

      ctx.font = `600 12px ${ui}`;
      ctx.fillStyle = '#181a20';
      ctx.fillText(headerClient, subX, 102);
      subX += ctx.measureText(headerClient).width;

      ctx.font = `400 12px ${ui}`;
      ctx.fillStyle = '#94a3b8';
      const sep = '   •   ';
      ctx.fillText(sep, subX, 102);
      subX += ctx.measureText(sep).width;

      ctx.fillStyle = '#64748b';
      const p2 = 'Phụ trách: ';
      ctx.fillText(p2, subX, 102);
      subX += ctx.measureText(p2).width;

      ctx.font = `600 12px ${ui}`;
      ctx.fillStyle = '#181a20';
      ctx.fillText(ownerFullName, subX, 102);

      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 10px ${ui}`;
      drawTrackedText(ctx, 'KỲ ĐỐI CHIẾU', W - padX, 46, 1.2, 'right');

      ctx.fillStyle = '#181a20';
      ctx.font = `700 15px ${ui}`;
      ctx.textAlign = 'right';
      ctx.fillText(String(dbm.periodLabel || ''), W - padX, 70);
      ctx.textAlign = 'left';

      drawExportStatusPill(ctx, W - padX, 82, ui, isPaid
        ? { label: 'Đã thanh toán', bg: '#ecfdf5', border: '#a7f3d0', dot: '#059669', text: '#059669' }
        : { label: 'Chưa thanh toán', bg: '#fef2f2', border: '#fecaca', dot: '#b91c1c', text: '#b91c1c' }
      );

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, headerBottomY);
      ctx.lineTo(W - padX, headerBottomY);
      ctx.stroke();

      // BẢNG (Cột cuối: CÒN LẠI)
      ctx.fillStyle = '#64748b';
      ctx.font = `600 10.5px ${ui}`;
      let cx = padX;
      headers.forEach((h, idx) => {
        if (idx === 0 || idx === 1) {
          drawTrackedText(ctx, h, cx + cols[idx] / 2, tableY + 20, 0.7, 'center');
        } else if (idx >= 4) {
          drawTrackedText(ctx, h, cx + cols[idx] - 8, tableY + 20, 0.7, 'right');
        } else {
          drawTrackedText(ctx, h, cx + 8, tableY + 20, 0.7, 'left');
        }
        cx += cols[idx];
      });

      ctx.strokeStyle = '#181a20';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, tableY + tableHeaderH);
      ctx.lineTo(W - padX, tableY + tableHeaderH);
      ctx.stroke();

      let ry = tableY + tableHeaderH;
      if (!rowMetrics.length) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 12px ${ui}`;
        ctx.textAlign = 'center';
        ctx.fillText('Không có dữ liệu công nợ trong kỳ lọc này.', W / 2, ry + 32);
        ctx.textAlign = 'left';
        ry += rowsTotalH;
      } else {
        rowMetrics.forEach((rm) => {
          let xPos = padX;
          cols.forEach((colW, cIdx) => {
            if (cIdx === 0) {
              ctx.fillStyle = '#94a3b8';
              ctx.font = `500 12px ${ui}`;
              ctx.textAlign = 'center';
              ctx.fillText(rm.stt, xPos + colW / 2, ry + 26);
              ctx.textAlign = 'left';
            } else if (cIdx === 1) {
              ctx.fillStyle = '#181a20';
              ctx.font = `600 12px ${ui}`;
              ctx.textAlign = 'center';
              ctx.fillText(rm.dateLabel, xPos + colW / 2, ry + 26);
              ctx.textAlign = 'left';
            } else if (cIdx === 2) {
              ctx.fillStyle = '#181a20';
              ctx.font = `600 12px ${ui}`;
              rm.titleLines.forEach((line, lIdx) => ctx.fillText(line, xPos + 8, ry + 26 + lIdx * 17));
            } else if (cIdx === 3) {
              ctx.fillStyle = '#64748b';
              ctx.font = `400 12px ${ui}`;
              rm.contentLines.forEach((line, lIdx) => ctx.fillText(line, xPos + 8, ry + 26 + lIdx * 17));
            } else if (cIdx === 4) {
              ctx.fillStyle = '#181a20';
              ctx.font = `500 12px ${ui}`;
              ctx.textAlign = 'right';
              ctx.fillText(rm.priceText, xPos + colW - 8, ry + 26);
              ctx.textAlign = 'left';
            } else if (cIdx === 5) {
              ctx.fillStyle = '#0f766e';
              ctx.font = `500 12px ${ui}`;
              ctx.textAlign = 'right';
              ctx.fillText(rm.paidText, xPos + colW - 8, ry + 26);
              ctx.textAlign = 'left';
            } else if (cIdx === 6) {
              ctx.fillStyle = rm.remainVal > 0 ? '#b91c1c' : '#0f766e';
              ctx.font = `700 12px ${ui}`;
              ctx.textAlign = 'right';
              ctx.fillText(rm.remainText, xPos + colW - 8, ry + 26);
              ctx.textAlign = 'left';
            }
            xPos += colW;
          });

          ry += rm.h;
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(padX, ry);
          ctx.lineTo(W - padX, ry);
          ctx.stroke();
        });
      }

      // GHI CHÚ TRÁI + CON DẤU GIỮA + TỔNG PHẢI
      const baselineBottomY = summaryTopY + summaryH - 12;
      const noticeStartY = baselineBottomY - (noticeLines.length - 1) * 17;
      ctx.fillStyle = '#94a3b8';
      ctx.font = `400 11px ${ui}`;
      noticeLines.forEach((line, idx) => ctx.fillText(line, padX, noticeStartY + idx * 17));

      const rightW = 280;
      const rightX = W - padX - rightW;

      ctx.font = `400 12.5px ${ui}`;
      ctx.fillStyle = '#64748b';
      ctx.fillText('Tổng báo giá', rightX, baselineBottomY - 68);
      ctx.font = `600 12.5px ${ui}`;
      ctx.fillStyle = '#181a20';
      ctx.textAlign = 'right';
      ctx.fillText(`${totalPrice.toLocaleString('vi-VN')}đ`, W - padX, baselineBottomY - 68);
      ctx.textAlign = 'left';

      ctx.font = `400 12.5px ${ui}`;
      ctx.fillStyle = '#64748b';
      ctx.fillText('Đã thu / Đã cọc', rightX, baselineBottomY - 46);
      ctx.font = `600 12.5px ${ui}`;
      ctx.fillStyle = '#0f766e';
      ctx.textAlign = 'right';
      ctx.fillText(`${totalPaid.toLocaleString('vi-VN')}đ`, W - padX, baselineBottomY - 46);
      ctx.textAlign = 'left';

      ctx.strokeStyle = '#181a20';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rightX, baselineBottomY - 32);
      ctx.lineTo(W - padX, baselineBottomY - 32);
      ctx.stroke();

      ctx.fillStyle = '#181a20';
      ctx.font = `700 11px ${ui}`;
      drawTrackedText(ctx, 'CÒN NỢ', rightX, baselineBottomY - 3, 0.7, 'left');
      ctx.fillStyle = totalRemaining > 0 ? '#b91c1c' : '#059669';
      ctx.font = `800 20px ${ui}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${totalRemaining.toLocaleString('vi-VN')}đ`, W - padX, baselineBottomY);
      ctx.textAlign = 'left';

      if (isPaid) {
        const stampCx = (padX + 300 + rightX) / 2;
        const stampCy = summaryTopY + summaryH / 2 - 2;
        drawPaidStampOnCanvas(ctx, stampCx, stampCy, ui, getTodayDmyLabel(), 'rect');
      }

      // VIETQR
      if (qrData) {
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(padX, qrLineY);
        ctx.lineTo(W - padX, qrLineY);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#94a3b8';
        ctx.font = `700 10px ${ui}`;
        drawTrackedText(ctx, 'CHUYỂN KHOẢN VIETQR', padX, qrLineY + 46, 1.4, 'left');

        ctx.font = `600 12.5px ${ui}`;
        ctx.fillStyle = '#181a20';
        const bankPrefix = `${qrData.bankLabel}  •  `;
        ctx.fillText(bankPrefix, padX, qrLineY + 71);
        const accX = padX + ctx.measureText(bankPrefix).width;
        ctx.font = `800 13px ${ui}`;
        ctx.fillStyle = '#0f766e';
        ctx.fillText(qrData.acc, accX, qrLineY + 71);

        ctx.font = `400 11.5px ${ui}`;
        ctx.fillStyle = '#64748b';
        const holderLbl = 'Chủ TK: ';
        ctx.fillText(holderLbl, padX, qrLineY + 94);
        ctx.font = `600 11.5px ${ui}`;
        ctx.fillStyle = '#181a20';
        ctx.fillText(qrData.holder, padX + ctx.measureText(holderLbl).width, qrLineY + 94);

        const qrSize = 96;
        const qrX = W - padX - qrSize;
        const qrY = qrLineY + 22;
        ctx.save();
        drawRoundedRect(ctx, qrX, qrY, qrSize, qrSize, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.clip();
        if (qrData.img) {
          ctx.drawImage(qrData.img, qrX + 6, qrY + 6, qrSize - 12, qrSize - 12);
        }
        ctx.restore();
      }

      // FOOTER
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, contentBottomY, W, footerH);
      ctx.strokeStyle = '#eaedf1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, contentBottomY);
      ctx.lineTo(W, contentBottomY);
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 10.5px ${ui}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Action Media × Say Studios  •  Bảng đối chiếu công nợ khách hàng', W / 2, contentBottomY + footerH / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      const fileName = `CongNo_KhachHang_${state.selectedYear}.png`;
      await shareOrDownloadExportCanvas(canvas, fileName, '✅ Đã xuất ảnh bảng công nợ khách hàng!', 'Lỗi xuất ảnh bảng công nợ!');
    } catch (err) {
      console.error('CAPTURE_DEBT_BILL_ERR:', err);
      showToast('Lỗi xuất ảnh bảng công nợ: ' + (err?.message || err), 'error');
    }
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
  async saveMaintenanceNote() {
    const noteInp = document.getElementById('adm-maint-note-inp');
    const noteVal = String(noteInp?.value || '').trim();
    state.studioBroadcast = {
      enabled: Boolean(state.studioBroadcast?.enabled),
      text: state.studioBroadcast?.text || '',
      updatedAt: state.studioBroadcast?.updatedAt || Date.now(),
      maintenanceNote: noteVal
    };
    try {
      localStorage.setItem('as_studio_broadcast_2026', JSON.stringify(state.studioBroadcast));
    } catch {}
    await pushAdminConfigToCloud();
    renderApp();
    showToast(noteVal ? '✅ Đã cập nhật ghi chú bảo trì!' : '✅ Đã xóa ghi chú bảo trì!');
  },
  async toggleMaintenanceMode() {
    const noteInp = document.getElementById('adm-maint-note-inp');
    if (noteInp) {
      state.studioBroadcast = {
        enabled: Boolean(state.studioBroadcast?.enabled),
        text: state.studioBroadcast?.text || '',
        updatedAt: state.studioBroadcast?.updatedAt || Date.now(),
        maintenanceNote: String(noteInp.value || '').trim()
      };
      try {
        localStorage.setItem('as_studio_broadcast_2026', JSON.stringify(state.studioBroadcast));
      } catch {}
    }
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
    const paddedKey = `${y}-${String(monthNum).padStart(2, '0')}`;
    let nextLocked = false;

    if (Array.isArray(state.lockedMonths)) {
      const exists = state.lockedMonths.includes(key) || state.lockedMonths.includes(paddedKey);
      nextLocked = !exists;
      if (nextLocked) {
        const usePadded = state.lockedMonths.some(k => /^\d{4}-0\d$/.test(String(k)));
        state.lockedMonths.push(usePadded ? paddedKey : key);
      } else {
        state.lockedMonths = state.lockedMonths.filter(k => k !== key && k !== paddedKey);
      }
    } else {
      if (!state.lockedMonths || typeof state.lockedMonths !== 'object') {
        state.lockedMonths = {};
      }
      const isCurLocked = Boolean(state.lockedMonths[key] || state.lockedMonths[paddedKey]);
      nextLocked = !isCurLocked;
      if (nextLocked) {
        state.lockedMonths[key] = true;
        if (paddedKey !== key) state.lockedMonths[paddedKey] = true;
      } else {
        delete state.lockedMonths[key];
        delete state.lockedMonths[paddedKey];
      }
    }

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
    const keyword = String(kwEl?.value || '').trim();
    const color = String(hexEl?.value || state.adminNewColorHex || '#f4c29f').trim() || '#f4c29f';
    if (!keyword) return showToast('Vui lòng nhập từ khóa địa điểm!', 'error');

    if (!Array.isArray(state.customColorRules)) state.customColorRules = [];
    state.customColorRules.unshift({
      id: 'rule_' + Date.now(),
      keyword,
      color
    });
    if (kwEl) kwEl.value = '';
    await pushAdminConfigToCloud();
    renderApp();
    showToast(`🎨 Đã thêm màu cho "${keyword}"!`);
  },
  updateColorRule(idx, field, val) {
    if (!Array.isArray(state.customColorRules) || !state.customColorRules[idx]) return;
    state.customColorRules[idx][field] = val;
    if (field === 'color') renderApp();
  },
  async removeColorRule(idx) {
    if (!Array.isArray(state.customColorRules) || !state.customColorRules[idx]) return;
    state.customColorRules.splice(idx, 1);
    await pushAdminConfigToCloud();
    renderApp();
    showToast('🗑️ Đã xóa quy tắc màu!');
  },
  async saveThemeConfig() {
    const primaryColor = document.getElementById('adm-th-primary')?.value || '#ea580c';
    const dangerColor = document.getElementById('adm-th-danger')?.value || '#dc2626';
    const secondaryColor = document.getElementById('adm-th-secondary')?.value || '#ffffff';
    const fontFamily = document.getElementById('adm-th-font')?.value || 'Be Vietnam Pro';
    const baseFontSize = document.getElementById('adm-th-size')?.value || '13';

    state.themeConfig = { primaryColor, dangerColor, secondaryColor, fontFamily, baseFontSize };
    try { localStorage.setItem('as_theme_config_2026', JSON.stringify(state.themeConfig)); } catch {}
    applyThemeConfigToDom();
    await pushAdminConfigToCloud();
    await logStudioActivity(`Cập nhật giao diện: ${fontFamily} (${baseFontSize}px)`);
    renderApp();
    showToast('Đã lưu & đồng bộ màu sắc + font chữ!');
  },
  async resetThemeConfig() {
    state.themeConfig = {
      primaryColor: '#ea580c',
      dangerColor: '#dc2626',
      secondaryColor: '#ffffff',
      fontFamily: 'Be Vietnam Pro',
      baseFontSize: '13'
    };
    try { localStorage.setItem('as_theme_config_2026', JSON.stringify(state.themeConfig)); } catch {}
    applyThemeConfigToDom();
    await pushAdminConfigToCloud();
    renderApp();
    showToast('Đã khôi phục màu sắc & font mặc định!');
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

/**
 * =========================================================================
 * TÍNH NĂNG 1: BÁO LỊCH BẬN CÁ NHÂN (isPersonalBusy: true)
 * Không hiện trong DS Show, CTP, Công nợ hay BXH — chỉ cảnh báo lịch cho team
 * (Đã nâng cấp ô chọn ngày 1 dòng DD/MM/YYYY + icon lịch chuẩn iOS)
 * =========================================================================
 */
function renderBusyModalHtml() {
  const bm = state.busyModal;
  if (!bm) return '';
  const uid = state.currentUserId;
  const startVal = bm.startDate || getTodayISO();
  const endVal = bm.endDate || startVal;
  const calIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-slate-400 shrink-0 pointer-events-none"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>`;

  const myBusyList = (state.shows || [])
    .filter(s => s && s.isPersonalBusy && !s.isCancelled && s.ownerId === uid)
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

  return `
    <div onclick="busyActions.closeModal()" style="font-family: var(--app-font);" class="as-backdrop-anim fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 tabular-nums">
      <div onclick="event.stopPropagation()" style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.55);" class="as-sheet-slide-up w-full max-w-md rounded-t-[26px] sm:rounded-[22px] flex flex-col max-h-[88dvh] overflow-hidden text-[12px]">
        <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="flex items-center justify-between px-5 py-3.5 border-b shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span style="background: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%);" class="px-2.5 py-1 rounded-full text-white text-[9.5px] font-extrabold uppercase shrink-0">BÁO BẬN</span>
            <div class="min-w-0">
              <h3 class="font-extrabold text-[14.5px] truncate">Lịch bận cá nhân</h3>
              <p style="color: var(--text-secondary);" class="text-[10.5px] truncate">Không hiện DS Show • Không tính CTP &amp; Công nợ</p>
            </div>
          </div>
          <button type="button" onclick="busyActions.closeModal()" style="background-color: var(--bg-surface); color: var(--text-secondary);" class="w-8 h-8 rounded-full border-0 text-xs font-bold inline-flex items-center justify-center cursor-pointer shrink-0">✕</button>
        </div>

        <div class="p-4 sm:p-5 space-y-3.5 overflow-y-auto custom-scroll flex-1">
          <div class="grid grid-cols-2 gap-2.5">
            <label title="Chọn ngày bắt đầu" style="background-color: var(--bg-subtle);" class="relative flex items-center justify-between h-11 px-3 rounded-[12px] min-w-0 cursor-pointer select-none">
              <span class="min-w-0">
                <span style="color: var(--text-muted);" class="block text-[9px] font-extrabold uppercase leading-none">Từ ngày</span>
                <span id="busy-start-dmy" style="color: var(--text-primary);" class="text-[12px] font-extrabold tracking-tight tabular-nums whitespace-nowrap">${escapeHtml(formatIsoToDmyStr(startVal))}</span>
              </span>
              ${calIconSvg}
              <input
                id="busy-start-inp"
                type="date"
                value="${escapeHtml(startVal)}"
                onchange="const p=this.value.split('-');const el=document.getElementById('busy-start-dmy');if(el&&p.length===3)el.textContent=p[2]+'/'+p[1]+'/'+p[0];"
                class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>
            <label title="Chọn ngày kết thúc" style="background-color: var(--bg-subtle);" class="relative flex items-center justify-between h-11 px-3 rounded-[12px] min-w-0 cursor-pointer select-none">
              <span class="min-w-0">
                <span style="color: var(--text-muted);" class="block text-[9px] font-extrabold uppercase leading-none">Đến ngày</span>
                <span id="busy-end-dmy" style="color: var(--text-primary);" class="text-[12px] font-extrabold tracking-tight tabular-nums whitespace-nowrap">${escapeHtml(formatIsoToDmyStr(endVal))}</span>
              </span>
              ${calIconSvg}
              <input
                id="busy-end-inp"
                type="date"
                value="${escapeHtml(endVal)}"
                onchange="const p=this.value.split('-');const el=document.getElementById('busy-end-dmy');if(el&&p.length===3)el.textContent=p[2]+'/'+p[1]+'/'+p[0];"
                class="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </label>
          </div>

          <div class="space-y-1.5">
            <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Lý do ngắn (tùy chọn)</label>
            <input id="busy-reason-inp" type="text" value="${escapeHtml(bm.reason || '')}" placeholder="VD: Bận việc gia đình, khám sức khỏe..." style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 rounded-[12px] border-0 text-[12px] font-semibold focus:outline-none" />
          </div>

          <label style="color: var(--text-secondary);" class="flex items-center gap-2 text-[11.5px] cursor-pointer select-none">
            <input id="busy-private-chk" type="checkbox" ${bm.isPrivate ? 'checked' : ''} class="rounded accent-rose-600" />
            <span>Chế độ riêng tư (team chỉ thấy <b style="color: var(--text-primary);">"Bận cá nhân"</b>)</span>
          </label>

          <button type="button" onclick="busyActions.submitBusy()" style="background: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%);" class="w-full h-10 rounded-[12px] border-0 text-white font-extrabold text-[12px] cursor-pointer transition">
            Lưu lịch bận cá nhân
          </button>

          <div style="border-color: var(--border-subtle);" class="pt-3 border-t space-y-2">
            <div style="color: var(--text-muted);" class="text-[10.5px] font-extrabold uppercase tracking-wider">Lịch bận của bạn (${myBusyList.length})</div>
            ${myBusyList.length === 0 ? `
              <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="py-4 text-center text-[11.5px] rounded-[14px]">Bạn chưa đánh dấu ngày bận nào.</div>
            ` : myBusyList.map(item => `
              <div style="background-color: var(--danger-soft);" class="px-3.5 py-2.5 rounded-[14px] flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-extrabold text-[12px] truncate">${escapeHtml(formatDayMonth(item.startDate))}${item.endDate && item.endDate !== item.startDate ? ` → ${escapeHtml(formatDayMonth(item.endDate))}` : ''}</div>
                  <div style="color: var(--danger);" class="text-[11px] font-medium truncate">${escapeHtml(item.busyReason || 'Bận cá nhân')}${item.isPrivateBusy ? ' · Riêng tư' : ''}</div>
                </div>
                <button type="button" onclick="busyActions.removeBusy('${escapeHtml(item.id)}')" style="background-color: var(--bg-surface); color: var(--danger);" class="h-7 px-3 rounded-[9px] border-0 text-[10.5px] font-bold shrink-0 cursor-pointer">Gỡ</button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

window.busyActions = {
  openModal(dateStr = '') {
    const d = dateStr || getTodayISO();
    state.busyModal = { startDate: d, endDate: d, reason: '', isPrivate: false };
    renderApp();
  },
  closeModal() {
    state.busyModal = null;
    renderApp();
  },
  async submitBusy() {
    const startDate = document.getElementById('busy-start-inp')?.value || getTodayISO();
    const endDateRaw = document.getElementById('busy-end-inp')?.value || startDate;
    const endDate = endDateRaw < startDate ? startDate : endDateRaw;
    const reason = (document.getElementById('busy-reason-inp')?.value || '').trim();
    const isPrivate = Boolean(document.getElementById('busy-private-chk')?.checked);
    const uid = state.currentUserId;
    const me = getMember(uid);

    const newBusy = {
      id: 'busy_' + Date.now(),
      stt: 0,
      location: isPrivate ? 'BẬN' : (reason ? `BẬN: ${reason}` : 'BẬN'),
      busyReason: reason || 'Bận cá nhân',
      isPrivateBusy: isPrivate,
      isPersonalBusy: true,
      isHold: true,
      hidePartner: true,
      startDate,
      endDate,
      activeDates: expandContiguousDates(startDate, endDate),
      memberIds: [uid],
      ownerId: uid,
      creatorId: uid,
      color: '#fee2e2',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    state.shows.push(newBusy);
    state.busyModal = { startDate: getTodayISO(), endDate: getTodayISO(), reason: '', isPrivate: false };
    await syncShowsToCloud();
    await logStudioActivity(`${me.name} báo bận (${formatDayMonth(startDate)})`);
    renderApp();
    showToast('🚫 Đã lưu lịch bận cá nhân!');
  },
  async removeBusy(id) {
    if (!id) return;
    state.shows = state.shows.filter(s => s && s.id !== id);
    await syncShowsToCloud();
    renderApp();
    showToast('🗑️ Đã gỡ lịch bận cá nhân!');
  }
};

/**
 * =========================================================================
 * TÍNH NĂNG 2: BÀN GIAO THÔNG TIN SHOW (COPY & SHARE ZALO 1 CHẠM)
 * Fix QA: Ưu tiên show chính thức gần nhất từ hôm nay trở đi, đẩy lịch giữ chỗ xuống cuối
 * =========================================================================
 */
function getSortedHandoverShows() {
  const todayIso = getTodayISO();
  const list = (state.shows || []).filter(s => s && !s.isCancelled && !s.isPersonalBusy && s.startDate);
  const upcomingOfficial = list
    .filter(s => !s.isHold && (s.endDate || s.startDate) >= todayIso)
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
  const pastOfficial = list
    .filter(s => !s.isHold && (s.endDate || s.startDate) < todayIso)
    .sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));
  const holds = list
    .filter(s => s.isHold)
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
  return [...upcomingOfficial, ...pastOfficial, ...holds];
}

function buildHandoverText(sh, extra = {}) {
  if (!sh) return '';
  const partner = getVisiblePartnerText(sh);
  const owner = getMember(sh.ownerId);
  const dateLabel = formatBillShowDateRange(sh);
  const ownerInCrew = Array.isArray(sh.memberIds) && sh.memberIds.includes(sh.ownerId);
  const leadMem = extra.leadId ? getMember(extra.leadId) : null;
  const leadPhone = extra.leadId ? (state.memberProfiles?.[extra.leadId]?.phone || '') : '';

  const crewLines = (sh.memberIds || []).map((mid, i) => {
    const m = getMember(mid);
    const p = state.memberProfiles?.[mid] || {};
    const roles = Array.isArray(sh.roles?.[mid]) ? sh.roles[mid].filter(Boolean).join(', ') : '';
    const phone = p.phone ? ` · ${p.phone}` : '';
    const leadTag = extra.leadId && mid === extra.leadId ? ' [LEAD]' : '';
    return `${i + 1}. ${m.name}${leadTag}${roles ? ` — ${roles}` : ''}${phone}`;
  });
  (sh.externalCrew || []).forEach((ext, j) => {
    const extName = String(ext?.name || '').trim() || `NS ${j + 1}`;
    const roles = Array.isArray(ext?.roles) ? ext.roles.filter(Boolean).join(', ') : '';
    crewLines.push(`${(sh.memberIds || []).length + j + 1}. CTV ${extName}${roles ? ` — ${roles}` : ''}`);
  });

  const locationDisplay = extra.meetingPlace || sh.location || '';
  const contactText = [extra.contactName, extra.contactPhone].filter(Boolean).join(' · ');

  const lines = [
    `📌 BÀN GIAO SHOW: ${String(sh.location || '').toUpperCase()}${partner ? ` (${partner})` : ''}`,
    `🗓 Ngày: ${dateLabel}${extra.callTime ? ` • Giờ có mặt: ${extra.callTime}` : ''}`,
    locationDisplay ? `📍 Địa điểm: ${locationDisplay}` : '',
    contactText ? `☎️ Liên hệ: ${contactText}` : '',
    `👤 Chủ show: ${owner.name}${ownerInCrew ? '' : ' (không đi show)'}`,
    (!ownerInCrew && leadMem) ? `🎯 Phụ trách Lead: ${leadMem.name}${leadPhone ? ` · ${leadPhone}` : ''}` : (leadMem && extra.leadId !== sh.ownerId ? `🎯 Phụ trách Lead: ${leadMem.name}${leadPhone ? ` · ${leadPhone}` : ''}` : ''),
    '────────────────────',
    '👥 EKIP & NHIỆM VỤ:',
    ...(crewLines.length ? crewLines : ['- Chưa phân công']),
    extra.note ? `\n📝 Ghi chú:\n${extra.note}` : ''
  ];
  return lines.filter(Boolean).join('\n');
}

function renderHandoverModalHtml() {
  const hm = state.handoverModal;
  if (!hm) return '';
  const activeShows = getSortedHandoverShows();
  const selectedShow = activeShows.find(s => s.id === hm.showId) || activeShows[0] || null;
  const savedBrief = selectedShow?.handoverBrief || {};

  const ownerInCrew = Boolean(selectedShow && Array.isArray(selectedShow.memberIds) && selectedShow.memberIds.includes(selectedShow.ownerId));
  const crewList = (selectedShow?.memberIds || []).map(mid => getMember(mid));

  const callTime = hm.callTime ?? savedBrief.callTime ?? '';
  const meetingPlace = hm.meetingPlace ?? savedBrief.meetingPlace ?? selectedShow?.location ?? '';
  const contactName = hm.contactName ?? savedBrief.contactName ?? '';
  const contactPhone = hm.contactPhone ?? savedBrief.contactPhone ?? '';
  const leadId = hm.leadId ?? savedBrief.leadId ?? (ownerInCrew ? selectedShow.ownerId : '');
  const note = hm.note ?? savedBrief.note ?? '';
  const previewText = selectedShow ? buildHandoverText(selectedShow, { callTime, meetingPlace, contactName, contactPhone, leadId, note }) : '';

  return `
    <div onclick="handoverActions.closeModal()" style="font-family: var(--app-font);" class="as-backdrop-anim fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 tabular-nums">
      <div onclick="event.stopPropagation()" style="background-color: var(--bg-elevated); color: var(--text-primary); box-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.55);" class="as-sheet-slide-up w-full max-w-md rounded-t-[26px] sm:rounded-[22px] flex flex-col max-h-[90dvh] overflow-hidden text-[12px]">
        <div style="background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="flex items-center justify-between px-5 py-3.5 border-b shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span style="background: var(--accent-grad);" class="px-2.5 py-1 rounded-full text-[9.5px] font-extrabold text-white uppercase shrink-0">BÀN GIAO</span>
            <div class="min-w-0">
              <h3 class="font-extrabold text-[14.5px] truncate">Bàn giao show</h3>
              <p style="color: var(--text-secondary);" class="text-[10.5px] truncate">Giờ có mặt, địa điểm/Maps, liên hệ, Lead &amp; ekip</p>
            </div>
          </div>
          <button type="button" onclick="handoverActions.closeModal()" style="background-color: var(--bg-surface); color: var(--text-secondary);" class="w-8 h-8 rounded-full border-0 text-xs font-bold inline-flex items-center justify-center cursor-pointer shrink-0">✕</button>
        </div>

        <div class="p-4 sm:p-5 space-y-3 overflow-y-auto custom-scroll flex-1">
          ${activeShows.length === 0 ? `
            <div style="background-color: var(--bg-subtle); color: var(--text-muted);" class="py-8 text-center text-[12px] rounded-[16px]">Chưa có show nào để bàn giao.</div>
          ` : `
            ${hm.lockedShow ? `
              <div style="background-color: var(--bg-subtle);" class="px-3.5 py-2.5 rounded-[12px] flex items-center justify-between gap-2 text-[12px]">
                <span class="font-extrabold truncate">${escapeHtml(selectedShow?.location || '')}</span>
                <span style="color: var(--accent);" class="font-bold shrink-0">${escapeHtml(formatDayMonth(selectedShow?.startDate))}</span>
              </div>
            ` : `
              <div class="space-y-1.5">
                <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Chọn show</label>
                <select onchange="handoverActions.selectShow(this.value)" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] border-0 text-[12px] font-bold focus:outline-none">
                  ${activeShows.map(s => `<option value="${escapeHtml(s.id)}" ${selectedShow?.id === s.id ? 'selected' : ''}>${escapeHtml(formatBillShowDateRange(s))} • ${escapeHtml(s.location)}${s.isHold ? ' [Giữ lịch]' : ''}</option>`).join('')}
                </select>
              </div>
            `}

            <div class="grid grid-cols-2 gap-2.5">
              <div class="space-y-1.5">
                <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Giờ có mặt</label>
                <input id="ho-call-time" type="text" value="${escapeHtml(callTime)}" oninput="handoverActions.updateField('callTime', this.value)" placeholder="VD: 06:30" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] border-0 text-[12px] font-semibold focus:outline-none" />
              </div>
              <div class="space-y-1.5">
                <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Lead${!ownerInCrew ? ' *' : ''}</label>
                <select onchange="handoverActions.updateField('leadId', this.value)" style="background-color: ${!ownerInCrew ? 'var(--warning-soft)' : 'var(--bg-subtle)'}; color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] border-0 text-[12px] font-bold focus:outline-none">
                  <option value="" ${!leadId ? 'selected' : ''}>-- Chọn người lead --</option>
                  ${crewList.map(m => `<option value="${escapeHtml(m.id)}" ${leadId === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="space-y-1.5">
              <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Địa điểm / Link Google Maps</label>
              <input id="ho-meeting-place" type="text" value="${escapeHtml(meetingPlace)}" oninput="handoverActions.updateField('meetingPlace', this.value)" placeholder="Nhập địa điểm có mặt" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3.5 rounded-[12px] border-0 text-[12px] font-semibold focus:outline-none" />
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <div class="space-y-1.5">
                <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Người liên hệ</label>
                <input id="ho-contact-name" type="text" value="${escapeHtml(contactName)}" oninput="handoverActions.updateField('contactName', this.value)" placeholder="VD: Anh Minh (BTC)" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] border-0 text-[12px] font-semibold focus:outline-none" />
              </div>
              <div class="space-y-1.5">
                <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">SĐT liên hệ</label>
                <input id="ho-contact-phone" type="tel" value="${escapeHtml(contactPhone)}" oninput="handoverActions.updateField('contactPhone', this.value)" placeholder="09xx xxx xxx" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full h-10 px-3 rounded-[12px] border-0 text-[12px] font-semibold focus:outline-none" />
              </div>
            </div>

            <div class="space-y-1.5">
              <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Ghi chú (thiết bị / trang phục)</label>
              <textarea id="ho-note" rows="2" oninput="handoverActions.updateField('note', this.value)" placeholder="VD: Mang thêm mic không dây, áo đen..." style="background-color: var(--bg-subtle); color: var(--text-primary);" class="w-full p-3 rounded-[12px] border-0 text-[12px] focus:outline-none">${escapeHtml(note)}</textarea>
            </div>

            <div class="space-y-1.5">
              <label style="color: var(--text-muted);" class="block text-[10.5px] font-extrabold uppercase tracking-wider">Bản xem trước tin nhắn</label>
              <pre id="ho-preview-pre" style="background-color: var(--bg-subtle); color: var(--text-primary);" class="p-3 rounded-[14px] text-[11px] leading-relaxed whitespace-pre-wrap font-sans max-h-36 overflow-y-auto">${escapeHtml(previewText)}</pre>
            </div>
          `}
        </div>

        <div style="padding-bottom: max(12px, env(safe-area-inset-bottom)); background-color: var(--bg-subtle); border-color: var(--border-subtle);" class="px-4 sm:px-5 pt-3 border-t grid grid-cols-3 gap-2 shrink-0">
          <button type="button" onclick="handoverActions.copyPhonesOnly()" style="background-color: var(--bg-surface); color: var(--text-primary);" class="h-10 rounded-[12px] border-0 text-[11.5px] font-bold cursor-pointer">Copy SĐT</button>
          <button type="button" onclick="handoverActions.shareBrief()" style="background-color: var(--warning-soft); color: var(--warning);" class="h-10 rounded-[12px] border-0 text-[11.5px] font-extrabold cursor-pointer">Chia sẻ</button>
          <button type="button" onclick="handoverActions.saveAndCopy()" style="background: var(--accent-grad);" class="h-10 rounded-[12px] border-0 text-[11.5px] font-extrabold text-white cursor-pointer">Lưu &amp; Copy</button>
        </div>
      </div>
    </div>
  `;
}

window.handoverActions = {
  openModal(showId = '', lockedShow = false) {
    if (lockedShow) state.detailShowId = null;
    const activeShows = getSortedHandoverShows();
    const target = activeShows.find(s => s.id === showId) || activeShows[0] || null;
    const saved = target?.handoverBrief || {};
    const ownerInCrew = Boolean(target && Array.isArray(target.memberIds) && target.memberIds.includes(target.ownerId));
    const defaultLeadId = saved.leadId || (ownerInCrew ? target.ownerId : '');
    state.handoverModal = {
      showId: target?.id || '',
      lockedShow: Boolean(lockedShow && showId),
      callTime: saved.callTime || '',
      meetingPlace: saved.meetingPlace || '',
      contactName: saved.contactName || '',
      contactPhone: saved.contactPhone || '',
      leadId: ownerInCrew ? defaultLeadId : (saved.leadId && (target?.memberIds || []).includes(saved.leadId) ? saved.leadId : ''),
      note: saved.note || ''
    };
    renderApp();
  },
  closeModal() {
    state.handoverModal = null;
    renderApp();
  },
  selectShow(showId) {
    const sh = (state.shows || []).find(s => s && s.id === showId);
    const saved = sh?.handoverBrief || {};
    const ownerInCrew = Boolean(sh && Array.isArray(sh.memberIds) && sh.memberIds.includes(sh.ownerId));
    const defaultLeadId = saved.leadId || (ownerInCrew ? sh.ownerId : '');
    state.handoverModal = {
      showId,
      lockedShow: false,
      callTime: saved.callTime || '',
      meetingPlace: saved.meetingPlace || '',
      contactName: saved.contactName || '',
      contactPhone: saved.contactPhone || '',
      leadId: ownerInCrew ? defaultLeadId : (saved.leadId && (sh?.memberIds || []).includes(saved.leadId) ? saved.leadId : ''),
      note: saved.note || ''
    };
    renderApp();
  },
  updateField(field, val) {
    if (!state.handoverModal) return;
    state.handoverModal[field] = val;
    const sh = (state.shows || []).find(s => s && s.id === state.handoverModal.showId);
    const pre = document.getElementById('ho-preview-pre');
    if (sh && pre) pre.textContent = buildHandoverText(sh, state.handoverModal);
  },
  async saveAndCopy() {
    const hm = state.handoverModal;
    if (!hm?.showId) return;
    const sh = (state.shows || []).find(s => s && s.id === hm.showId);
    if (!sh) return;
    sh.handoverBrief = {
      callTime: hm.callTime || '',
      meetingPlace: hm.meetingPlace || '',
      contactName: hm.contactName || '',
      contactPhone: hm.contactPhone || '',
      leadId: hm.leadId || '',
      note: hm.note || '',
      updatedAt: Date.now()
    };
    const txt = buildHandoverText(sh, sh.handoverBrief);
    try { await syncShowsToCloud(); } catch {}
    try {
      await navigator.clipboard.writeText(txt);
      showToast('✅ Đã lưu & copy nội dung bàn giao gửi Zalo!');
    } catch {
      showToast('Đã lưu bàn giao! Anh copy trong khung xem trước nhé.');
    }
  },
  async shareBrief() {
    const hm = state.handoverModal;
    const sh = hm?.showId ? (state.shows || []).find(s => s && s.id === hm.showId) : null;
    if (!sh) return;
    const txt = buildHandoverText(sh, hm);
    if (navigator.share) {
      try {
        await navigator.share({ title: `Bàn giao show ${sh.location}`, text: txt });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    this.saveAndCopy();
  },
  async copyPhonesOnly() {
    const hm = state.handoverModal;
    const sh = hm?.showId ? (state.shows || []).find(s => s && s.id === hm.showId) : null;
    if (!sh) return;
    const phones = [
      hm.contactPhone || '',
      ...(sh.memberIds || []).map(mid => state.memberProfiles?.[mid]?.phone || '')
    ].filter(Boolean);
    if (!phones.length) return showToast('Chưa có SĐT nào để copy!', 'error');
    try {
      await navigator.clipboard.writeText(phones.join(', '));
      showToast(`📋 Đã copy ${phones.length} SĐT!`);
    } catch {
      showToast('Không thể copy tự động!', 'error');
    }
  }
};

if (!state._homeBootApplied) {
  state._homeBootApplied = true;
  state.activeTab = 'home';
}

applyThemeConfigToDom();
initPullToRefresh();
initAuthListener(
  () => {
    applyThemeConfigToDom();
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

(() => {
  let lastCtpY = 0;
  let ctpTicking = false;

  document.addEventListener('scroll', (e) => {
    const el = e.target;
    if (!el || el.id !== 'ctp-shows-scroll-list' || state.activeTab !== 'ctp') return;
    if (ctpTicking) return;
    ctpTicking = true;

    window.requestAnimationFrame(() => {
      const curY = el.scrollTop || 0;
      const delta = curY - lastCtpY;

      if (curY <= 16) {
        document.body.classList.remove('as-ctp-nav-hidden');
      } else if (delta > 6) {
        document.body.classList.add('as-ctp-nav-hidden');
      } else if (delta < -6) {
        document.body.classList.remove('as-ctp-nav-hidden');
      }

      lastCtpY = curY;
      ctpTicking = false;
    });
  }, { capture: true, passive: true });
})();
