# SkyPulse – Live Weather Dashboard

A dynamic weather dashboard built with vanilla HTML, CSS and JavaScript (ES6+). It fetches live data from the free [Open-Meteo](https://open-meteo.com/) REST API using the Fetch API and `async/await`. **No API key is required.**

## Objective

Practice asynchronous JavaScript and consuming RESTful APIs by building a real-time dashboard that:

- Fetches and processes nested JSON with `fetch()` and `async/await`
- Handles network and API failures gracefully
- Renders data dynamically into the DOM
- Retrieves weather by city name

## Features

- **City search** by button or Enter key, with debounced autocomplete suggestions
- **Live metrics:** temperature, feels-like, humidity, wind speed and direction, pressure
- **24-hour** hourly strip and **7-day** forecast
- **Weather-reactive UI:** background theme changes for clear day/night, cloudy, rain, snow, storm and fog, with animated rain, snow and clouds
- **°C / °F toggle** (also switches km/h and mph)
- **Use my location** via the browser Geolocation API
- **Recent searches** saved in `localStorage`
- Loading spinner, responsive layout, reduced-motion support

## Project structure

```
weather-dashboard/
├── index.html   # Page structure
├── styles.css   # Layout, glass cards, weather themes, animations
├── app.js       # API calls, error handling, rendering
└── README.md
```

## Getting started

Serve the folder over HTTP rather than opening `index.html` directly.

**Option 1 – Node.js**
```bash
cd weather-dashboard
npx serve
```
Open the address it prints (usually http://localhost:3000).

**Option 2 – Python**
```bash
cd weather-dashboard
python -m http.server 8000
```
Open http://localhost:8000 (use `python3` if `python` is not recognized).

**Option 3 – VS Code**
Install the *Live Server* extension, right-click `index.html`, and choose **Open with Live Server**.

## How it works

1. The user enters a city name.
2. **Geocoding API** (`geocoding-api.open-meteo.com/v1/search`) converts the name to latitude and longitude.
3. **Forecast API** (`api.open-meteo.com/v1/forecast`) returns `current`, `hourly` and `daily` data as nested JSON.
4. Render functions map the JSON to the DOM, converting units and weather codes (WMO) to labels and icons.

## Error handling

All requests go through a single `fetchJSON()` helper that uses `try/catch`, checks `response.ok` (since `fetch` does not reject on HTTP errors), and applies a 10-second timeout via `AbortController`.

| Situation | Behavior |
|---|---|
| Empty input | Prompts for a city name |
| City not found | "No city found" message |
| HTTP 400 / 401 / 404 | Specific friendly message |
| HTTP 429 | Asks the user to wait and retry |
| HTTP 5xx | Service-problem message |
| Timeout | Timeout message with retry hint |
| Offline / network failure | Offline or network message |
| Invalid or incomplete JSON | "Unreadable" or "incomplete data" message |
| Location denied | Geolocation message |
| `localStorage` unavailable | Recent searches silently disabled |

## Testing checklist

- Search a valid city (e.g. "Tokyo") and verify the values
- Search a nonsense name (e.g. "asdfgh") for the not-found message
- Submit an empty search
- Enable offline mode in DevTools (Network tab) and search
- Toggle °F and confirm temperature and wind both change
- Resize the window to check the responsive layout

## Using a different API

To switch to OpenWeatherMap or WeatherAPI, update `GEO_URL`, `WX_URL` and `getWeather()` in `app.js`, and add your key there. A key in client-side code is visible to anyone, so never commit it to a public repository.

## Tech stack

HTML5, CSS3 (custom properties, grid, flexbox, backdrop-filter), and vanilla JavaScript (Fetch API, async/await, AbortController, localStorage, Geolocation).

## Attribution

Weather data by [Open-Meteo.com](https://open-meteo.com/), licensed under CC BY 4.0. The free API is for non-commercial use.