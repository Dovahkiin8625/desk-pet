// ---------- 控制面板 ----------
const $ = (id) => document.getElementById(id);
const PRESETS = { dawn: '清晨', day: '白天', dusk: '黄昏', night: '夜晚' };

// 清晨 / 黄昏取当季日出后、日落前的时刻
function presetHour(name) {
  const m = seasonMix(state.season), rise = 12 - m.dayLen / 2;
  if (name === 'dawn') return rise + 0.9;
  if (name === 'dusk') return rise + m.dayLen - 0.5;
  if (name === 'day') return 13;
  return 22.5;
}
function matchPreset(h) {
  for (const k in PRESETS) if (Math.abs(presetHour(k) - h) < 0.25) return k;
  return '';
}
function timePreset(v) { state.hourTarget = presetHour(v); syncUI(); }
function fmtHour(h) {
  const m = Math.round(h * 60) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
function periodName() {
  const ss = sunState(cur.hour, cur.w);
  if (ss.el < -6) return '夜晚';
  if (ss.el < 8) return cur.hour < 12 ? '清晨' : '黄昏';
  return '白天';
}

let sliderDrag = false, lastPeriod = '';
function syncClock() {
  const t = fmtHour(cur.hour), el = $('clock');
  if (el.textContent !== t) el.textContent = t;
  if (!sliderDrag) { const sl = $('hour'), v = cur.hour.toFixed(2); if (sl.value !== v) sl.value = v; }
  const pn = periodName();
  if (pn !== lastPeriod) { lastPeriod = pn; $('status').textContent = SEASON_NAME[state.season] + ' · ' + WEATHER_NAME[state.weather] + ' · ' + pn; }
}

function syncUI() {
  const seg = (id, v) => { for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === v); };
  seg('seg-season', state.season);
  seg('seg-weather', state.weather);
  seg('seg-time', matchPreset(state.hourTarget !== null ? state.hourTarget : state.hour));
  lastPeriod = '';
  syncClock();
}

function initUI() {
  if (location.hash.includes('noui')) {
    $('panel').style.display = 'none';
    $('hint').style.display = 'none';
  }
  const bind = (id, fn) => { for (const b of $(id).children) b.addEventListener('click', () => { fn(b.dataset.v); syncUI(); }); };
  bind('seg-season', (v) => { state.season = v; });
  bind('seg-weather', (v) => { state.weather = v; });
  bind('seg-time', (v) => { state.hourTarget = presetHour(v); });
  const sl = $('hour');
  sl.addEventListener('input', () => { sliderDrag = true; state.hour = +sl.value; state.hourTarget = null; cur.hour = state.hour; syncUI(); });
  sl.addEventListener('change', () => { sliderDrag = false; });
  $('btn-reset').addEventListener('click', resetView);
  $('btn-help').addEventListener('click', () => $('help').classList.toggle('show'));
  $('help').addEventListener('click', () => $('help').classList.remove('show'));
  $('btn-collapse').addEventListener('click', () => $('panel').classList.toggle('collapsed'));
  syncUI();
}

// ---------- 宿主（成长页）推来的环境 ----------
// 现实里的季节、天气与时刻由宿主算好；这里只负责套进场景。
// 差得多就直接跳过去（刚打开窗口时不该从旧时刻慢慢扫一遍），
// 差得少就交给原有的时刻动画，天色是走过去的。
function applyHostEnv(env) {
  if (!env || typeof env !== 'object') return;
  if (SEASON_T[env.season]) state.season = env.season;
  if (WEATHER_T[env.weather]) state.weather = env.weather;
  const h = Number(env.hour);
  if (Number.isFinite(h)) {
    const hour = ((h % 24) + 24) % 24;
    const diff = Math.abs(hour - cur.hour), wrapped = Math.min(diff, 24 - diff);
    if (wrapped > 0.02) {
      if (wrapped > 3) {
        state.hour = hour;
        state.hourTarget = null;
        cur.hour = hour;
        shadowsDirty = Math.max(shadowsDirty, 2);
      } else {
        state.hourTarget = hour;
      }
    }
  }
  syncUI();
}

function nestOnMessage(data) {
  if (!data || typeof data !== 'object') return;
  if (data.type === 'nest-env') applyHostEnv(data);
  else if (data.type === 'nest-reset-view') resetView();
  else if (data.type === 'nest-help') $('help').classList.toggle('show');
}
