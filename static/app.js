/* Clearbrook CDC — single-page application (vanilla JS, no build step). */
'use strict';

/* 线上环境强制 HTTPS，避免 Secure Cookie 在 HTTP 下不生效 */
const IS_IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(location.hostname);
if (location.protocol === 'http:' && !IS_IPV4 && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  location.replace(`https://${location.host}${location.pathname}${location.search}${location.hash}`);
}

/* ------------------------------------------------------------------ constants */
const LOW = 3.9;
const HIGH = 10.0;

const DIABETES = {
  type1: { label: '1 型糖尿病', short: '1 型', tone: 'info' },
  type2: { label: '2 型糖尿病', short: '2 型', tone: 'neutral' },
  gestational: { label: '妊娠期糖尿病', short: '妊娠期', tone: 'serious' },
  prediabetes: { label: '糖尿病前期', short: '前期', tone: 'warning' },
};

const APPOINTMENT_STATUS = {
  scheduled: { label: '已预约', tone: 'info', dot: 'info' },
  arrived: { label: '已到诊', tone: 'good', dot: 'good' },
  rescheduled: { label: '已改期', tone: 'warning', dot: 'warning' },
  cancelled: { label: '已取消', tone: 'neutral', dot: 'neutral' },
};

const READING_STATUS = {
  critical_low: { label: '过低', tone: 'critical', icon: 'arrowDown' },
  low: { label: '偏低', tone: 'serious', icon: 'arrowDown' },
  target: { label: '达标', tone: 'good', icon: 'check' },
  high: { label: '偏高', tone: 'warning', icon: 'arrowUp' },
  critical_high: { label: '过高', tone: 'critical', icon: 'arrowUp' },
};

const INJECTION_TYPES = {
  rapid: { label: '餐时 · 速效', short: '速效' },
  basal: { label: '基础 · 长效', short: '基础' },
};

const ROLE_LABELS = {
  admin: '系统管理员',
  receptionist: '接待员',
  cde: '认证糖尿病教育师',
  patient: '患者',
};

const TOKEN_KEY = 'clearbrook-session-token';
function authToken() {
  try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (error) { return ''; }
}
function saveAuthToken(token) {
  try { if (token) sessionStorage.setItem(TOKEN_KEY, token); } catch (error) { /* no-op */ }
}
function clearAuthToken() {
  try { sessionStorage.removeItem(TOKEN_KEY); } catch (error) { /* no-op */ }
}

const ICONS = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  pulse: '<path d="M3 12h4l2.5-7 5 14 2.5-7h4"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  calendarClock: '<path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7"/><path d="M16 2v4M8 2v4M3 10h18"/><circle cx="18" cy="18" r="4"/><path d="M18 16v2l1 1"/>',
  award: '<circle cx="12" cy="8" r="5.5"/><path d="M15.4 12.2 17 22l-5-3-5 3 1.6-9.8"/>',
  building: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-4h6v4"/><path d="M9 9h.01M15 9h.01M9 13h.01M15 13h.01"/>',
  box: '<path d="m21 16-9 5-9-5V8l9-5 9 5v8Z"/><path d="m3.3 7.1 8.7 4.9 8.7-4.9"/><path d="M12 22V12"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"/>',
  menu: '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  arrowUp: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  arrowDown: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  arrowUpRight: '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  info: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  mapPin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-4-7-13-7-13S5 11 5 15a7 7 0 0 0 7 7Z"/>',
  syringe: '<path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.5 2 8a7 7 0 0 1-7 7Z"/><path d="M2 21c0-3 1.9-5.4 4-6"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
  fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/>',
  chart: '<path d="M3 3v18h18"/><polyline points="7 15 11 11 15 14 20 7"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5"/>',
  filter: '<polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5 22 3"/>',
  note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 15h5"/>',
};

const SERIES_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)'];

/* ------------------------------------------------------------------ app state */
const state = {
  user: null,
  theme: document.documentElement.getAttribute('data-theme') || 'light',
  viewSeq: 0,
  authRedirecting: false,
  dashboardDays: 30,
  analysisPatientId: null,
  analysisDays: 30,
  patientTab: 'overview',
  readingDays: 30,
  patientSearch: '',
  patientType: 'all',
  appointmentFilters: { range: 'next30', status: '', q: '' },
  shellReady: false,
};

let chartObservers = [];
let navBuiltFor = null;

/* ------------------------------------------------------------------ utilities */
function $(selector, root = document) {
  return root.querySelector(selector);
}

function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function icon(name, size = 18, extraClass = '') {
  const content = ICONS[name] || ICONS.info;
  return `<svg class="${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;
}

function initials(name) {
  const text = String(name || '').trim();
  if (!text) return '?';
  if (/^[A-Za-z]/.test(text)) {
    return text.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  }
  return text[0];
}

function userInitials(displayName) {
  const text = String(displayName || '').trim();
  const parts = text.split(/\s*[·•]\s*/).filter(Boolean);
  return initials(parts.length ? parts[parts.length - 1] : text);
}

function parseISODate(iso) {
  if (!iso) return null;
  const [year, month, day] = String(iso).slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function dateToISO(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function todayISO() {
  return dateToISO(new Date());
}

function addDays(iso, days) {
  const base = parseISODate(iso) || new Date();
  base.setDate(base.getDate() + days);
  return dateToISO(base);
}

function fmtDate(iso, options = {}) {
  const dateObj = parseISODate(iso);
  if (!dateObj) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short', day: 'numeric', ...options,
  }).format(dateObj);
}

function fmtDateLong(iso) {
  const dateObj = parseISODate(iso);
  if (!dateObj) return '—';
  const datePart = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: 'long', day: 'numeric',
  }).format(dateObj);
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(dateObj);
  return `${datePart} · ${weekday}`;
}

function fmtWeekday(iso) {
  const dateObj = parseISODate(iso);
  if (!dateObj) return '';
  return new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(dateObj);
}

function fmtMonthDay(iso) {
  const dateObj = parseISODate(iso);
  if (!dateObj) return '';
  return `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  const datePart = iso.slice(0, 10);
  const timePart = iso.slice(11, 16);
  return `${fmtDate(datePart)} ${timePart}`;
}

function fmtDateTimeFull(iso) {
  if (!iso) return '—';
  return `${fmtDateLong(iso.slice(0, 10))} ${iso.slice(11, 16)}`;
}

function nowLocalInput() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

function num(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value));
}

function intFmt(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('zh-CN').format(Number(value));
}

function pct(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `${Number(value).toFixed(digits)}%`;
}

function signed(value, digits = 1, suffix = '') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '';
  const sign = Number(value) > 0 ? '+' : '';
  return `${sign}${Number(value).toFixed(digits)}${suffix}`;
}

function readingStatus(value) {
  const v = Number(value);
  if (v < 3.0) return 'critical_low';
  if (v < LOW) return 'low';
  if (v <= HIGH) return 'target';
  if (v <= 13.9) return 'high';
  return 'critical_high';
}

function durationSince(iso) {
  const dateObj = parseISODate(iso);
  if (!dateObj) return '—';
  const today = new Date();
  let months = (today.getFullYear() - dateObj.getFullYear()) * 12 + today.getMonth() - dateObj.getMonth();
  if (today.getDate() < dateObj.getDate()) months -= 1;
  if (months < 0) return '尚未开始';
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years && rest) return `${years} 年 ${rest} 个月`;
  if (years) return `${years} 年`;
  return `${Math.max(months, 0)} 个月`;
}

function debounce(fn, wait = 180) {
  let timer = null;
  return function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

/* ------------------------------------------------------------------ api client */
class ApiError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields || {};
  }
}

async function api(path, options = {}) {
  const init = {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers: {},
  };
  const token = authToken();
  if (token) init.headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  let response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    throw new ApiError('无法连接到服务器，请确认系统正在运行。', 0);
  }
  const contentType = response.headers.get('content-type') || '';
  let payload = null;
  if (contentType.includes('application/json')) {
    try { payload = await response.json(); } catch (error) { payload = null; }
  } else {
    payload = await response.text();
  }
  if (!response.ok) {
    const err = payload && payload.error ? payload.error : {};
    if (response.status === 401 && path !== '/api/login') {
      clearAuthToken();
    }
    if (response.status === 401 && !options.skipAuthRedirect) {
      handleUnauthorized();
    }
    throw new ApiError(err.message || `请求失败（${response.status}）`, response.status, err.fields);
  }
  return payload;
}

function handleUnauthorized() {
  clearAuthToken();
  if (state.authRedirecting) return;
  state.authRedirecting = true;
  window.setTimeout(() => { state.authRedirecting = false; }, 900);
  state.user = null;
  teardownCharts();
  renderLogin('登录状态已失效，请重新登录。');
}

/* --------------------------------------------------------------------- theme */
function applyTheme(theme, persist = true) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  if (persist) {
    try { localStorage.setItem('clearbrook-theme', state.theme); } catch (error) { /* no-op */ }
  }
  updateThemeButtons();
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
}

function updateThemeButtons() {
  $$('[data-theme-toggle]').forEach((button) => {
    button.innerHTML = icon(state.theme === 'dark' ? 'sun' : 'moon', 17);
    button.setAttribute('aria-label', state.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
    button.setAttribute('title', state.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
  });
}

/* --------------------------------------------------------------------- toast */
function toast(message, type = 'success', timeout = 4200) {
  const root = $('#toast-root');
  if (!root) return;
  const element = document.createElement('div');
  element.className = `toast ${type}`;
  const iconName = type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check';
  element.innerHTML = `${icon(iconName, 16)}<div class="toast-text"></div><button class="toast-close" aria-label="关闭提示">${icon('x', 14)}</button>`;
  $('.toast-text', element).textContent = message;
  const close = () => {
    element.classList.add('is-out');
    window.setTimeout(() => element.remove(), 220);
  };
  $('.toast-close', element).addEventListener('click', close);
  root.appendChild(element);
  window.setTimeout(close, timeout);
}

/* ---------------------------------------------------------------- modal shell */
let activeModalCleanup = null;

function openModal(options) {
  const {
    title,
    subtitle = '',
    body = '',
    submitText = '保存',
    cancelText = '取消',
    wide = false,
    danger = false,
    onSubmit = null,
    successMessage = '',
    extraFoot = '',
    hideSubmit = false,
  } = options;

  if (activeModalCleanup) activeModalCleanup();

  const root = $('#modal-root');
  const previousFocus = document.activeElement;
  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  root.innerHTML = `
    <div class="modal-backdrop" data-modal-backdrop>
      <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <form class="modal-form" novalidate>
          <div class="modal-head">
            <div>
              <h2 class="modal-title" id="modal-title">${esc(title)}</h2>
              ${subtitle ? `<p class="modal-sub">${esc(subtitle)}</p>` : ''}
            </div>
            <button type="button" class="icon-btn modal-close" data-modal-close aria-label="关闭">${icon('x', 18)}</button>
          </div>
          <div class="modal-body"></div>
          <div class="modal-foot">
            ${extraFoot}
            <span class="foot-spacer"></span>
            <button type="button" class="btn" data-modal-close>${esc(cancelText)}</button>
            ${hideSubmit ? '' : `<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submitText)}</button>`}
          </div>
        </form>
      </div>
    </div>`;

  const backdrop = $('[data-modal-backdrop]', root);
  const form = $('.modal-form', root);
  const bodyEl = $('.modal-body', root);
  bodyEl.innerHTML = body;
  const submitButton = $('button[type="submit"]', form);

  const cleanup = () => {
    if (!root.contains(backdrop)) return;
    root.innerHTML = '';
    document.body.style.overflow = previousOverflow;
    activeModalCleanup = null;
    if (previousFocus && typeof previousFocus.focus === 'function') {
      try { previousFocus.focus(); } catch (error) { /* no-op */ }
    }
    document.removeEventListener('keydown', onKeydown);
  };
  activeModalCleanup = cleanup;

  let busy = false;
  const close = () => {
    if (busy) return;
    cleanup();
  };

  const onKeydown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = $$(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      form
    ).filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', onKeydown);

  $$('[data-modal-close]', root).forEach((btn) => btn.addEventListener('click', close));
  backdrop.addEventListener('mousedown', (event) => {
    if (event.target === backdrop) close();
  });

  if (onSubmit) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy) return;
      clearFormErrors(form);
      busy = true;
      const original = submitButton.innerHTML;
      submitButton.disabled = true;
      submitButton.innerHTML = `<span class="spinner" aria-hidden="true"></span>保存中…`;
      try {
        await onSubmit(form);
        busy = false;
        cleanup();
        if (successMessage) toast(successMessage, 'success');
      } catch (error) {
        busy = false;
        submitButton.disabled = false;
        submitButton.innerHTML = original;
        if (error instanceof ApiError) {
          showFormErrors(form, error);
        } else {
          showModalAlert(form, error.message || '操作失败，请稍后重试。');
        }
      }
    });
  }

  window.setTimeout(() => {
    const firstField = form.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])');
    const focusTarget = firstField || submitButton || $('[data-modal-close]', form);
    if (focusTarget) focusTarget.focus();
  }, 30);

  return { form, close, backdrop };
}

function clearFormErrors(form) {
  $$('.field-error', form).forEach((el) => el.remove());
  $$('.is-invalid', form).forEach((el) => el.classList.remove('is-invalid'));
  $$('.form-alert.is-dynamic', form).forEach((el) => el.remove());
}

function showModalAlert(form, message) {
  const body = $('.modal-body', form);
  if (!body) return;
  let alert = $('.form-alert.is-dynamic', form);
  if (!alert) {
    alert = document.createElement('div');
    alert.className = 'form-alert is-dynamic';
    alert.setAttribute('role', 'alert');
    body.prepend(alert);
  }
  alert.textContent = message;
}

function showFormErrors(form, error) {
  const entries = Object.entries(error.fields || {}).filter(([, message]) => Boolean(message));
  if (!entries.length) {
    showModalAlert(form, error.message || '操作失败，请检查输入。');
    return;
  }
  showModalAlert(form, '请检查标记的字段后重试。');
  entries.forEach(([key, message]) => {
    let wrapper = form.querySelector(`[data-field="${cssEscape(key)}"]`);
    if (!wrapper) {
      const input = form.querySelector(`[name="${cssEscape(key)}"]`);
      wrapper = input ? input.closest('.field') : null;
    }
    if (!wrapper) return;
    wrapper.classList.add('is-invalid');
    const old = wrapper.querySelector('.field-error');
    if (old) old.remove();
    const note = document.createElement('p');
    note.className = 'field-error';
    note.textContent = message;
    wrapper.appendChild(note);
  });
  const first = form.querySelector('.is-invalid');
  if (first) {
    first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const field = first.querySelector('input, select, textarea, button');
    if (field) {
      try { field.focus({ preventScroll: true }); } catch (err) { field.focus(); }
    }
  }
}

