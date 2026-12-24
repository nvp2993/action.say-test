import { state } from '../state/store.js';
import {
  escapeHtml,
  getMember,
  getTodayISO,
  formatDayMonth,
  getShowActiveDates
} from '../utils/helpers.js';
import { getActiveNonCancelledShows, getVisiblePartnerText } from '../services/show.service.js';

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

function readSavedAvatarsMap() {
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

function normalizeDobDayMonth(dobRaw) {
  const s = String(dobRaw || '').trim();
  if (!s) return '';
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
  if (dmy) return `${String(dmy[1]).padStart(2, '0')}/${String(dmy[2]).padStart(2, '0')}`;
  const iso = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (iso) return `${String(iso[3]).padStart(2, '0')}/${String(iso[2]).padStart(2, '0')}`;
  return '';
}

function getTodayBirthdayMembers(todayIso, members) {
  const parts = String(todayIso || '').split('-');
  if (parts.length !== 3) return [];
  const todayDm = `${parts[2]}/${parts[1]}`;
  return (members || []).filter(m => {
    if (!m) return false;
    const prof = state.memberProfiles?.[m.id] || {};
    return normalizeDobDayMonth(prof.dob || m.dob || '') === todayDm;
  });
}

function readBirthdayWidgetState(dayKey) {
  try {
    const raw = JSON.parse(localStorage.getItem(`as_birthday_widget_${dayKey}`) || '{}') || {};
    return {
      candlesLit: raw.candlesLit !== false,
      reactions: {
        '🎂': Number(raw.reactions?.['🎂']) || 0,
        '🍻': Number(raw.reactions?.['🍻']) || 0,
        '🔥': Number(raw.reactions?.['🔥']) || 0,
        '💸': Number(raw.reactions?.['💸']) || 0
      },
      myReacted: raw.myReacted && typeof raw.myReacted === 'object' ? raw.myReacted : {},
      wishes: Array.isArray(raw.wishes) ? raw.wishes : []
    };
  } catch {
    return {
      candlesLit: true,
      reactions: { '🎂': 0, '🍻': 0, '🔥': 0, '💸': 0 },
      myReacted: {},
      wishes: []
    };
  }
}

function writeBirthdayWidgetState(dayKey, next) {
  try {
    localStorage.setItem(`as_birthday_widget_${dayKey}`, JSON.stringify(next));
  } catch {}
}

if (typeof window !== 'undefined' && !window.__asHomeBirthdayWidgetBound) {
  window.__asHomeBirthdayWidgetBound = true;
  window.asHomeBirthdayActions = {
    toggleCandles(dayKey) {
      const cur = readBirthdayWidgetState(dayKey);
      cur.candlesLit = !cur.candlesLit;
      writeBirthdayWidgetState(dayKey, cur);
      if (window.appActions?.renderApp) window.appActions.renderApp();
      else if (typeof window.renderApp === 'function') window.renderApp();
    },
    toggleReact(dayKey, emoji) {
      const cur = readBirthdayWidgetState(dayKey);
      if (cur.myReacted[emoji]) {
        cur.myReacted[emoji] = false;
        cur.reactions[emoji] = Math.max(0, (Number(cur.reactions[emoji]) || 0) - 1);
      } else {
        cur.myReacted[emoji] = true;
        cur.reactions[emoji] = (Number(cur.reactions[emoji]) || 0) + 1;
      }
      writeBirthdayWidgetState(dayKey, cur);
      if (window.appActions?.renderApp) window.appActions.renderApp();
      else if (typeof window.renderApp === 'function') window.renderApp();
    },
    sendWish(dayKey, uid) {
      const inp = document.getElementById('as-home-bday-wish-input');
      const txt = String(inp?.value || '').trim();
      if (!txt) return;
      const actor = getMember(uid)?.name || 'Ekip';
      const cur = readBirthdayWidgetState(dayKey);
      cur.wishes = [{ actor, text: txt }, ...(cur.wishes || [])].slice(0, 8);
      writeBirthdayWidgetState(dayKey, cur);
      if (inp) inp.value = '';
      if (window.appActions?.renderApp) window.appActions.renderApp();
      else if (typeof window.renderApp === 'function') window.renderApp();
    }
  };
}

function renderBirthdayHomeWidgetHtml({ todayIso, uid, members, savedAvatars, isDark }) {
  const bdayMembers = getTodayBirthdayMembers(todayIso, members);
  if (!bdayMembers.length) return '';

  const activeIdx = Math.min(Math.max(0, Number(state.homeBirthdayIdx) || 0), bdayMembers.length - 1);
  const person = bdayMembers[activeIdx];
  const isSelf = person.id === uid;
  const prof = state.memberProfiles?.[person.id] || {};
  const fullName = (state.officialLegalNames?.[person.id] || prof.fullName || person.name || '').trim().toUpperCase();
  const av = prof.avatarUrl || prof.avatar || savedAvatars[person.id] || '';
  const dayKey = `${todayIso}_${person.id}`;
  const bState = readBirthdayWidgetState(dayKey);
  const dobLabel = formatDayMonth(todayIso);

  const cardBg = isDark
    ? 'radial-gradient(circle at 82% 28%, rgba(251, 146, 60, 0.24), transparent 52%), linear-gradient(155deg, #231822 0%, #16161d 58%, #1d151b 100%)'
    : 'radial-gradient(circle at 82% 28%, rgba(251, 191, 36, 0.30), transparent 54%), linear-gradient(155deg, #fff7eb 0%, #fffdf9 58%, #fff1f2 100%)';

  return `
    <section
      class="relative overflow-hidden rounded-[22px] p-4 sm:p-5 border"
      style="background: ${cardBg}; border-color: ${isDark ? 'rgba(251,146,60,0.24)' : 'rgba(234,88,12,0.18)'}; box-shadow: var(--shadow-card);"
    >
      <span aria-hidden="true" class="pointer-events-none select-none absolute -top-4 -right-4 text-[84px] font-black tracking-tighter leading-none rotate-[14deg]" style="color:${isDark ? 'rgba(255,255,255,0.035)' : 'rgba(234,88,12,0.05)'};">HBD</span>

      <div class="relative z-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4 items-center">
        <div class="flex items-center gap-3.5 min-w-0">
          <div
            onclick="window.asHomeBirthdayActions && window.asHomeBirthdayActions.toggleCandles('${escapeHtml(dayKey)}')"
            title="Chạm để thổi / thắp nến"
            class="relative w-16 h-16 rounded-[18px] p-[2.5px] shrink-0 cursor-pointer select-none"
            style="background: var(--accent-grad);"
          >
            <div class="w-full h-full rounded-[15.5px] overflow-hidden flex items-center justify-center text-white font-black text-base" style="background-color: var(--hero-bg);">
              ${av
                ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(person.name)}" class="w-full h-full object-cover block" />`
                : escapeHtml(getMemberInitials(person))
              }
            </div>
            <span class="absolute -bottom-1.5 -right-1.5 px-1.5 py-[1px] rounded-full text-[10px] shadow-sm" style="background-color: var(--bg-elevated);">
              ${bState.candlesLit ? '🎂' : '💨'}
            </span>
          </div>

          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-2.5 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider" style="background-color: var(--accent-soft); color: var(--accent);">
                ${isSelf ? '🎂 Sinh nhật của bạn' : '🎉 Sinh nhật đồng đội'} · ${escapeHtml(dobLabel)}
              </span>
              ${bdayMembers.length > 1 ? bdayMembers.map((bm, i) => `
                <button
                  type="button"
                  onclick="state.homeBirthdayIdx=${i}; window.appActions?.renderApp ? window.appActions.renderApp() : (window.renderApp && window.renderApp());"
                  class="px-2 py-0.5 rounded-full text-[9.5px] font-bold border-0 cursor-pointer"
                  style="background:${i === activeIdx ? 'var(--hero-bg)' : 'var(--bg-subtle)'}; color:${i === activeIdx ? '#fff' : 'var(--text-secondary)'};"
                >${escapeHtml(bm.name)}</button>
              `).join('') : ''}
            </div>

            <div class="text-[17px] sm:text-[19px] font-black tracking-tight uppercase truncate" style="color: var(--text-primary);">
              ${escapeHtml(fullName)}
            </div>
            <p class="text-[11.5px] leading-snug" style="color: var(--text-secondary);">
              ${isSelf
                ? 'Chúc bạn tuổi mới sức khỏe dồi dào, kèo show nổ rần rần — xem các react &amp; lời chúc từ ekip bên dưới!'
                : `Chúc ${escapeHtml(person.name)} tuổi mới bùng nổ show lớn, tay máy vững vàng — thả react hoặc gửi lời chúc ngay!`
              }
            </p>
          </div>
        </div>

        <div class="space-y-2 min-w-0">
          <div class="flex items-center justify-between gap-1.5 flex-wrap">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${['🎂', '🍻', '🔥', '💸'].map(emoji => {
                const cnt = Number(bState.reactions?.[emoji]) || 0;
                const active = Boolean(bState.myReacted?.[emoji]);
                return `
                  <button
                    type="button"
                    onclick="window.asHomeBirthdayActions && window.asHomeBirthdayActions.toggleReact('${escapeHtml(dayKey)}', '${emoji}')"
                    class="h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition active:scale-95"
                    style="background:${active ? 'var(--accent-soft)' : 'var(--bg-surface)'}; border:1px solid ${active ? 'var(--accent)' : 'var(--border-subtle)'}; color:${active ? 'var(--accent)' : 'var(--text-primary)'};"
                  >
                    <span>${emoji}</span><span>${cnt}</span>
                  </button>
                `;
              }).join('')}
            </div>

            <button
              type="button"
              onclick="window.asHomeBirthdayActions && window.asHomeBirthdayActions.toggleCandles('${escapeHtml(dayKey)}')"
              class="h-7 px-2.5 rounded-full text-[10.5px] font-bold border-0 cursor-pointer shrink-0"
              style="background-color: var(--bg-surface); color: var(--text-primary);"
            >${bState.candlesLit ? '💨 Thổi nến' : '🔥 Thắp nến'}</button>
          </div>

          ${!isSelf ? `
            <div class="flex items-center gap-1.5">
              <input
                id="as-home-bday-wish-input"
                type="text"
                placeholder="Gửi lời chúc ngắn cho ${escapeHtml(person.name)}..."
                onkeydown="if(event.key==='Enter'){event.preventDefault();window.asHomeBirthdayActions?.sendWish('${escapeHtml(dayKey)}','${escapeHtml(uid)}');}"
                class="flex-1 min-w-0 h-8 px-3 rounded-[11px] border-0 text-[11.5px] focus:outline-none"
                style="background-color: var(--bg-surface); color: var(--text-primary);"
              />
              <button
                type="button"
                onclick="window.asHomeBirthdayActions && window.asHomeBirthdayActions.sendWish('${escapeHtml(dayKey)}', '${escapeHtml(uid)}')"
                class="h-8 px-3 rounded-[11px] border-0 text-white font-extrabold text-[11px] cursor-pointer shrink-0"
                style="background: var(--accent-grad);"
              >Gửi 🎉</button>
            </div>
          ` : ''}

          ${bState.wishes.length > 0 ? `
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
              ${bState.wishes.slice(0, 3).map(w => `
                <span class="px-2.5 py-1 rounded-full text-[10px] whitespace-nowrap shrink-0" style="background-color: var(--bg-surface); color: var(--text-secondary);">
                  <b style="color: var(--accent);">${escapeHtml(w.actor)}:</b> ${escapeHtml(w.text)}
                </span>
              `).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    </section>
  `;
}

function formatDateRangeShort(sh) {
  const s = sh?.startDate || '';
  const e = sh?.endDate || s;
  if (!s) return '';
  if (!e || s === e) return formatDayMonth(s);
  const sp = String(s).split('-');
  const ep = String(e).split('-');
  if (sp.length === 3 && ep.length === 3 && sp[1] === ep[1]) {
    return `${Number(sp[2])}–${Number(ep[2])}/${Number(sp[1])}`;
  }
  return `${formatDayMonth(s)} – ${formatDayMonth(e)}`;
}

function getDaysUntil(fromIso, toIso) {
  if (!fromIso || !toIso) return 0;
  const a = new Date(`${fromIso}T00:00:00`);
  const b = new Date(`${toIso}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

function cleanHoldTitle(loc) {
  return String(loc || '').replace(/^⏳\s*GIỮ LỊCH:\s*/i, '').trim();
}

/**
 * Xác định chủ đề dịp đặc biệt cho thẻ Ngày trống trên Trang chủ
 * Đọc từ cài đặt Admin (Cloud) hoặc localStorage; nếu là 'auto' thì tự chọn theo tháng
 */
function resolveHomeSeasonTheme(selectedIso) {
  let raw = state.studioBroadcast?.homeSeasonTheme || state.themeConfig?.homeSeasonTheme || '';
  if (!raw) {
    try {
      raw = localStorage.getItem('as_home_season_theme_2026') || 'auto';
    } catch {
      raw = 'auto';
    }
  }
  if (raw !== 'auto') return raw;
  const month = Number(String(selectedIso || '').split('-')[1]) || (new Date().getMonth() + 1);
  if (month === 1 || month === 2) return 'tet';
  if (month >= 6 && month <= 8) return 'summer';
  if (month === 9) return 'midautumn';
  if (month === 10) return 'halloween';
  if (month === 12) return 'christmas';
  return 'none';
}

const SEASON_KEYFRAMES_STYLE = `
  <style>
    @keyframes asSosPulse {
      0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.32), 0 8px 20px -10px rgba(220, 38, 38, 0.45); }
      50% { transform: scale(1.015); box-shadow: 0 0 0 6px rgba(220, 38, 38, 0), 0 10px 24px -10px rgba(220, 38, 38, 0.55); }
    }
    @keyframes asSosBeacon {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(1.2); }
    }
    @keyframes asSeasonDrift {
      0% { transform: translate3d(0, -18px, 0) rotate(0deg); opacity: 0; }
      15% { opacity: 0.95; }
      85% { opacity: 0.9; }
      100% { transform: translate3d(-22px, 250px, 0) rotate(200deg); opacity: 0; }
    }
    @keyframes asSeasonRise {
      0% { transform: translate3d(0, 12px, 0) scale(0.8); opacity: 0; }
      20% { opacity: 1; }
      85% { opacity: 0.7; }
      100% { transform: translate3d(14px, -155px, 0) scale(0.35); opacity: 0; }
    }
    @keyframes asSeasonSway {
      0%, 100% { transform: rotate(-3.5deg); }
      50% { transform: rotate(3.5deg); }
    }
    @keyframes asSeasonBob {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-6px); }
    }
    @keyframes asSeasonWave {
      0%, 100% { transform: translateX(0px); }
      50% { transform: translateX(-14px); }
    }
    @keyframes asSeasonBat {
      0%, 100% { transform: translate3d(0, 0, 0) rotate(-3deg); }
      50% { transform: translate3d(-10px, -6px, 0) rotate(4deg); }
    }
    @keyframes asQuoteFloat {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-2px); }
    }
    @keyframes asTwinkle {
      0%, 100% { opacity: 0.45; transform: scale(0.92); }
      50% { opacity: 1; transform: scale(1.18); }
    }
    .as-sos-rescue-btn { animation: asSosPulse 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
    .as-sos-beacon-dot { animation: asSosBeacon 1.4s ease-in-out infinite; }
    .as-season-particle { position: absolute; top: -12px; pointer-events: none; animation: asSeasonDrift linear infinite; }
    .as-season-ember { position: absolute; bottom: 14px; pointer-events: none; animation: asSeasonRise ease-out infinite; }
    .as-season-sway { transform-box: fill-box; transform-origin: top center; animation: asSeasonSway 4.2s ease-in-out infinite; }
    .as-season-bob { animation: asSeasonBob 3.6s ease-in-out infinite; }
    .as-season-wave { animation: asSeasonWave 6.4s ease-in-out infinite; }
    .as-season-bat { animation: asSeasonBat 4.8s ease-in-out infinite; }
    .as-quote-drift { animation: asQuoteFloat 3.6s ease-in-out infinite; }
    .as-twinkle-dot { animation: asTwinkle 2.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
    @media (prefers-reduced-motion: reduce) {
      .as-sos-rescue-btn, .as-sos-beacon-dot, .as-season-particle, .as-season-ember,
      .as-season-sway, .as-season-bob, .as-season-wave, .as-season-bat,
      .as-quote-drift, .as-twinkle-dot { animation: none !important; }
    }
  </style>
`;

/**
 * Lấy cấu hình nền, đồ họa SVG và hạt chuyển động cho 5 dịp lễ hội
 * Dùng chung cho cả ngày trống và ngày có show
 */
function getSeasonThemePreset(theme, selectedIso, isDark) {
  if (theme === 'none') return null;

  const presets = {
    christmas: {
      badge: `🎄 Noel · ${formatDayMonth(selectedIso)}`,
      title: 'Ngày trống',
      highlight: 'thơ mộng',
      accentColor: isDark ? '#fb923c' : '#ea580c',
      quotes: [
        'Khoảng lặng giữa những khung hình — tuyết rơi ngoài ô cửa, sạc lại pin chờ cú máy tiếp theo.',
        'Gió mùa lướt qua trường quay vắng — rủ ekip làm ly cà phê nóng, giữ nhịp cho cú bứt tốc kế tiếp.'
      ],
      bg: isDark
        ? 'linear-gradient(135deg, rgba(34, 34, 43, 0.96) 0%, rgba(18, 28, 45, 0.92) 55%, rgba(28, 22, 34, 0.96) 100%)'
        : 'linear-gradient(135deg, #eef1f5 0%, #e6edf5 58%, #f1ece8 100%)',
      particleType: 'fall',
      particleColor: isDark ? '#e2e8f0' : '#ffffff',
      particleShape: 'rounded-full',
      artSvg: `
        <svg viewBox="0 0 320 130" fill="none" class="pointer-events-none select-none absolute inset-x-2 sm:inset-x-auto sm:right-3 bottom-9 w-[calc(100%-16px)] sm:w-[270px] h-[92px] sm:h-auto z-0" preserveAspectRatio="xMidYMax meet">
          <path d="M0 116 Q85 96 175 108 T320 100 V130 H0 Z" fill="${isDark ? 'rgba(226,232,240,0.16)' : 'rgba(255,255,255,0.88)'}"/>
          <g transform="translate(36 46)">
            <path d="M4 38 L42 6 L80 38 Z" fill="${isDark ? '#991b1b' : '#dc2626'}"/>
            <rect x="12" y="38" width="60" height="36" rx="4" fill="${isDark ? '#272732' : '#ffffff'}"/>
            <rect class="as-twinkle-dot" x="21" y="47" width="14" height="14" rx="2.5" fill="#fbbf24"/>
            <rect class="as-twinkle-dot" x="49" y="47" width="14" height="14" rx="2.5" fill="#fbbf24" style="animation-delay:-1s;"/>
          </g>
          <g transform="translate(128 22)">
            <polygon points="44,2 47,10 56,10 49,15 51,23 44,18 37,23 39,15 32,10 41,10" fill="#fbbf24"/>
            <path d="M44 22 L16 58 H32 L10 88 H32 L6 112 H82 L56 88 H78 L56 58 H72 Z" fill="${isDark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.16)'}" stroke="${isDark ? 'rgba(52,211,153,0.45)' : 'rgba(5,150,105,0.32)'}" stroke-width="1.5"/>
            <circle class="as-twinkle-dot" cx="34" cy="54" r="3" fill="#f97316"/>
            <circle class="as-twinkle-dot" cx="56" cy="52" r="3" fill="#ef4444" style="animation-delay:-0.6s;"/>
            <circle class="as-twinkle-dot" cx="44" cy="96" r="3.2" fill="#fbbf24" style="animation-delay:-1.2s;"/>
          </g>
          <g transform="translate(226 52)">
            <circle cx="32" cy="54" r="20" fill="#ffffff"/>
            <circle cx="32" cy="30" r="13" fill="#ffffff"/>
            <path d="M20 22 H44 L41 12 H23 Z" fill="#dc2626"/>
            <polygon points="32,31 41,33 32,35" fill="#f97316"/>
          </g>
        </svg>
      `
    },

    tet: {
      badge: `🌼 Xuân An Khang · ${formatDayMonth(selectedIso)}`,
      title: 'Đón lộc',
      highlight: 'đầu xuân',
      accentColor: isDark ? '#fbbf24' : '#b91c1c',
      quotes: [
        'Cành mai vàng khoe sắc, nhâm nhi chén trà nóng — sẵn sàng rước kèo thơm cả năm hanh thông.',
        'Hoa mai nở rộ, lì xì đầy tay — chúc ekip năm mới bùng nổ show lớn, tài lộc dồi dào!'
      ],
      bg: isDark
        ? 'radial-gradient(circle at 86% 22%, rgba(245, 158, 11, 0.28), transparent 48%), linear-gradient(145deg, #2b0f12 0%, #1c0b0e 60%, #26160c 100%)'
        : 'radial-gradient(circle at 86% 22%, rgba(250, 204, 21, 0.34), transparent 50%), linear-gradient(145deg, #fef2f2 0%, #fffbeb 62%, #fef3c7 100%)',
      particleType: 'fall',
      particleColor: isDark ? '#fde047' : '#eab308',
      particleShape: 'rounded-full',
      artSvg: `
        <svg viewBox="0 0 560 190" fill="none" class="pointer-events-none select-none absolute inset-0 w-full h-full z-0" preserveAspectRatio="xMaxYMin slice">
          <circle cx="482" cy="74" r="56" fill="#dc2626" opacity="${isDark ? '0.30' : '0.16'}"/>
          <circle cx="482" cy="74" r="42" stroke="#f59e0b" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.55"/>
          <path d="M565 18 Q490 48 440 42 T348 82" stroke="${isDark ? '#78350f' : '#92400e'}" stroke-width="5" stroke-linecap="round"/>
          <path d="M462 43 Q430 74 398 92" stroke="${isDark ? '#78350f' : '#92400e'}" stroke-width="3" stroke-linecap="round"/>
          <path d="M512 32 Q502 68 486 96" stroke="${isDark ? '#78350f' : '#92400e'}" stroke-width="2.6" stroke-linecap="round"/>
          <g transform="translate(442 40)">
            <circle cx="0" cy="-7" r="5.5" fill="#facc15"/><circle cx="7" cy="-2" r="5.5" fill="#facc15"/>
            <circle cx="4" cy="6" r="5.5" fill="#facc15"/><circle cx="-4" cy="6" r="5.5" fill="#facc15"/>
            <circle cx="-7" cy="-2" r="5.5" fill="#facc15"/><circle cx="0" cy="0" r="3" fill="#ea580c"/>
          </g>
          <g transform="translate(384 62) scale(0.85)">
            <circle cx="0" cy="-7" r="5.5" fill="#fde047"/><circle cx="7" cy="-2" r="5.5" fill="#fde047"/>
            <circle cx="4" cy="6" r="5.5" fill="#fde047"/><circle cx="-4" cy="6" r="5.5" fill="#fde047"/>
            <circle cx="-7" cy="-2" r="5.5" fill="#fde047"/><circle cx="0" cy="0" r="3" fill="#dc2626"/>
          </g>
          <g transform="translate(506 42) scale(1.05)">
            <circle cx="0" cy="-7" r="5.5" fill="#facc15"/><circle cx="7" cy="-2" r="5.5" fill="#facc15"/>
            <circle cx="4" cy="6" r="5.5" fill="#facc15"/><circle cx="-4" cy="6" r="5.5" fill="#facc15"/>
            <circle cx="-7" cy="-2" r="5.5" fill="#facc15"/><circle cx="0" cy="0" r="3" fill="#ea580c"/>
          </g>
          <g class="as-season-sway" transform="translate(474 72)">
            <line x1="12" y1="0" x2="12" y2="18" stroke="#fbbf24" stroke-width="1.5"/>
            <rect x="0" y="18" width="24" height="34" rx="4" fill="#dc2626" stroke="#fde047" stroke-width="1.6"/>
            <text x="12" y="39" text-anchor="middle" fill="#fde047" font-size="9.5" font-weight="900">LỘC</text>
            <line x1="12" y1="52" x2="12" y2="70" stroke="#facc15" stroke-width="2"/>
          </g>
        </svg>
      `
    },

    midautumn: {
      badge: `🌕 Tết Trung Thu · ${formatDayMonth(selectedIso)}`,
      title: 'Đêm rằm',
      highlight: 'phá cỗ',
      accentColor: isDark ? '#fde047' : '#c2410c',
      quotes: [
        'Trăng rằm soi bóng gốc đa chú Cuội — nghỉ tay cắt miếng bánh nướng, pha ấm trà sen cùng anh em.',
        'Đèn ông sao rực sáng phố phường — trống lân rộn ràng, sạc đầy năng lượng cho mùa show cuối năm!'
      ],
      bg: isDark
        ? 'radial-gradient(circle at 82% 36%, rgba(253, 224, 71, 0.28), transparent 48%), radial-gradient(circle at 22% 88%, rgba(220, 38, 38, 0.22), transparent 48%), linear-gradient(155deg, #0d122c 0%, #1a183e 54%, #2c1824 100%)'
        : 'radial-gradient(circle at 82% 36%, rgba(251, 191, 36, 0.36), transparent 50%), linear-gradient(155deg, #e0e7ff 0%, #fef3c7 58%, #ffedd5 100%)',
      particleType: 'rise',
      particleColor: isDark ? '#fde047' : '#f97316',
      particleShape: 'rounded-full',
      artSvg: `
        <svg viewBox="0 0 560 190" fill="none" class="pointer-events-none select-none absolute inset-0 w-full h-full z-0" preserveAspectRatio="xMaxYMax slice">
          <circle cx="468" cy="74" r="66" fill="#fde047" opacity="${isDark ? '0.16' : '0.32'}"/>
          <circle cx="468" cy="74" r="48" fill="#fef08a" opacity="0.94"/>
          <g fill="${isDark ? '#1e1b4b' : '#92400e'}" opacity="0.62">
            <path d="M466 118 Q465 92 478 78 Q490 66 504 62 Q488 74 484 90 Q481 104 482 118 Z"/>
            <ellipse cx="496" cy="54" rx="22" ry="13"/>
            <ellipse cx="476" cy="60" rx="18" ry="11"/>
            <ellipse cx="508" cy="66" rx="14" ry="9"/>
            <path d="M482 68 Q480 86 483 102 M496 66 Q498 84 495 104" stroke="${isDark ? '#1e1b4b' : '#92400e'}" stroke-width="1.3" fill="none"/>
            <circle cx="458" cy="96" r="4.2"/>
            <path d="M453 114 Q454 102 462 102 Q466 108 465 116 H448 Q449 112 453 114 Z"/>
          </g>
          <path class="as-season-wave" d="M388 122 Q428 110 468 120 T552 116" stroke="${isDark ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.85)'}" stroke-width="7" stroke-linecap="round"/>
          <g class="as-season-sway" transform="translate(344 10)">
            <line x1="26" y1="-10" x2="26" y2="20" stroke="#fbbf24" stroke-width="1.6"/>
            <circle cx="26" cy="46" r="24" stroke="#fde047" stroke-width="1.4" opacity="0.72"/>
            <polygon points="26,20 32,38 51,38 36,49 41,68 26,57 11,68 16,49 1,38 20,38" fill="#dc2626" stroke="#fde047" stroke-width="2" stroke-linejoin="round"/>
            <circle class="as-twinkle-dot" cx="26" cy="46" r="5" fill="#fef08a"/>
            <line x1="26" y1="68" x2="26" y2="86" stroke="#facc15" stroke-width="2"/>
          </g>
          <g class="as-season-bob" transform="translate(394 126)">
            <path d="M16 14 Q34 0 56 14 Q34 28 16 14 Z" fill="#f97316" stroke="#fde047" stroke-width="1.5"/>
            <path d="M16 14 L2 4 L7 14 L2 24 Z" fill="#ef4444" stroke="#fde047" stroke-width="1.2"/>
            <path d="M32 6 Q38 14 32 22 M42 8 Q47 14 42 20" stroke="#fef08a" stroke-width="1.1" fill="none" opacity="0.75"/>
            <circle cx="48" cy="12" r="2" fill="#18181b"/>
          </g>
          <g class="as-season-sway" transform="translate(514 82)" style="animation-delay:-1.3s">
            <line x1="14" y1="-20" x2="14" y2="6" stroke="#fbbf24" stroke-width="1.3"/>
            <polygon points="14,6 26,14 26,38 14,46 2,38 2,14" fill="#b91c1c" stroke="#fde047" stroke-width="1.4"/>
            <rect x="7" y="16" width="14" height="20" rx="2" fill="#fef08a" opacity="0.85"/>
            <line x1="14" y1="46" x2="14" y2="62" stroke="#facc15" stroke-width="1.8"/>
          </g>
        </svg>
      `
    },

    halloween: {
      badge: `🦇 Halloween · ${formatDayMonth(selectedIso)}`,
      title: 'Đêm hội',
      highlight: 'trăng máu',
      accentColor: isDark ? '#fb923c' : '#c2410c',
      quotes: [
        'Không có show đêm nay — cẩn thận ra đường gặp deadline hóa trang đó nha anh em!',
        'Trick or Treat — bấm CỨU ĐÓI để gọi ngay một kèo thơm không bị hù.'
      ],
      bg: isDark
        ? 'radial-gradient(circle at 82% 30%, rgba(239, 68, 68, 0.34), transparent 46%), linear-gradient(155deg, #160c24 0%, #1c1026 54%, #2b1117 100%)'
        : 'radial-gradient(circle at 82% 30%, rgba(249, 115, 22, 0.34), transparent 48%), linear-gradient(155deg, #f3e8ff 0%, #ffedd5 60%, #fee2e2 100%)',
      particleType: 'rise',
      particleColor: isDark ? '#fb923c' : '#ea580c',
      particleShape: 'rounded-full',
      artSvg: `
        <svg viewBox="0 0 560 190" fill="none" class="pointer-events-none select-none absolute inset-0 w-full h-full z-0" preserveAspectRatio="xMaxYMax slice">
          <circle cx="462" cy="64" r="56" fill="#ea580c" opacity="0.22"/>
          <circle cx="462" cy="64" r="38" fill="#f97316" opacity="0.92"/>
          <g class="as-season-bat" fill="${isDark ? '#0b0612' : '#4c1d95'}">
            <path d="M362 52 Q370 43 378 52 Q386 43 394 52 Q383 55 378 60 Q373 55 362 52 Z"/>
            <path d="M408 32 Q414 26 420 32 Q426 26 432 32 Q424 34 420 38 Q416 34 408 32 Z"/>
          </g>
          <g fill="${isDark ? '#0f091a' : '#581c87'}" opacity="${isDark ? '0.96' : '0.45'}">
            <path d="M350 190 Q440 132 560 156 V190 Z"/>
            <rect x="424" y="106" width="16" height="58"/>
            <polygon points="420,106 432,76 444,106"/>
            <rect x="444" y="96" width="24" height="68"/>
            <polygon points="440,96 456,64 472,96"/>
            <rect x="472" y="114" width="18" height="50"/>
            <polygon points="468,114 481,88 494,114"/>
          </g>
          <rect class="as-twinkle-dot" x="453" y="114" width="6" height="10" rx="3" fill="#fde047"/>
          <rect class="as-twinkle-dot" x="429" y="122" width="5" height="8" rx="2.5" fill="#fb923c" style="animation-delay:-0.9s"/>
        </svg>
      `
    },

    summer: {
      badge: `🌴 Mùa Hè · ${formatDayMonth(selectedIso)}`,
      title: 'Hoàng hôn',
      highlight: 'biển gọi',
      accentColor: isDark ? '#fb923c' : '#ea580c',
      quotes: [
        'Trời xanh nắng vàng — trống lịch thì đi nạp vitamin Sea hoặc săn kèo resort Hồ Tràm, Phú Quốc!',
        'Mùa hè rực nắng — kiểm tra ND filter, sạc đầy pin flycam chờ show biển gọi tên.'
      ],
      bg: isDark
        ? 'radial-gradient(circle at 78% 45%, rgba(249, 115, 22, 0.34), transparent 48%), linear-gradient(155deg, #1e1633 0%, #2c182a 50%, #3b1e16 100%)'
        : 'radial-gradient(circle at 78% 45%, rgba(251, 146, 60, 0.35), transparent 50%), linear-gradient(155deg, #ffedd5 0%, #fef3c7 52%, #e0f2fe 100%)',
      particleType: 'rise',
      particleColor: isDark ? '#fde047' : '#f97316',
      particleShape: 'rounded-full',
      artSvg: `
        <svg viewBox="0 0 560 190" fill="none" class="pointer-events-none select-none absolute inset-0 w-full h-full z-0" preserveAspectRatio="xMaxYMax slice">
          <defs>
            <linearGradient id="asSummerSun" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#fde047"/>
              <stop offset="65%" stop-color="#f97316"/>
              <stop offset="100%" stop-color="#e11d48"/>
            </linearGradient>
          </defs>
          <circle cx="448" cy="108" r="48" fill="url(#asSummerSun)" opacity="0.92"/>
          <rect x="396" y="116" width="104" height="3" fill="${isDark ? '#2c182a' : '#ffedd5'}" opacity="0.55"/>
          <rect x="396" y="126" width="104" height="4" fill="${isDark ? '#2c182a' : '#ffedd5'}" opacity="0.65"/>
          <g fill="${isDark ? '#120a1c' : '#7c2d12'}" opacity="0.88">
            <path d="M532 162 Q518 112 496 74 L504 72 Q528 110 542 162 Z"/>
            <path d="M498 74 Q468 62 452 80 Q474 74 498 79 Z"/>
            <path d="M499 74 Q478 44 456 50 Q480 56 499 74 Z"/>
            <path d="M501 73 Q520 44 548 54 Q524 60 502 75 Z"/>
            <path d="M502 75 Q536 66 554 88 Q530 78 502 78 Z"/>
          </g>
          <path class="as-season-wave" d="M0 156 Q80 144 160 156 T320 156 T480 154 T560 156 V190 H0 Z" fill="#0284c7" opacity="0.34"/>
          <path class="as-season-wave" d="M0 168 Q90 158 180 168 T360 168 T560 166 V190 H0 Z" fill="#38bdf8" opacity="0.28" style="animation-delay:-2.5s"/>
        </svg>
      `
    }
  };

  return presets[theme] || presets.christmas;
}

function buildSeasonParticlesHtml(cfg, opacityScale = 1) {
  const particleCls = cfg.particleType === 'rise' ? 'as-season-ember' : 'as-season-particle';
  const particles = [
    { left: '10%', size: 4.5, dur: '7.4s', delay: '0s', op: 0.68 },
    { left: '24%', size: 5.5, dur: '8.8s', delay: '-2.2s', op: 0.48 },
    { left: '42%', size: 4, dur: '6.6s', delay: '-3.8s', op: 0.72 },
    { left: '62%', size: 5.5, dur: '8.2s', delay: '-1.3s', op: 0.58 },
    { left: '78%', size: 4.5, dur: '7.0s', delay: '-4.6s', op: 0.68 },
    { left: '90%', size: 4, dur: '7.9s', delay: '-2.9s', op: 0.52 }
  ];
  return particles.map(p => `
    <span
      class="${particleCls} ${cfg.particleShape}"
      style="left:${p.left};width:${p.size}px;height:${p.size}px;animation-duration:${p.dur};animation-delay:${p.delay};opacity:${(p.op * opacityScale).toFixed(2)};background-color:${cfg.particleColor};"
    ></span>
  `).join('');
}

/**
 * Render khung Ngày trống theo chủ đề dịp đặc biệt đã chọn trong Admin
 */
function renderEmptyDaySceneHtml({ selectedIso, freeCount, isDark }) {
  const theme = resolveHomeSeasonTheme(selectedIso);
  const daySeed = Number(String(selectedIso || '23').split('-')[2] || 23);

  const rescueBtnHtml = `
    <button
      type="button"
      onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')"
      class="as-sos-rescue-btn h-9 px-4 rounded-[11px] text-[11.5px] font-black uppercase tracking-[0.1em] text-white cursor-pointer border-0 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 self-end sm:self-center"
      style="background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%);"
    >
      <span class="as-sos-beacon-dot w-2 h-2 rounded-full bg-amber-300 shrink-0"></span>
      <span>CỨU ĐÓI</span>
    </button>
  `;

  const cfg = getSeasonThemePreset(theme, selectedIso, isDark);

  // TẮT / TỐI GIẢN
  if (!cfg) {
    const cleanQuotes = [
      'Lịch hôm nay đang trống — tranh thủ sạc pin thiết bị, backup dữ liệu hoặc rủ anh em cà phê.',
      'Một ngày nhẹ nhàng không chạy set — giữ nhịp nghỉ ngơi để bứt tốc cho show kế tiếp.'
    ];
    return `
      ${SEASON_KEYFRAMES_STYLE}
      <div class="relative overflow-hidden rounded-[18px] px-4 sm:px-5 py-4 flex flex-col justify-between gap-4 flex-1 min-h-[196px]" style="background-color: var(--bg-subtle); border: 1px solid var(--border-subtle);">
        <div class="space-y-2.5">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider" style="background-color: var(--accent-soft); color: var(--accent);">
            Ngày trống · ${escapeHtml(formatDayMonth(selectedIso))}
          </span>
          <div class="w-full rounded-[14px] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle);">
            <div class="space-y-1 min-w-0 flex-1">
              <div class="text-[16px] sm:text-[18px] font-extrabold tracking-tight leading-snug" style="color: var(--text-primary);">
                Lịch trống <span style="color: var(--accent);">thư thái</span>.
              </div>
              <p class="text-[12px] leading-relaxed" style="color: var(--text-secondary);">
                ${escapeHtml(cleanQuotes[daySeed % cleanQuotes.length])}
              </p>
            </div>
            ${rescueBtnHtml}
          </div>
        </div>
        <div class="pt-2.5 border-t text-[11px] font-semibold" style="border-color: var(--border-subtle); color: var(--text-secondary);">
          <span style="color: var(--ok); font-weight: 800;">${freeCount} NS rảnh</span> · Sẵn sàng nhận kèo gấp
        </div>
      </div>
    `;
  }

  const quoteText = cfg.quotes[daySeed % cfg.quotes.length];

  return `
    ${SEASON_KEYFRAMES_STYLE}
    <div class="relative overflow-hidden rounded-[18px] px-4 sm:px-5 py-4 flex flex-col justify-between gap-3.5 flex-1 min-h-[246px] sm:min-h-[218px]" style="background: ${cfg.bg}; border: 1px solid var(--border-subtle);">
      ${buildSeasonParticlesHtml(cfg, 1)}
      ${cfg.artSvg}

      <div class="relative z-10 space-y-2 min-w-0 w-full pt-1">
        <div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider" style="background-color: ${isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.82)'}; color: ${cfg.accentColor}; backdrop-filter: blur(6px);">
          <span>${escapeHtml(cfg.badge)}</span>
        </div>
        <div class="w-full rounded-[15px] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md" style="background-color: ${isDark ? 'rgba(18, 18, 24, 0.74)' : 'rgba(255, 255, 255, 0.78)'}; border: 1px solid var(--border-subtle); backdrop-filter: blur(6px);">
          <div class="space-y-1 min-w-0 flex-1">
            <div class="text-[16px] sm:text-[18px] font-extrabold tracking-tight leading-snug" style="color: var(--text-primary);">
              ${escapeHtml(cfg.title)} <span style="color: ${cfg.accentColor};">${escapeHtml(cfg.highlight)}</span>.
            </div>
            <p class="as-quote-drift text-[12px] italic leading-relaxed" style="color: var(--text-secondary);">
              “${escapeHtml(quoteText)}”
            </p>
          </div>
          ${rescueBtnHtml}
        </div>
      </div>

      <div class="relative z-10 flex items-center justify-between gap-3 pt-12 sm:pt-2.5 border-t" style="border-color: var(--border-subtle);">
        <div class="text-[11px] font-semibold truncate" style="color: ${isDark ? 'rgba(255,255,255,0.82)' : 'var(--text-secondary)'};">
          <span style="color: var(--ok); font-weight: 800;">${freeCount} NS rảnh</span> · Sẵn sàng nhận kèo gấp
        </div>
      </div>
    </div>
  `;
}

/**
 * Render danh sách show trong ngày kèm background dịp đặc biệt (nếu đang bật)
 */
function renderShowDaySceneHtml({ selectedIso, dayShows, isDark, savedAvatars }) {
  const theme = resolveHomeSeasonTheme(selectedIso);
  const cfg = getSeasonThemePreset(theme, selectedIso, isDark);

  const cardsHtml = dayShows.map(sh => {
    const partner = getVisiblePartnerText(sh);
    const crewIds = Array.isArray(sh.memberIds) ? sh.memberIds : [];
    const ownerObj = getMember(sh.ownerId);
    const ownerProf = state.memberProfiles?.[sh.ownerId] || {};
    const ownerAv = ownerProf.avatarUrl || ownerProf.avatar || savedAvatars[sh.ownerId] || '';
    const crewText = crewIds.length > 0
      ? crewIds.map(mid => getMember(mid).name).join(', ')
      : 'Chưa phân công';

    const cardSurfaceStyle = cfg
      ? `background-color: ${isDark ? 'rgba(18, 18, 24, 0.78)' : 'rgba(255, 255, 255, 0.84)'}; border: 1px solid ${isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.08)'}; backdrop-filter: blur(8px); color: var(--text-primary);`
      : `background-color: var(--bg-subtle); color: var(--text-primary);`;

    return `
      <div
        onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
        class="rounded-[14px] p-2.5 sm:p-3 cursor-pointer transition hover:opacity-95 flex items-center justify-between gap-2 min-w-0"
        style="${cardSurfaceStyle}"
      >
        <div class="flex items-center gap-2 min-w-0 flex-1">
          <div class="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center text-[10px] font-extrabold text-white shrink-0" style="background-color: ${escapeHtml(ownerObj.bg || '#27272a')};">
            ${ownerAv
              ? `<img src="${escapeHtml(ownerAv)}" alt="${escapeHtml(ownerObj.name)}" class="w-full h-full object-cover block" />`
              : escapeHtml(getMemberInitials(ownerObj))
            }
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-[12px] font-extrabold truncate leading-snug" style="color: var(--text-primary);">
                ${escapeHtml(sh.location)}${partner ? ` <span class="font-medium" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}
              </span>
              <span class="px-1.5 py-[1px] rounded-full text-[9px] font-extrabold shrink-0" style="background-color: var(--bg-surface); color: var(--text-secondary);">
                ${escapeHtml(ownerObj.name)}
              </span>
            </div>
            <div class="text-[10.5px] truncate mt-0.5" style="color: var(--text-secondary);">
              Ekip: ${escapeHtml(crewText)}
            </div>
          </div>
        </div>
        <span class="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full shrink-0" style="background-color: var(--bg-surface); color: var(--text-secondary);">
          ${crewIds.length} NS
        </span>
      </div>
    `;
  }).join('');

  if (!cfg) {
    return `
      <div class="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-2 max-h-[380px] overflow-y-auto no-scrollbar pr-0.5">
        ${cardsHtml}
      </div>
    `;
  }

  return `
    ${SEASON_KEYFRAMES_STYLE}
    <div
      class="relative overflow-hidden rounded-[18px] p-3 sm:p-3.5 flex flex-col justify-between gap-2.5 flex-1 min-h-[246px] sm:min-h-[218px]"
      style="background: ${cfg.bg}; border: 1px solid var(--border-subtle);"
    >
      ${buildSeasonParticlesHtml(cfg, 0.72)}
      <div class="pointer-events-none select-none absolute inset-0 z-0 opacity-80">
        ${cfg.artSvg}
      </div>

      <div class="relative z-10 grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-2 max-h-[360px] overflow-y-auto no-scrollbar pr-0.5">
        ${cardsHtml}
      </div>
    </div>
  `;
}

function computeDayTeamStats(dateIso, officialShows, members) {
  const dayShows = officialShows.filter(sh => getShowActiveDates(sh).includes(dateIso));
  const workingSet = new Set();
  dayShows.forEach(sh => {
    (sh.memberIds || []).forEach(mid => workingSet.add(mid));
  });
  const onSet = members.filter(m => workingSet.has(m.id));
  const free = members.filter(m => !workingSet.has(m.id));
  return { dayShows, onSet, free };
}

function renderCrewAvatarStack(crewIds, savedAvatars) {
  if (!Array.isArray(crewIds) || crewIds.length === 0) return '';
  const visible = crewIds.slice(0, 5);
  const extra = crewIds.length - visible.length;

  const chips = visible.map(mid => {
    const m = getMember(mid) || { id: mid, name: 'AS', bg: '#27272a' };
    const prof = state.memberProfiles?.[mid] || {};
    const src = prof.avatarUrl || prof.avatar || savedAvatars[mid] || '';
    return `
      <span
        title="${escapeHtml(m.name)}"
        class="w-7 h-7 rounded-full overflow-hidden inline-flex items-center justify-center text-[10px] font-extrabold text-white shrink-0 ring-2"
        style="background-color: ${escapeHtml(m.bg || '#27272a')}; --tw-ring-color: var(--hero-bg);"
      >
        ${src
          ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover block" />`
          : escapeHtml(getMemberInitials(m))
        }
      </span>
    `;
  }).join('');

  const extraChip = extra > 0
    ? `<span class="w-7 h-7 rounded-full inline-flex items-center justify-center text-[10px] font-bold text-zinc-200 shrink-0 ring-2" style="background-color: rgba(255,255,255,0.14); --tw-ring-color: var(--hero-bg);">+${extra}</span>`
    : '';

  return `<div class="flex items-center -space-x-1.5 shrink-0">${chips}${extraChip}</div>`;
}

function buildMonthCalendarCells(year, month, selectedIso, todayIso, officialShows) {
  const first = new Date(year, month - 1, 1);
  const totalDays = new Date(year, month, 0).getDate();
  const startOffset = (first.getDay() + 6) % 7;
  const cells = [];

  for (let i = 0; i < startOffset; i++) {
    cells.push(`<div class="h-9"></div>`);
  }

  for (let d = 1; d <= totalDays; d++) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isSel = iso === selectedIso;
    const isToday = iso === todayIso;
    const hasShow = officialShows.some(sh => getShowActiveDates(sh).includes(iso));
    const hasHold = (state.shows || []).some(
      s => s && s.isHold && !s.isPersonalBusy && !s.isCancelled && getShowActiveDates(s).includes(iso)
    );
    const hasBusy = (state.shows || []).some(
      s => s && s.isPersonalBusy && !s.isCancelled && getShowActiveDates(s).includes(iso)
    );

    const btnStyle = isSel
      ? 'background: var(--accent-grad); color: #ffffff; font-weight: 800;'
      : isToday
        ? 'background: var(--accent-soft); color: var(--accent); font-weight: 800;'
        : hasBusy
          ? 'background: transparent; color: var(--accent); font-weight: 600;'
          : 'background: transparent; color: var(--text-primary);';

    cells.push(`
      <button
        type="button"
        onclick="appActions.setHomeSelectedDate('${iso}')"
        class="relative h-9 w-9 mx-auto rounded-[11px] flex flex-col items-center justify-center text-[12.5px] font-semibold cursor-pointer transition border-0"
        style="${btnStyle}"
      >
        <span class="leading-none">${d}</span>
        ${!isSel && (hasShow || hasHold)
          ? `<span class="flex items-center gap-0.5 absolute bottom-1">
               ${hasShow ? `<span class="w-1 h-1 rounded-full" style="background-color: var(--accent);"></span>` : ''}
               ${hasHold ? `<span class="w-1 h-1 rounded-full" style="background-color: var(--warning);"></span>` : ''}
             </span>`
          : ''
        }
      </button>
    `);
  }

  return cells.join('');
}

export function renderHomeTabHtml() {
  const uid = state.currentUserId;
  const curMem = getMember(uid) || { id: uid, name: 'Thành viên', bg: '#141416', text: '#ffffff' };
  const members = Array.isArray(state.members) ? state.members : [];
  const savedAvatars = readSavedAvatarsMap();
  const todayIso = getTodayISO();
  const isDark = isDarkModeActive();

  const targetYear = Number(state.selectedYear) || new Date().getFullYear();
  const targetMonth = Number(state.selectedMonth) || (new Date().getMonth() + 1);
  const selectedIso = state.homeSelectedDate || todayIso;

  const officialShows = (getActiveNonCancelledShows() || []).filter(sh => sh && !sh.isHold && !sh.isPersonalBusy);
  const activeHolds = (state.shows || []).filter(
    s => s && s.isHold && !s.isPersonalBusy && !s.isCancelled && (s.ownerId === uid || (s.memberIds || []).includes(uid))
  );

  const selectedStats = computeDayTeamStats(selectedIso, officialShows, members);

  const holdCrewSet = new Set();
  (state.shows || []).forEach(s => {
    if (!s || !s.isHold || s.isPersonalBusy || s.isCancelled) return;
    if (!getShowActiveDates(s).includes(selectedIso)) return;
    (s.memberIds || []).forEach(mid => holdCrewSet.add(mid));
  });
  const busyCrewList = selectedStats.onSet;
  const busyCrewIds = new Set(busyCrewList.map(m => m.id));
  const holdCrewList = members.filter(m => !busyCrewIds.has(m.id) && holdCrewSet.has(m.id));
  const freeCrewList = members.filter(m => !busyCrewIds.has(m.id) && !holdCrewSet.has(m.id));

  const dowLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const next7Days = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(`${todayIso}T00:00:00`);
    dt.setDate(dt.getDate() + i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const count = officialShows.filter(sh => getShowActiveDates(sh).includes(iso)).length;
    return {
      iso,
      dayNum: dt.getDate(),
      dowLabel: dowLabels[dt.getDay()],
      count,
      isToday: iso === todayIso,
      isSelected: iso === selectedIso
    };
  });
  const max7Count = Math.max(1, ...next7Days.map(d => d.count));
  const total7Count = next7Days.reduce((s, d) => s + d.count, 0);
  const peak7Day = next7Days.reduce((best, d) => (d.count > best.count ? d : best), next7Days[0]);

  const monthPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;

  const myUpcomingShows = officialShows
    .filter(sh => {
      const end = sh.endDate || sh.startDate || '';
      return end >= todayIso && ((sh.memberIds || []).includes(uid) || sh.ownerId === uid);
    })
    .sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));

  const heroShow = myUpcomingShows[0] || null;
  const upcomingNext = myUpcomingShows.slice(1);

  const heroBrief = heroShow?.handoverBrief || {};
  const heroHasCallSheet = Boolean(
    heroBrief.callTime || heroBrief.meetingPlace || heroBrief.contactPhone || heroBrief.contactName
  );
  const heroMapsHref = heroBrief.meetingPlace
    ? (/^https?:\/\//i.test(heroBrief.meetingPlace.trim())
      ? heroBrief.meetingPlace.trim()
      : `https://maps.google.com/?q=${encodeURIComponent(heroBrief.meetingPlace.trim())}`)
    : (heroShow ? `https://maps.google.com/?q=${encodeURIComponent(heroShow.location || '')}` : '');
  const heroTelHref = heroBrief.contactPhone
    ? `tel:${String(heroBrief.contactPhone).replace(/[^0-9+]/g, '')}`
    : '';
  const heroWeather = (heroShow && typeof window !== 'undefined' && typeof window.asGetShowWeather === 'function')
    ? window.asGetShowWeather(heroShow.location, heroShow.startDate || todayIso)
    : null;

  const dismissedAlerts = new Set(Array.isArray(state.homeDismissedAlerts) ? state.homeDismissedAlerts : []);
  const alertsExpanded = state.homeAlertsExpanded !== false;
  const urgentAlerts = [];

  const conflictNames = [];
  members.forEach(m => {
    const cnt = officialShows.filter(sh => getShowActiveDates(sh).includes(selectedIso) && (sh.memberIds || []).includes(m.id)).length;
    if (cnt >= 2) conflictNames.push(m.name);
  });
  if (conflictNames.length > 0) {
    urgentAlerts.push({
      id: `conflict_${selectedIso}`,
      tone: 'danger',
      icon: 'fa-triangle-exclamation',
      badge: 'Trùng lịch',
      title: `${conflictNames.slice(0, 2).join(', ')} trùng show ${formatDayMonth(selectedIso)}`,
      sub: `${selectedStats.dayShows.length} show chạy cùng ngày`,
      actionLabel: 'Xem lịch',
      onAction: `appActions.setTab('matrix')`
    });
  }

  const soonHolds = (state.shows || []).filter(s => {
    if (!s || !s.isHold || s.isPersonalBusy || s.isCancelled || !s.startDate) return false;
    const diff = getDaysUntil(todayIso, s.startDate);
    return diff >= 0 && diff <= 3;
  });
  if (soonHolds.length > 0) {
    const h0 = soonHolds[0];
    const diff0 = getDaysUntil(todayIso, h0.startDate);
    urgentAlerts.push({
      id: `hold_soon_${h0.id}`,
      tone: 'warning',
      icon: 'fa-clock',
      badge: 'Giữ lịch sát ngày',
      title: `${cleanHoldTitle(h0.location)} (${formatDayMonth(h0.startDate)}) còn ${diff0} ngày`,
      sub: `${soonHolds.length} lịch giữ chỗ chưa chốt`,
      actionLabel: 'Kiểm tra',
      onAction: `holdBellActions.openBellDrawer()`
    });
  }

  const zeroCtpShows = officialShows.filter(sh => {
    if (!sh || !(sh.memberIds || []).includes(uid)) return false;
    const endIso = sh.endDate || sh.startDate || '';
    if (!endIso || endIso > todayIso || !String(endIso).startsWith(monthPrefix)) return false;
    const it = state.ctpItems?.[sh.id] || { tasks: {}, extras: [] };
    const tSum = Object.values(it.tasks || {}).reduce((s, v) => (v !== null && v !== undefined) ? s + (Number(v) || 0) : s, 0);
    const eSum = (it.extras || []).reduce((s, e) => s + (Number(e?.amount) || 0), 0);
    return (tSum + eSum) === 0;
  });
  if (zeroCtpShows.length > 0) {
    urgentAlerts.push({
      id: `zero_ctp_${monthPrefix}`,
      tone: 'accent',
      icon: 'fa-receipt',
      badge: 'Quên tiền CTP',
      title: `${zeroCtpShows.length} show đã chạy xong đang để 0đ`,
      sub: zeroCtpShows.slice(0, 2).map(s => `${s.location} (${formatDayMonth(s.startDate)})`).join(' · '),
      actionLabel: 'Điền CTP',
      onAction: `appActions.setTab('ctp')`
    });
  }

  const missingRoleShows = officialShows.filter(sh => {
    if (!sh || !sh.startDate) return false;
    const diff = getDaysUntil(todayIso, sh.startDate);
    if (diff < 0 || diff > 3) return false;
    const crew = Array.isArray(sh.memberIds) ? sh.memberIds : [];
    return crew.some(mid => !Array.isArray(sh.roles?.[mid]) || sh.roles[mid].filter(Boolean).length === 0);
  });
  if (missingRoleShows.length > 0) {
    const m0 = missingRoleShows[0];
    const cleanLoc = String(m0.location || '').trim();
    const displayLoc = cleanLoc ? (cleanLoc.charAt(0).toUpperCase() + cleanLoc.slice(1)) : 'Show';
    urgentAlerts.push({
      id: `missing_role_${m0.id}`,
      tone: 'warning',
      icon: 'fa-user-tag',
      badge: 'Thiếu vai trò',
      title: `${displayLoc} (${formatDayMonth(m0.startDate)}) chưa gắn vai trò`,
      sub: `${missingRoleShows.length} show sắp chạy thiếu phân vai`,
      actionLabel: 'Gắn vai trò',
      onAction: `appActions.openEditModal('${escapeHtml(m0.id)}')`
    });
  }

  const visibleAlerts = urgentAlerts.filter(a => !dismissedAlerts.has(a.id));

  const fullMonthBoard = members
    .map(m => {
      const cnt = officialShows.filter(sh => {
        if (!Array.isArray(sh.memberIds) || !sh.memberIds.includes(m.id)) return false;
        return getShowActiveDates(sh).some(d => String(d).startsWith(monthPrefix));
      }).length;
      return { member: m, count: cnt };
    })
    .sort((a, b) => b.count - a.count || String(a.member.name || '').localeCompare(String(b.member.name || ''), 'vi'));
  const mvpBoard = fullMonthBoard.filter(x => x.count > 0).slice(0, 3);
  const podiumBoard = [
    mvpBoard[1] ? { rank: 2, item: mvpBoard[1], cls: 'podium-2', ghost: 'rank-2' } : null,
    mvpBoard[0] ? { rank: 1, item: mvpBoard[0], cls: 'podium-1', ghost: 'rank-1' } : null,
    mvpBoard[2] ? { rank: 3, item: mvpBoard[2], cls: 'podium-3', ghost: 'rank-3' } : null
  ].filter(Boolean);
  const myRankIdx = fullMonthBoard.findIndex(x => x.member.id === uid);
  const myRank = myRankIdx >= 0 ? myRankIdx + 1 : members.length;
  const myMonthCount = myRankIdx >= 0 ? fullMonthBoard[myRankIdx].count : 0;
  const thirdCount = fullMonthBoard[2]?.count || 1;
  const gapToTop3 = Math.max(0, thirdCount - myMonthCount);
  const pctToTop3 = Math.min(100, Math.round((myMonthCount / Math.max(1, thirdCount)) * 100));

  const pendingPost = officialShows
    .filter(sh => {
      if (!sh) return false;
      const involved = (sh.memberIds || []).includes(uid) || sh.ownerId === uid;
      if (!involved) return false;
      const endIso = sh.endDate || sh.startDate || '';
      return endIso <= todayIso;
    })
    .sort((a, b) => {
      const aDone = a.postStatus === 'done' ? 1 : 0;
      const bDone = b.postStatus === 'done' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return String(b.endDate || b.startDate || '').localeCompare(String(a.endDate || a.startDate || ''));
    })
    .slice(0, 5)
    .map(sh => {
      const isDone = sh.postStatus === 'done';
      return {
        show: sh,
        isDone,
        badgeLabel: isDone ? 'Đã xong' : 'Chờ xử lý'
      };
    });
  const pendingPostCount = pendingPost.filter(x => !x.isDone).length;

  const curProf = state.memberProfiles?.[uid] || {};
  const myAvatarSrc = curProf.avatarUrl || curProf.avatar || savedAvatars[uid] || '';
  const logoSrc =
    state.customLogoDataUrl ||
    state.customLogoUrl ||
    state.studioLogoUrl ||
    (() => {
      try {
        return localStorage.getItem('as_custom_logo_2026') || '';
      } catch {
        return '';
      }
    })() ||
    './assets/logo.png';
  const fallbackLogoSvg =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23141416'/%3E%3Ctext x='32' y='40' text-anchor='middle' font-family='Arial,sans-serif' font-weight='900' font-size='22' fill='%23fb923c'%3EA%C3%97S%3C/text%3E%3C/svg%3E";

  const heroVectorSvg = `
    <svg viewBox="0 0 180 120" fill="none" xmlns="http://www.w3.org/2000/svg" class="hidden sm:block w-[132px] md:w-[148px] h-auto shrink-0 pointer-events-none select-none">
      <circle cx="104" cy="62" r="46" fill="rgba(251,146,60,0.13)"/>
      <circle cx="138" cy="32" r="18" fill="rgba(239,68,68,0.13)"/>
      <g transform="translate(88 12) rotate(-7)">
        <line x1="6" y1="10" x2="46" y2="10" stroke="#e2e8f0" stroke-width="1.8" stroke-linecap="round"/>
        <ellipse cx="6" cy="7" rx="8" ry="2" fill="#fb923c"/>
        <ellipse cx="46" cy="7" rx="8" ry="2" fill="#fb923c"/>
        <rect x="16" y="7" width="20" height="8" rx="4" fill="#ffffff"/>
        <circle cx="26" cy="17" r="3.2" fill="#ea580c"/>
      </g>
      <g transform="translate(34 44) rotate(-3)">
        <path d="M10 10 V4 H34 V10" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="4" y="10" width="44" height="26" rx="5" fill="#27272a" stroke="#52525b" stroke-width="1.2"/>
        <rect x="10" y="15" width="18" height="12" rx="2" fill="#f97316" fill-opacity="0.28" stroke="#fb923c" stroke-width="1.1"/>
        <circle cx="38" cy="18" r="2.6" fill="#ef4444"/>
        <circle cx="38" cy="26" r="2" fill="#fb923c"/>
        <path d="M48 15 L60 10 V36 L48 31 Z" fill="#18181b" stroke="#52525b" stroke-width="1.2"/>
        <rect x="59" y="12" width="4" height="22" rx="1.5" fill="#fb923c"/>
      </g>
      <g transform="translate(106 72) rotate(5)">
        <rect x="0" y="8" width="38" height="22" rx="3" fill="#18181b" stroke="#52525b" stroke-width="1.2"/>
        <path d="M15 15 L24 19 L15 23 Z" fill="#fb923c"/>
        <rect x="0" y="2" width="38" height="6" rx="1.5" fill="#fb923c"/>
        <path d="M7 2 L12 8 M17 2 L22 8 M27 2 L32 8" stroke="#18181b" stroke-width="2.4"/>
      </g>
      <circle cx="28" cy="36" r="2.5" fill="#fb923c" opacity="0.8"/>
      <circle cx="152" cy="54" r="2" fill="#f87171" opacity="0.7"/>
    </svg>
  `;

  const prevMonth = targetMonth === 1 ? 12 : targetMonth - 1;
  const prevYear = targetMonth === 1 ? targetYear - 1 : targetYear;
  const nextMonth = targetMonth === 12 ? 1 : targetMonth + 1;
  const nextYear = targetMonth === 12 ? targetYear + 1 : targetYear;

  const okColor = isDark ? '#34d399' : '#059669';
  const okSoft = isDark ? 'rgba(52, 211, 153, 0.12)' : 'rgba(16, 185, 129, 0.11)';

  const heroBlockHtml = (() => {
    const greetingHeader = `
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[20px] sm:text-[24px] font-extrabold tracking-tight leading-none text-white">
              Chào <span class="font-serif-italic font-semibold" style="color: #fb923c;">${escapeHtml(curMem.name)}</span>
            </span>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold" style="background-color: rgba(255,255,255,0.08); color: #d4d4d8;">
              ${escapeHtml(formatDayMonth(todayIso))} · ${freeCrewList.length} NS rảnh
            </span>
          </div>
        </div>
        ${activeHolds.length > 0 ? `
          <button
            type="button"
            onclick="holdBellActions.openBellDrawer()"
            class="px-2.5 py-1 rounded-full text-[10px] font-bold border-0 cursor-pointer shrink-0"
            style="background-color: rgba(251, 191, 36, 0.16); color: #fbbf24;"
          >
            ${activeHolds.length} giữ lịch
          </button>
        ` : ''}
      </div>
    `;

    if (!heroShow) {
      return `
        <section class="as-humind-card rounded-[22px] overflow-hidden h-full flex flex-col">
          <div class="p-4 sm:p-5 text-white flex-1 flex items-center justify-between gap-4" style="background-color: var(--hero-bg);">
            <div class="min-w-0 flex-1 space-y-3">
              ${greetingHeader}
              <div class="rounded-[16px] p-3.5 flex items-center justify-between gap-3" style="background-color: rgba(255,255,255,0.06);">
                <div class="min-w-0">
                  <div class="text-[13.5px] font-bold text-white">Hiện chưa có show sắp tới</div>
                  <div class="text-[11px] text-zinc-400 mt-0.5">Tranh thủ nghỉ ngơi hoặc lên kèo mới cho ekip.</div>
                </div>
                <button
                  type="button"
                  onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')"
                  class="px-3.5 py-2 rounded-[11px] text-[11px] font-bold text-white border-0 cursor-pointer shrink-0"
                  style="background: var(--accent-grad);"
                >
                  + Nổ show
                </button>
              </div>
            </div>
            ${heroVectorSvg}
          </div>
        </section>
      `;
    }

    const activeDates = getShowActiveDates(heroShow);
    const isRunningToday = activeDates.includes(todayIso);
    const diffDays = getDaysUntil(todayIso, heroShow.startDate);
    const statusPill = isRunningToday
      ? 'Đang chạy hôm nay'
      : diffDays === 1
        ? 'Ngày mai'
        : diffDays > 1
          ? `Còn ${diffDays} ngày`
          : formatDateRangeShort(heroShow);

    const partner = getVisiblePartnerText(heroShow);
    const ownerObj = getMember(heroShow.ownerId);
    const crewIds = Array.isArray(heroShow.memberIds) ? heroShow.memberIds : [];
    const myRoles = Array.isArray(heroShow.roles?.[uid]) ? heroShow.roles[uid].filter(Boolean).join(', ') : '';

    return `
      <section class="as-humind-card rounded-[22px] overflow-hidden h-full flex flex-col">
        <div class="p-4 sm:p-5 text-white flex-1" style="background-color: var(--hero-bg);">
          <div class="flex items-center justify-between gap-4">
            <div class="min-w-0 flex-1 space-y-3">
              ${greetingHeader}

              <div
                onclick="appActions.openShowDetail('${escapeHtml(heroShow.id)}')"
                class="rounded-[16px] p-3.5 sm:p-4 cursor-pointer transition hover:opacity-95"
                style="background-color: rgba(255, 255, 255, 0.065);"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold" style="background-color: rgba(251, 146, 60, 0.2); color: #fb923c;">
                      <span class="w-1.5 h-1.5 rounded-full" style="background-color: #fb923c;"></span>
                      <span>${escapeHtml(statusPill)}</span>
                    </span>
                    <span class="text-[11px] font-semibold text-zinc-300">
                      ${escapeHtml(formatDateRangeShort(heroShow))} (${activeDates.length || 1}n)
                    </span>
                    ${myRoles ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-zinc-100">${escapeHtml(myRoles)}</span>` : ''}
                  </div>
                  <span class="text-[11px] font-bold" style="color: #fb923c;">Chi tiết ↗</span>
                </div>

                <h2 class="text-[19px] sm:text-[22px] font-extrabold tracking-tight leading-snug mt-2 truncate text-white">
                  ${escapeHtml(heroShow.location)}${partner ? ` <span class="font-medium text-zinc-400">· ${escapeHtml(partner)}</span>` : ''}
                </h2>

                ${heroWeather ? `
                  <div class="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px] text-zinc-300">
                    <span class="px-2 py-0.5 rounded-full font-bold" style="background-color: rgba(255,255,255,0.09); color: #f4f4f6;">
                      <i class="fa-solid ${escapeHtml(heroWeather.icon)} mr-1 text-amber-300"></i>${escapeHtml(heroWeather.text)}${heroWeather.rain ? ` · ${escapeHtml(heroWeather.rain)}` : ''}
                    </span>
                    ${heroWeather.golden ? `<span class="text-zinc-400"><i class="fa-regular fa-sun mr-1 text-amber-300"></i>${escapeHtml(heroWeather.golden)}</span>` : ''}
                  </div>
                ` : ''}

                <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    ${renderCrewAvatarStack(crewIds, savedAvatars)}
                    <div class="text-[11.5px] text-zinc-300 truncate">
                      Chủ show: <strong class="text-white">${escapeHtml(ownerObj.name)}</strong> · ${crewIds.length} nhân sự
                    </div>
                  </div>
                </div>

                ${heroHasCallSheet ? `
                  <div onclick="event.stopPropagation();" class="mt-3 pt-2.5 flex flex-wrap items-center gap-1.5" style="border-top: 1px solid rgba(255,255,255,0.09);">
                    ${heroBrief.callTime ? `
                      <span class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-extrabold inline-flex items-center gap-1.5" style="background-color: rgba(255,255,255,0.12); color: #ffffff;">
                        <i class="fa-regular fa-clock text-amber-300"></i>${escapeHtml(heroBrief.callTime)} Có mặt
                      </span>
                    ` : ''}
                    ${heroMapsHref ? `
                      <a href="${escapeHtml(heroMapsHref)}" target="_blank" rel="noopener" class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-bold inline-flex items-center gap-1.5 no-underline" style="background-color: rgba(255,255,255,0.09); color: #e4e4e7;">
                        <i class="fa-solid fa-location-dot text-orange-400"></i>Mở Maps
                      </a>
                    ` : ''}
                    ${heroTelHref ? `
                      <a href="${escapeHtml(heroTelHref)}" class="h-7 px-2.5 rounded-[9px] text-[10.5px] font-bold inline-flex items-center gap-1.5 no-underline" style="background-color: rgba(255,255,255,0.09); color: #e4e4e7;">
                        <i class="fa-solid fa-phone text-emerald-400"></i>Gọi Lead
                      </a>
                    ` : ''}
                    <button type="button" onclick="appActions.openQuickExpenseModal()" class="h-7 px-2.5 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-extrabold inline-flex items-center gap-1 text-white" style="background: var(--accent-grad);">
                      <i class="fa-solid fa-plus"></i>Chi phí
                    </button>
                    <button type="button" onclick="appActions.openCallSheetFromHome('${escapeHtml(heroShow.id)}')" class="h-7 px-2.5 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-bold ml-auto" style="background-color: rgba(255,255,255,0.07); color: #d4d4d8;">
                      Call Sheet
                    </button>
                  </div>
                ` : `
                  <div onclick="event.stopPropagation();" class="mt-3 pt-2.5 flex items-center justify-between gap-2 flex-wrap" style="border-top: 1px solid rgba(255,255,255,0.09);">
                    <span class="text-[11px] font-semibold text-amber-300">
                      <i class="fa-solid fa-circle-exclamation mr-1"></i>Chưa có thông tin (giờ có mặt, Maps, SĐT BTC)
                    </span>
                    <button type="button" onclick="appActions.openCallSheetFromHome('${escapeHtml(heroShow.id)}')" class="h-7 px-3 rounded-[9px] border-0 cursor-pointer text-[10.5px] font-extrabold text-white" style="background: var(--accent-grad);">
                      Điền ngay →
                    </button>
                  </div>
                `}
              </div>
            </div>

            ${heroVectorSvg}
          </div>
        </div>
      </section>
    `;
  })();

  return `
    <main class="as-home-main flex-1 min-h-0 overflow-y-auto custom-scroll p-3 sm:p-5 space-y-4 tabular-nums">
      ${renderBirthdayHomeWidgetHtml({ todayIso, uid, members, savedAvatars, isDark })}

      <!-- HÀNG 1: HERO (8 cột) + MẬT ĐỘ SHOW 7 NGÀY TỚI (4 cột) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div class="lg:col-span-8">
          ${heroBlockHtml}
        </div>

          <div class="lg:col-span-4">
            <section class="as-humind-card rounded-[22px] p-4 sm:p-5 h-full flex flex-col justify-between gap-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="text-[13.5px] font-extrabold">Mật độ show 7 ngày tới</div>
                  <div class="text-[11px] mt-0.5" style="color: var(--text-muted);">Chạm cột ngày để xem lịch &amp; ekip</div>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0" style="background-color: var(--accent-soft); color: var(--accent);">
                  ${total7Count} show
                </span>
              </div>

              <div class="grid grid-cols-7 gap-1 items-end py-1">
                ${next7Days.map(d => {
                  const barH = d.count === 0 ? 6 : Math.max(20, Math.round((d.count / max7Count) * 76));
                  return `
                    <button
                      type="button"
                      onclick="appActions.setHomeSelectedDate('${escapeHtml(d.iso)}')"
                      class="flex flex-col items-center gap-1.5 py-1.5 px-1 rounded-[12px] border-0 cursor-pointer transition"
                      style="background-color: ${d.isSelected ? 'var(--accent-soft)' : 'transparent'};"
                    >
                      <span class="text-[10.5px] font-extrabold" style="color: ${d.count > 0 ? 'var(--accent)' : 'var(--text-muted)'};">${d.count}</span>
                      <div class="w-full h-[80px] flex items-end justify-center">
                        <span
                          class="w-3.5 sm:w-4 rounded-full transition-all"
                          style="height: ${barH}px; background: ${d.count > 0 ? 'var(--accent-grad)' : 'var(--bg-subtle)'};"
                        ></span>
                      </div>
                      <div class="leading-tight text-center">
                        <div class="text-[10.5px] font-extrabold" style="color: ${d.isSelected ? 'var(--accent)' : 'var(--text-primary)'};">${d.dayNum}</div>
                        <div class="text-[9px] font-semibold" style="color: var(--text-muted);">${d.isToday ? 'Nay' : d.dowLabel}</div>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>

              <div class="rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 text-[11px]" style="background-color: var(--bg-subtle);">
                <span style="color: var(--text-secondary);">Cao điểm tuần tới</span>
                <span class="font-extrabold" style="color: var(--text-primary);">
                  ${peak7Day && peak7Day.count > 0 ? `${peak7Day.dowLabel} ${peak7Day.dayNum}/${targetMonth} · ${peak7Day.count} show` : 'Tuần tới đang trống'}
                </span>
              </div>
            </section>
          </div>
        </div>

        ${visibleAlerts.length > 0 ? `
          <section class="as-humind-card rounded-[20px] overflow-hidden">
            <div class="px-4 py-2.5 flex items-center justify-between gap-2" style="${alertsExpanded ? 'border-bottom: 1px solid var(--border-subtle);' : ''}">
              <button
                type="button"
                onclick="appActions.toggleHomeAlertsExpanded()"
                class="flex items-center gap-2 min-w-0 bg-transparent border-0 p-0 cursor-pointer text-left"
              >
                <span class="w-2 h-2 rounded-full shrink-0" style="background-color: var(--danger);"></span>
                <span class="text-[12.5px] font-extrabold tracking-tight truncate" style="color: var(--text-primary);">Cần xử lý ngay</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0" style="background-color: var(--danger-soft); color: var(--danger);">
                  ${visibleAlerts.length} việc
                </span>
                ${!alertsExpanded ? `
                  <span class="hidden sm:inline text-[11px] font-medium truncate ml-1" style="color: var(--text-muted);">
                    — ${escapeHtml(visibleAlerts[0].title)}${visibleAlerts.length > 1 ? ` và ${visibleAlerts.length - 1} việc khác` : ''}
                  </span>
                ` : ''}
              </button>

              <button
                type="button"
                onclick="appActions.toggleHomeAlertsExpanded()"
                class="h-7 px-2.5 rounded-full text-[10.5px] font-bold border-0 cursor-pointer shrink-0 inline-flex items-center gap-1"
                style="background-color: var(--bg-subtle); color: var(--text-secondary);"
              >
                <span>${alertsExpanded ? 'Thu gọn' : 'Mở xem'}</span>
                <i class="fa-solid ${alertsExpanded ? 'fa-chevron-up' : 'fa-chevron-down'} text-[9px]"></i>
              </button>
            </div>

            ${alertsExpanded ? `
              <div class="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                ${visibleAlerts.map(item => {
                  const colorVar = item.tone === 'danger' ? 'var(--danger)' : item.tone === 'warning' ? 'var(--warning)' : 'var(--accent)';
                  const softVar = item.tone === 'danger' ? 'var(--danger-soft)' : item.tone === 'warning' ? 'var(--warning-soft)' : 'var(--accent-soft)';
                  return `
                    <div class="rounded-[14px] p-2.5 flex items-center justify-between gap-2.5 min-w-0" style="background-color: var(--bg-subtle);">
                      <div onclick="${item.onAction}" class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <span class="w-9 h-9 rounded-[11px] inline-flex items-center justify-center text-[13px] shrink-0" style="background-color: ${softVar}; color: ${colorVar};">
                          <i class="fa-solid ${escapeHtml(item.icon)}"></i>
                        </span>
                        <div class="min-w-0 flex-1">
                          <div class="text-[12px] font-extrabold truncate leading-snug" style="color: var(--text-primary);">${escapeHtml(item.title)}</div>
                          <div class="flex items-center gap-1.5 text-[10.5px] mt-0.5 min-w-0">
                            <span class="font-bold shrink-0" style="color: ${colorVar};">${escapeHtml(item.badge)}</span>
                            <span style="color: var(--text-muted);">·</span>
                            <span class="truncate" style="color: var(--text-secondary);">${escapeHtml(item.sub)}</span>
                          </div>
                        </div>
                      </div>

                      <div class="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onclick="${item.onAction}"
                          class="h-7 px-2.5 rounded-[9px] border-0 text-[10.5px] font-extrabold cursor-pointer whitespace-nowrap"
                          style="background-color: var(--bg-surface); color: ${colorVar};"
                        >${escapeHtml(item.actionLabel)}</button>
                        <button
                          type="button"
                          onclick="appActions.dismissHomeAlert('${escapeHtml(item.id)}')"
                          title="Ẩn nhắc nhở này"
                          aria-label="Ẩn nhắc nhở này"
                          class="w-7 h-7 rounded-[9px] border-0 text-[11px] font-bold cursor-pointer inline-flex items-center justify-center shrink-0"
                          style="background-color: var(--bg-surface); color: var(--text-muted);"
                        ><i class="fa-solid fa-check"></i></button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </section>
        ` : ''}

        <!-- HÀNG 2: KHỐI LỊCH & ĐIỀU PHỐI (BOX RIÊNG) + BỤC BẢNG VÀNG (BOX RIÊNG) -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section id="as-home-dispatch-card" class="lg:col-span-8 xl:col-span-9 as-humind-card rounded-[22px] overflow-hidden flex flex-col">
            <div class="px-4 py-2.5 flex items-center justify-between gap-2 text-white" style="background-color: var(--hero-bg);">
              <div class="flex items-center gap-2 min-w-0">
                <button type="button" onclick="appActions.setMonth(${prevMonth}); appActions.setYear(${prevYear});" class="w-7 h-7 rounded-full border-0 cursor-pointer text-white/80 hover:text-white flex items-center justify-center" style="background-color: rgba(255,255,255,0.08);">‹</button>
                <span class="text-[13px] font-extrabold truncate">Tháng ${targetMonth}, ${targetYear}</span>
                <button type="button" onclick="appActions.setMonth(${nextMonth}); appActions.setYear(${nextYear});" class="w-7 h-7 rounded-full border-0 cursor-pointer text-white/80 hover:text-white flex items-center justify-center" style="background-color: rgba(255,255,255,0.08);">›</button>
                ${selectedIso !== todayIso ? `
                  <button type="button" onclick="appActions.setHomeSelectedDate('${escapeHtml(todayIso)}')" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border-0 cursor-pointer" style="background-color: rgba(251,146,60,0.2); color: #fb923c;">Hôm nay</button>
                ` : ''}
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span class="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold" style="background-color: rgba(255,255,255,0.1); color: #e4e4e7;">
                  ${escapeHtml(formatDayMonth(selectedIso))} · ${selectedStats.dayShows.length} show
                </span>
                <button type="button" onclick="appActions.openAddModal('${escapeHtml(selectedIso)}')" class="h-7 px-3 rounded-full text-[11px] font-extrabold text-white border-0 cursor-pointer" style="background: var(--accent-grad);">
                  + Nổ show
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-[380px_minmax(0,1fr)] items-stretch flex-1" style="background-color: var(--bg-surface); color: var(--text-primary);">
              <div class="p-3 md:border-r" style="border-color: var(--border-subtle);">
                <div class="rounded-[18px] overflow-hidden h-full flex flex-col justify-between" style="background-color: var(--bg-subtle);">
                  <div style="background-color: var(--bg-surface);" class="pb-2">
                    <div class="px-3 pt-3 pb-1 grid grid-cols-7 text-center text-[10.5px] font-bold" style="color: var(--text-muted);">
                      <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
                    </div>
                    <div class="px-3 pb-2 grid grid-cols-7 gap-y-0.5 text-center">
                      ${buildMonthCalendarCells(targetYear, targetMonth, selectedIso, todayIso, officialShows)}
                    </div>
                  </div>

                  <div class="flex-1 px-3.5 py-3 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2 text-[10px] whitespace-nowrap">
                        <span class="inline-flex items-center gap-1 font-extrabold" style="color: ${okColor};">
                          <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${okColor};"></span>
                          ${freeCrewList.length} Rảnh
                        </span>
                        <span class="inline-flex items-center gap-1 font-extrabold" style="color: var(--warning);">
                          <span class="w-1.5 h-1.5 rounded-full" style="background-color: var(--warning);"></span>
                          ${holdCrewList.length} Giữ
                        </span>
                        <span class="inline-flex items-center gap-1 font-extrabold" style="color: #ea580c;">
                          <span class="w-1.5 h-1.5 rounded-full" style="background-color: #ea580c;"></span>
                          ${busyCrewList.length} Đi show
                        </span>
                      </div>
                      <button
                        type="button"
                        onclick="appActions.setCheckDate('checkStart', '${escapeHtml(selectedIso)}'); appActions.setCheckDate('checkEnd', '${escapeHtml(selectedIso)}'); appActions.setTab('free_finder');"
                        class="px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer border-0 shrink-0 whitespace-nowrap"
                        style="background-color: var(--bg-surface); color: var(--accent);"
                      >Check nhiều ngày →</button>
                    </div>

                    <div class="flex flex-wrap gap-1.5">
                      ${freeCrewList.map(m => `
                        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[10.5px] font-bold" style="background-color: ${okSoft}; color: ${okColor};">
                          <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${okColor};"></span>
                          <span>${escapeHtml(m.name)}</span>
                        </span>
                      `).join('')}
                      ${holdCrewList.map(m => `
                        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[10.5px] font-bold" style="background-color: var(--warning-soft); color: var(--warning);">
                          <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: var(--warning);"></span>
                          <span>${escapeHtml(m.name)}</span>
                        </span>
                      `).join('')}
                      ${busyCrewList.map(m => `
                        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[10.5px] font-semibold" style="background-color: var(--bg-surface); color: var(--text-secondary);">
                          <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: #ea580c;"></span>
                          <span>${escapeHtml(m.name)}</span>
                        </span>
                      `).join('')}
                    </div>
                  </div>
                </div>
              </div>

              <!-- Cột phải: Show ngày được chọn -->
              <div class="p-4 flex flex-col justify-between gap-4 border-t md:border-t-0 min-w-0" style="border-color: var(--border-subtle);">
                <div class="space-y-3 flex-1 flex flex-col">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold uppercase tracking-wider" style="color: var(--text-muted);">
                      Show ngày ${escapeHtml(formatDayMonth(selectedIso))}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold" style="background-color: rgba(234, 88, 12, 0.12); color: #ea580c;">
                      ${selectedStats.dayShows.length} show
                    </span>
                  </div>

                  ${selectedStats.dayShows.length === 0 ? renderEmptyDaySceneHtml({
                    selectedIso,
                    freeCount: freeCrewList.length,
                    isDark
                  }) : renderShowDaySceneHtml({
                    selectedIso,
                    dayShows: selectedStats.dayShows,
                    isDark,
                    savedAvatars
                  })}
                </div>
              </div>
            </div>
          </section>

          <section class="lg:col-span-4 xl:col-span-3 as-humind-card as-podium-stage rounded-[22px] p-4 flex flex-col justify-between min-h-[320px]">
            <div class="flex items-center justify-between text-[12.5px] gap-1">
              <span class="font-extrabold truncate">Bảng Vàng · T${targetMonth}</span>
              <button
                type="button"
                onclick="appActions.openLeaderboardModal()"
                class="text-[11px] font-bold bg-transparent border-0 p-0 cursor-pointer"
                style="color: var(--accent);"
              >Xem BXH →</button>
            </div>

            ${podiumBoard.length === 0 ? `
              <div class="my-auto py-8 text-center text-[11.5px]" style="color: var(--text-muted);">Chưa có dữ liệu thi đua tháng này.</div>
            ` : `
              <div class="grid grid-cols-3 items-end gap-2 pt-5 min-w-0">
                ${podiumBoard.map(p => {
                  const m = p.item.member;
                  const prof = state.memberProfiles?.[m.id] || {};
                  const av = prof.avatarUrl || prof.avatar || savedAvatars[m.id] || '';
                  const pedStyle = p.rank === 1
                    ? 'height:104px;border-top-left-radius:14px;border-top-right-radius:14px;background:linear-gradient(180deg,rgba(249,115,22,0.25) 0%,rgba(249,115,22,0.03) 100%);border-top:1.5px solid rgba(251,146,60,0.7);'
                    : p.rank === 2
                      ? 'height:74px;border-top-left-radius:14px;border-top-right-radius:14px;background:linear-gradient(180deg,rgba(148,163,184,0.18) 0%,rgba(148,163,184,0.02) 100%);border-top:1px solid rgba(148,163,184,0.5);'
                      : 'height:56px;border-top-left-radius:14px;border-top-right-radius:14px;background:linear-gradient(180deg,rgba(217,119,6,0.18) 0%,rgba(217,119,6,0.02) 100%);border-top:1px solid rgba(217,119,6,0.45);';
                  const ghostSize = p.rank === 1 ? '82px' : p.rank === 2 ? '60px' : '48px';
                  const ghostColor = p.rank === 1 ? 'var(--accent)' : p.rank === 2 ? 'var(--text-primary)' : 'var(--warning)';
                  const ghostOp = p.rank === 1 ? '0.24' : p.rank === 2 ? '0.14' : '0.22';
                  return `
                    <div class="flex flex-col items-center min-w-0">
                      <div class="relative mb-2 flex flex-col items-center">
                        ${p.rank === 1 ? `<i class="fa-solid fa-crown as-crown-float text-[14px] mb-1" style="color: var(--accent);"></i>` : `<div class="h-[18px]"></div>`}
                        <span
                          class="w-10 h-10 rounded-full overflow-hidden inline-flex items-center justify-center text-[10.5px] font-extrabold text-white shrink-0"
                          style="background-color: ${escapeHtml(m.bg || '#27272a')}; box-shadow: 0 6px 16px -6px rgba(0,0,0,0.45);"
                        >
                          ${av ? `<img src="${escapeHtml(av)}" alt="${escapeHtml(m.name)}" class="w-full h-full object-cover block" />` : escapeHtml(getMemberInitials(m))}
                        </span>
                        <div class="text-[11px] font-extrabold mt-1.5 truncate max-w-full">${escapeHtml(m.name)}</div>
                        <div class="text-[10px] font-semibold" style="color: var(--text-muted);">${p.item.count} show</div>
                      </div>
                      <div class="as-podium-pedestal ${p.cls} w-full flex items-end justify-center pb-1.5 overflow-hidden" style="${pedStyle}">
                        <span class="as-rank-ghost ${p.ghost} font-black select-none pointer-events-none" style="font-size:${ghostSize};color:${ghostColor};opacity:${ghostOp};letter-spacing:-0.08em;line-height:0.78;">${p.rank}</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}

            <div class="rounded-[14px] p-3 mt-3 space-y-1.5" style="background-color: ${myRank === 1 && myMonthCount > 0 ? 'var(--accent-soft)' : 'var(--bg-subtle)'};">
              <div class="flex items-center justify-between gap-2 text-[11px]">
                <span class="font-extrabold truncate">
                  ${myRank === 1 && myMonthCount > 0 ? `👑 Bạn đang giữ #1 T${targetMonth}` : `Bạn #${myRank} · ${myMonthCount} show`}
                </span>
                <span class="text-[10px] font-bold shrink-0" style="color: var(--accent);">
                  ${myRank <= 3 && myMonthCount > 0 ? 'Trong bục' : `Còn ${gapToTop3} show vào bục`}
                </span>
              </div>
              ${!(myRank <= 3 && myMonthCount > 0) ? `
                <div class="h-1.5 rounded-full overflow-hidden" style="background-color: var(--bg-surface);">
                  <div class="h-full rounded-full" style="width: ${pctToTop3}%; background: var(--accent-grad);"></div>
                </div>
              ` : ''}
            </div>
          </section>
        </div>

        <!-- HÀNG 3: HẬU KỲ CẦN XỬ LÝ — 1 HÀNG 5 CỘT FULL MÀN HÌNH -->
        <section class="as-humind-card rounded-[22px] p-3.5 sm:p-4 space-y-2.5" style="background-color: var(--bg-surface);">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-7 h-7 rounded-[9px] inline-flex items-center justify-center text-white shrink-0" style="background: var(--accent-grad);">
                <i class="fa-solid fa-clapperboard text-[11px]"></i>
              </span>
              <div class="min-w-0 flex items-center gap-2 flex-wrap">
                <h2 class="text-[13.5px] sm:text-[14px] font-extrabold leading-tight truncate">Hậu kỳ cần xử lý</h2>
                <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold shrink-0" style="background-color: ${pendingPostCount > 0 ? 'var(--warning-soft)' : 'rgba(16, 185, 129, 0.14)'}; color: ${pendingPostCount > 0 ? 'var(--warning)' : '#059669'};">
                  ${pendingPostCount} chờ xử lý
                </span>
              </div>
            </div>
            <button
              type="button"
              onclick="appActions.setTab('shows')"
              class="h-7 px-3 rounded-full border-0 cursor-pointer text-[10.5px] font-extrabold shrink-0 whitespace-nowrap"
              style="background-color: var(--bg-subtle); color: var(--accent);"
            >Xem tất cả →</button>
          </div>

          ${pendingPost.length === 0
            ? `<div class="rounded-[12px] p-3 text-center text-[11.5px]" style="background-color: var(--bg-subtle); color: var(--text-muted);">Chưa có show nào kết thúc.</div>`
            : `
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                ${pendingPost.map(({ show: sh, isDone, badgeLabel }, idx) => {
                  const partner = getVisiblePartnerText(sh);
                  const isEditing = !isDone && sh.postStatus === 'editing';
                  const isUrgent = !isDone && (isEditing || idx === 0);
                  const cardBg = isDone
                    ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, var(--bg-subtle) 75%)'
                    : isUrgent
                      ? 'linear-gradient(135deg, rgba(249, 115, 22, 0.16) 0%, var(--bg-subtle) 75%)'
                      : 'linear-gradient(135deg, rgba(245, 158, 11, 0.11) 0%, var(--bg-subtle) 78%)';
                  const cardBorder = isDone
                    ? 'rgba(16, 185, 129, 0.28)'
                    : isUrgent
                      ? 'rgba(249, 115, 22, 0.30)'
                      : 'rgba(245, 158, 11, 0.20)';
                  const badgeBg = isDone
                    ? 'rgba(16, 185, 129, 0.18)'
                    : isUrgent
                      ? 'var(--accent-grad)'
                      : 'var(--warning-soft)';
                  const badgeColor = isDone
                    ? '#059669'
                    : isUrgent
                      ? '#ffffff'
                      : 'var(--warning)';
                  return `
                    <button
                      type="button"
                      onclick="appActions.openShowDetail('${escapeHtml(sh.id)}')"
                      class="as-post-card ${isUrgent ? 'is-urgent' : ''} rounded-[14px] px-3 py-2.5 flex sm:flex-col items-center sm:items-stretch justify-between gap-2.5 text-left cursor-pointer min-w-0"
                      style="background: ${cardBg}; border-color: ${cardBorder};"
                    >
                      <div class="min-w-0 flex-1 sm:space-y-1">
                        <div class="flex items-center gap-1.5 text-[10px]">
                          <span class="font-extrabold" style="color: ${isDone ? '#059669' : isUrgent ? 'var(--accent)' : 'var(--warning)'};">${escapeHtml(formatDateRangeShort(sh))}</span>
                          <span class="hidden sm:inline" style="color: var(--text-muted);">·</span>
                          <span class="hidden sm:inline font-semibold" style="color: var(--text-muted);">${isDone ? 'Xong' : 'Hậu kỳ'}</span>
                        </div>
                        <div class="text-[12.5px] sm:text-[13px] font-extrabold truncate" style="color: var(--text-primary);">
                          ${escapeHtml(sh.location)}${partner ? ` <span class="font-normal" style="color: var(--text-muted);">· ${escapeHtml(partner)}</span>` : ''}
                        </div>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0 sm:justify-between sm:pt-0.5">
                        <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold leading-tight" style="background: ${badgeBg}; color: ${badgeColor};">
                          ${escapeHtml(badgeLabel)}
                        </span>
                        <span class="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10.5px] shrink-0" style="background: var(--bg-surface); color: var(--text-secondary);">→</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            `
          }
        </section>
    </main>
  `;
}
