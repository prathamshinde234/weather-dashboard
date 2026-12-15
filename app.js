/* SkyPulse – Weather dashboard using Open-Meteo (no API key required)
   Flow: city name -> Geocoding API (lat/lon) -> Forecast API -> render nested JSON */
'use strict';

const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WX_URL = 'https://api.open-meteo.com/v1/forecast';
const TIMEOUT_MS = 10000;

// WMO weather code -> [label, emoji day, emoji night, theme]
const WMO = {
  0: ['Clear sky', '☀️', '🌙', 'clear'], 1: ['Mostly clear', '🌤️', '🌙', 'clear'],
  2: ['Partly cloudy', '⛅', '☁️', 'cloudy'], 3: ['Overcast', '☁️', '☁️', 'cloudy'],
  45: ['Fog', '🌫️', '🌫️', 'fog'], 48: ['Rime fog', '🌫️', '🌫️', 'fog'],
  51: ['Light drizzle', '🌦️', '🌧️', 'rain'], 53: ['Drizzle', '🌦️', '🌧️', 'rain'], 55: ['Heavy drizzle', '🌧️', '🌧️', 'rain'],
  61: ['Light rain', '🌦️', '🌧️', 'rain'], 63: ['Rain', '🌧️', '🌧️', 'rain'], 65: ['Heavy rain', '🌧️', '🌧️', 'rain'],
  71: ['Light snow', '🌨️', '🌨️', 'snow'], 73: ['Snow', '❄️', '❄️', 'snow'], 75: ['Heavy snow', '❄️', '❄️', 'snow'],
  77: ['Snow grains', '🌨️', '🌨️', 'snow'], 80: ['Rain showers', '🌦️', '🌧️', 'rain'], 81: ['Rain showers', '🌧️', '🌧️', 'rain'],
  82: ['Violent showers', '⛈️', '⛈️', 'storm'], 85: ['Snow showers', '🌨️', '🌨️', 'snow'], 86: ['Heavy snow showers', '❄️', '❄️', 'snow'],
  95: ['Thunderstorm', '⛈️', '⛈️', 'storm'], 96: ['Thunderstorm, hail', '⛈️', '⛈️', 'storm'], 99: ['Severe thunderstorm', '⛈️', '⛈️', 'storm']
};
const wmo = (code, isDay = 1) => {
  const w = WMO[code] || ['Unknown', '🌡️', '🌡️', 'cloudy'];
  return { label: w[0], icon: isDay ? w[1] : w[2], theme: w[3] };
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const state = { unit: 'c', data: null, place: null };

/* ---------- Networking ---------- */
class ApiError extends Error {}

// fetch wrapper: timeout, response.ok check, friendly messages per failure type
async function fetchJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) { // fetch() does NOT reject on 4xx/5xx, so check manually
      const msg = {
        400: 'The request was invalid. Please check your input.',
        401: 'Access denied by the weather service.',
        404: 'The weather service could not find that resource.',
        429: 'Too many requests. Please wait a minute and try again.'
      }[res.status] || (res.status >= 500 ? 'The weather service is having problems. Try again soon.' : `Unexpected error (${res.status}).`);
      throw new ApiError(msg);
    }
    try { return await res.json(); }
    catch { throw new ApiError('Received an unreadable response from the server.'); }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'AbortError') throw new ApiError('The request timed out. Check your connection and retry.');
    if (!navigator.onLine) throw new ApiError('You appear to be offline.');
    throw new ApiError('Network error. Could not reach the weather service.');
  } finally { clearTimeout(timer); }
}

async function searchCities(name, count = 5) {
  const data = await fetchJSON(`${GEO_URL}?name=${encodeURIComponent(name)}&count=${count}&language=en&format=json`);
  return data.results || []; // API omits "results" when nothing matches
}

async function getWeather(place) {
  const p = new URLSearchParams({
    latitude: place.latitude, longitude: place.longitude, timezone: 'auto', forecast_days: 7,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  });
  const data = await fetchJSON(`${WX_URL}?${p}`);
  if (!data.current || !data.hourly || !data.daily) throw new ApiError('Weather data was incomplete. Try again.');
  return data;
}