function cssEscape(value) {
  if (window.CSS && CSS.escape) return CSS.escape(value);
  return String(value).replace(/["\\]/g, '\\$&');
}

function confirmDialog({ title, message, confirmText = '确认', danger = true, onConfirm }) {
  return openModal({
    title,
    body: `<p class="confirm-copy">${message}</p>`,
    submitText: confirmText,
    danger,
    onSubmit: async () => {
      await onConfirm();
    },
  });
}

function loadingButton(button, text = '处理中…') {
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = `<span class="spinner" aria-hidden="true"></span>${text}`;
  return () => {
    button.disabled = false;
    button.innerHTML = original;
  };
}

/* ---------------------------------------------------------------- data pieces */
function diabetesBadge(type) {
  const meta = DIABETES[type] || { label: type || '未知类型', tone: 'neutral' };
  return `<span class="badge ${meta.tone}">${esc(meta.label)}</span>`;
}

function appointmentBadge(status) {
  const meta = APPOINTMENT_STATUS[status] || { label: status || '未知', tone: 'neutral' };
  return `<span class="badge ${meta.tone}"><span class="dot"></span>${esc(meta.label)}</span>`;
}

function readingBadge(status) {
  const meta = READING_STATUS[status] || READING_STATUS.target;
  return `<span class="badge ${meta.tone}">${icon(meta.icon, 11)}${esc(meta.label)}</span>`;
}

function patientAvatar(name, className = 'avatar-sm') {
  return `<span class="${className}" aria-hidden="true">${esc(initials(name))}</span>`;
}

function patientHref(patientId) {
  if (!state.user || state.user.role === 'patient') return '';
  return `#/patients/${patientId}`;
}

function patientCell(id, name) {
  const href = patientHref(id);
  const inner = `<div class="patient-cell">
      ${patientAvatar(name)}
      <div class="patient-cell-text"><div class="cell-primary truncate">${esc(name)}</div><div class="cell-secondary">ID ${String(id).padStart(4, '0')}</div></div>
    </div>`;
  return href ? `<a href="${href}" aria-label="查看 ${esc(name)} 的档案">${inner}</a>` : inner;
}

function emptyState(iconName, title, description, action = '') {
  return `<div class="empty-state">
    <div class="empty-icon">${icon(iconName, 19)}</div>
    <div class="empty-title">${esc(title)}</div>
    ${description ? `<p class="empty-desc">${esc(description)}</p>` : ''}
    ${action}
  </div>`;
}

function chartEmpty(message, iconName = 'activity') {
  return `<div class="chart-empty">${icon(iconName, 28)}<span>${esc(message)}</span></div>`;
}

function errorState(message) {
  return `<div class="error-state">
    <div class="empty-icon">${icon('alert', 20)}</div>
    <h2>暂时无法加载</h2>
    <p>${esc(message || '请稍后重试。')}</p>
    <button class="btn" data-action="retry">${icon('refresh', 15)}重新加载</button>
  </div>`;
}

function skeletonPage(kind = 'dashboard') {
  if (kind === 'table') {
    return `<div style="display:grid;gap:14px">
      <div class="skeleton" style="height:39px;width:min(360px,100%)"></div>
      <div class="skeleton" style="height:360px;border-radius:14px"></div>
    </div>`;
  }
  if (kind === 'detail') {
    return `<div class="skeleton" style="height:100px;border-radius:20px;margin-bottom:14px"></div>
      <div class="skeleton" style="height:45px;width:min(560px,100%);margin-bottom:14px"></div>
      <div class="skeleton" style="height:380px;border-radius:14px"></div>`;
  }
  return `<div class="skeleton-kpis">
      <div class="skeleton skeleton-kpi"></div><div class="skeleton skeleton-kpi"></div>
      <div class="skeleton skeleton-kpi"></div><div class="skeleton skeleton-kpi"></div>
    </div>
    <div class="skeleton-grid">
      <div class="skeleton skeleton-card"></div><div class="skeleton skeleton-card"></div>
    </div>`;
}

/* ---------------------------------------------------------------------- login */
function loginArtMarkup() {
  return `<div class="login-art">
    <div class="brand-lockup">
      <span class="brand-mark">${icon('pulse', 22)}</span>
      <span><span class="brand-name">Clearbrook</span><span class="brand-sub">Diabetes Centre</span></span>
    </div>
    <div class="login-copy">
      <span class="kicker">Continuity of care, made visible</span>
      <h1>让每一次记录，<br><span class="soft">都进入连续照护。</span></h1>
      <p>把分散在纸质表格与个人设备中的血糖、营养、胰岛素和预约信息，带到一个由临床团队共同照护的连续视图里。</p>
    </div>
    <div class="login-art-footer">
      <span>多中心协作</span><span class="dot-sep"></span>
      <span>角色权限</span><span class="dot-sep"></span>
      <span>血糖趋势与异常追踪</span>
    </div>
    <div class="login-vitals" aria-hidden="true">
      <div class="ring"></div><div class="ring two"></div><div class="ring three"></div>
      <div class="pulse"><svg viewBox="0 0 300 300" fill="none">
        <path d="M22 166h52l22-55 37 120 28-79 19 36h98" stroke="#9ed3c1" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>
        <circle cx="180" cy="152" r="3.2" fill="#d8f0e8" opacity=".9"/>
        <circle cx="93" cy="111" r="2.2" fill="#9ed3c1" opacity=".55"/>
      </svg></div>
    </div>
  </div>`;
}

function renderLogin(message = '') {
  state.user = null;
  state.shellReady = false;
  navBuiltFor = null;
  teardownCharts();
  if (activeModalCleanup) activeModalCleanup();
  document.body.classList.remove('nav-open');
  const app = $('#app');
  app.innerHTML = `<div class="login-page">
    <button class="icon-btn bordered theme-login" data-theme-toggle aria-label="切换主题"></button>
    ${loginArtMarkup()}
    <section class="login-panel">
      <div class="login-card">
        <div class="brand-lockup mobile-brand">
          <span class="brand-mark">${icon('pulse', 21)}</span>
          <span><span class="brand-name">Clearbrook</span><span class="brand-sub">Diabetes Centre</span></span>
        </div>
        <h1 class="login-title">登录照护工作台</h1>
        <p class="login-subtitle">使用中心分配的账号访问患者档案、预约与临床数据。</p>
        <form class="login-form" id="login-form" novalidate>
          <div class="form-alert ${message ? '' : 'hidden'}" role="alert" id="login-alert">${esc(message)}</div>
          <div class="field" data-field="username">
            <label for="login-username">用户名<span class="required-mark">*</span></label>
            <input id="login-username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="如 cde01" required>
          </div>
          <div class="field" data-field="password">
            <label for="login-password">密码<span class="required-mark">*</span></label>
            <input id="login-password" name="password" type="password" autocomplete="current-password" placeholder="输入密码" required>
          </div>
          <div class="login-options">
            <span>课程演示环境 · 虚构数据</span>
            <span>安全会话 · 12 小时</span>
          </div>
          <button class="btn btn-primary login-submit" type="submit">登录</button>
        </form>
        <div class="demo-accounts">
          <div class="demo-label"><span>演示账号</span><span>点击自动填入 · 密码 demo1234</span></div>
          <div class="demo-grid">
            <button class="demo-btn" type="button" data-demo-user="admin"><strong>系统管理员</strong><span>admin · 基础数据与全院视图</span></button>
            <button class="demo-btn" type="button" data-demo-user="reception"><strong>接待员</strong><span>reception · 预约与患者登记</span></button>
            <button class="demo-btn" type="button" data-demo-user="cde01"><strong>CDE 陈晓岚</strong><span>cde01 · 临床记录与分析</span></button>
            <button class="demo-btn" type="button" data-demo-user="patient01"><strong>患者 张伟</strong><span>patient01 · 个人健康视图</span></button>
          </div>
        </div>
        <div class="login-foot">
          <span>Clearbrook CDC · 课程演示系统</span>
          <span>v1.0</span>
        </div>
      </div>
    </section>
  </div>`;

  updateThemeButtons();

  const form = $('#login-form');
  const alertBox = $('#login-alert');
  $$('[data-demo-user]', app).forEach((button) => {
    button.addEventListener('click', () => {
      $('#login-username').value = button.dataset.demoUser;
      $('#login-password').value = 'demo1234';
      $('#login-password').focus();
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormErrors(form);
    if (alertBox) {
      alertBox.classList.add('hidden');
      alertBox.textContent = '';
    }
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    if (!username) {
      form.querySelector('[data-field="username"]').classList.add('is-invalid');
      return;
    }
    if (!password) {
      form.querySelector('[data-field="password"]').classList.add('is-invalid');
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span>登录中…`;
    try {
      const data = await api('/api/login', {
        method: 'POST',
        body: { username, password },
        skipAuthRedirect: true,
      });
      saveAuthToken(data.token);
      state.user = data.user;
      state.shellReady = false;
      navBuiltFor = null;
      state.authRedirecting = false;
      ensureShell();
      if (!location.hash || location.hash === '#' || location.hash === '#/login') {
        navigate('/overview', true);
      } else {
        renderRoute();
      }
      toast(`欢迎回来，${data.user.display_name}`, 'success');
    } catch (error) {
      button.disabled = false;
      button.textContent = '登录';
      if (alertBox) {
        alertBox.classList.remove('hidden');
        alertBox.textContent = error.message || '登录失败，请重试。';
      }
      if (error instanceof ApiError && error.fields) {
        showFormErrors(form, error);
      }
    }
  });
}

/* --------------------------------------------------------------- app shell/nav */
function navGroupsFor(role) {
  if (role === 'patient') {
    return [
      { label: '我的照护', items: [
        { base: 'overview', label: '我的概览', icon: 'overview', href: '#/overview' },
        { base: 'analysis', label: '我的血糖', icon: 'activity', href: '#/analysis' },
        { base: 'appointments', label: '我的预约', icon: 'calendar', href: '#/appointments' },
      ] },
    ];
  }
  const clinical = [
    { base: 'overview', label: '总览', icon: 'overview', href: '#/overview' },
    { base: 'patients', label: '患者管理', icon: 'users', href: '#/patients' },
    { base: 'analysis', label: '血糖分析', icon: 'activity', href: '#/analysis' },
    { base: 'appointments', label: '预约管理', icon: 'calendar', href: '#/appointments' },
  ];
  if (role === 'receptionist') {
    return [{ label: '前台工作台', items: clinical.filter((item) => item.base !== 'analysis') }];
  }
  if (role === 'cde') {
    return [{ label: '临床工作台', items: clinical }];
  }
  return [
    { label: '临床工作台', items: clinical },
    { label: '系统设置', items: [
      { base: 'cdes', label: 'CDE 管理', icon: 'award', href: '#/cdes' },
      { base: 'centers', label: '中心与诊室', icon: 'building', href: '#/centers' },
      { base: 'resources', label: '资源管理', icon: 'box', href: '#/resources' },
    ] },
  ];
}

function navMarkup(role) {
  return navGroupsFor(role).map((group) => `
    <div class="nav-group">
      <div class="nav-label">${esc(group.label)}</div>
      ${group.items.map((item) => `<a class="nav-item" data-nav-base="${item.base}" href="${item.href}">${icon(item.icon, 17)}<span>${esc(item.label)}</span></a>`).join('')}
    </div>`).join('');
}

function ensureShell() {
  if (!state.user) return;
  if (!state.shellReady) {
    const app = $('#app');
    const user = state.user;
    app.innerHTML = `<div class="app-shell">
      <aside class="sidebar" id="sidebar" aria-label="主导航">
        <div class="sidebar-top">
          <a class="brand-lockup" href="#/overview" aria-label="Clearbrook 首页">
            <span class="brand-mark">${icon('pulse', 21)}</span>
            <span><span class="brand-name">Clearbrook</span><span class="brand-sub">Diabetes Centre</span></span>
          </a>
        </div>
        <nav class="sidebar-nav" id="sidebar-nav"></nav>
        <div class="sidebar-bottom">
          <div class="user-card">
            <span class="user-avatar">${esc(userInitials(user.display_name))}</span>
            <div class="user-meta"><strong>${esc(user.display_name)}</strong><span>${esc(ROLE_LABELS[user.role] || user.role)}</span></div>
          </div>
          <div class="sidebar-actions">
            <button class="icon-btn" data-theme-toggle aria-label="切换主题"></button>
            <button class="icon-btn" data-action="logout" aria-label="退出登录" title="退出登录">${icon('logout', 17)}</button>
            <span class="sidebar-foot-note">课程演示环境 · v1.0</span>
          </div>
        </div>
      </aside>
      <div class="sidebar-scrim" data-action="close-nav"></div>
      <div class="main-shell">
        <header class="topbar">
          <div class="topbar-inner">
            <button class="icon-btn bordered menu-btn" data-action="open-nav" aria-label="打开导航">${icon('menu', 18)}</button>
            <div class="topbar-copy">
              <div class="topbar-breadcrumb"><span>Clearbrook CDC</span><span>/</span><span id="page-crumb">工作台</span></div>
              <div class="topbar-title" id="page-title">总览</div>
            </div>
            <div class="topbar-right">
              <span class="today-chip"><span class="dot" aria-hidden="true"></span><span class="full-date">${esc(new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date()))}</span></span>
            </div>
          </div>
        </header>
        <main class="view" id="view" tabindex="-1"></main>
      </div>
    </div>`;
    state.shellReady = true;
    navBuiltFor = null;
    updateThemeButtons();
  }

  if (navBuiltFor !== state.user.role) {
    $('#sidebar-nav').innerHTML = navMarkup(state.user.role);
    navBuiltFor = state.user.role;
    $$('#sidebar-nav .nav-item').forEach((link) => {
      link.addEventListener('click', () => closeNav());
    });
  }
  updateThemeButtons();
}

function setActiveNav(base) {
  $$('#sidebar-nav .nav-item').forEach((link) => {
    const active = link.dataset.navBase === base;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const crumb = $('#page-crumb');
  if (crumb) {
    const activeLink = $(`#sidebar-nav .nav-item[data-nav-base="${base}"]`);
    crumb.textContent = activeLink ? activeLink.textContent.trim() : '工作台';
  }
}

function setTopbar(title) {
  const heading = $('#page-title');
  if (heading) heading.textContent = title;
  document.title = `${title} · Clearbrook CDC`;
}

function openNav() {
  document.body.classList.add('nav-open');
  const first = $('#sidebar-nav .nav-item');
  if (first) window.setTimeout(() => first.focus(), 220);
}

function closeNav() {
  document.body.classList.remove('nav-open');
}

/* -------------------------------------------------------------------- routing */
const ROLE_ROUTES = {
  admin: ['overview', 'patients', 'analysis', 'appointments', 'cdes', 'centers', 'resources'],
  cde: ['overview', 'patients', 'analysis', 'appointments'],
  receptionist: ['overview', 'patients', 'appointments'],
  patient: ['overview', 'analysis', 'appointments'],
};

function routePageTitle(base, role) {
  switch (base) {
    case 'overview':
      if (role === 'patient') return '我的概览';
      if (role === 'receptionist') return '前台概览';
      return '临床总览';
    case 'patients': return '患者管理';
    case 'analysis': return role === 'patient' ? '我的血糖' : '血糖分析';
    case 'appointments': return role === 'patient' || role === 'cde' ? '我的预约' : '预约管理';
    case 'cdes': return 'CDE 管理';
    case 'centers': return '中心与诊室';
    case 'resources': return '资源管理';
    default: return '工作台';
  }
}

function navigate(path, replace = false) {
  const target = `#${path.startsWith('/') ? path : `/${path}`}`;
  if (replace) {
    history.replaceState(null, '', target);
    renderRoute();
  } else if (location.hash === target) {
    renderRoute();
  } else {
    location.hash = target;
  }
}

function renderRoute() {
  if (!state.user) {
    renderLogin();
    return;
  }
  ensureShell();
  const raw = (location.hash || '#/overview').replace(/^#/, '');
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const base = parts[0] || 'overview';
  const allowed = ROLE_ROUTES[state.user.role] || ['overview'];
  if (!allowed.includes(base)) {
    navigate('/overview', true);
    return;
  }

  const query = new URLSearchParams(queryPart || '');
  state.viewSeq += 1;
  closeNav();
  teardownCharts();
  setActiveNav(base);
  setTopbar(routePageTitle(base, state.user.role));
  const view = $('#view');
  view.classList.remove('is-loading');
  view.innerHTML = skeletonPage(base === 'overview' || base === 'analysis' ? 'dashboard' : base === 'patients' ? 'table' : 'table');
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (base === 'overview') {
    renderDashboard();
  } else if (base === 'patients') {
    if (parts[1]) renderPatientDetail(Number(parts[1]), parts[2] || 'overview');
    else renderPatientsPage();
  } else if (base === 'analysis') {
    const patientParam = query.get('patient');
    if (patientParam) state.analysisPatientId = Number(patientParam);
    renderAnalysisPage();
  } else if (base === 'appointments') {
    renderAppointmentsPage();
  } else if (base === 'cdes' && state.user.role === 'admin') {
    renderCdesPage();
  } else if (base === 'centers' && state.user.role === 'admin') {
    renderCentersPage();
  } else if (base === 'resources' && state.user.role === 'admin') {
    renderResourcesPage();
  }
}

function refreshRoute() {
  renderRoute();
}

/* ------------------------------------------------------------------ chart core */
function teardownCharts() {
  chartObservers.forEach((observer) => {
    try { observer.disconnect(); } catch (error) { /* no-op */ }
  });
  chartObservers = [];
}

function observeChart(container, draw) {
  if (!container) return;
  let lastWidth = 0;
  const render = () => {
    if (!document.body.contains(container)) return;
    const width = Math.round(container.clientWidth || 0);
    if (width <= 0) return;
    lastWidth = width;
    draw(width);
  };
  requestAnimationFrame(render);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(debounce(() => {
      const width = Math.round(container.clientWidth || 0);
      if (width > 0 && width !== lastWidth) render();
    }, 90));
    observer.observe(container);
    chartObservers.push(observer);
  }
}

function svgElement(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (value !== null && value !== undefined) el.setAttribute(key, String(value));
  });
  return el;
}

function svgText(x, y, text, className, anchor = 'start') {
  const node = svgElement('text', { x, y, class: className, 'text-anchor': anchor });
  node.textContent = text;
  return node;
}

function niceScale(minValue, maxValue, tickCount = 5) {
  let min = Math.min(minValue, maxValue);
  let max = Math.max(minValue, maxValue);
  if (max - min < 1) { max = min + 2; }
  const rawStep = (max - min) / Math.max(1, tickCount - 1);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  let step;
  if (normalized <= 1) step = 1;
  else if (normalized <= 2) step = 2;
  else if (normalized <= 5) step = 5;
  else step = 10;
  step *= magnitude;
  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  const ticks = [];
  for (let value = niceMin; value <= niceMax + step * 0.001; value += step) {
    ticks.push(Number(value.toFixed(6)));
  }
  return { min: niceMin, max: niceMax, step, ticks };
}

function buildDailyRows(start, end, sourceRows, valueKeys = {}) {
  const map = new Map();
  (sourceRows || []).forEach((row) => {
    map.set(String(row.date).slice(0, 10), row);
  });
  const days = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 400) {
    const row = map.get(cursor) || {};
    const entry = { date: cursor };
    Object.entries(valueKeys).forEach(([targetKey, sourceKey]) => {
      entry[targetKey] = row[sourceKey] === undefined ? null : row[sourceKey];
    });
    days.push(entry);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return days;
}

function chartTableToggleMarkup() {
  return `<button class="btn btn-sm btn-ghost" type="button" data-toggle-chart aria-pressed="false" title="切换到表格视图">${icon('table', 14)}表格</button>`;
}

function bindChartToggles(root = document) {
  $$('[data-toggle-chart]', root).forEach((button) => {
    button.addEventListener('click', () => {
      const card = button.closest('.chart-card');
      if (!card) return;
      const toTable = !card.classList.contains('is-table');
      card.classList.toggle('is-table', toTable);
      button.setAttribute('aria-pressed', String(toTable));
      button.innerHTML = toTable ? `${icon('chart', 14)}图表` : `${icon('table', 14)}表格`;
      button.title = toTable ? '切换到图表视图' : '切换到表格视图';
    });
  });
}

function placeTooltip(tooltip, frame, x, y) {
  if (!tooltip || !frame) return;
  const frameRect = frame.getBoundingClientRect();
  const tooltipWidth = tooltip.offsetWidth || 150;
  const tooltipHeight = tooltip.offsetHeight || 60;
  let left = x + 14;
  if (left + tooltipWidth > frameRect.width - 6) left = x - tooltipWidth - 14;
  if (left < 6) left = Math.min(frameRect.width - tooltipWidth - 6, 6);
  let top = y - tooltipHeight - 12;
  if (top < 4) top = y + 16;
  tooltip.style.left = `${Math.max(4, left)}px`;
  tooltip.style.top = `${Math.max(4, top)}px`;
}

/* ------------------------------------------------------------- line chart draw */
function mountGlucoseChart(container, tableContainer, options) {
  const { trend, start, end, selectedPatient } = options;
  if (!container) return;
  const rows = buildDailyRows(start, end, trend, {
    avg: 'avg_value', min: 'min_value', max: 'max_value', count: 'count', low: 'low', high: 'high',
  });
  const hasData = rows.some((row) => row.count !== null && Number(row.count) > 0);
  if (!hasData) {
    container.innerHTML = chartEmpty('所选区间暂无血糖读数', 'droplet');
    if (tableContainer) tableContainer.innerHTML = '';
    return;
  }

  observeChart(container, (width) => {
    container.innerHTML = '';
    const height = 286;
    const margin = { top: 22, right: 22, bottom: 34, left: 43 };
    const plotW = Math.max(20, width - margin.left - margin.right);
    const plotH = height - margin.top - margin.bottom;
    const values = [];
    rows.forEach((row) => {
      if (row.avg !== null && row.avg !== undefined) values.push(Number(row.avg));
    });
    values.push(LOW, HIGH);
    const dataMin = Math.min(...values);
    const dataMax = Math.max(...values);
    const scale = niceScale(Math.max(0, dataMin - 1.2), dataMax + 1.2, 5);
    const xFor = (index) => rows.length <= 1
      ? margin.left + plotW / 2
      : margin.left + (index / (rows.length - 1)) * plotW;
    const yFor = (value) => margin.top + plotH - ((value - scale.min) / (scale.max - scale.min)) * plotH;

    const svg = svgElement('svg', {
      class: 'chart-svg',
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      role: 'img',
      tabindex: '0',
      'aria-label': `血糖日均趋势，${fmtDate(start)}至${fmtDate(end)}，共 ${rows.filter((r) => r.count).length} 天有读数。可使用左右方向键查看每日数据。`,
    });
    svg.style.height = `${height}px`;

    // target range band
    const bandTop = yFor(HIGH);
    const bandBottom = yFor(LOW);
    svg.appendChild(svgElement('rect', {
      x: margin.left, y: bandTop, width: plotW,
      height: Math.max(1, bandBottom - bandTop), class: 'chart-band', rx: 2,
    }));
    svg.appendChild(svgText(margin.left + 7, bandTop + 12, '目标范围 3.9–10.0', 'chart-band-text'));

    // grid + y labels
    scale.ticks.forEach((tick) => {
      const y = yFor(tick);
      if (y < margin.top - 1 || y > margin.top + plotH + 1) return;
      svg.appendChild(svgElement('line', {
        x1: margin.left, x2: margin.left + plotW, y1: y, y2: y, class: 'chart-grid-line',
      }));
      svg.appendChild(svgText(margin.left - 9, y + 3.5, String(Math.round(tick * 10) / 10), 'chart-axis-text', 'end'));
    });
    svg.appendChild(svgElement('line', {
      x1: margin.left, x2: margin.left + plotW,
      y1: margin.top + plotH, y2: margin.top + plotH, class: 'chart-axis-line',
    }));

    // x labels
    const labelEvery = Math.max(1, Math.ceil((rows.length - 1) / 6));
    rows.forEach((row, index) => {
      if (index % labelEvery !== 0 && index !== rows.length - 1) return;
      const x = xFor(index);
      if (index !== 0 && index !== rows.length - 1 && x < margin.left + 25) return;
      svg.appendChild(svgText(x, height - 12, fmtMonthDay(row.date), 'chart-axis-text', 'middle'));
    });

    // line segments and area
    let segments = [];
    let current = [];
    rows.forEach((row, index) => {
      if (row.avg === null || row.avg === undefined) {
        if (current.length) segments.push(current);
        current = [];
      } else {
        current.push({ index, value: Number(row.avg) });
      }
    });
    if (current.length) segments.push(current);
    segments.forEach((segment) => {
      if (segment.length < 2) return;
      const d = segment.map((point, i) => `${i === 0 ? 'M' : 'L'}${xFor(point.index).toFixed(2)},${yFor(point.value).toFixed(2)}`).join(' ');
      const areaD = `${d} L${xFor(segment[segment.length - 1].index).toFixed(2)},${margin.top + plotH} L${xFor(segment[0].index).toFixed(2)},${margin.top + plotH} Z`;
      // Area is drawn first so the line remains crisp.
      svg.appendChild(svgElement('path', { d: areaD, class: 'chart-area' }));
      svg.appendChild(svgElement('path', { d, class: 'chart-line' }));
    });

    // endpoint and label
    const lastIndex = [...rows].reverse().findIndex((row) => row.avg !== null && row.avg !== undefined);
    if (lastIndex >= 0) {
      const actualIndex = rows.length - 1 - lastIndex;
      const point = rows[actualIndex];
      const x = xFor(actualIndex);
      const y = yFor(Number(point.avg));
      svg.appendChild(svgElement('circle', { cx: x, cy: y, r: 4.3, class: 'chart-dot' }));
      const label = `${Number(point.avg).toFixed(1)}`;
      svg.appendChild(svgText(x + (actualIndex > rows.length * 0.75 ? -8 : 8), y - 11, label, 'chart-direct-label', actualIndex > rows.length * 0.75 ? 'end' : 'start'));
    }

    // interacting layer
    const crossX = margin.left;
    const crosshair = svgElement('line', {
      x1: crossX, x2: crossX, y1: margin.top, y2: margin.top + plotH, class: 'chart-crosshair', opacity: 0,
    });
    const crossDot = svgElement('circle', {
      cx: crossX, cy: margin.top, r: 4.3, class: 'chart-crosshair-dot', opacity: 0,
    });
    svg.appendChild(crosshair);
    svg.appendChild(crossDot);

    const overlay = svgElement('rect', {
      x: margin.left, y: margin.top, width: plotW, height: plotH,
      fill: 'transparent', style: 'cursor: crosshair',
    });
    svg.appendChild(overlay);

    const frame = container;
    frame.appendChild(svg);
    const tooltip = document.createElement('div');
    tooltip.className = 'chart-tooltip';
    frame.appendChild(tooltip);

    let activeIndex = -1;
    const renderTooltip = (index) => {
      const row = rows[index];
      if (!row) return;
      activeIndex = index;
      const x = xFor(index);
      const hasValue = row.avg !== null && row.avg !== undefined;
      const y = hasValue ? yFor(Number(row.avg)) : margin.top + plotH / 2;
      crosshair.setAttribute('x1', x);
      crosshair.setAttribute('x2', x);
      crosshair.setAttribute('opacity', hasValue ? '0.8' : '0.35');
      crossDot.setAttribute('cx', x);
      crossDot.setAttribute('cy', y);
      crossDot.setAttribute('opacity', hasValue ? '1' : '0');

      tooltip.innerHTML = '';
      const dateLine = document.createElement('div');
      dateLine.className = 'tt-date';
      dateLine.textContent = fmtDateLong(row.date);
      tooltip.appendChild(dateLine);
      if (hasValue) {
        const valueLine = document.createElement('div');
        valueLine.className = 'tt-value';
        valueLine.textContent = Number(row.avg).toFixed(1);
        const unit = document.createElement('span');
        unit.textContent = 'mmol/L 日均';
        valueLine.appendChild(unit);
        tooltip.appendChild(valueLine);
        const meta = document.createElement('div');
        meta.className = 'tt-meta';
        meta.textContent = `范围 ${Number(row.min).toFixed(1)}–${Number(row.max).toFixed(1)} · ${row.count} 条读数`;
        tooltip.appendChild(meta);
        if (Number(row.low) || Number(row.high)) {
          const statusLine = document.createElement('div');
          statusLine.className = 'tt-row';
          statusLine.textContent = `偏低 ${Number(row.low) || 0} · 偏高 ${Number(row.high) || 0}`;
          tooltip.appendChild(statusLine);
        }
      } else {
        const meta = document.createElement('div');
        meta.className = 'tt-meta';
        meta.textContent = '当天没有记录';
        tooltip.appendChild(meta);
      }
      tooltip.classList.add('is-visible');
      placeTooltip(tooltip, frame, x, y);
    };

    const hideTooltip = () => {
      tooltip.classList.remove('is-visible');
      crosshair.setAttribute('opacity', '0');
      crossDot.setAttribute('opacity', '0');
    };

    const nearestIndex = (clientX) => {
      const rect = svg.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * width;
      let nearest = 0;
      let distance = Infinity;
      rows.forEach((row, index) => {
        const d = Math.abs(xFor(index) - x);
        if (d < distance) { distance = d; nearest = index; }
      });
      return nearest;
    };

    overlay.addEventListener('pointermove', (event) => renderTooltip(nearestIndex(event.clientX)));
    overlay.addEventListener('pointerleave', hideTooltip);
    svg.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'Escape') { hideTooltip(); return; }
      let index = activeIndex;
      if (index < 0) index = rows.length - 1;
      if (event.key === 'ArrowLeft') index = Math.max(0, index - 1);
      if (event.key === 'ArrowRight') index = Math.min(rows.length - 1, index + 1);
      if (event.key === 'Home') index = 0;
      if (event.key === 'End') index = rows.length - 1;
      renderTooltip(index);
    });
    svg.addEventListener('blur', hideTooltip);

    const axisTitle = document.createElement('p');
    axisTitle.className = 'chart-note';
    axisTitle.innerHTML = `<span class="legend-inline"><span class="swatch band"></span>绿色区域为目标范围 ${LOW.toFixed(1)}–${HIGH.toFixed(1)} mmol/L</span><span>日均值，悬停或用方向键查看逐日详情</span>`;
    frame.appendChild(axisTitle);
  });

  if (tableContainer) {
    const rowsWithData = rows.filter((row) => row.count !== null && Number(row.count) > 0);
    tableContainer.innerHTML = `<table class="chart-table">
      <thead><tr><th>日期</th><th>日均</th><th>最低</th><th>最高</th><th>读数</th><th>偏低</th><th>偏高</th></tr></thead>
      <tbody>${rowsWithData.map((row) => `<tr>
        <td>${esc(fmtDate(row.date))}</td>
        <td>${num(row.avg)}</td><td>${num(row.min)}</td><td>${num(row.max)}</td>
        <td>${intFmt(row.count)}</td><td>${intFmt(row.low || 0)}</td><td>${intFmt(row.high || 0)}</td>
      </tr>`).join('')}</tbody></table>`;
  }
}

