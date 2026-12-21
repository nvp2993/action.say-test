// ... existing code ...
function renderPricingAndColorsTabHtml() {
  const rates = state.ctpRatesConfig || {};
  const tc = state.themeConfig || {
    primaryColor: '#0f766e',
    dangerColor: '#dc2626',
    secondaryColor: '#f7b731',
    fontFamily: 'Be Vietnam Pro',
    baseFontSize: '13'
  };
  const allRules = Array.isArray(state.customColorRules) ? state.customColorRules : [];
// ... existing code ...
  return `
    <div class="space-y-4 tabular-nums">
      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3.5">
        ${renderSectionHeadingHtml('Giao diện & Font chữ toàn App (Theme Config)', `
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="adminProActions.resetThemeConfig()" class="px-2.5 py-1.5 rounded-[5px] bg-[#eef0f7] hover:bg-slate-200 text-slate-700 font-semibold text-xs cursor-pointer transition">Khôi phục mặc định</button>
            <button type="button" onclick="adminProActions.saveThemeConfig()" style="background-color: var(--accent);" class="px-3.5 py-1.5 rounded-[5px] text-white font-semibold text-xs cursor-pointer transition">Lưu giao diện</button>
          </div>
        `)}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-[6px] bg-[#f8f9fa] border border-[#eaedf1]">
            <span class="font-semibold text-slate-700">Màu nút chính (Accent)</span>
            <input id="adm-th-primary" type="color" value="${escapeHtml(tc.primaryColor || '#0f766e')}" class="w-8 h-7 rounded-[4px] border border-[#dce2ea] cursor-pointer bg-white p-0.5" />
          </div>
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-[6px] bg-[#f8f9fa] border border-[#eaedf1]">
            <span class="font-semibold text-slate-700">Màu nút NỔ SHOW</span>
            <input id="adm-th-danger" type="color" value="${escapeHtml(tc.dangerColor || '#dc2626')}" class="w-8 h-7 rounded-[4px] border border-[#dce2ea] cursor-pointer bg-white p-0.5" />
          </div>
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-[6px] bg-[#f8f9fa] border border-[#eaedf1]">
            <span class="font-semibold text-slate-700">Màu nút phụ / Note chi</span>
            <input id="adm-th-secondary" type="color" value="${escapeHtml(tc.secondaryColor || '#f7b731')}" class="w-8 h-7 rounded-[4px] border border-[#dce2ea] cursor-pointer bg-white p-0.5" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span class="text-[11px] font-semibold text-slate-500">Font chữ toàn App:</span>
            <select id="adm-th-font" class="w-full mt-1 h-8 px-2.5 border border-[#eaedf1] rounded-[5px] font-semibold bg-[#f8f9fa]">
              ${['Be Vietnam Pro', 'Inter', 'System UI'].map(f => `<option value="${f}" ${(tc.fontFamily || 'Be Vietnam Pro') === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div>
            <span class="text-[11px] font-semibold text-slate-500">Cỡ chữ cơ bản:</span>
            <select id="adm-th-size" class="w-full mt-1 h-8 px-2.5 border border-[#eaedf1] rounded-[5px] font-semibold bg-[#f8f9fa]">
              <option value="12" ${String(tc.baseFontSize) === '12' ? 'selected' : ''}>Nhỏ gọn (12px)</option>
              <option value="13" ${String(tc.baseFontSize || '13') === '13' ? 'selected' : ''}>Chuẩn (13px)</option>
              <option value="14" ${String(tc.baseFontSize) === '14' ? 'selected' : ''}>Lớn dễ đọc (14px)</option>
            </select>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl p-4 sm:p-5 border border-[#eaedf1] shadow-2xs space-y-3.5">
        ${renderSectionHeadingHtml('Đơn giá CTP mặc định', `
// ... existing code ...
      <!-- MOBILE FLOATING BOTTOM DOCK GỌN THẤP, SÁT ĐÁY TRÊN iOS -->
      <div
        id="as-admin-mobile-dock"
        role="navigation"
        aria-label="Điều hướng Admin"
        style="padding-bottom: max(4px, env(safe-area-inset-bottom));"
        class="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-2 pt-1 pointer-events-none transition-all duration-200 ease-out"
      >
// ... existing code ...