/* ---------- Controller ---------- */
async function loadCity(query) {
  query = query.trim();
  if (!query) return showError('Please type a city name first.');
  setLoading(true);
  try {
    const results = await searchCities(query, 1);
    if (!results.length) throw new ApiError(`No city found for "${query}". Check the spelling.`);
    await loadPlace(results[0]);
  } catch (err) { showError(err.message); } finally { setLoading(false); }
}

async function loadPlace(place) {
  setLoading(true);
  try {
    state.data = await getWeather(place);
    state.place = place;
    saveRecent(place);
    hideError();
    render();
  } catch (err) { showError(err.message); } finally { setLoading(false); }
}

/* ---------- Units ---------- */
const T = (c) => Math.round(state.unit === 'c' ? c : c * 9 / 5 + 32);
const tUnit = () => (state.unit === 'c' ? '°C' : '°F');
const W = (kmh) => (state.unit === 'c' ? `${Math.round(kmh)} km/h` : `${Math.round(kmh * 0.621371)} mph`);
const compass = (d) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];

/* ---------- Rendering ---------- */
function render() {
  const { current: c, hourly: h, daily: d, utc_offset_seconds } = state.data;
  const w = wmo(c.weather_code, c.is_day);
  const p = state.place;

  document.body.dataset.theme = w.theme === 'clear' ? (c.is_day ? 'clear-day' : 'clear-night') : w.theme;
  buildFx(w.theme);

  $('place').textContent = [p.name, p.admin1, p.country].filter(Boolean).join(', ');
  $('clock').textContent = 'Local time: ' + new Date(Date.now() + utc_offset_seconds * 1000 + new Date().getTimezoneOffset() * 60000)
    .toLocaleString([], { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  $('temp').textContent = `${T(c.temperature_2m)}${tUnit()}`;
  $('cond').textContent = `${w.label} · feels like ${T(c.apparent_temperature)}°`;
  $('icon').textContent = w.icon;

  const metric = (label, value, pct) => `<div class="metric"><div class="l">${label}</div><div class="v">${value}</div>${pct != null ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}</div>`;
  $('metrics').innerHTML =
    metric('🌡️ Temperature', `${T(c.temperature_2m)}${tUnit()}`, Math.min(100, Math.max(0, (c.temperature_2m + 10) * 2))) +
    metric('💧 Humidity', `${c.relative_humidity_2m}%`, c.relative_humidity_2m) +
    metric('💨 Wind', `${W(c.wind_speed_10m)} <small>${compass(c.wind_direction_10m)}</small>`, Math.min(100, c.wind_speed_10m * 2)) +
    metric('🧭 Pressure', `${Math.round(c.pressure_msl)} hPa`, null);

  // Hourly: start from the current hour, show 24 entries
  let start = h.time.findIndex((t) => t.startsWith(c.time.slice(0, 13)));
  if (start < 0) start = 0;
  $('hourly').innerHTML = h.time.slice(start, start + 24).map((t, i) => {
    const k = start + i;
    return `<div class="hour"><small>${i ? t.slice(11, 16) : 'Now'}</small><div class="e">${wmo(h.weather_code[k], h.is_day[k]).icon}</div><b>${T(h.temperature_2m[k])}°</b><br><small>💧${h.precipitation_probability[k] ?? 0}%</small></div>`;
  }).join('');

  $('daily').innerHTML = d.time.map((t, i) => {
    const name = i === 0 ? 'Today' : new Date(t + 'T12:00').toLocaleDateString([], { weekday: 'short' });
    const x = wmo(d.weather_code[i]);
    return `<div class="day"><b>${name}</b><span class="e" title="${esc(x.label)}">${x.icon}</span><span class="r">💧 ${d.precipitation_probability_max[i] ?? 0}%</span><span>${T(d.temperature_2m_min[i])}° / <b>${T(d.temperature_2m_max[i])}°</b></span></div>`;
  }).join('');

  $('dash').hidden = false; $('empty').hidden = true;
  $('dash').querySelectorAll('.metric').forEach((m, i) => (m.style.animationDelay = `${i * 80}ms`));
}

// Animated weather background (rain, snow, drifting clouds)
function buildFx(theme) {
  const fx = $('fx'); fx.innerHTML = '';
  const make = (cls, n, setup) => { for (let i = 0; i < n; i++) { const e = document.createElement('div'); e.className = cls; setup(e); fx.appendChild(e); } };
  const r = (a, b) => a + Math.random() * (b - a);
  if (theme === 'rain' || theme === 'storm') make('drop', 70, (e) => { e.style.left = r(0, 100) + '%'; e.style.animationDuration = r(.6, 1.1) + 's'; e.style.animationDelay = -r(0, 2) + 's'; });
  if (theme === 'snow') make('flake', 60, (e) => { e.style.left = r(0, 100) + '%'; e.style.animationDuration = r(5, 10) + 's'; e.style.animationDelay = -r(0, 8) + 's'; });
  if (['cloudy', 'clear', 'fog', 'rain', 'storm'].includes(theme)) make('cloud', 5, (e) => { e.style.top = r(5, 60) + '%'; e.style.animationDuration = r(50, 110) + 's'; e.style.animationDelay = -r(0, 80) + 's'; });
}

/* ---------- UI state helpers ---------- */
function setLoading(on) { $('loading').hidden = !on; $('go').disabled = on; if (on) $('error').hidden = true; }
function showError(msg) { $('error').textContent = '⚠️ ' + msg; $('error').hidden = false; }
function hideError() { $('error').hidden = true; }

/* ---------- Recent searches (localStorage may be unavailable) ---------- */
function getRecent() { try { return JSON.parse(localStorage.getItem('skypulse.recent')) || []; } catch { return []; } }
function saveRecent(p) {
  const list = [p, ...getRecent().filter((x) => x.id !== p.id)].slice(0, 5);
  try { localStorage.setItem('skypulse.recent', JSON.stringify(list)); } catch { /* ignore */ }
  renderRecent();
}
function renderRecent() {
  const list = getRecent();
  $('recent').innerHTML = list.map((p, i) => `<button data-i="${i}">🕘 ${esc(p.name)}</button>`).join('');
  $('recent').onclick = (e) => { const b = e.target.closest('button'); if (b) { $('q').value = list[b.dataset.i].name; loadPlace(list[b.dataset.i]); } };
}

/* ---------- Autocomplete suggestions (debounced) ---------- */
let debounce, suggestions = [];
$('q').addEventListener('input', () => {
  clearTimeout(debounce);
  const v = $('q').value.trim();
  if (v.length < 2) { $('suggest').hidden = true; return; }
  debounce = setTimeout(async () => {
    try {
      suggestions = await searchCities(v, 5);
      $('suggest').innerHTML = suggestions.map((s, i) => `<li data-i="${i}">${esc(s.name)} <small>${esc([s.admin1, s.country].filter(Boolean).join(', '))}</small></li>`).join('');
      $('suggest').hidden = !suggestions.length;
    } catch { $('suggest').hidden = true; } // suggestions are optional; fail silently
  }, 300);
});
$('suggest').addEventListener('click', (e) => {
  const li = e.target.closest('li'); if (!li) return;
  const s = suggestions[li.dataset.i]; $('q').value = s.name; $('suggest').hidden = true; loadPlace(s);
});
document.addEventListener('click', (e) => { if (!e.target.closest('.search')) $('suggest').hidden = true; });

/* ---------- Events ---------- */
$('go').addEventListener('click', () => { $('suggest').hidden = true; loadCity($('q').value); });
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('suggest').hidden = true; loadCity($('q').value); } });
$('unit').addEventListener('click', () => {
  state.unit = state.unit === 'c' ? 'f' : 'c';
  $('unit').textContent = tUnit();
  if (state.data) render();
});
$('locate').addEventListener('click', () => {
  if (!navigator.geolocation) return showError('Geolocation is not supported by your browser.');
  setLoading(true);
  navigator.geolocation.getCurrentPosition(
    (pos) => loadPlace({ id: 'geo', name: 'My location', latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
    () => { setLoading(false); showError('Location access was denied or unavailable.'); },
    { timeout: 8000 }
  );
});
window.addEventListener('offline', () => showError('You are offline. Reconnect to get live weather.'));

renderRecent();
loadCity('Bengaluru'); // default city on first load