/* -------------------------------------------------------------- bar chart draw */
function mountBarChart(container, tableContainer, options) {
  const {
    rows, start, end, valueKey = 'count', unitsKey = null,
    ariaLabel = '每日数据', limit = null, unitLabel = '次',
    tableHeaders = ['日期', '数量'], emptyMessage = '所选区间暂无数据',
    allowZero = false,
  } = options;
  if (!container) return;
  const days = buildDailyRows(start, end, rows, {
    value: valueKey,
    units: unitsKey,
    cancelled: 'cancelled',
  }).map((row) => ({ ...row, value: row.value === null ? 0 : Number(row.value) }));
  const hasData = days.some((row) => row.value > 0);
  if (!hasData && !allowZero) {
    container.innerHTML = chartEmpty(emptyMessage, 'syringe');
    if (tableContainer) tableContainer.innerHTML = '';
    return;
  }

  observeChart(container, (width) => {
    container.innerHTML = '';
    const height = 244;
    const margin = { top: 20, right: 18, bottom: 30, left: 38 };
    const plotW = Math.max(20, width - margin.left - margin.right);
    const plotH = height - margin.top - margin.bottom;
    const maxCount = Math.max(1, ...days.map((row) => row.value));
    const scale = niceScale(0, maxCount, limit ? 4 : 4);
    if (limit && limit > scale.max) scale.max = limit;
    const yFor = (value) => margin.top + plotH - ((value - scale.min) / (scale.max - scale.min)) * plotH;
    const band = plotW / Math.max(1, days.length);
    const barWidth = Math.max(3, Math.min(24, band * 0.56));
    const xCenter = (index) => margin.left + band * (index + 0.5);

    const svg = svgElement('svg', {
      class: 'chart-svg',
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      role: 'img',
      tabindex: '0',
      'aria-label': ariaLabel,
    });
    svg.style.height = `${height}px`;

    scale.ticks.forEach((tick) => {
      const y = yFor(tick);
      if (y < margin.top - 1 || y > margin.top + plotH + 1) return;
      svg.appendChild(svgElement('line', {
        x1: margin.left, x2: margin.left + plotW, y1: y, y2: y, class: 'chart-grid-line',
      }));
      svg.appendChild(svgText(margin.left - 8, y + 3.5, String(Math.round(tick)), 'chart-axis-text', 'end'));
    });
    svg.appendChild(svgElement('line', {
      x1: margin.left, x2: margin.left + plotW,
      y1: margin.top + plotH, y2: margin.top + plotH, class: 'chart-axis-line',
    }));

    const labelEvery = Math.max(1, Math.ceil((days.length - 1) / 6));
    days.forEach((row, index) => {
      if (index % labelEvery !== 0 && index !== days.length - 1) return;
      const x = xCenter(index);
      if (index !== 0 && index !== days.length - 1 && x < margin.left + 20) return;
      svg.appendChild(svgText(x, height - 11, fmtMonthDay(row.date), 'chart-axis-text', 'middle'));
    });

    if (limit) {
      const y = yFor(limit);
      if (y >= margin.top && y <= margin.top + plotH) {
        svg.appendChild(svgElement('line', {
          x1: margin.left, x2: margin.left + plotW, y1: y, y2: y, class: 'chart-limit',
        }));
        svg.appendChild(svgText(margin.left + plotW - 2, y - 5, `每日上限 ${limit} ${unitLabel}`, 'chart-limit-label', 'end'));
      }
    }

    const bars = [];
    days.forEach((row, index) => {
      const x = xCenter(index) - barWidth / 2;
      const top = yFor(row.value);
      const barHeight = margin.top + plotH - top;
      if (row.value > 0) {
        const radius = Math.min(4, barWidth / 2, Math.max(1, barHeight));
        const path = svgElement('path', {
          d: `M${x},${top + barHeight} L${x},${top + radius} Q${x},${top} ${x + radius},${top} L${x + barWidth - radius},${top} Q${x + barWidth},${top} ${x + barWidth},${top + radius} L${x + barWidth},${top + barHeight} Z`,
          class: 'chart-bar',
        });
        svg.appendChild(path);
        bars.push({ index, path, row });
      }
    });

    const maxIndex = days.reduce((best, row, index) => row.value > days[best].value ? index : best, 0);
    if (days[maxIndex] && days[maxIndex].value > 0) {
      const row = days[maxIndex];
      const x = xCenter(maxIndex);
      const y = yFor(row.value) - 7;
      svg.appendChild(svgText(x, y, String(Math.round(row.value)), 'chart-direct-label', 'middle'));
    }

    const overlay = svgElement('rect', {
      x: margin.left, y: margin.top, width: plotW, height: plotH,
      fill: 'transparent', style: 'cursor: pointer',
    });
    svg.appendChild(overlay);

    container.appendChild(svg);
    const tooltip = document.createElement('div');
    tooltip.className = 'chart-tooltip';
    container.appendChild(tooltip);

    let activeIndex = -1;
    const show = (index, clientX = null) => {
      const row = days[index];
      if (!row) return;
      activeIndex = index;
      bars.forEach((bar) => bar.path.classList.toggle('is-active', bar.index === index));
      tooltip.innerHTML = '';
      const dateLine = document.createElement('div');
      dateLine.className = 'tt-date';
      dateLine.textContent = fmtDateLong(row.date);
      tooltip.appendChild(dateLine);
      const valueLine = document.createElement('div');
      valueLine.className = 'tt-value';
      valueLine.textContent = String(Math.round(row.value));
      const unit = document.createElement('span');
      unit.textContent = unitLabel;
      valueLine.appendChild(unit);
      tooltip.appendChild(valueLine);
      if (row.units !== null && row.units !== undefined) {
        const meta = document.createElement('div');
        meta.className = 'tt-meta';
        meta.textContent = `合计 ${num(row.units)} 单位`;
        tooltip.appendChild(meta);
      }
      if (row.cancelled !== null && row.cancelled !== undefined && Number(row.cancelled) > 0) {
        const meta = document.createElement('div');
        meta.className = 'tt-meta';
        meta.textContent = `其中已取消 ${row.cancelled} 次`;
        tooltip.appendChild(meta);
      }
      tooltip.classList.add('is-visible');
      const x = xCenter(index);
      const y = yFor(row.value);
      placeTooltip(tooltip, container, x, y);
    };
    const hide = () => {
      tooltip.classList.remove('is-visible');
      bars.forEach((bar) => bar.path.classList.remove('is-active'));
      activeIndex = -1;
    };
    const nearestIndex = (clientX) => {
      const rect = svg.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * width;
      return Math.max(0, Math.min(days.length - 1, Math.floor((x - margin.left) / band)));
    };
    overlay.addEventListener('pointermove', (event) => show(nearestIndex(event.clientX), event.clientX));
    overlay.addEventListener('pointerleave', hide);
    svg.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'Escape') { hide(); return; }
      let index = activeIndex < 0 ? 0 : activeIndex;
      if (event.key === 'ArrowLeft') index = Math.max(0, index - 1);
      if (event.key === 'ArrowRight') index = Math.min(days.length - 1, index + 1);
      if (event.key === 'Home') index = 0;
      if (event.key === 'End') index = days.length - 1;
      show(index);
    });
    svg.addEventListener('blur', hide);
  });

  if (tableContainer) {
    const visible = days.filter((row) => row.value > 0 || allowZero);
    const hasUnits = unitsKey;
    tableContainer.innerHTML = `<table class="chart-table">
      <thead><tr>${tableHeaders.map((heading) => `<th>${esc(heading)}</th>`).join('')}${hasUnits ? '<th>单位</th>' : ''}</tr></thead>
      <tbody>${visible.map((row) => `<tr><td>${esc(fmtDate(row.date))}</td><td>${Math.round(row.value)}</td>${hasUnits ? `<td>${num(row.units)}</td>` : ''}</tr>`).join('')}</tbody>
    </table>`;
  }
}

/* ------------------------------------------------------------------ page boot */
document.addEventListener('DOMContentLoaded', boot);

async function boot() {
  bindGlobalEvents();
  applyTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
  try {
    const data = await api('/api/me', { skipAuthRedirect: true });
    state.user = data.user;
    if (!state.user) {
      history.replaceState(null, '', location.pathname);
      renderLogin();
      return;
    }
    ensureShell();
    if (!location.hash) {
      history.replaceState(null, '', '#/overview');
    }
    renderRoute();
  } catch (error) {
    renderLogin(error instanceof ApiError && error.status === 401 ? '' : '无法连接到服务器，请确认系统已启动。');
  }
}

function bindGlobalEvents() {
  document.addEventListener('click', (event) => {
    const themeToggle = event.target.closest('[data-theme-toggle]');
    if (themeToggle) {
      event.preventDefault();
      toggleTheme();
      return;
    }
    const openNavButton = event.target.closest('[data-action="open-nav"]');
    if (openNavButton) {
      openNav();
      return;
    }
    const closeNavButton = event.target.closest('[data-action="close-nav"]');
    if (closeNavButton) {
      closeNav();
      return;
    }
    const logoutButton = event.target.closest('[data-action="logout"]');
    if (logoutButton) {
      event.preventDefault();
      logout();
      return;
    }
    const retry = event.target.closest('[data-action="retry"]');
    if (retry) {
      renderRoute();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
      closeNav();
    }
  });

  window.addEventListener('hashchange', () => {
    if (state.user) renderRoute();
    else renderLogin();
  });
}

async function logout() {
  try {
    await api('/api/logout', { method: 'POST', skipAuthRedirect: true });
  } catch (error) {
    /* logging out should always succeed locally */
  }
  clearAuthToken();
  state.user = null;
  state.shellReady = false;
  navBuiltFor = null;
  if (activeModalCleanup) activeModalCleanup();
  history.replaceState(null, '', location.pathname);
  renderLogin();
}


/* ================================================================== dashboard */
function clinicalKpisMarkup(data) {
  const k = data.kpis;
  const patientScope = Boolean(data.selected_patient);
  const targetDelta = k.target_delta;
  const targetDeltaClass = targetDelta > 0 ? 'good' : targetDelta < 0 ? 'bad' : '';
  const targetDeltaIcon = targetDelta > 0 ? 'arrowUp' : targetDelta < 0 ? 'arrowDown' : '';
  const avgDelta = k.avg_delta;
  const avgSignificant = avgDelta !== null && avgDelta !== undefined && Math.abs(avgDelta) >= 0.005;
  const avgTone = !avgSignificant ? 'neutral' : avgDelta < 0 ? 'good' : 'bad';
  const avgIcon = !avgSignificant ? '' : avgDelta < 0 ? 'arrowDown' : 'arrowUp';
  const breakdown = data.range_breakdown || { low: 0, target: 0, high: 0 };
  const periodLabel = `${data.days} 天`;
  return `<div class="kpi-layout">
    <article class="hero-card">
      <div class="hero-top">
        <div><span class="kicker">${patientScope ? 'Personal glucose control' : 'Glucose time in range'}</span></div>
        <span class="hero-period">${periodLabel}</span>
      </div>
      <div class="hero-value">${k.target_rate === null || k.target_rate === undefined ? '—' : Number(k.target_rate).toFixed(1)}<span class="suffix">%</span></div>
      <div class="hero-under">
        ${targetDelta !== null && targetDelta !== undefined ? `<span class="hero-delta ${targetDeltaClass}">${icon(targetDeltaIcon || 'activity', 12)}${signed(targetDelta, 1, ' pp')} 较上期</span>` : '<span class="hero-delta">尚无可比区间</span>'}
        <span>血糖达标率</span>
      </div>
      <div class="hero-breakdown">
        <span class="is-low"><i></i>偏低 ${intFmt(breakdown.low)}</span>
        <span><i></i>目标内 ${intFmt(breakdown.target)}</span>
        <span class="is-high"><i></i>偏高 ${intFmt(breakdown.high)}</span>
      </div>
      <div class="hero-footnote">${patientScope ? '个人数据视图' : `覆盖 ${intFmt(k.active_patients)} 位有血糖记录的患者`} · 目标范围 3.9–10.0 mmol/L</div>
    </article>
    <article class="stat-card">
      <div class="stat-top"><span class="stat-label">平均血糖</span><span class="stat-icon blue">${icon('droplet', 16)}</span></div>
      <div>
        <div class="stat-value">${k.avg_value === null || k.avg_value === undefined ? '—' : Number(k.avg_value).toFixed(2)}<span class="unit">mmol/L</span></div>
        <div class="stat-foot">
          ${avgDelta !== null && avgDelta !== undefined ? `<span class="delta ${avgTone}">${avgIcon ? icon(avgIcon, 11) : ''}${signed(avgDelta, 2)}</span><span>较上期</span>` : '<span>本区间平均值</span>'}
        </div>
      </div>
    </article>
    <article class="stat-card">
      <div class="stat-top"><span class="stat-label">异常读数</span><span class="stat-icon clay">${icon('alert', 16)}</span></div>
      <div>
        <div class="stat-value">${intFmt(k.abnormal)}<span class="unit">条</span></div>
        <div class="stat-foot"><span>偏低 ${intFmt(breakdown.low)}</span><span>·</span><span>偏高 ${intFmt(breakdown.high)}</span></div>
      </div>
    </article>
    <article class="stat-card">
      <div class="stat-top"><span class="stat-label">到诊预约</span><span class="stat-icon green">${icon('calendarClock', 16)}</span></div>
      <div>
        <div class="stat-value">${intFmt(k.arrived_appointments)}<span class="unit">次</span></div>
        <div class="stat-foot"><span>区间内已完成到诊</span></div>
      </div>
    </article>
  </div>`;
}

function glucoseTrendCardMarkup(data) {
  const scope = data.selected_patient ? esc(data.selected_patient.full_name) : '全部患者';
  return `<article class="card chart-card">
    <div class="card-head">
      <div>
        <h3 class="card-title">血糖趋势</h3>
        <p class="card-sub">${scope}的每日平均血糖 · ${esc(fmtDate(data.start))} – ${esc(fmtDate(data.end))}</p>
      </div>
      <div class="card-tools">${chartTableToggleMarkup()}</div>
    </div>
    <div class="card-body">
      <div class="chart-frame line-frame" id="glucose-chart"></div>
      <div class="chart-table chart-table-wrap" id="glucose-chart-table"></div>
    </div>
  </article>`;
}

function nutritionCardMarkup(data) {
  const nutrition = data.nutrition || {};
  const hasData = Number(nutrition.record_count) > 0;
  const fat = Number(nutrition.fat_ratio || 0);
  const protein = Number(nutrition.protein_ratio || 0);
  const carb = Number(nutrition.carb_ratio || 0);
  const total = fat + protein + carb || 1;
  const segments = [
    { key: 'fat', name: '脂肪', value: fat, color: SERIES_COLORS[0] },
    { key: 'protein', name: '蛋白质', value: protein, color: SERIES_COLORS[1] },
    { key: 'carb', name: '碳水', value: carb, color: SERIES_COLORS[2] },
  ];
  const visual = hasData ? `
    <div class="nutrition-shell">
      <div class="macro-bar" role="group" aria-label="平均宏量营养素比例">
        ${segments.map((segment) => `<button type="button" class="macro-seg" style="flex:${(segment.value / total * 100).toFixed(3)} 1 0;background:${segment.color}" data-macro-label="${esc(segment.name)}" data-macro-value="${segment.value.toFixed(1)}" aria-label="${esc(segment.name)} ${segment.value.toFixed(1)}%"></button>`).join('')}
      </div>
      <div class="macro-legend">
        ${segments.map((segment) => `<div class="macro-row">
          <span class="macro-name"><i style="background:${segment.color}"></i>${esc(segment.name)}</span>
          <span class="macro-value">${segment.value.toFixed(1)}%</span>
        </div>`).join('')}
      </div>
      <div class="chart-tooltip"></div>
      <div class="nutrition-meta">
        <span>平均总热量 <strong>${intFmt(nutrition.avg_calories)}</strong> kcal</span>
        <span>${intFmt(nutrition.record_count)} 份记录</span>
      </div>
    </div>` : chartEmpty('所选区间暂无营养记录', 'leaf');
  const table = hasData ? `<table class="chart-table">
      <thead><tr><th>营养素</th><th>平均占比</th></tr></thead>
      <tbody>${segments.map((segment) => `<tr><td>${esc(segment.name)}</td><td>${segment.value.toFixed(1)}%</td></tr>`).join('')}
      <tr><td>平均总热量</td><td>${intFmt(nutrition.avg_calories)} kcal</td></tr></tbody>
    </table>` : '';
  return `<article class="card chart-card">
    <div class="card-head">
      <div><h3 class="card-title">营养构成</h3><p class="card-sub">区间平均宏量营养素比例</p></div>
      <div class="card-tools">${hasData ? chartTableToggleMarkup() : ''}</div>
    </div>
    <div class="card-body">
      <div class="chart-frame">${visual}</div>
      <div class="chart-table chart-table-wrap">${table}</div>
    </div>
  </article>`;
}

function insulinCardMarkup(data) {
  const patientScope = Boolean(data.selected_patient);
  return `<article class="card chart-card">
    <div class="card-head">
      <div><h3 class="card-title">胰岛素使用</h3><p class="card-sub">${patientScope ? '每日注射次数 · 每人每日上限 6 次' : '全中心每日注射次数'}</p></div>
      <div class="card-tools">${chartTableToggleMarkup()}</div>
    </div>
    <div class="card-body">
      <div class="chart-frame" id="insulin-chart"></div>
      <div class="chart-table chart-table-wrap" id="insulin-chart-table"></div>
    </div>
  </article>`;
}

function alertsCardMarkup(data) {
  const alerts = (data.alerts || []).slice(0, 4);
  return `<article class="card">
    <div class="card-head">
      <div><h3 class="card-title">异常读数</h3><p class="card-sub">最近 ${alerts.length} 条超出目标范围</p></div>
      <span class="badge serious">${icon('alert', 11)}需关注</span>
    </div>
    <div class="card-body" style="padding-top:12px">
      ${alerts.length ? `<div class="alert-list">${alerts.map((alert) => {
        const status = READING_STATUS[alert.status] || READING_STATUS.high;
        const severity = alert.status === 'critical_low' || alert.status === 'critical_high' ? 'critical' : alert.value_mmol > HIGH ? 'high' : 'low';
        const nameMarkup = patientHref(alert.patient_id)
          ? `<a class="alert-name" href="#/patients/${alert.patient_id}">${esc(alert.patient_name)}</a>`
          : `<span class="alert-name">${esc(alert.patient_name)}</span>`;
        return `<div class="alert-item">
          <span class="alert-icon is-${severity}">${icon(status.icon, 14)}</span>
          <div class="alert-main">
            <div class="alert-line">${nameMarkup}<span class="alert-value">${Number(alert.value_mmol).toFixed(1)}<small> mmol/L</small></span>${readingBadge(alert.status)}</div>
            <div class="alert-meta">${esc(fmtDateTime(alert.reading_datetime))}</div>
            ${alert.note ? `<div class="alert-note">${esc(alert.note)}</div>` : ''}
          </div>
        </div>`;
      }).join('')}</div>` : emptyState('check', '区间内没有异常读数', '所有已记录的血糖值均在目标范围内。')}
    </div>
    <div class="card-footer">
      <span>区间内共 ${intFmt(data.kpis.abnormal)} 条异常读数</span>
      <a class="link" href="${state.user.role === 'patient' ? '#/analysis' : '#/patients'}">查看详情 ${icon('arrowRight', 13)}</a>
    </div>
  </article>`;
}

function appointmentTableMarkup(appointments, options = {}) {
  const {
    groupDates = false,
    showActions = false,
    showNote = false,
    emptyTitle = '暂无预约',
    emptyDesc = '当前筛选条件下没有预约记录。',
  } = options;
  if (!appointments || !appointments.length) {
    return emptyState('calendar', emptyTitle, emptyDesc);
  }
  const canManage = showActions && ['admin', 'receptionist'].includes(state.user.role);
  const noteCell = showNote ? '<th>临床记录</th>' : '';
  const actionCell = canManage ? '<th style="text-align:right">操作</th>' : '';
  const columnCount = 5 + (showNote ? 1 : 0) + (canManage ? 1 : 0);
  let body = '';
  let previousDate = null;
  appointments.forEach((appt) => {
    if (groupDates && appt.appointment_date !== previousDate) {
      const countForDate = appointments.filter((item) => item.appointment_date === appt.appointment_date).length;
      body += `<tr class="table-date-row"><td colspan="${columnCount}">
        ${esc(fmtDateLong(appt.appointment_date))}<span class="count">${countForDate} 个预约</span></td></tr>`;
      previousDate = appt.appointment_date;
    }
    const dateMarkup = groupDates
      ? `<div class="appointment-date"><strong>${esc(appt.appointment_time)}</strong><span>${esc(appt.center_name)}</span></div>`
      : `<div class="appointment-date"><strong>${esc(fmtDate(appt.appointment_date))} · ${esc(appt.appointment_time)}</strong><span>${esc(fmtWeekday(appt.appointment_date))}</span></div>`;
    const active = ['scheduled', 'rescheduled'].includes(appt.status);
    const actions = canManage ? `<td><div class="row-actions">
        ${active ? `<button class="btn btn-sm btn-ghost" data-appointment-action="arrive" data-id="${appt.appointment_id}" title="记录到诊">${icon('check', 14)}<span>到诊</span></button>` : ''}
        ${active ? `<button class="btn btn-sm btn-ghost" data-appointment-action="reschedule" data-id="${appt.appointment_id}" title="改期">${icon('calendarClock', 14)}<span>改期</span></button>` : ''}
        ${active ? `<button class="btn btn-sm btn-ghost" data-appointment-action="cancel" data-id="${appt.appointment_id}" title="取消预约">${icon('x', 14)}<span>取消</span></button>` : ''}
      </div></td>` : '';
    body += `<tr>
      <td>${dateMarkup}</td>
      <td>${patientCell(appt.patient_id, appt.patient_name)}</td>
      <td><div class="cell-stack"><span class="cell-primary">${esc(appt.cde_name)}</span><span class="cell-secondary">${esc(appt.employee_id)}</span></div></td>
      <td><div class="center-room"><strong>${esc(appt.center_name)}</strong><span>诊室 ${appt.room_number} · ${esc(appt.edu_resource_type)}</span></div></td>
      <td>${appointmentBadge(appt.status)}</td>
      ${showNote ? `<td><div class="detail-note">${appt.clinical_note ? esc(appt.clinical_note) : '<span class="muted">—</span>'}</div></td>` : ''}
      ${actions}
    </tr>`;
  });
  return `<div class="table-wrap"><table class="data-table">
    <thead><tr><th>时间</th><th>患者</th><th>接诊 CDE</th><th>中心 / 诊室</th><th>状态</th>${noteCell}${actionCell}</tr></thead>
    <tbody>${body}</tbody>
  </table></div>`;
}

function appointmentCompactListMarkup(appointments, options = {}) {
  const {
    emptyTitle = '暂无预约',
    emptyDesc = '该患者目前没有预约安排。',
  } = options;
  if (!appointments || !appointments.length) {
    return emptyState('calendar', emptyTitle, emptyDesc);
  }
  return `<div class="appointment-mini-list">${appointments.slice(0, 4).map((appt) => `<div class="appointment-mini">
    <div class="appointment-mini-when">
      <strong>${esc(fmtDate(appt.appointment_date))}</strong>
      <span>${esc(fmtWeekday(appt.appointment_date))} · ${esc(appt.appointment_time)}</span>
    </div>
    <div class="appointment-mini-main">
      <div class="appointment-mini-top"><span class="cell-primary">${esc(appt.cde_name)}</span>${appointmentBadge(appt.status)}</div>
      <div class="appointment-mini-meta">${esc(appt.center_name)} · 诊室 ${appt.room_number} · ${esc(appt.edu_resource_type)}</div>
    </div>
  </div>`).join('')}</div>`;
}

function bindMacroTooltips(card) {
  const shell = $('.nutrition-shell', card);
  if (!shell) return;
  const tooltip = $('.chart-tooltip', shell);
  const metrics = $$('.macro-seg', shell);
  if (!tooltip) return;
  const show = (button) => {
    tooltip.innerHTML = '';
    const dateLine = document.createElement('div');
    dateLine.className = 'tt-date';
    dateLine.textContent = '区间平均';
    tooltip.appendChild(dateLine);
    const valueLine = document.createElement('div');
    valueLine.className = 'tt-value';
    valueLine.textContent = `${button.dataset.macroValue}%`;
    const label = document.createElement('span');
    label.textContent = button.dataset.macroLabel;
    valueLine.appendChild(label);
    tooltip.appendChild(valueLine);
    tooltip.classList.add('is-visible');
    const rect = button.getBoundingClientRect();
    const shellRect = shell.getBoundingClientRect();
    placeTooltip(tooltip, shell, rect.left - shellRect.left + rect.width / 2, rect.top - shellRect.top);
  };
  const hide = () => tooltip.classList.remove('is-visible');
  metrics.forEach((button) => {
    button.addEventListener('pointerenter', () => show(button));
    button.addEventListener('pointerleave', hide);
    button.addEventListener('focus', () => show(button));
    button.addEventListener('blur', hide);
    button.addEventListener('click', () => show(button));
  });
}

function bindDashboardCharts(data) {
  bindChartToggles();
  mountGlucoseChart($('#glucose-chart'), $('#glucose-chart-table'), {
    trend: data.glucose_trend,
    start: data.start,
    end: data.end,
    selectedPatient: data.selected_patient,
  });
  mountBarChart($('#insulin-chart'), $('#insulin-chart-table'), {
    rows: data.insulin_daily,
    start: data.start,
    end: data.end,
    valueKey: 'count',
    unitsKey: 'units',
    unitLabel: '次',
    limit: data.selected_patient ? 6 : null,
    tableHeaders: ['日期', '注射次数'],
    ariaLabel: '每日胰岛素注射次数',
    emptyMessage: '所选区间暂无胰岛素注射记录',
  });
  $$('.chart-card', $('#dash-content')).forEach((card) => bindMacroTooltips(card));
}

function bindRangeControl(root, current, onChange) {
  $$('[data-days]', root).forEach((button) => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.days) === current));
    button.addEventListener('click', () => {
      const days = Number(button.dataset.days);
      if (!days || days === current) return;
      current = days;
      state.dashboardDays = days;
      $$('[data-days]', root).forEach((item) => item.setAttribute('aria-pressed', String(Number(item.dataset.days) === days)));
      onChange(days);
    });
  });
}

async function renderDashboard() {
  const seq = ++state.viewSeq;
  const view = $('#view');
  const role = state.user.role;
  const days = state.dashboardDays;
  view.innerHTML = `<div class="dashboard-root">
    <div class="toolbar">
      <div class="toolbar-left">
        <div class="range-control" role="group" aria-label="时间范围">
          <button type="button" data-days="7" aria-pressed="${days === 7}">7 天</button>
          <button type="button" data-days="30" aria-pressed="${days === 30}">30 天</button>
          <button type="button" data-days="90" aria-pressed="${days === 90}">90 天</button>
        </div>
        <span class="filter-context" id="dash-context">正在加载统计区间…</span>
      </div>
      <div class="toolbar-right">
        ${role === 'patient' ? `<a class="btn btn-sm" href="#/analysis">${icon('activity', 14)}查看我的血糖分析</a>` : `<a class="btn btn-sm" href="#/patients">${icon('users', 14)}查看患者</a>`}
      </div>
    </div>
    <div id="dash-content">${skeletonPage('dashboard')}</div>
  </div>`;

  const load = async (initial = false) => {
    const content = $('#dash-content');
    if (!content) return;
    if (!initial) view.classList.add('is-loading');
    try {
      const data = await api(`/api/dashboard?days=${days}`);
      if (seq !== state.viewSeq) return;
      content.innerHTML = data.mode === 'operations'
        ? operationsDashboardMarkup(data)
        : clinicalDashboardMarkup(data, role);
      view.classList.remove('is-loading');
      const context = $('#dash-context');
      if (context) context.textContent = `统计区间 ${fmtDate(data.start)} – ${fmtDate(data.end)}`;
      if (data.mode === 'clinical') {
        bindDashboardCharts(data);
      } else {
        bindChartToggles(content);
        const opsChart = $('#appointments-volume-chart');
        if (opsChart) {
          mountBarChart(opsChart, $('#appointments-volume-table'), {
            rows: data.appointment_trend,
            start: data.start,
            end: data.end,
            valueKey: 'count',
            cancelled: 'cancelled',
            unitLabel: '个',
            allowZero: true,
            tableHeaders: ['日期', '预约数'],
            ariaLabel: '每日预约数量',
          });
        }
      }
    } catch (error) {
      if (seq !== state.viewSeq) return;
      view.classList.remove('is-loading');
      content.innerHTML = errorState(error.message);
    }
  };

  bindRangeControl(view, days, async (newDays) => {
    state.dashboardDays = newDays;
    await load(false);
  });
  await load(true);
}

function clinicalDashboardMarkup(data, role) {
  const isPatient = role === 'patient';
  const patientName = data.selected_patient ? data.selected_patient.full_name : '';
  return `${clinicalKpisMarkup(data)}
    <div class="dashboard-grid">
      ${glucoseTrendCardMarkup(data)}
      ${nutritionCardMarkup(data)}
      ${insulinCardMarkup(data)}
      ${alertsCardMarkup(data)}
    </div>
    <section class="card" style="margin-top:14px">
      <div class="card-head with-border">
        <div><h3 class="card-title">区间预约</h3><p class="card-sub">${isPatient ? '你的预约记录' : patientName ? `${esc(patientName)}的预约记录` : '中心最近的预约安排'}</p></div>
        <a class="link" href="#/appointments">查看全部 ${icon('arrowRight', 13)}</a>
      </div>
      ${appointmentTableMarkup(data.recent_appointments, { showNote: false })}
    </section>`;
}

function operationsDashboardMarkup(data) {
  const k = data.kpis;
  return `<div class="kpi-layout ops">
    <article class="hero-card">
      <div class="hero-top"><div><span class="kicker">Appointments scheduled</span></div><span class="hero-period">${data.days} 天</span></div>
      <div class="hero-value">${intFmt(k.appointments)}<span class="suffix">个</span></div>
      <div class="hero-under"><span class="hero-delta">${icon('check', 12)}${intFmt(k.arrived)} 个已到诊</span><span>区间预约量</span></div>
      <div class="hero-breakdown">
        <span><i></i>待就诊 ${intFmt(k.scheduled)}</span>
        <span class="is-low"><i></i>已取消 ${intFmt(k.cancelled)}</span>
      </div>
      <div class="hero-footnote">接待台工作视图 · 不含临床读数</div>
    </article>
    <article class="stat-card">
      <div class="stat-top"><span class="stat-label">已到诊</span><span class="stat-icon green">${icon('check', 16)}</span></div>
      <div><div class="stat-value">${intFmt(k.arrived)}<span class="unit">次</span></div><div class="stat-foot"><span>区间内完成到诊</span></div></div>
    </article>
    <article class="stat-card">
      <div class="stat-top"><span class="stat-label">已取消</span><span class="stat-icon clay">${icon('x', 16)}</span></div>
      <div><div class="stat-value">${intFmt(k.cancelled)}<span class="unit">次</span></div><div class="stat-foot"><span>需要时可协助重新安排</span></div></div>
    </article>
    <article class="stat-card">
      <div class="stat-top"><span class="stat-label">新登记患者</span><span class="stat-icon blue">${icon('users', 16)}</span></div>
      <div><div class="stat-value">${intFmt(k.new_patients)}<span class="unit">位</span></div><div class="stat-foot"><span>区间内新建档案</span></div></div>
    </article>
  </div>
  <div class="dashboard-grid">
    <article class="card chart-card">
      <div class="card-head">
        <div><h3 class="card-title">预约量</h3><p class="card-sub">按日统计的预约数量</p></div>
        <div class="card-tools">${chartTableToggleMarkup()}</div>
      </div>
      <div class="card-body">
        <div class="chart-frame" id="appointments-volume-chart"></div>
        <div class="chart-table chart-table-wrap" id="appointments-volume-table"></div>
      </div>
    </article>
    <article class="card">
      <div class="card-head"><div><h3 class="card-title">预约状态</h3><p class="card-sub">区间内各状态分布</p></div></div>
      <div class="card-body">
        <div class="status-rail">
          ${[
            ['scheduled', k.scheduled, 'info'],
            ['arrived', k.arrived, 'good'],
            ['rescheduled', data.appointment_stats.rescheduled, 'warning'],
            ['cancelled', k.cancelled, 'neutral'],
          ].map(([status, count, tone]) => {
            const meta = APPOINTMENT_STATUS[status];
            const total = Math.max(1, data.appointment_stats.total || 1);
            const color = tone === 'good' ? 'var(--status-good)' : tone === 'warning' ? 'var(--status-warning)' : tone === 'neutral' ? 'var(--muted)' : 'var(--series-1)';
            return `<div class="status-rail-row">
              <span class="status-rail-label"><span class="status-dot ${tone === 'neutral' ? '' : tone}" style="${tone === 'neutral' ? 'background:var(--muted)' : ''}"></span>${esc(meta.label)}</span>
              <span class="status-rail-value">${intFmt(count)}</span>
              <span class="status-rail-bar" style="color:${color}"><span class="status-rail-fill" style="width:${Math.max(2, (Number(count) / total) * 100).toFixed(1)}%"></span></span>
            </div>`;
          }).join('')}
        </div>
        <div class="nutrition-meta"><span>总预约 <strong>${intFmt(data.appointment_stats.total)}</strong> 个</span><span>区间内</span></div>
      </div>
    </article>
  </div>
  <section class="card" style="margin-top:14px">
    <div class="card-head with-border">
      <div><h3 class="card-title">预约安排</h3><p class="card-sub">区间内前 12 条预约</p></div>
      <a class="link" href="#/appointments">前往预约管理 ${icon('arrowRight', 13)}</a>
    </div>
    ${appointmentTableMarkup(data.appointments, { showNote: false })}
  </section>`;
}

/* =================================================================== patients */
function patientTypeBadge(patient) {
  return diabetesBadge(patient.diabetes_type);
}

function patientTableMarkup(patients) {
  if (!patients.length) {
    return emptyState('search', '没有匹配的患者', '尝试更换搜索词或清除筛选条件。');
  }
  const clinical = ['admin', 'cde'].includes(state.user.role);
  return `<div class="table-wrap"><table class="data-table">
    <thead><tr><th>患者</th><th>糖尿病类型</th><th>年龄</th><th>联系方式</th>${clinical ? '<th>最近读数</th>' : ''}<th>下次预约</th><th style="text-align:right">操作</th></tr></thead>
    <tbody>${patients.map((patient) => {
      const latest = patient.latest_glucose;
      const latestStatus = latest !== null && latest !== undefined ? readingStatus(latest) : null;
      return `<tr>
        <td>${patientCell(patient.patient_id, patient.full_name)}</td>
        <td>${patientTypeBadge(patient)}</td>
        <td class="num">${patient.age === null || patient.age === undefined ? '—' : `${patient.age} 岁`}</td>
        <td><div class="cell-stack"><span class="cell-primary">${esc(patient.phone_number)}</span><span class="cell-secondary truncate">${esc(patient.email || '未登记邮箱')}</span></div></td>
        ${clinical ? `<td>${latest !== null && latest !== undefined
          ? `<div class="value-and-status"><span class="reading-value">${Number(latest).toFixed(1)}<small>mmol/L</small></span>${readingBadge(latestStatus)}</div>`
          : '<span class="muted">暂无数据</span>'}</td>` : ''}
        <td>${patient.next_appointment ? `${esc(fmtDate(patient.next_appointment))}<div class="cell-secondary">${esc(fmtWeekday(patient.next_appointment))}</div>` : '<span class="muted">未安排</span>'}</td>
        <td><div class="row-actions">
          <a class="btn btn-sm btn-ghost" href="#/patients/${patient.patient_id}">${icon('arrowRight', 14)}<span>查看</span></a>
          <button class="btn btn-sm btn-ghost" data-edit-patient="${patient.patient_id}">${icon('edit', 14)}<span>编辑</span></button>
        </div></td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

async function renderPatientsPage() {
  const seq = ++state.viewSeq;
  setTopbar('患者管理');
  const view = $('#view');
  const canManage = ['admin', 'cde', 'receptionist'].includes(state.user.role);
  try {
    const data = await api('/api/patients');
    if (seq !== state.viewSeq) return;
    const patients = data.patients || [];
    view.innerHTML = `<div class="toolbar">
      <div class="toolbar-left">
        <div class="search-box">${icon('search', 15)}<input id="patient-search" type="search" placeholder="搜索姓名、电话、邮箱或患者 ID" value="${esc(state.patientSearch)}" aria-label="搜索患者"></div>
        <select class="select-control" id="patient-type-filter" aria-label="按糖尿病类型筛选">
          <option value="all">全部类型</option>
          ${Object.entries(DIABETES).map(([key, meta]) => `<option value="${key}" ${state.patientType === key ? 'selected' : ''}>${esc(meta.label)}</option>`).join('')}
        </select>
        <span class="filter-context" id="patient-count">${patients.length} 位患者</span>
      </div>
      <div class="toolbar-right">
        ${canManage ? `<button class="btn btn-primary" data-action="add-patient">${icon('plus', 16)}新增患者</button>` : ''}
      </div>
    </div>
    <div id="patients-table">${patientTableMarkup(filterPatientList(patients))}</div>`;

    const renderFiltered = () => {
      const query = state.patientSearch.trim().toLowerCase();
      const filtered = patients.filter((patient) => {
        const typeMatch = state.patientType === 'all' || patient.diabetes_type === state.patientType;
        if (!typeMatch) return false;
        if (!query) return true;
        const haystack = [patient.full_name, patient.phone_number, patient.email || '', String(patient.patient_id)].join(' ').toLowerCase();
        return haystack.includes(query);
      });
      $('#patient-count').textContent = `${filtered.length} 位患者${filtered.length !== patients.length ? ` / 共 ${patients.length} 位` : ''}`;
      $('#patients-table').innerHTML = patientTableMarkup(filtered);
      bindPatientEditButtons(patients);
    };

    const search = $('#patient-search');
    search.addEventListener('input', debounce(() => {
      state.patientSearch = search.value;
      renderFiltered();
    }, 120));
    $('#patient-type-filter').addEventListener('change', (event) => {
      state.patientType = event.target.value;
      renderFiltered();
    });
    $('[data-action="add-patient"]')?.addEventListener('click', () => {
      openPatientForm(null, refreshRoute);
    });
    bindPatientEditButtons(patients);
  } catch (error) {
    if (seq !== state.viewSeq) return;
    view.innerHTML = errorState(error.message);
  }
}

function filterPatientList(patients) {
  const query = state.patientSearch.trim().toLowerCase();
  return patients.filter((patient) => {
    if (state.patientType !== 'all' && patient.diabetes_type !== state.patientType) return false;
    if (!query) return true;
    return [patient.full_name, patient.phone_number, patient.email || '', String(patient.patient_id)]
      .join(' ').toLowerCase().includes(query);
  });
}

function bindPatientEditButtons(patients) {
  $$('[data-edit-patient]').forEach((button) => {
    button.addEventListener('click', () => {
      const patient = patients.find((item) => String(item.patient_id) === button.dataset.editPatient);
      if (patient) openPatientForm(patient, refreshRoute);
    });
  });
}

/* ------------------------------------------------------------- patient detail */
function profileInfoMarkup(patient) {
  return `<div class="info-grid">
    <div class="info-item"><div class="info-label">患者 ID</div><div class="info-value num">#${String(patient.patient_id).padStart(4, '0')}</div></div>
    <div class="info-item"><div class="info-label">糖尿病类型</div><div class="info-value">${diabetesBadge(patient.diabetes_type)}</div></div>
    <div class="info-item"><div class="info-label">出生日期</div><div class="info-value">${esc(fmtDateLong(patient.birth_date))} · ${patient.age ?? '—'} 岁</div></div>
    <div class="info-item"><div class="info-label">确诊日期</div><div class="info-value">${esc(fmtDateLong(patient.diagnosis_date))} · 已管理 ${esc(durationSince(patient.diagnosis_date))}</div></div>
    <div class="info-item"><div class="info-label">电话号码</div><div class="info-value">${esc(patient.phone_number)}</div></div>
    <div class="info-item"><div class="info-label">电子邮箱</div><div class="info-value">${patient.email ? esc(patient.email) : '<span class="muted">未登记</span>'}</div></div>
    <div class="info-item" style="grid-column:1/-1"><div class="info-label">邮寄地址</div><div class="info-value">${esc(patient.mailing_address)}</div></div>
  </div>`;
}

function complicationsListMarkup(complications, editable = false) {
  if (!complications || !complications.length) {
    return emptyState('heart', '目前无已知并发症', '患者未报告任何并发症。');
  }
  return `<div class="complication-list">${complications.map((item) => `<div class="complication-item">
    <span class="complication-icon">${icon('heart', 13)}</span>
    <div class="complication-body">
      <div class="complication-name">${esc(item.name)}</div>
      <div class="complication-meta">${item.onset_date ? `发病于 ${esc(fmtDate(item.onset_date))}` : '发病日期未记录'}</div>
      ${item.note ? `<div class="complication-note">${esc(item.note)}</div>` : ''}
    </div>
    ${editable ? `<button class="icon-btn danger" data-delete-complication="${item.complication_id}" aria-label="删除 ${esc(item.name)}">${icon('trash', 14)}</button>` : ''}
  </div>`).join('')}</div>`;
}

function latestReadingsTableMarkup(readings, options = {}) {
  const { showActions = false } = options;
  if (!readings || !readings.length) {
    return emptyState('droplet', '暂无血糖记录', '患者还没有录入任何血糖读数。');
  }
  return `<div class="table-wrap scroll-y"><table class="data-table">
    <thead><tr><th>检测时间</th><th>血糖值</th><th>状态</th><th>备注</th>${showActions ? '<th style="text-align:right">操作</th>' : ''}</tr></thead>
    <tbody>${readings.map((reading) => {
      const status = reading.status || readingStatus(reading.value_mmol);
      const canNote = showActions && status !== 'target';
      return `<tr>
      <td><div class="cell-stack"><span class="cell-primary">${esc(fmtDate(reading.reading_datetime))}</span><span class="cell-secondary">${esc(reading.reading_datetime.slice(11, 16))}</span></div></td>
      <td><span class="reading-value">${Number(reading.value_mmol).toFixed(1)}<small>mmol/L</small></span></td>
      <td>${readingBadge(status)}</td>
      <td><div class="detail-note">${reading.note ? esc(reading.note) : '<span class="muted">—</span>'}</div></td>
      ${showActions ? `<td><div class="row-actions">${canNote ? `<button class="btn btn-sm btn-ghost" data-edit-note="${esc(reading.reading_datetime)}" data-value="${reading.value_mmol}" data-note="${esc(reading.note || '')}">${icon('note', 14)}<span>备注</span></button>` : ''}</div></td>` : ''}
    </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

function patientTabsFor(profile) {
  const canClinical = profile.can_view_clinical;
  const tabs = [{ id: 'overview', label: '概览', icon: 'fileText' }];
  if (canClinical) {
    tabs.push(
      { id: 'glucose', label: '血糖', icon: 'droplet' },
      { id: 'nutrition', label: '营养', icon: 'leaf' },
      { id: 'insulin', label: '胰岛素', icon: 'syringe' },
      { id: 'complications', label: '并发症', icon: 'heart' },
    );
  }
  tabs.push({ id: 'appointments', label: '预约', icon: 'calendar' });
  return tabs;
}

async function renderPatientDetail(patientId, requestedTab) {
  const seq = ++state.viewSeq;
  const view = $('#view');
  try {
    const profile = await api(`/api/patients/${patientId}`);
    if (seq !== state.viewSeq) return;
    const patient = profile.patient;
    setTopbar(patient.full_name);
    const canClinical = profile.can_view_clinical;
    const canEdit = ['admin', 'cde', 'receptionist'].includes(state.user.role);
    const canNote = ['admin', 'cde'].includes(state.user.role);
    const tabs = patientTabsFor(profile);
    const tab = tabs.some((item) => item.id === requestedTab) ? requestedTab : 'overview';
    const stats = profile.stats || {};
    const latest = profile.latest_readings && profile.latest_readings[0];
    view.innerHTML = `<button class="back-link" data-action="back-patients">${icon('arrowLeft', 13)}返回患者列表</button>
      <section class="patient-hero">
        <div class="patient-identity">
          <span class="patient-avatar">${esc(initials(patient.full_name))}</span>
          <div>
            <div class="patient-name-line"><h1>${esc(patient.full_name)}</h1>${patientTypeBadge(patient)}</div>
            <div class="patient-meta">
              <span>${icon('user', 12)}患者 ID #${String(patient.patient_id).padStart(4, '0')}</span>
              <span>${icon('phone', 12)}${esc(patient.phone_number)}</span>
              ${patient.email ? `<span>${icon('mail', 12)}${esc(patient.email)}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="patient-hero-actions">
          ${canClinical ? `<a class="btn" href="#/analysis?patient=${patient.patient_id}">${icon('activity', 15)}血糖分析</a>` : ''}
          ${canClinical ? `<button class="btn" data-action="share-patient">${icon('download', 15)}数据共享</button>` : ''}
          ${canEdit ? `<button class="btn" data-action="edit-patient">${icon('edit', 15)}编辑档案</button>` : ''}
          ${state.user.role === 'admin' ? `<button class="icon-btn bordered danger" data-action="delete-patient" title="删除患者档案" aria-label="删除患者档案">${icon('trash', 16)}</button>` : ''}
        </div>
      </section>
      ${canClinical ? `<div class="patient-snapshot">
        <div class="snapshot-item"><div class="snapshot-label">最近一次血糖</div><div class="snapshot-value">${latest ? `${Number(latest.value_mmol).toFixed(1)}<small>mmol/L</small>` : '—'}</div><div class="stat-foot">${latest ? readingBadge(latest.status || readingStatus(latest.value_mmol)) : '<span>尚无读数</span>'}</div></div>
        <div class="snapshot-item"><div class="snapshot-label">累计平均血糖</div><div class="snapshot-value">${stats.avg_value === null || stats.avg_value === undefined ? '—' : Number(stats.avg_value).toFixed(2)}<small>mmol/L</small></div><div class="stat-foot"><span>${intFmt(stats.days)} 个测量日</span></div></div>
        <div class="snapshot-item"><div class="snapshot-label">累计读数</div><div class="snapshot-value">${intFmt(stats.reading_count)}<small>条</small></div><div class="stat-foot"><span>全部历史记录</span></div></div>
        <div class="snapshot-item"><div class="snapshot-label">已知并发症</div><div class="snapshot-value">${intFmt((profile.complications || []).length)}<small>项</small></div><div class="stat-foot"><span>${(profile.complications || []).length ? '需定期随访' : '目前未报告'}</span></div></div>
      </div>` : ''}
      <div class="tabs" role="tablist" aria-label="患者档案分区">
        ${tabs.map((item) => `<button class="tab" type="button" role="tab" id="tab-${item.id}" aria-selected="${item.id === tab}" aria-controls="patient-tab-panel" data-patient-tab="${item.id}">${esc(item.label)}</button>`).join('')}
      </div>
      <div class="tab-panel" id="patient-tab-panel" role="tabpanel" aria-labelledby="tab-${tab}"></div>`;

    $('[data-action="back-patients"]').addEventListener('click', () => navigate('/patients'));
    $('[data-action="edit-patient"]')?.addEventListener('click', () => openPatientForm(patient, refreshRoute));
    $('[data-action="share-patient"]')?.addEventListener('click', (event) => downloadPatientShare(patient, event.currentTarget));
    $('[data-action="delete-patient"]')?.addEventListener('click', () => {
      confirmDialog({
        title: '删除患者档案',
        message: `将要永久删除 <strong>${esc(patient.full_name)}</strong> 及其全部血糖、营养、胰岛素、并发症和预约记录。此操作不可撤销。`,
        confirmText: '删除档案',
        onConfirm: async () => {
          await api(`/api/patients/${patient.patient_id}`, { method: 'DELETE' });
          toast('患者档案已删除', 'success');
          navigate('/patients');
        },
      });
    });
    $$('[data-patient-tab]').forEach((button) => {
      button.addEventListener('click', () => navigate(`/patients/${patient.patient_id}/${button.dataset.patientTab}`));
    });

    const panel = $('#patient-tab-panel');
    if (tab === 'overview') {
      await renderPatientOverview(panel, profile, seq);
    } else if (tab === 'glucose') {
      await renderGlucoseTab(panel, patient, seq, { canNote, canAdd: canClinical });
    } else if (tab === 'nutrition') {
      await renderNutritionTab(panel, patient, seq, canClinical);
    } else if (tab === 'insulin') {
      await renderInsulinTab(panel, patient, seq, canClinical);
    } else if (tab === 'complications') {
      await renderComplicationsTab(panel, patient, seq, canClinical && canNote);
    } else if (tab === 'appointments') {
      await renderPatientAppointmentsTab(panel, patient, seq);
    }
  } catch (error) {
    if (seq !== state.viewSeq) return;
    view.innerHTML = errorState(error.message);
  }
}

async function renderPatientOverview(panel, profile, seq) {
  const patient = profile.patient;
  const canClinical = profile.can_view_clinical;
  let appointments = [];
  try {
    const from = addDays(todayISO(), -60);
    const to = addDays(todayISO(), 180);
    const data = await api(`/api/appointments?from=${from}&to=${to}&patient_id=${patient.patient_id}`);
    appointments = data.appointments || [];
  } catch (error) {
    if (error.status !== 403) throw error;
  }
  if (seq !== state.viewSeq) return;
  const upcoming = appointments.filter((item) => item.appointment_date >= todayISO() && item.status !== 'cancelled').slice(0, 4);
  const displayAppointments = upcoming.length ? upcoming : appointments.slice(-4).reverse();
  panel.innerHTML = `<div class="overview-grid">
    ${canClinical ? `<section class="card">
      <div class="card-head with-border">
        <div><h3 class="card-title">最近血糖读数</h3><p class="card-sub">最近 5 条已记录读数</p></div>
        <a class="link" href="#/patients/${patient.patient_id}/glucose">全部记录 ${icon('arrowRight', 13)}</a>
      </div>
      ${latestReadingsTableMarkup(profile.latest_readings || [])}
    </section>` : `<section class="card">
      <div class="card-head with-border"><div><h3 class="card-title">预约安排</h3><p class="card-sub">即将到来的预约</p></div><a class="link" href="#/patients/${patient.patient_id}/appointments">查看全部 ${icon('arrowRight', 13)}</a></div>
      <div class="card-body" style="padding-top:2px">${appointmentCompactListMarkup(displayAppointments)}</div>
    </section>`}
    <section class="card">
      <div class="card-head with-border"><div><h3 class="card-title">联系与档案信息</h3><p class="card-sub">患者基础信息</p></div><span class="badge outline">${esc(DIABETES[patient.diabetes_type]?.short || '—')}</span></div>
      <div class="card-body">${profileInfoMarkup(patient)}</div>
    </section>
  </div>
  ${canClinical ? `<div class="overview-grid" style="margin-top:14px">
    <section class="card">
      <div class="card-head with-border"><div><h3 class="card-title">并发症</h3><p class="card-sub">患者当前报告的并发症</p></div><a class="link" href="#/patients/${patient.patient_id}/complications">管理 ${icon('arrowRight', 13)}</a></div>
      <div class="card-body">${complicationsListMarkup(profile.complications || [])}</div>
    </section>
    <section class="card">
      <div class="card-head with-border"><div><h3 class="card-title">预约</h3><p class="card-sub">即将到来的预约</p></div><a class="link" href="#/patients/${patient.patient_id}/appointments">查看全部 ${icon('arrowRight', 13)}</a></div>
      <div class="card-body" style="padding-top:2px">${appointmentCompactListMarkup(displayAppointments)}</div>
    </section>
  </div>` : ''}`;
}

async function renderGlucoseTab(panel, patient, seq, options) {
  const { canNote } = options;
  let days = state.readingDays || 30;
  panel.innerHTML = `<section class="card">
    <div class="toolbar" style="margin:0;padding:14px 16px;border-bottom:1px solid var(--line)">
      <div class="toolbar-left">
        <div class="range-control" id="reading-range" role="group" aria-label="读数时间范围">
          ${[7, 30, 90].map((value) => `<button type="button" data-reading-days="${value}" aria-pressed="${value === days}">${value} 天</button>`).join('')}
        </div>
        <span class="filter-context" id="reading-count">正在加载…</span>
      </div>
      <div class="toolbar-right">
        <button class="btn btn-primary btn-sm" data-action="add-reading">${icon('plus', 14)}录入读数</button>
      </div>
    </div>
    <div id="reading-table"></div>
  </section>`;
  const load = async () => {
    const table = $('#reading-table');
    if (!table) return;
    table.innerHTML = `<div class="empty-state"><span class="skeleton" style="width:100%;height:160px"></span></div>`;
    try {
      const data = await api(`/api/patients/${patient.patient_id}/readings?days=${days}`);
      if (seq !== state.viewSeq) return;
      const readings = data.readings || [];
      const count = $('#reading-count');
      if (count) count.textContent = `${readings.length} 条读数 · 目标范围 3.9–10.0 mmol/L`;
      table.innerHTML = latestReadingsTableMarkup(readings, { showActions: canNote });
      bindNoteButtons(patient);
    } catch (error) {
      if (seq !== state.viewSeq) return;
      table.innerHTML = errorState(error.message);
    }
  };
  $$('[data-reading-days]').forEach((button) => {
    button.addEventListener('click', () => {
      days = Number(button.dataset.readingDays);
      state.readingDays = days;
      $$('[data-reading-days]').forEach((item) => item.setAttribute('aria-pressed', String(Number(item.dataset.readingDays) === days)));
      load();
    });
  });
  $('[data-action="add-reading"]').addEventListener('click', () => {
    openReadingForm(patient, refreshRoute);
  });
  await load();
}

function bindNoteButtons(patient) {
  $$('[data-edit-note]').forEach((button) => {
    button.addEventListener('click', () => {
      openReadingNoteForm(patient, {
        reading_datetime: button.dataset.editNote,
        value_mmol: Number(button.dataset.value),
        note: button.dataset.note || '',
      }, refreshRoute);
    });
  });
}

function miniMacroBar(record) {
  const total = Number(record.fat_ratio) + Number(record.protein_ratio) + Number(record.carb_ratio) || 1;
  return `<div class="cell-inline">
    <div class="mini-macros" aria-hidden="true">
      <i style="width:${Number(record.fat_ratio) / total * 100}%;background:var(--series-1)"></i>
      <i style="width:${Number(record.protein_ratio) / total * 100}%;background:var(--series-2)"></i>
      <i style="width:${Number(record.carb_ratio) / total * 100}%;background:var(--series-3)"></i>
    </div>
    <span class="cell-secondary num">${Number(record.fat_ratio).toFixed(0)} / ${Number(record.protein_ratio).toFixed(0)} / ${Number(record.carb_ratio).toFixed(0)}</span>
  </div>`;
}

async function renderNutritionTab(panel, patient, seq, canEdit) {
  try {
    const data = await api(`/api/patients/${patient.patient_id}/nutrition`);
    if (seq !== state.viewSeq) return;
    const records = data.records || [];
    panel.innerHTML = `<section class="card">
      <div class="table-toolbar">
        <div><span class="tt-title">营养记录</span><span class="tt-count">${records.length} 份记录</span></div>
        <div class="toolbar-right">${canEdit ? `<button class="btn btn-primary btn-sm" data-action="add-nutrition">${icon('plus', 14)}新增记录</button>` : ''}</div>
      </div>
      ${records.length ? `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>日期</th><th>进餐次数</th><th>总热量</th><th>宏量营养素（脂肪 / 蛋白 / 碳水）</th><th style="text-align:right">操作</th></tr></thead>
        <tbody>${records.map((record) => `<tr>
          <td><span class="cell-primary">${esc(fmtDateLong(record.record_date))}</span></td>
          <td class="num">${record.meal_count} 餐</td>
          <td class="num">${intFmt(record.total_calories)} <span class="cell-secondary">kcal</span></td>
          <td>${miniMacroBar(record)}</td>
          <td><div class="row-actions">
            <button class="btn btn-sm btn-ghost" data-edit-nutrition="${record.nutrition_record_id}">${icon('edit', 14)}<span>编辑</span></button>
            <button class="btn btn-sm btn-ghost danger" data-delete-nutrition="${record.nutrition_record_id}">${icon('trash', 14)}<span>删除</span></button>
          </div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('leaf', '暂无营养记录', '记录前一天的饮食情况，帮助 CDE 了解营养结构。')}
    </section>`;
    $('[data-action="add-nutrition"]')?.addEventListener('click', () => openNutritionForm(patient, null, refreshRoute));
    $$('[data-edit-nutrition]').forEach((button) => {
      const record = records.find((item) => String(item.nutrition_record_id) === button.dataset.editNutrition);
      button.addEventListener('click', () => openNutritionForm(patient, record, refreshRoute));
    });
    $$('[data-delete-nutrition]').forEach((button) => {
      button.addEventListener('click', () => {
        confirmDialog({
          title: '删除营养记录',
          message: '确定要删除这条营养记录吗？此操作不可撤销。',
          confirmText: '删除',
          onConfirm: async () => {
            await api(`/api/patients/${patient.patient_id}/nutrition/${button.dataset.deleteNutrition}`, { method: 'DELETE' });
            toast('营养记录已删除');
            refreshRoute();
          },
        });
      });
    });
  } catch (error) {
    if (seq !== state.viewSeq) return;
    panel.innerHTML = errorState(error.message);
  }
}

async function renderInsulinTab(panel, patient, seq, canEdit) {
  try {
    const data = await api(`/api/patients/${patient.patient_id}/insulin`);
    if (seq !== state.viewSeq) return;
    const injections = data.injections || [];
    panel.innerHTML = `<section class="card">
      <div class="table-toolbar">
        <div><span class="tt-title">胰岛素注射</span><span class="tt-count">${injections.length} 条记录 · 每日上限 6 次</span></div>
        <div class="toolbar-right">${canEdit ? `<button class="btn btn-primary btn-sm" data-action="add-insulin">${icon('plus', 14)}新增注射</button>` : ''}</div>
      </div>
      ${injections.length ? `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>注射时间</th><th>关联血糖</th><th>注射类型</th><th>单位数</th><th style="text-align:right">操作</th></tr></thead>
        <tbody>${injections.map((item) => `<tr>
          <td><div class="cell-stack"><span class="cell-primary">${esc(fmtDate(item.reading_datetime))}</span><span class="cell-secondary">${esc(item.reading_datetime.slice(11, 16))}</span></div></td>
          <td><div class="value-and-status"><span class="reading-value">${Number(item.value_mmol).toFixed(1)}<small>mmol/L</small></span>${readingBadge(readingStatus(item.value_mmol))}</div></td>
          <td><span class="badge ${item.injection_type === 'rapid' ? 'info' : 'neutral'}">${esc(INJECTION_TYPES[item.injection_type]?.short || item.injection_type)}</span></td>
          <td class="num">${num(item.units)} 单位</td>
          <td><div class="row-actions"><button class="btn btn-sm btn-ghost danger" data-delete-insulin="${item.injection_id}">${icon('trash', 14)}<span>删除</span></button></div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('syringe', '暂无注射记录', '胰岛素注射记录需要关联一条已录入的血糖读数。')}
    </section>`;
    $('[data-action="add-insulin"]')?.addEventListener('click', () => openInsulinForm(patient, refreshRoute));
    $$('[data-delete-insulin]').forEach((button) => {
      button.addEventListener('click', () => {
        confirmDialog({
          title: '删除注射记录',
          message: '确定要删除这条胰岛素注射记录吗？',
          confirmText: '删除',
          onConfirm: async () => {
            await api(`/api/patients/${patient.patient_id}/insulin/${button.dataset.deleteInsulin}`, { method: 'DELETE' });
            toast('注射记录已删除');
            refreshRoute();
          },
        });
      });
    });
  } catch (error) {
    if (seq !== state.viewSeq) return;
    panel.innerHTML = errorState(error.message);
  }
}

async function renderComplicationsTab(panel, patient, seq, canEdit) {
  try {
    const data = await api(`/api/patients/${patient.patient_id}/complications`);
    if (seq !== state.viewSeq) return;
    const complications = data.complications || [];
    panel.innerHTML = `<section class="card">
      <div class="table-toolbar">
        <div><span class="tt-title">并发症</span><span class="tt-count">${complications.length} 项</span></div>
        <div class="toolbar-right">${canEdit ? `<button class="btn btn-primary btn-sm" data-action="add-complication">${icon('plus', 14)}记录并发症</button>` : ''}</div>
      </div>
      <div class="card-body">${complicationsListMarkup(complications, canEdit)}</div>
    </section>`;
    $('[data-action="add-complication"]')?.addEventListener('click', () => openComplicationForm(patient, refreshRoute));
    $$('[data-delete-complication]').forEach((button) => {
      button.addEventListener('click', () => {
        confirmDialog({
          title: '删除并发症记录',
          message: '确定要删除该项并发症记录吗？',
          confirmText: '删除',
          onConfirm: async () => {
            await api(`/api/patients/${patient.patient_id}/complications/${button.dataset.deleteComplication}`, { method: 'DELETE' });
            toast('并发症记录已删除');
            refreshRoute();
          },
        });
      });
    });
  } catch (error) {
    if (seq !== state.viewSeq) return;
    panel.innerHTML = errorState(error.message);
  }
}

async function renderPatientAppointmentsTab(panel, patient, seq) {
  try {
    const from = addDays(todayISO(), -365);
    const to = addDays(todayISO(), 365);
    const data = await api(`/api/appointments?from=${from}&to=${to}&patient_id=${patient.patient_id}`);
    if (seq !== state.viewSeq) return;
    const appointments = data.appointments || [];
    const canManage = ['admin', 'receptionist'].includes(state.user.role);
    panel.innerHTML = `<section class="card">
      <div class="table-toolbar">
        <div><span class="tt-title">预约记录</span><span class="tt-count">${appointments.length} 条记录</span></div>
        <div class="toolbar-right">${canManage ? `<button class="btn btn-primary btn-sm" data-action="add-appointment">${icon('plus', 14)}新建预约</button>` : ''}</div>
      </div>
      ${appointmentTableMarkup(appointments, { groupDates: true, emptyTitle: '暂无预约', emptyDesc: '该患者还没有预约记录。' })}
    </section>`;
    $('[data-action="add-appointment"]')?.addEventListener('click', () => {
      openAppointmentForm({ mode: 'create', patientId: patient.patient_id });
    });
  } catch (error) {
    if (seq !== state.viewSeq) return;
    panel.innerHTML = errorState(error.message);
  }
}

async function downloadPatientShare(patient, button) {
  const restore = button ? loadingButton(button, '生成中…') : () => {};
  try {
    const payload = await api(`/api/patients/${patient.patient_id}/share`);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = String(patient.full_name).replace(/[\\/:*?"<>|]/g, '_');
    link.href = url;
    link.download = `Clearbrook_${safeName}_共享数据.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('患者共享数据包已生成', 'success');
  } catch (error) {
    toast(error.message || '生成共享数据失败', 'error');
  } finally {
    restore();
  }
}

/* =================================================================== analysis */
function rangeBreakdownMarkup(data) {
  const breakdown = data.range_breakdown || { low: 0, target: 0, high: 0 };
  const total = Math.max(1, Number(breakdown.low) + Number(breakdown.target) + Number(breakdown.high));
  const rows = [
    { key: 'low', label: '偏低', value: breakdown.low, color: 'var(--status-serious)', pct: (Number(breakdown.low) / total) * 100 },
    { key: 'target', label: '目标内', value: breakdown.target, color: 'var(--status-good)', pct: (Number(breakdown.target) / total) * 100 },
    { key: 'high', label: '偏高', value: breakdown.high, color: 'var(--status-warning)', pct: (Number(breakdown.high) / total) * 100 },
  ];
  return `<div class="range-split" aria-hidden="true">
      ${rows.map((row) => `<span style="width:${row.pct.toFixed(2)}%;background:${row.color}"></span>`).join('')}
    </div>
    <div class="range-legend">
      ${rows.map((row) => `<div class="range-row">
        <span class="range-name"><span class="status-dot ${row.key === 'target' ? 'good' : row.key === 'high' ? 'warning' : 'serious'}"></span>${row.label}</span>
        <span class="range-value">${intFmt(row.value)}<span class="range-pct">${row.pct.toFixed(1)}%</span></span>
      </div>`).join('')}
    </div>
    <div class="nutrition-meta"><span>总读数 <strong>${intFmt(total)}</strong> 条</span><span>目标 3.9–10.0</span></div>`;
}

async function renderAnalysisPage() {
  const seq = ++state.viewSeq;
  const view = $('#view');
  const role = state.user.role;
  setTopbar(role === 'patient' ? '我的血糖' : '血糖分析');
  let patients = [];
  try {
    if (role !== 'patient') {
      const patientData = await api('/api/patients');
      if (seq !== state.viewSeq) return;
      patients = patientData.patients || [];
      if (!patients.length) {
        view.innerHTML = errorState('系统中还没有患者，请先建立患者档案。');
        return;
      }
      if (!state.analysisPatientId || !patients.some((item) => item.patient_id === state.analysisPatientId)) {
        state.analysisPatientId = patients[0].patient_id;
      }
    }
    const days = state.analysisDays || 30;
    let selectedId = role === 'patient' ? state.user.patient_id : state.analysisPatientId;
    if (role !== 'patient') {
      updateHashQuery(selectedId);
    }
    view.innerHTML = `<div class="analysis-head">
      <div class="analysis-controls">
        ${role !== 'patient' ? `<div class="field" style="gap:4px">
          <label class="sr-only" for="analysis-patient">选择患者</label>
          <select class="select-control patient-picker" id="analysis-patient">
            ${patients.map((patient) => `<option value="${patient.patient_id}" ${patient.patient_id === selectedId ? 'selected' : ''}>${esc(patient.full_name)} · ${esc(DIABETES[patient.diabetes_type]?.short || '')}</option>`).join('')}
          </select>
        </div>` : ''}
        <div class="range-control" role="group" aria-label="时间范围">
          ${[7, 30, 90].map((value) => `<button type="button" data-analysis-days="${value}" aria-pressed="${value === days}">${value} 天</button>`).join('')}
        </div>
      </div>
      <div class="analysis-controls">
        ${role !== 'patient' ? `<a class="btn btn-sm" href="#/patients/${selectedId}">${icon('user', 14)}患者档案</a>` : ''}
        <button class="btn btn-sm" data-action="share-analysis">${icon('download', 14)}导出共享数据</button>
      </div>
    </div>
    <div id="analysis-content">${skeletonPage('dashboard')}</div>`;

    $('#analysis-patient')?.addEventListener('change', (event) => {
      state.analysisPatientId = Number(event.target.value);
      navigate(`/analysis?patient=${state.analysisPatientId}`);
    });
    $$('[data-analysis-days]').forEach((button) => {
      button.addEventListener('click', () => {
        state.analysisDays = Number(button.dataset.analysisDays);
        navigate(`/analysis?patient=${selectedId}`);
      });
    });

    const query = role === 'patient' ? `days=${days}` : `days=${days}&patient_id=${selectedId}`;
    const [dashboard, readingsData] = await Promise.all([
      api(`/api/dashboard?${query}`),
      api(`/api/patients/${selectedId}/readings?days=${days}`),
    ]);
    if (seq !== state.viewSeq) return;
    const patient = dashboard.selected_patient || (patients.find((item) => item.patient_id === selectedId)) || {};
    const readings = readingsData.readings || [];
    const content = $('#analysis-content');
    content.innerHTML = `${clinicalKpisMarkup(dashboard)}
      <div class="analysis-grid">
        ${glucoseTrendCardMarkup(dashboard)}
        <article class="card">
          <div class="card-head"><div><h3 class="card-title">血糖区间构成</h3><p class="card-sub">按目标范围划分的读数占比</p></div></div>
          <div class="card-body">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:2px">
              ${patientAvatar(patient.full_name, 'avatar-sm')}
              <div><div class="cell-primary">${esc(patient.full_name || '患者')}</div><div class="cell-secondary">${esc(DIABETES[patient.diabetes_type]?.label || '')}</div></div>
            </div>
            ${rangeBreakdownMarkup(dashboard)}
          </div>
        </article>
      </div>
      <div class="analysis-grid">
        ${insulinCardMarkup(dashboard)}
        ${nutritionCardMarkup(dashboard)}
      </div>
      <section class="card" style="margin-top:14px">
        <div class="table-toolbar">
          <div><span class="tt-title">区间读数</span><span class="tt-count">${readings.length} 条 · ${fmtDate(dashboard.start)} – ${fmtDate(dashboard.end)}</span></div>
          <div class="toolbar-right">
            ${role !== 'patient' ? `<button class="btn btn-sm" data-action="add-reading-analysis">${icon('plus', 14)}录入读数</button>` : `<button class="btn btn-sm" data-action="add-reading-analysis">${icon('plus', 14)}记录血糖</button>`}
          </div>
        </div>
        ${latestReadingsTableMarkup(readings, { showActions: ['admin', 'cde'].includes(role) })}
      </section>`;
    bindChartToggles(content);
    mountGlucoseChart($('#glucose-chart'), $('#glucose-chart-table'), {
      trend: dashboard.glucose_trend,
      start: dashboard.start,
      end: dashboard.end,
      selectedPatient: dashboard.selected_patient,
    });
    mountBarChart($('#insulin-chart'), $('#insulin-chart-table'), {
      rows: dashboard.insulin_daily,
      start: dashboard.start,
      end: dashboard.end,
      valueKey: 'count',
      unitsKey: 'units',
      unitLabel: '次',
      limit: 6,
      tableHeaders: ['日期', '注射次数'],
      ariaLabel: '每日胰岛素注射次数',
      emptyMessage: '所选区间暂无胰岛素注射记录',
    });
    $$('.chart-card', content).forEach((card) => bindMacroTooltips(card));
    bindNoteButtons({ patient_id: selectedId });
    $('[data-action="add-reading-analysis"]').addEventListener('click', () => {
      openReadingForm({ patient_id: selectedId, full_name: patient.full_name }, () => {
        navigate(`/analysis?patient=${selectedId}`);
      });
    });
    $('[data-action="share-analysis"]').addEventListener('click', (event) => {
      downloadPatientShare({ patient_id: selectedId, full_name: patient.full_name || '患者' }, event.currentTarget);
    });
  } catch (error) {
    if (seq !== state.viewSeq) return;
    view.innerHTML = errorState(error.message);
  }
}

function updateHashQuery(patientId) {
  if (!patientId) return;
  const next = `#/analysis?patient=${patientId}`;
  if (location.hash !== next) history.replaceState(null, '', next);
}

/* =============================================================== appointments */
function appointmentRangeDates(range) {
  const today = todayISO();
  switch (range) {
    case 'today':
      return { from: today, to: today };
    case 'next7':
      return { from: today, to: addDays(today, 7) };
    case 'past30':
      return { from: addDays(today, -30), to: today };
    case 'next30':
    default:
      return { from: today, to: addDays(today, 30) };
  }
}

async function renderAppointmentsPage() {
  const seq = ++state.viewSeq;
  const view = $('#view');
  const canManage = ['admin', 'receptionist'].includes(state.user.role);
  const role = state.user.role;
  setTopbar(role === 'cde' || role === 'patient' ? '我的预约' : '预约管理');
  try {
    await api('/api/me');
  } catch (error) {
    return;
  }
  view.innerHTML = `<div class="toolbar">
    <div class="toolbar-left">
      <select class="select-control" id="appt-range" aria-label="预约时间范围">
        <option value="today" ${state.appointmentFilters.range === 'today' ? 'selected' : ''}>今天</option>
        <option value="next7" ${state.appointmentFilters.range === 'next7' ? 'selected' : ''}>未来 7 天</option>
        <option value="next30" ${state.appointmentFilters.range === 'next30' ? 'selected' : ''}>未来 30 天</option>
        <option value="past30" ${state.appointmentFilters.range === 'past30' ? 'selected' : ''}>近 30 天</option>
      </select>
      <select class="select-control" id="appt-status" aria-label="预约状态">
        <option value="">全部状态</option>
        ${Object.entries(APPOINTMENT_STATUS).map(([key, meta]) => `<option value="${key}" ${state.appointmentFilters.status === key ? 'selected' : ''}>${meta.label}</option>`).join('')}
      </select>
      <div class="search-box">${icon('search', 15)}<input id="appt-search" type="search" placeholder="搜索患者、CDE 或中心" value="${esc(state.appointmentFilters.q)}" aria-label="搜索预约"></div>
    </div>
    <div class="toolbar-right">
      <span class="filter-context" id="appt-count">正在加载…</span>
      ${canManage ? `<button class="btn btn-primary" data-action="new-appointment">${icon('plus', 16)}新建预约</button>` : ''}
    </div>
  </div>
  <div id="appt-content">${skeletonPage('table')}</div>`;

  let currentAppointments = [];
  const load = async (initial = false) => {
    const content = $('#appt-content');
    if (!content) return;
    if (!initial) content.style.opacity = '.45';
    const { from, to } = appointmentRangeDates(state.appointmentFilters.range);
    const params = new URLSearchParams({ from, to });
    if (state.appointmentFilters.status) params.set('status', state.appointmentFilters.status);
    if (state.appointmentFilters.q.trim()) params.set('q', state.appointmentFilters.q.trim());
    try {
      const data = await api(`/api/appointments?${params.toString()}`);
      if (seq !== state.viewSeq) return;
      currentAppointments = data.appointments || [];
      const count = $('#appt-count');
      if (count) count.textContent = `${currentAppointments.length} 个预约`;
      content.style.opacity = '1';
      content.innerHTML = `<section class="card">
        <div class="table-toolbar">
          <div><span class="tt-title">${canManage ? '预约安排' : '我的预约'}</span><span class="tt-count">${esc(fmtDate(data.from))} – ${esc(fmtDate(data.to))}</span></div>
          ${canManage ? `<span class="filter-context">${icon('info', 12)} 系统自动处理诊室占用与座椅需求</span>` : ''}
        </div>
        ${appointmentTableMarkup(currentAppointments, {
          groupDates: true,
          showActions: canManage,
          showNote: true,
          emptyTitle: '此区间暂无预约',
          emptyDesc: '更改时间范围，或创建新的预约。',
        })}
      </section>`;
    } catch (error) {
      if (seq !== state.viewSeq) return;
      content.style.opacity = '1';
      content.innerHTML = errorState(error.message);
    }
  };

  $('#appt-range').addEventListener('change', (event) => {
    state.appointmentFilters.range = event.target.value;
    load(false);
  });
  $('#appt-status').addEventListener('change', (event) => {
    state.appointmentFilters.status = event.target.value;
    load(false);
  });
  $('#appt-search').addEventListener('input', debounce((event) => {
    state.appointmentFilters.q = event.target.value;
    load(false);
  }, 220));
  $('[data-action="new-appointment"]')?.addEventListener('click', () => {
    openAppointmentForm({ mode: 'create', onSaved: () => load(false) });
  });

  $('#appt-content').addEventListener('click', (event) => {
    const button = event.target.closest('[data-appointment-action]');
    if (!button) return;
    const appointment = currentAppointments.find((item) => String(item.appointment_id) === button.dataset.id);
    if (!appointment) return;
    const action = button.dataset.appointmentAction;
    if (action === 'arrive') {
      markArrived(appointment, load);
    } else if (action === 'cancel') {
      cancelAppointment(appointment, load);
    } else if (action === 'reschedule') {
      openAppointmentForm({ mode: 'reschedule', appointment, onSaved: () => load(false) });
    }
  });

  await load(true);
}

function markArrived(appointment, onDone) {
  confirmDialog({
    title: '记录到诊',
    message: `将 <strong>${esc(appointment.patient_name)}</strong> 在 ${esc(fmtDateLong(appointment.appointment_date))} ${esc(appointment.appointment_time)} 的预约标记为已到诊？`,
    confirmText: '确认到诊',
    danger: false,
    onConfirm: async () => {
      await api(`/api/appointments/${appointment.appointment_id}`, {
        method: 'PATCH',
        body: { status: 'arrived' },
      });
      toast('已记录到诊', 'success');
      await onDone();
    },
  });
}

function cancelAppointment(appointment, onDone) {
  confirmDialog({
    title: '取消预约',
    message: `确定要取消 <strong>${esc(appointment.patient_name)}</strong> 于 ${esc(fmtDateLong(appointment.appointment_date))} ${esc(appointment.appointment_time)} 的预约吗？该时段将释放给其他患者。`,
    confirmText: '取消预约',
    onConfirm: async () => {
      await api(`/api/appointments/${appointment.appointment_id}`, {
        method: 'PATCH',
        body: { status: 'cancelled' },
      });
      toast('预约已取消', 'success');
      await onDone();
    },
  });
}

/* ====================================================================== CDEs */
async function renderCdesPage() {
  const seq = ++state.viewSeq;
  const view = $('#view');
  setTopbar('CDE 管理');
  try {
    const data = await api('/api/cdes');
    if (seq !== state.viewSeq) return;
    const cdes = data.cdes || [];
    view.innerHTML = `<div class="toolbar">
      <div class="toolbar-left">
        <span class="filter-context">${cdes.length} 位认证糖尿病教育师 · 每位至少拥有 1 项资质</span>
      </div>
      <div class="toolbar-right"><button class="btn btn-primary" data-action="add-cde">${icon('plus', 16)}新增 CDE</button></div>
    </div>
    <section class="card">
      ${cdes.length ? `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>CDE</th><th>专业资质</th><th>联系方式</th><th>入职日期</th><th>预约数</th><th style="text-align:right">操作</th></tr></thead>
        <tbody>${cdes.map((cde) => `<tr>
          <td><div class="patient-cell">${patientAvatar(cde.full_name)}<div class="patient-cell-text"><div class="cell-primary">${esc(cde.full_name)}</div><div class="cell-secondary">员工编号 ${esc(cde.employee_id)}</div></div></div></td>
          <td><div class="tag-list">${(cde.credentials || []).map((item) => `<span class="tag-credential">${esc(item.credential_name)}</span>`).join('')}</div></td>
          <td><div class="cell-stack"><span class="cell-primary">${esc(cde.work_email)}</span><span class="cell-secondary">${esc(cde.work_phone)}</span></div></td>
          <td class="num">${esc(fmtDate(cde.hire_date, { year: 'numeric' }))}</td>
          <td class="num">${intFmt(cde.appointment_count)}</td>
          <td><div class="row-actions">
            <button class="btn btn-sm btn-ghost" data-edit-cde="${esc(cde.employee_id)}">${icon('edit', 14)}<span>编辑</span></button>
            <button class="btn btn-sm btn-ghost danger" data-delete-cde="${esc(cde.employee_id)}">${icon('trash', 14)}<span>删除</span></button>
          </div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('award', '尚未添加 CDE', '新增认证糖尿病教育师后可安排预约。')}
    </section>`;
    $('[data-action="add-cde"]').addEventListener('click', () => openCdeForm(null, refreshRoute));
    $$('[data-edit-cde]').forEach((button) => {
      const cde = cdes.find((item) => item.employee_id === button.dataset.editCde);
      button.addEventListener('click', () => openCdeForm(cde, refreshRoute));
    });
    $$('[data-delete-cde]').forEach((button) => {
      const cde = cdes.find((item) => item.employee_id === button.dataset.deleteCde);
      button.addEventListener('click', () => {
        confirmDialog({
          title: '删除 CDE',
          message: `确定要删除 <strong>${esc(cde?.full_name || '')}</strong> 吗？若其仍有关联预约，系统将拒绝删除。`,
          confirmText: '删除',
          onConfirm: async () => {
            await api(`/api/cdes/${encodeURIComponent(button.dataset.deleteCde)}`, { method: 'DELETE' });
            toast('CDE 已删除');
            refreshRoute();
          },
        });
      });
    });
  } catch (error) {
    if (seq !== state.viewSeq) return;
    view.innerHTML = errorState(error.message);
  }
}

/* ============================================================= centers/rooms */
async function renderCentersPage() {
  const seq = ++state.viewSeq;
  const view = $('#view');
  setTopbar('中心与诊室');
  try {
    const [centerData, roomData] = await Promise.all([
      api('/api/centers'),
      api('/api/rooms'),
    ]);
    if (seq !== state.viewSeq) return;
    const centers = centerData.centers || [];
    const rooms = roomData.rooms || [];
    view.innerHTML = `<div class="toolbar">
      <div class="toolbar-left"><span class="filter-context">${centers.length} 个中心 · ${rooms.length} 间诊室</span></div>
      <div class="toolbar-right">
        <button class="btn" data-action="add-room">${icon('plus', 15)}新增诊室</button>
        <button class="btn btn-primary" data-action="add-center">${icon('plus', 16)}新增中心</button>
      </div>
    </div>
    <div class="center-grid">
      ${centers.length ? centers.map((center) => `<article class="card center-card">
        <div class="center-card-header">
          <div>
            <h3>${esc(center.center_name)}</h3>
            <p class="center-address">${esc(center.mailing_address)}</p>
          </div>
          <div class="row-actions">
            <button class="icon-btn" data-edit-center="${center.center_id}" aria-label="编辑中心">${icon('edit', 15)}</button>
            <button class="icon-btn danger" data-delete-center="${center.center_id}" aria-label="删除中心">${icon('trash', 15)}</button>
          </div>
        </div>
        <div class="center-facts">
          <div class="center-fact"><strong>${intFmt(center.room_count)}</strong><span>诊室</span></div>
          <div class="center-fact"><strong>${intFmt(center.appointment_count)}</strong><span>预约</span></div>
          <div class="center-fact"><strong style="font-size:11px;line-height:1.5;font-weight:560">${esc(center.director_name)}</strong><span>中心主任</span></div>
        </div>
        <div class="card-footer" style="padding:12px 0 0;margin-top:14px;border-top:1px solid var(--line)">
          <span>${esc(center.phone_number)}</span>
          <a class="link" href="mailto:${esc(center.email)}">${esc(center.email)}</a>
        </div>
      </article>`).join('') : `<div class="card">${emptyState('building', '尚未建立中心', '新增中心以配置诊室和预约。')}</div>`}
    </div>
    <section class="card" style="margin-top:16px">
      <div class="card-head with-border"><div><h3 class="card-title">诊室</h3><p class="card-sub">诊室以“中心编号 + 房间编号”双重标识</p></div></div>
      ${rooms.length ? `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>中心</th><th>房间编号</th><th>教育资源类型</th><th>座椅数</th><th style="text-align:right">操作</th></tr></thead>
        <tbody>${rooms.map((room) => `<tr>
          <td><span class="cell-primary">${esc(room.center_name)}</span></td>
          <td class="num">房间 ${room.room_number}</td>
          <td><span class="badge outline">${esc(room.edu_resource_type)}</span></td>
          <td class="num">${room.seat_count} 个座位</td>
          <td><div class="row-actions">
            <button class="btn btn-sm btn-ghost" data-edit-room="${room.center_id}:${room.room_number}">${icon('edit', 14)}<span>编辑</span></button>
            <button class="btn btn-sm btn-ghost danger" data-delete-room="${room.center_id}:${room.room_number}">${icon('trash', 14)}<span>删除</span></button>
          </div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('building', '暂无诊室', '为任一中心新增诊室后即可安排预约。')}
    </section>`;

    $('[data-action="add-center"]').addEventListener('click', () => openCenterForm(null, refreshRoute));
    $('[data-action="add-room"]').addEventListener('click', () => openRoomForm(null, refreshRoute));
    $$('[data-edit-center]').forEach((button) => {
      const center = centers.find((item) => String(item.center_id) === button.dataset.editCenter);
      button.addEventListener('click', () => openCenterForm(center, refreshRoute));
    });
    $$('[data-delete-center]').forEach((button) => {
      const center = centers.find((item) => String(item.center_id) === button.dataset.deleteCenter);
      button.addEventListener('click', () => {
        confirmDialog({
          title: '删除中心',
          message: `确定删除 <strong>${esc(center?.center_name || '')}</strong> 吗？若中心下仍有预约，系统会拒绝删除。`,
          confirmText: '删除',
          onConfirm: async () => {
            await api(`/api/centers/${button.dataset.deleteCenter}`, { method: 'DELETE' });
            toast('中心已删除');
            refreshRoute();
          },
        });
      });
    });
    $$('[data-edit-room]').forEach((button) => {
      const [centerId, roomNumber] = button.dataset.editRoom.split(':').map(Number);
      const room = rooms.find((item) => item.center_id === centerId && item.room_number === roomNumber);
      button.addEventListener('click', () => openRoomForm(room, refreshRoute));
    });
    $$('[data-delete-room]').forEach((button) => {
      const [centerId, roomNumber] = button.dataset.deleteRoom.split(':').map(Number);
      button.addEventListener('click', () => {
        confirmDialog({
          title: '删除诊室',
          message: `确定删除房间 ${roomNumber} 吗？若该诊室仍有关联预约，系统会拒绝删除。`,
          confirmText: '删除',
          onConfirm: async () => {
            await api(`/api/rooms/${centerId}/${roomNumber}`, { method: 'DELETE' });
            toast('诊室已删除');
            refreshRoute();
          },
        });
      });
    });
  } catch (error) {
    if (seq !== state.viewSeq) return;
    view.innerHTML = errorState(error.message);
  }
}

/* ================================================================= resources */
async function renderResourcesPage() {
  const seq = ++state.viewSeq;
  const view = $('#view');
  setTopbar('资源管理');
  try {
    const data = await api('/api/resources');
    if (seq !== state.viewSeq) return;
    const resources = data.resources || [];
    view.innerHTML = `<div class="toolbar">
      <div class="toolbar-left"><span class="filter-context">${resources.length} 项资产 · 每项资产具有唯一属性标签</span></div>
      <div class="toolbar-right"><button class="btn btn-primary" data-action="add-resource">${icon('plus', 16)}新增资源</button></div>
    </div>
    <section class="card">
      ${resources.length ? `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>资产标签</th><th>名称</th><th>所在位置</th><th>购置日期</th><th>备注</th><th style="text-align:right">操作</th></tr></thead>
        <tbody>${resources.map((item) => `<tr>
          <td><span class="badge outline num" style="letter-spacing:.02em">${esc(item.asset_tag_id)}</span></td>
          <td><span class="cell-primary">${esc(item.name)}</span></td>
          <td>${item.center_name ? `<div class="center-room"><strong>${esc(item.center_name)}</strong><span>${item.edu_resource_type ? `房间 ${item.room_number} · ${esc(item.edu_resource_type)}` : '未分配诊室'}</span></div>` : '<span class="muted">未分配</span>'}</td>
          <td class="num">${item.purchase_date ? esc(fmtDate(item.purchase_date, { year: 'numeric' })) : '<span class="muted">—</span>'}</td>
          <td><div class="detail-note">${item.note ? esc(item.note) : '<span class="muted">—</span>'}</div></td>
          <td><div class="row-actions">
            <button class="btn btn-sm btn-ghost" data-edit-resource="${esc(item.asset_tag_id)}">${icon('edit', 14)}<span>编辑</span></button>
            <button class="btn btn-sm btn-ghost danger" data-delete-resource="${esc(item.asset_tag_id)}">${icon('trash', 14)}<span>删除</span></button>
          </div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : emptyState('box', '暂无资源', '新增台式电脑、血糖仪、家具等资产并贴上唯一属性标签。')}
    </section>`;
    $('[data-action="add-resource"]').addEventListener('click', () => openResourceForm(null, refreshRoute));
    $$('[data-edit-resource]').forEach((button) => {
      const resource = resources.find((item) => item.asset_tag_id === button.dataset.editResource);
      button.addEventListener('click', () => openResourceForm(resource, refreshRoute));
    });
    $$('[data-delete-resource]').forEach((button) => {
      const resource = resources.find((item) => item.asset_tag_id === button.dataset.deleteResource);
      button.addEventListener('click', () => {
        confirmDialog({
          title: '删除资源',
          message: `确定删除 <strong>${esc(resource?.name || resource?.asset_tag_id || '')}</strong> 吗？`,
          confirmText: '删除',
          onConfirm: async () => {
            await api(`/api/resources/${encodeURIComponent(button.dataset.deleteResource)}`, { method: 'DELETE' });
            toast('资源已删除');
            refreshRoute();
          },
        });
      });
    });
  } catch (error) {
    if (seq !== state.viewSeq) return;
    view.innerHTML = errorState(error.message);
  }
}

/* ================================================================ form: modal */
function openPatientForm(patient, onSaved) {
  const isEdit = Boolean(patient);
  const p = patient || {};
  const body = `<div class="form-grid">
    <div class="field" data-field="full_name"><label for="pf-name">患者全名<span class="required-mark">*</span></label><input id="pf-name" name="full_name" value="${esc(p.full_name || '')}" maxlength="80" autocomplete="name"></div>
    <div class="field" data-field="phone_number"><label for="pf-phone">电话号码<span class="required-mark">*</span></label><input id="pf-phone" name="phone_number" value="${esc(p.phone_number || '')}" maxlength="30" autocomplete="tel"></div>
    <div class="field full" data-field="mailing_address"><label for="pf-address">邮寄地址<span class="required-mark">*</span></label><input id="pf-address" name="mailing_address" value="${esc(p.mailing_address || '')}" maxlength="200" autocomplete="street-address"></div>
    <div class="field" data-field="email"><label for="pf-email">电子邮箱 <span class="form-hint">（可选）</span></label><input id="pf-email" name="email" type="email" value="${esc(p.email || '')}" maxlength="120" autocomplete="email" placeholder="老年患者可以留空"></div>
    <div class="field" data-field="diabetes_type"><label for="pf-type">糖尿病类型<span class="required-mark">*</span></label><select id="pf-type" name="diabetes_type">${Object.entries(DIABETES).map(([key, meta]) => `<option value="${key}" ${p.diabetes_type === key ? 'selected' : ''}>${esc(meta.label)}</option>`).join('')}</select></div>
    <div class="field" data-field="birth_date"><label for="pf-birth">出生日期<span class="required-mark">*</span></label><input id="pf-birth" name="birth_date" type="date" max="${todayISO()}" value="${esc(p.birth_date || '')}"></div>
    <div class="field" data-field="diagnosis_date"><label for="pf-diag">确诊日期<span class="required-mark">*</span></label><input id="pf-diag" name="diagnosis_date" type="date" max="${todayISO()}" value="${esc(p.diagnosis_date || '')}"></div>
  </div>
  <p class="form-hint" style="margin-top:12px">患者 ID 由系统自动生成；同一患者只对应一种糖尿病类型。</p>`;
  const modal = openModal({
    title: isEdit ? '编辑患者档案' : '新增患者',
    subtitle: isEdit ? `患者 ID #${String(p.patient_id).padStart(4, '0')}` : '建立基础档案后即可录入血糖与预约。',
    body,
    submitText: isEdit ? '保存修改' : '创建患者',
    successMessage: isEdit ? '患者档案已更新' : '患者档案已创建',
    onSubmit: async (form) => {
      const payload = {
        full_name: form.elements.full_name.value.trim(),
        mailing_address: form.elements.mailing_address.value.trim(),
        phone_number: form.elements.phone_number.value.trim(),
        email: form.elements.email.value.trim() || null,
        birth_date: form.elements.birth_date.value,
        diagnosis_date: form.elements.diagnosis_date.value,
        diabetes_type: form.elements.diabetes_type.value,
      };
      if (isEdit) {
        await api(`/api/patients/${p.patient_id}`, { method: 'PUT', body: payload });
      } else {
        await api('/api/patients', { method: 'POST', body: payload });
      }
      if (onSaved) onSaved();
    },
  });
  const typeSelect = $('#pf-type', modal.form);
  if (!isEdit) typeSelect.value = 'type2';
}

function readingHintMarkup(value) {
  if (value === '' || Number.isNaN(Number(value))) {
    return `<span>输入读数后显示状态 · 目标范围 ${LOW.toFixed(1)}–${HIGH.toFixed(1)} mmol/L</span>`;
  }
  const status = readingStatus(Number(value));
  return `${readingBadge(status)}<span>目标范围 ${LOW.toFixed(1)}–${HIGH.toFixed(1)} mmol/L${status !== 'target' ? ' · 建议记录异常原因' : ''}</span>`;
}

function openReadingForm(patient, onSaved) {
  const isPatientPage = Boolean(patient && patient.full_name);
  const body = `<div class="form-grid">
    <div class="field" data-field="reading_datetime"><label for="rf-datetime">检测日期与时间<span class="required-mark">*</span></label><input id="rf-datetime" name="reading_datetime" type="datetime-local" max="${nowLocalInput()}" value="${nowLocalInput()}"></div>
    <div class="field" data-field="value_mmol"><label for="rf-value">血糖值（mmol/L）<span class="required-mark">*</span></label><div class="input-suffix"><input id="rf-value" name="value_mmol" type="number" inputmode="decimal" min="1" max="40" step="0.1" placeholder="例如 7.2"><span class="suffix">mmol/L</span></div></div>
    <div class="field full" data-field="note"><label for="rf-note">备注 <span class="form-hint">（可选）</span></label><textarea id="rf-note" name="note" maxlength="500" placeholder="如：餐后散步、延迟进餐、原因不明…"></textarea></div>
  </div>
  <div class="glucose-hint" id="reading-hint">${readingHintMarkup('')}</div>
  <p class="form-hint" style="margin-top:6px">同一患者在同一时刻只能有一条读数。每日多次测量时，请选择准确的检测时间。</p>`;
  const modal = openModal({
    title: `录入血糖读数${isPatientPage ? ` · ${patient.full_name}` : ''}`,
    subtitle: '血糖以“患者 ID + 检测日期时间”唯一标识',
    body,
    submitText: '保存读数',
    successMessage: '血糖读数已保存',
    onSubmit: async (form) => {
      const payload = {
        reading_datetime: form.elements.reading_datetime.value,
        value_mmol: Number(form.elements.value_mmol.value),
        note: form.elements.note.value.trim() || null,
      };
      await api(`/api/patients/${patient.patient_id}/readings`, { method: 'POST', body: payload });
      if (onSaved) onSaved();
    },
  });
  const valueInput = $('#rf-value', modal.form);
  const hint = $('#reading-hint', modal.form);
  valueInput.addEventListener('input', () => {
    hint.innerHTML = readingHintMarkup(valueInput.value);
  });
}

function openReadingNoteForm(patient, reading, onSaved) {
  const status = readingStatus(Number(reading.value_mmol));
  const body = `<div class="date-time-summary">
      ${icon('droplet', 15)}
      <span>${esc(fmtDateTimeFull(reading.reading_datetime))} · <strong>${Number(reading.value_mmol).toFixed(1)} mmol/L</strong></span>
      ${readingBadge(status)}
    </div>
    <div class="field" style="margin-top:16px" data-field="note">
      <label for="rn-note">异常原因 / 备注</label>
      <textarea id="rn-note" name="note" maxlength="500" placeholder="记录患者对异常读数的解释，例如饮食、运动、用药或“原因不明”">${esc(reading.note || '')}</textarea>
      <span class="form-hint">该备注将直接关联到这条血糖读数，可在后续分析中查看。</span>
    </div>`;
  openModal({
    title: '添加读数备注',
    subtitle: 'UC-11 · 异常读数解释',
    body,
    submitText: '保存备注',
    successMessage: '读数备注已保存',
    onSubmit: async (form) => {
      await api(`/api/patients/${patient.patient_id}/readings/note`, {
        method: 'PUT',
        body: {
          reading_datetime: reading.reading_datetime,
          note: form.elements.note.value.trim() || null,
        },
      });
      if (onSaved) onSaved();
    },
  });
}

function openNutritionForm(patient, record, onSaved) {
  const isEdit = Boolean(record);
  const r = record || {
    record_date: addDays(todayISO(), -1),
    meal_count: 3,
    total_calories: '',
    fat_ratio: 30,
    protein_ratio: 20,
    carb_ratio: 50,
  };
  const body = `<div class="form-grid">
    <div class="field" data-field="record_date"><label for="nf-date">记录日期<span class="required-mark">*</span></label><input id="nf-date" name="record_date" type="date" max="${todayISO()}" value="${esc(r.record_date || '')}"></div>
    <div class="field" data-field="meal_count"><label for="nf-meals">进餐次数<span class="required-mark">*</span></label><input id="nf-meals" name="meal_count" type="number" min="1" max="10" step="1" value="${esc(r.meal_count ?? 3)}"></div>
    <div class="field" data-field="total_calories"><label for="nf-calories">总热量<span class="required-mark">*</span></label><div class="input-suffix"><input id="nf-calories" name="total_calories" type="number" min="1" max="10000" step="1" value="${esc(r.total_calories ?? '')}"><span class="suffix">kcal</span></div></div>
    <div class="field" data-field="fat_ratio"><label for="nf-fat">脂肪比例<span class="required-mark">*</span></label><div class="input-suffix"><input id="nf-fat" name="fat_ratio" type="number" min="0" max="100" step="0.1" value="${esc(r.fat_ratio ?? '')}"><span class="suffix">%</span></div></div>
    <div class="field" data-field="protein_ratio"><label for="nf-protein">蛋白质比例<span class="required-mark">*</span></label><div class="input-suffix"><input id="nf-protein" name="protein_ratio" type="number" min="0" max="100" step="0.1" value="${esc(r.protein_ratio ?? '')}"><span class="suffix">%</span></div></div>
    <div class="field" data-field="carb_ratio"><label for="nf-carb">碳水化合物比例<span class="required-mark">*</span></label><div class="input-suffix"><input id="nf-carb" name="carb_ratio" type="number" min="0" max="100" step="0.1" value="${esc(r.carb_ratio ?? '')}"><span class="suffix">%</span></div></div>
  </div>
  <div class="ratio-sum" id="ratio-sum"><span>三大营养素比例之和</span><strong>—</strong></div>
  <p class="form-hint" style="margin-top:10px">脂肪、蛋白质与碳水化合物的比例之和必须为 100%。每位患者每天只能有一条营养记录。</p>`;
  const modal = openModal({
    title: isEdit ? '编辑营养记录' : '新增营养记录',
    subtitle: patient ? `${patient.full_name} · 记录前日饮食情况` : '',
    body,
    submitText: isEdit ? '保存修改' : '保存记录',
    successMessage: isEdit ? '营养记录已更新' : '营养记录已保存',
    onSubmit: async (form) => {
      const payload = {
        record_date: form.elements.record_date.value,
        meal_count: Number(form.elements.meal_count.value),
        total_calories: Number(form.elements.total_calories.value),
        fat_ratio: Number(form.elements.fat_ratio.value),
        protein_ratio: Number(form.elements.protein_ratio.value),
        carb_ratio: Number(form.elements.carb_ratio.value),
      };
      if (isEdit) {
        await api(`/api/patients/${patient.patient_id}/nutrition/${r.nutrition_record_id}`, { method: 'PUT', body: payload });
      } else {
        await api(`/api/patients/${patient.patient_id}/nutrition`, { method: 'POST', body: payload });
      }
      if (onSaved) onSaved();
    },
  });
  const ratios = ['fat_ratio', 'protein_ratio', 'carb_ratio'].map((name) => modal.form.elements[name]);
  const sumEl = $('#ratio-sum', modal.form);
  const updateSum = () => {
    const total = ratios.reduce((sum, input) => sum + (Number(input.value) || 0), 0);
    const strong = $('strong', sumEl);
    strong.textContent = `${total.toFixed(1)}%`;
    sumEl.classList.toggle('is-invalid', Math.abs(total - 100) > 0.1);
  };
  ratios.forEach((input) => input.addEventListener('input', updateSum));
  updateSum();
}

async function openInsulinForm(patient, onSaved) {
  let readingsData;
  let injectionsData;
  try {
    [readingsData, injectionsData] = await Promise.all([
      api(`/api/patients/${patient.patient_id}/readings`),
      api(`/api/patients/${patient.patient_id}/insulin`),
    ]);
  } catch (error) {
    toast(error.message, 'error');
    return;
  }
  const used = new Set((injectionsData.injections || []).map((item) => item.reading_datetime));
  const available = (readingsData.readings || []).filter((reading) => !used.has(reading.reading_datetime));
  if (!available.length) {
    openModal({
      title: '新增胰岛素注射',
      subtitle: patient.full_name,
      body: emptyState('droplet', '没有可关联的血糖读数', '每次胰岛素注射都需要关联一条血糖记录。请先录入新的血糖读数，或删除已有注射记录。'),
      hideSubmit: true,
      cancelText: '关闭',
    });
    return;
  }
  const injectionCounts = {};
  (injectionsData.injections || []).forEach((item) => {
    const day = item.reading_datetime.slice(0, 10);
    injectionCounts[day] = (injectionCounts[day] || 0) + 1;
  });
  const options = available.map((reading) => `<option value="${esc(reading.reading_datetime)}" data-day="${esc(reading.reading_datetime.slice(0, 10))}">${esc(fmtDateTime(reading.reading_datetime))} · ${Number(reading.value_mmol).toFixed(1)} mmol/L</option>`).join('');
  const body = `<div class="form-grid">
    <div class="field full" data-field="reading_datetime"><label for="if-reading">关联血糖读数<span class="required-mark">*</span></label><select id="if-reading" name="reading_datetime">${options}</select><span class="form-hint">每次注射对应一次血糖读数，每个读数最多关联一次注射。</span></div>
    <div class="field" data-field="injection_type"><label for="if-type">注射类型<span class="required-mark">*</span></label><select id="if-type" name="injection_type"><option value="rapid">餐时 · 速效胰岛素</option><option value="basal">睡前 · 长效基础胰岛素</option></select></div>
    <div class="field" data-field="units"><label for="if-units">注射单位数<span class="required-mark">*</span></label><div class="input-suffix"><input id="if-units" name="units" type="number" min="0.1" max="200" step="0.1" placeholder="例如 8"><span class="suffix">单位</span></div></div>
  </div>
  <div class="glucose-hint" id="insulin-day-hint"></div>
  <p class="form-hint" style="margin-top:8px">同一天最多记录 6 次胰岛素注射，系统会在提交时再次校验。</p>`;
  const modal = openModal({
    title: `新增胰岛素注射 · ${patient.full_name}`,
    subtitle: '每次注射必须关联一条血糖读数',
    body,
    submitText: '保存注射',
    successMessage: '胰岛素注射记录已保存',
    onSubmit: async (form) => {
      await api(`/api/patients/${patient.patient_id}/insulin`, {
        method: 'POST',
        body: {
          reading_datetime: form.elements.reading_datetime.value,
          injection_type: form.elements.injection_type.value,
          units: Number(form.elements.units.value),
        },
      });
      if (onSaved) onSaved();
    },
  });
  const select = $('#if-reading', modal.form);
  const hint = $('#insulin-day-hint', modal.form);
  const updateHint = () => {
    const day = select.selectedOptions[0]?.dataset.day || '';
    const count = injectionCounts[day] || 0;
    hint.innerHTML = day
      ? `<span class="insulin-day-note">${icon('syringe', 13)}当日已记录 <strong>${count}</strong> / 6 次注射</span>`
      : '';
  };
  select.addEventListener('change', updateHint);
  updateHint();
}

async function openComplicationForm(patient, onSaved) {
  let options = [];
  try {
    const data = await api('/api/complications');
    options = data.complications || [];
  } catch (error) {
    options = [];
  }
  const body = `<div class="form-grid">
    <div class="field full" data-field="name"><label for="cf-name">并发症名称<span class="required-mark">*</span></label><input id="cf-name" name="name" list="cf-options" maxlength="80" placeholder="选择常见并发症或输入新的名称"><datalist id="cf-options">${options.map((item) => `<option value="${esc(item.name)}"></option>`).join('')}</datalist></div>
    <div class="field" data-field="onset_date"><label for="cf-onset">发病日期 <span class="form-hint">（可选）</span></label><input id="cf-onset" name="onset_date" type="date" max="${todayISO()}"></div>
    <div class="field full" data-field="note"><label for="cf-note">备注 <span class="form-hint">（可选）</span></label><textarea id="cf-note" name="note" maxlength="500" placeholder="治疗情况、随访建议等"></textarea></div>
  </div>
  <p class="form-hint" style="margin-top:10px">若患者目前无并发症，无需新增记录；概览将显示“目前无已知并发症”。</p>`;
  openModal({
    title: `记录并发症 · ${patient.full_name}`,
    subtitle: '患者可同时报告多种并发症',
    body,
    submitText: '保存并发症',
    successMessage: '并发症记录已添加',
    onSubmit: async (form) => {
      await api(`/api/patients/${patient.patient_id}/complications`, {
        method: 'POST',
        body: {
          name: form.elements.name.value.trim(),
          onset_date: form.elements.onset_date.value || null,
          note: form.elements.note.value.trim() || null,
        },
      });
      if (onSaved) onSaved();
    },
  });
}

async function openAppointmentForm({ mode = 'create', patientId = null, appointment = null, onSaved = null } = {}) {
  if (!['admin', 'receptionist'].includes(state.user.role)) {
    toast('只有接待员或管理员可以安排预约', 'error');
    return;
  }
  let patientsData;
  let cdesData;
  let centersData;
  let roomsData;
  try {
    [patientsData, cdesData, centersData, roomsData] = await Promise.all([
      api('/api/patients'),
      api('/api/cdes'),
      api('/api/centers'),
      api('/api/rooms'),
    ]);
  } catch (error) {
    toast(error.message, 'error');
    return;
  }
  const patients = patientsData.patients || [];
  const cdes = cdesData.cdes || [];
  const centers = centersData.centers || [];
  const rooms = roomsData.rooms || [];
  if (!patients.length || !cdes.length || !centers.length || !rooms.length) {
    toast('请先建立患者、CDE、中心与诊室基础数据', 'error');
    return;
  }
  const isReschedule = mode === 'reschedule' && appointment;
  const initialPatient = patientId || (isReschedule ? appointment.patient_id : patients[0].patient_id);
  const initialCde = isReschedule ? appointment.employee_id : cdes[0].employee_id;
  const initialCenter = isReschedule ? appointment.center_id : centers[0].center_id;
  const initialDate = isReschedule ? appointment.appointment_date : addDays(todayISO(), 1);
  const initialTime = isReschedule ? appointment.appointment_time : '09:00';
  const initialParty = isReschedule ? appointment.party_size : 1;
  const initialNote = isReschedule ? (appointment.clinical_note || '') : '';
  const centerRooms = (centerId) => rooms.filter((room) => room.center_id === Number(centerId));
  const resourceOptions = (centerId) => [...new Set(centerRooms(centerId).map((room) => room.edu_resource_type))];
  const initialRoomOptions = centerRooms(initialCenter);
  const body = `${isReschedule ? `<div class="date-time-summary" style="margin-bottom:16px">${icon('calendarClock', 15)}<span>当前预约：${esc(appointment.patient_name)} · ${esc(fmtDateLong(appointment.appointment_date))} ${esc(appointment.appointment_time)}</span></div>` : ''}
    <div class="form-grid">
      ${isReschedule
        ? `<div class="field full"><label>患者</label><div class="date-time-summary">${icon('user', 15)}<span>${esc(appointment.patient_name)} · 接诊 ${esc(appointment.cde_name)}</span></div></div>`
        : `<div class="field" data-field="patient_id"><label for="af-patient">患者<span class="required-mark">*</span></label><select id="af-patient" name="patient_id">${patients.map((patient) => `<option value="${patient.patient_id}" ${patient.patient_id === initialPatient ? 'selected' : ''}>${esc(patient.full_name)} · ${esc(DIABETES[patient.diabetes_type]?.short || '')}</option>`).join('')}</select></div>
          <div class="field" data-field="employee_id"><label for="af-cde">接诊 CDE<span class="required-mark">*</span></label><select id="af-cde" name="employee_id">${cdes.map((cde) => `<option value="${esc(cde.employee_id)}" ${cde.employee_id === initialCde ? 'selected' : ''}>${esc(cde.full_name)} · ${(cde.credentials || []).map((item) => item.credential_name).join(' / ')}</option>`).join('')}</select></div>`}
      <div class="field" data-field="center_id"><label for="af-center">中心<span class="required-mark">*</span></label><select id="af-center" name="center_id">${centers.map((center) => `<option value="${center.center_id}" ${center.center_id === initialCenter ? 'selected' : ''}>${esc(center.center_name)}</option>`).join('')}</select></div>
      <div class="field" data-field="appointment_date"><label for="af-date">预约日期<span class="required-mark">*</span></label><input id="af-date" name="appointment_date" type="date" min="${todayISO()}" value="${esc(initialDate)}"></div>
      <div class="field" data-field="appointment_time"><label for="af-time">预约时间<span class="required-mark">*</span></label><input id="af-time" name="appointment_time" type="time" value="${esc(initialTime)}"></div>
      <div class="field" data-field="party_size"><label for="af-party">就诊人数<span class="required-mark">*</span></label><input id="af-party" name="party_size" type="number" min="1" max="20" step="1" value="${esc(initialParty)}"><span class="form-hint">含患者本人及陪同家属/朋友。</span></div>
      <div class="field" data-field="resource_type"><label for="af-resource">教育资源类型 <span class="form-hint">（可选）</span></label><select id="af-resource" name="resource_type"><option value="">不限 · 自动匹配</option>${resourceOptions(initialCenter).map((type) => `<option value="${esc(type)}">${esc(type)}</option>`).join('')}</select></div>
      <div class="field" data-field="room_number"><label for="af-room">指定诊室 <span class="form-hint">（可选）</span></label><select id="af-room" name="room_number"><option value="">自动分配可用诊室</option>${initialRoomOptions.map((room) => `<option value="${room.room_number}">房间 ${room.room_number} · ${esc(room.edu_resource_type)} · ${room.seat_count} 座</option>`).join('')}</select></div>
      <div class="field full" data-field="clinical_note"><label for="af-note">临床记录 <span class="form-hint">（可选）</span></label><textarea id="af-note" name="clinical_note" maxlength="1000" placeholder="预约目的、随访重点等">${esc(initialNote)}</textarea></div>
    </div>
    <p class="form-hint" style="margin-top:10px">${isReschedule ? '改期后将重新检查诊室与 CDE 时段占用。' : '系统会按就诊人数、资源类型、诊室占用与 CDE 排班自动选择房间。'} 预约保存后状态为“已预约”。</p>`;
  const modal = openModal({
    title: isReschedule ? '改期预约' : '新建预约',
    subtitle: isReschedule ? 'UC-12 · 改期并重新分配诊室' : 'UC-03 · 安排预约',
    body,
    wide: true,
    submitText: isReschedule ? '确认改期' : '创建预约',
    successMessage: isReschedule ? '预约已改期' : '预约已创建',
    onSubmit: async (form) => {
      const payload = {
        center_id: Number(form.elements.center_id.value),
        appointment_date: form.elements.appointment_date.value,
        appointment_time: form.elements.appointment_time.value,
        party_size: Number(form.elements.party_size.value),
        clinical_note: form.elements.clinical_note.value.trim() || null,
      };
      if (!isReschedule) {
        payload.patient_id = Number(form.elements.patient_id.value);
        payload.employee_id = form.elements.employee_id.value;
      }
      if (form.elements.resource_type.value) payload.resource_type = form.elements.resource_type.value;
      if (form.elements.room_number.value) payload.room_number = Number(form.elements.room_number.value);
      if (isReschedule) {
        await api(`/api/appointments/${appointment.appointment_id}/reschedule`, { method: 'POST', body: payload });
      } else {
        await api('/api/appointments', { method: 'POST', body: payload });
      }
      if (onSaved) onSaved();
    },
  });
  const centerSelect = $('#af-center', modal.form);
  const resourceSelect = $('#af-resource', modal.form);
  const roomSelect = $('#af-room', modal.form);
  const partyInput = $('#af-party', modal.form);
  const refreshCenterControls = () => {
    const centerId = Number(centerSelect.value);
    const types = resourceOptions(centerId);
    const previousResource = resourceSelect.value;
    resourceSelect.innerHTML = `<option value="">不限 · 自动匹配</option>${types.map((type) => `<option value="${esc(type)}">${esc(type)}</option>`).join('')}`;
    if (types.includes(previousResource)) resourceSelect.value = previousResource;
    const minSeats = Number(partyInput.value) || 1;
    const previousRoom = roomSelect.value;
    roomSelect.innerHTML = `<option value="">自动分配可用诊室</option>${centerRooms(centerId).filter((room) => room.seat_count >= minSeats).map((room) => `<option value="${room.room_number}">房间 ${room.room_number} · ${esc(room.edu_resource_type)} · ${room.seat_count} 座</option>`).join('')}`;
    if ([...roomSelect.options].some((option) => option.value === previousRoom)) roomSelect.value = previousRoom;
  };
  centerSelect.addEventListener('change', refreshCenterControls);
  partyInput.addEventListener('input', refreshCenterControls);
}

async function openCdeForm(cde, onSaved) {
  const isEdit = Boolean(cde);
  let credentials = [];
  try {
    const data = await api('/api/credentials');
    credentials = data.credentials || [];
  } catch (error) {
    toast(error.message, 'error');
    return;
  }
  const selected = new Set((cde?.credentials || []).map((item) => item.credential_id));
  const body = `<div class="form-grid">
    <div class="field" data-field="employee_id"><label for="cf-employee">9 位员工编号<span class="required-mark">*</span></label><input id="cf-employee" name="employee_id" inputmode="numeric" maxlength="9" pattern="\\d{9}" value="${esc(cde?.employee_id || '')}" ${isEdit ? 'disabled' : ''} placeholder="如 100000005"></div>
    <div class="field" data-field="full_name"><label for="cf-fullname">CDE 姓名<span class="required-mark">*</span></label><input id="cf-fullname" name="full_name" value="${esc(cde?.full_name || '')}" maxlength="80"></div>
    <div class="field" data-field="hire_date"><label for="cf-hire">入职日期<span class="required-mark">*</span></label><input id="cf-hire" name="hire_date" type="date" max="${todayISO()}" value="${esc(cde?.hire_date || '')}"></div>
    <div class="field" data-field="work_email"><label for="cf-email">工作邮箱<span class="required-mark">*</span></label><input id="cf-email" name="work_email" type="email" value="${esc(cde?.work_email || '')}" maxlength="120"></div>
    <div class="field" data-field="work_phone"><label for="cf-work">工作电话<span class="required-mark">*</span></label><input id="cf-work" name="work_phone" value="${esc(cde?.work_phone || '')}" maxlength="30"></div>
    <div class="field" data-field="home_phone"><label for="cf-home">家庭电话<span class="required-mark">*</span></label><input id="cf-home" name="home_phone" value="${esc(cde?.home_phone || '')}" maxlength="30"></div>
    <div class="field" data-field="mobile_phone"><label for="cf-mobile">手机号 <span class="form-hint">（可选）</span></label><input id="cf-mobile" name="mobile_phone" value="${esc(cde?.mobile_phone || '')}" maxlength="30"></div>
    <div class="field full" data-field="mailing_address"><label for="cf-address">邮寄地址<span class="required-mark">*</span></label><input id="cf-address" name="mailing_address" value="${esc(cde?.mailing_address || '')}" maxlength="200"></div>
    <div class="field full" data-field="credential_ids"><label>专业资质<span class="required-mark">*</span></label><div class="checkbox-grid">${credentials.map((credential) => `<label class="checkbox-chip"><input type="checkbox" name="credential_ids" value="${credential.credential_id}" ${selected.has(credential.credential_id) ? 'checked' : ''}>${esc(credential.credential_name)}</label>`).join('')}</div><span class="form-hint">每位 CDE 至少拥有一项专业资质。</span></div>
  </div>`;
  openModal({
    title: isEdit ? '编辑 CDE' : '新增 CDE',
    subtitle: isEdit ? `员工编号 ${esc(cde.employee_id)} · 编号不可修改` : '维护认证糖尿病教育师档案与专业资质',
    wide: true,
    body,
    submitText: isEdit ? '保存修改' : '创建 CDE',
    successMessage: isEdit ? 'CDE 信息已更新' : 'CDE 已创建',
    onSubmit: async (form) => {
      const credentialIds = $$('input[name="credential_ids"]:checked', form).map((input) => Number(input.value));
      if (!credentialIds.length) {
        showFormErrors(form, new ApiError('请选择专业资质', 422, { credential_ids: '至少选择一项专业资质' }));
        throw new ApiError('请选择专业资质', 422, { credential_ids: '至少选择一项专业资质' });
      }
      const payload = {
        employee_id: isEdit ? cde.employee_id : form.elements.employee_id.value.trim(),
        full_name: form.elements.full_name.value.trim(),
        mailing_address: form.elements.mailing_address.value.trim(),
        hire_date: form.elements.hire_date.value,
        work_phone: form.elements.work_phone.value.trim(),
        home_phone: form.elements.home_phone.value.trim(),
        work_email: form.elements.work_email.value.trim(),
        mobile_phone: form.elements.mobile_phone.value.trim() || null,
        credential_ids: credentialIds,
      };
      if (isEdit) {
        await api(`/api/cdes/${encodeURIComponent(cde.employee_id)}`, { method: 'PUT', body: payload });
      } else {
        await api('/api/cdes', { method: 'POST', body: payload });
      }
      if (onSaved) onSaved();
    },
  });
}

function openCenterForm(center, onSaved) {
  const isEdit = Boolean(center);
  const c = center || {};
  const body = `<div class="form-grid">
    <div class="field full" data-field="center_name"><label for="cc-name">中心名称<span class="required-mark">*</span></label><input id="cc-name" name="center_name" value="${esc(c.center_name || '')}" maxlength="100"></div>
    <div class="field" data-field="director_name"><label for="cc-director">中心主任全名<span class="required-mark">*</span></label><input id="cc-director" name="director_name" value="${esc(c.director_name || '')}" maxlength="80"></div>
    <div class="field" data-field="phone_number"><label for="cc-phone">电话号码<span class="required-mark">*</span></label><input id="cc-phone" name="phone_number" value="${esc(c.phone_number || '')}" maxlength="30"></div>
    <div class="field" data-field="email"><label for="cc-email">电子邮箱<span class="required-mark">*</span></label><input id="cc-email" name="email" type="email" value="${esc(c.email || '')}" maxlength="120"></div>
    <div class="field full" data-field="mailing_address"><label for="cc-address">邮寄地址<span class="required-mark">*</span></label><input id="cc-address" name="mailing_address" value="${esc(c.mailing_address || '')}" maxlength="200"></div>
  </div>`;
  openModal({
    title: isEdit ? '编辑中心' : '新增中心',
    subtitle: '支持向其他糖尿病中心开放的数据结构',
    body,
    submitText: isEdit ? '保存修改' : '创建中心',
    successMessage: isEdit ? '中心信息已更新' : '中心已创建',
    onSubmit: async (form) => {
      const payload = {
        center_name: form.elements.center_name.value.trim(),
        mailing_address: form.elements.mailing_address.value.trim(),
        phone_number: form.elements.phone_number.value.trim(),
        email: form.elements.email.value.trim(),
        director_name: form.elements.director_name.value.trim(),
      };
      if (isEdit) await api(`/api/centers/${c.center_id}`, { method: 'PUT', body: payload });
      else await api('/api/centers', { method: 'POST', body: payload });
      if (onSaved) onSaved();
    },
  });
}

async function openRoomForm(room, onSaved) {
  const isEdit = Boolean(room);
  let centers = [];
  try {
    const data = await api('/api/centers');
    centers = data.centers || [];
  } catch (error) {
    toast(error.message, 'error');
    return;
  }
  if (!centers.length) {
    toast('请先新增一个中心', 'error');
    return;
  }
  const initialCenter = room ? room.center_id : centers[0].center_id;
  const body = `<div class="form-grid">
    <div class="field" data-field="center_id"><label for="rm-center">中心<span class="required-mark">*</span></label><select id="rm-center" name="center_id" ${isEdit ? 'disabled' : ''}>${centers.map((center) => `<option value="${center.center_id}" ${center.center_id === initialCenter ? 'selected' : ''}>${esc(center.center_name)}</option>`).join('')}</select></div>
    <div class="field" data-field="room_number"><label for="rm-number">房间编号<span class="required-mark">*</span></label><input id="rm-number" name="room_number" type="number" min="1" max="9999" step="1" value="${esc(room?.room_number || '')}" ${isEdit ? 'disabled' : ''} placeholder="如 1、2、3"></div>
    <div class="field" data-field="edu_resource_type"><label for="rm-type">教育资源类型<span class="required-mark">*</span></label><input id="rm-type" name="edu_resource_type" value="${esc(room?.edu_resource_type || '')}" maxlength="80" placeholder="如 血糖监测示教"></div>
    <div class="field" data-field="seat_count"><label for="rm-seats">座椅数量<span class="required-mark">*</span></label><input id="rm-seats" name="seat_count" type="number" min="1" max="100" step="1" value="${esc(room?.seat_count || '')}" placeholder="含陪同人员座位"></div>
  </div>
  <p class="form-hint" style="margin-top:10px">诊室以“中心编号 + 房间编号”唯一标识；座椅数量用于预约时的自动诊室分配。</p>`;
  openModal({
    title: isEdit ? '编辑诊室' : '新增诊室',
    subtitle: isEdit ? `房间 ${room.room_number} · 中心与房间编号不可修改` : '维护教育资源类型与座椅数量',
    body,
    submitText: isEdit ? '保存修改' : '创建诊室',
    successMessage: isEdit ? '诊室信息已更新' : '诊室已创建',
    onSubmit: async (form) => {
      const payload = {
        center_id: isEdit ? room.center_id : Number(form.elements.center_id.value),
        room_number: isEdit ? room.room_number : Number(form.elements.room_number.value),
        edu_resource_type: form.elements.edu_resource_type.value.trim(),
        seat_count: Number(form.elements.seat_count.value),
      };
      if (isEdit) await api(`/api/rooms/${room.center_id}/${room.room_number}`, { method: 'PUT', body: payload });
      else await api('/api/rooms', { method: 'POST', body: payload });
      if (onSaved) onSaved();
    },
  });
}

async function openResourceForm(resource, onSaved) {
  const isEdit = Boolean(resource);
  let centers = [];
  let rooms = [];
  try {
    const [centersData, roomsData] = await Promise.all([api('/api/centers'), api('/api/rooms')]);
    centers = centersData.centers || [];
    rooms = roomsData.rooms || [];
  } catch (error) {
    toast(error.message, 'error');
    return;
  }
  const initialCenter = resource?.center_id || '';
  const initialRoom = resource?.room_number || '';
  const roomOptions = (centerId) => rooms.filter((room) => room.center_id === Number(centerId)).map((room) => `<option value="${room.room_number}" ${Number(initialRoom) === room.room_number ? 'selected' : ''}>房间 ${room.room_number} · ${esc(room.edu_resource_type)}</option>`).join('');
  const body = `<div class="form-grid">
    <div class="field" data-field="asset_tag_id"><label for="rs-tag">属性标签 ID<span class="required-mark">*</span></label><input id="rs-tag" name="asset_tag_id" value="${esc(resource?.asset_tag_id || '')}" maxlength="40" ${isEdit ? 'disabled' : ''} placeholder="如 CDC-A-0008"></div>
    <div class="field" data-field="name"><label for="rs-name">资源名称<span class="required-mark">*</span></label><input id="rs-name" name="name" value="${esc(resource?.name || '')}" maxlength="120" placeholder="如 诊室 1 血糖仪"></div>
    <div class="field" data-field="purchase_date"><label for="rs-date">购置日期 <span class="form-hint">（可选）</span></label><input id="rs-date" name="purchase_date" type="date" max="${todayISO()}" value="${esc(resource?.purchase_date || '')}"></div>
    <div class="field" data-field="center_id"><label for="rs-center">所属中心 <span class="form-hint">（可选）</span></label><select id="rs-center" name="center_id"><option value="">未分配</option>${centers.map((center) => `<option value="${center.center_id}" ${Number(initialCenter) === center.center_id ? 'selected' : ''}>${esc(center.center_name)}</option>`).join('')}</select></div>
    <div class="field" data-field="room_number"><label for="rs-room">所在诊室 <span class="form-hint">（可选）</span></label><select id="rs-room" name="room_number"><option value="">未分配</option>${roomOptions(initialCenter)}</select></div>
    <div class="field full" data-field="note"><label for="rs-note">备注 <span class="form-hint">（可选）</span></label><textarea id="rs-note" name="note" maxlength="500" placeholder="如维护情况、使用说明等">${esc(resource?.note || '')}</textarea></div>
  </div>`;
  const modal = openModal({
    title: isEdit ? '编辑资源' : '新增资源',
    subtitle: '所有资源具有唯一属性标签 ID',
    body,
    wide: true,
    submitText: isEdit ? '保存修改' : '创建资源',
    successMessage: isEdit ? '资源信息已更新' : '资源已创建',
    onSubmit: async (form) => {
      const centerValue = form.elements.center_id.value;
      const roomValue = form.elements.room_number.value;
      const payload = {
        asset_tag_id: isEdit ? resource.asset_tag_id : form.elements.asset_tag_id.value.trim(),
        name: form.elements.name.value.trim(),
        purchase_date: form.elements.purchase_date.value || null,
        note: form.elements.note.value.trim() || null,
        center_id: centerValue ? Number(centerValue) : null,
        room_number: centerValue && roomValue ? Number(roomValue) : null,
      };
      if (isEdit) await api(`/api/resources/${encodeURIComponent(resource.asset_tag_id)}`, { method: 'PUT', body: payload });
      else await api('/api/resources', { method: 'POST', body: payload });
      if (onSaved) onSaved();
    },
  });
  const centerSelect = $('#rs-center', modal.form);
  const roomSelect = $('#rs-room', modal.form);
  centerSelect.addEventListener('change', () => {
    roomSelect.innerHTML = `<option value="">未分配</option>${roomOptions(centerSelect.value)}`;
  });
  if (!centerSelect.value) {
    roomSelect.innerHTML = '<option value="">未分配</option>';
  }
}
