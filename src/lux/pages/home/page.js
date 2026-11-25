import {html, css, nothing, isServer} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {classMap} from 'lit/directives/class-map.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {STATUS_META, SCHEDULE, GENEVA, DEMO_SHOWS, DEMO_EVENTS} from '../../constants/geneva-config.js';
import {geneva, computeTotals, livePower} from '../../state/geneva-store.js';
import {nextCivilDusk} from '../../map/geneva-sun.js';
import {lightingTransport} from '../../state/lighting-client.js';
import './components/geneva-map.js';
import './components/geneva-jet-scene.js';

const STATUS_LABEL = {
  operational: () => i18n.getMessage('Operational'),
  'show-active': () => i18n.getMessage('Show active'),
  degraded: () => i18n.getMessage('Degraded'),
  offline: () => i18n.getMessage('Offline'),
  standby: () => i18n.getMessage('Standby')
};
const STATUS_ORDER = ['operational', 'show-active', 'degraded', 'offline', 'standby'];
const HISTORY_MAX = 72; // 6 minutes at one sample every 5 s
const HISTORY_MIN = 8;

const fmt = (n, d = 0) =>
  new Intl.NumberFormat('en-CH', {minimumFractionDigits: d, maximumFractionDigits: d}).format(n);

const tz = (opts) => new Intl.DateTimeFormat('en-GB', {timeZone: SCHEDULE.timeZone, ...opts});
const hhmm = (d) => tz({hour: '2-digit', minute: '2-digit', hour12: false}).format(d);
const minutesOfDay = (d) => {
  const [h, m] = hhmm(d).split(':').map(Number);
  return h * 60 + m;
};
const duration = (ms) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
};

@customElement('x-snc-geneva-noel-home-page')
export default class HomePage extends AIUXElement {
  @state() _installations = geneva.installations;
  @state() _jet = geneva.jet;
  @state() _lighting = geneva.lighting;
  @state() _sceneOpen = false;
  @state() _selectedId = '';
  @state() _faultFilter = false;
  @state() _now = 0;
  @state() _history = [];

  static styles = css`
    :host {
      position: fixed;
      inset: 0;
      z-index: 2147483000;
      display: grid;
      grid-template-rows: minmax(76px, 9vh) minmax(0, 1fr) minmax(204px, 21vh);
      overflow: hidden;
      background: #0b1119;
      color: #e8eefc;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      font-variant-numeric: tabular-nums;
    }
    button { font-family: inherit; }

    /* ---------- header ---------- */
    .header {
      position: relative;
      z-index: 3;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 24px;
      padding: 0 28px;
      background: linear-gradient(to bottom, #131d2a, #0e151f);
      border-bottom: 1px solid rgba(255, 208, 120, 0.22);
      box-shadow: 0 6px 30px rgba(0, 0, 0, 0.45);
    }
    .brand { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .star { width: 34px; height: 34px; flex: none; color: #ffd078; filter: drop-shadow(0 0 10px rgba(255, 196, 110, 0.55)); }
    .brand h1 {
      margin: 0;
      font: 400 28px/1 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
      letter-spacing: 0.01em;
      color: #fff7e8;
      white-space: nowrap;
    }
    .brand h1 b { font-weight: 600; color: #ffd078; }
    .brand small {
      display: block;
      margin-top: 7px;
      font: 600 10px/1 system-ui, sans-serif;
      letter-spacing: 0.24em;
      text-transform: uppercase;
      color: #8ea0c7;
      white-space: nowrap;
    }
    .centre { display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .legend { margin: 0; padding: 0; list-style: none; display: flex; gap: 2px; }
    .lg {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 5px 12px 5px 10px;
      font-size: 12px;
      color: #aebbd9;
      white-space: nowrap;
      border-radius: 999px;
    }
    .lg i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); }
    .lg b { color: #fff; font-weight: 600; }
    .mode {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 5px 14px;
      font-size: 11.5px;
      color: #c4d0ea;
      white-space: nowrap;
      background: rgba(255, 208, 120, 0.07);
      border: 1px solid rgba(255, 208, 120, 0.22);
      border-radius: 999px;
    }
    .mode .tag { font-weight: 700; letter-spacing: 0.16em; font-size: 10px; color: #ffd078; }
    .mode .dot { width: 7px; height: 7px; border-radius: 50%; background: #ffd078; box-shadow: 0 0 8px #ffd078; }
    .mode b { color: #fff; font-weight: 600; }
    .clock { justify-self: end; text-align: right; }
    .clock .t { font: 300 36px/1 system-ui, sans-serif; letter-spacing: 0.01em; color: #fff; }
    .clock .t span { font-size: 17px; color: rgba(255, 255, 255, 0.55); margin-left: 2px; }
    .clock .d { margin-top: 7px; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #8ea0c7; white-space: nowrap; }

    /* ---------- city stage ---------- */
    .stage { position: relative; min-height: 0; overflow: hidden; }
    geneva-map { position: absolute; inset: 0; }
    .filter-chip {
      position: absolute;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 6;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 7px 8px 7px 14px;
      font-size: 12px;
      color: #ffe1e4;
      background: rgba(60, 20, 28, 0.82);
      border: 1px solid rgba(255, 107, 120, 0.5);
      border-radius: 999px;
      backdrop-filter: blur(10px);
    }
    .filter-chip button {
      padding: 4px 11px;
      font-size: 11px;
      font-weight: 600;
      color: #fff;
      background: rgba(255, 255, 255, 0.12);
      border: 0;
      border-radius: 999px;
      cursor: pointer;
    }
    .filter-chip button:hover { background: rgba(255, 255, 255, 0.22); }
    .filter-chip button:focus-visible { outline: 2px solid #ffd078; outline-offset: 2px; }

    /* ---------- detail panel ---------- */
    .glass {
      background: rgba(16, 25, 37, 0.84);
      border: 1px solid rgba(255, 255, 255, 0.1);
      backdrop-filter: blur(16px) saturate(1.2);
      -webkit-backdrop-filter: blur(16px) saturate(1.2);
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.35);
    }
    .panel {
      position: absolute;
      top: 16px;
      right: 16px;
      bottom: 16px;
      width: 380px;
      display: flex;
      flex-direction: column;
      border-radius: 18px;
      padding: 22px 22px 18px;
      z-index: 7;
      overflow: auto;
      animation: panelIn 0.55s cubic-bezier(0.22, 0.7, 0.1, 1) both;
    }
    @keyframes panelIn { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
    .p-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .p-id { font-size: 10.5px; letter-spacing: 0.18em; color: #8ea0c7; text-transform: uppercase; }
    .panel h2 { margin: 6px 0 0; font: 400 26px/1.1 'Iowan Old Style', 'Palatino Linotype', Georgia, serif; color: #fff7e8; }
    .p-sub { margin-top: 6px; font-size: 12.5px; color: #9fb0d4; }
    .x {
      flex: none;
      width: 32px;
      height: 32px;
      display: grid;
      place-items: center;
      padding: 0;
      color: #dbe5fb;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 10px;
      cursor: pointer;
    }
    .x:hover { background: rgba(255, 255, 255, 0.12); }
    .x:focus-visible, .back:focus-visible { outline: 2px solid #ffd078; outline-offset: 2px; }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
      align-self: flex-start;
      padding: 6px 12px 6px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      color: #fff;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid var(--c);
      box-shadow: inset 0 0 18px rgba(0, 0, 0, 0.2), 0 0 16px color-mix(in srgb, var(--c) 30%, transparent);
    }
    .chip i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); }
    .desc { margin: 14px 0 0; font-size: 13.5px; line-height: 1.5; color: #c4d0ea; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; margin-top: 18px; background: rgba(255, 255, 255, 0.08); border-radius: 12px; overflow: hidden; }
    .cell { padding: 12px 14px; background: rgba(16, 25, 37, 0.92); }
    .cell.wide { grid-column: span 2; }
    .cell .l { font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; color: #8ea0c7; }
    .cell .v { margin-top: 6px; font: 500 20px/1 system-ui, sans-serif; color: #fff; }
    .cell .v small { font-size: 12px; color: #8ea0c7; font-weight: 400; margin-left: 4px; }
    .note {
      margin-top: 14px;
      padding: 11px 13px;
      font-size: 12.5px;
      line-height: 1.45;
      color: #d7e0f5;
      border-left: 2px solid #ffd078;
      background: rgba(255, 208, 120, 0.07);
      border-radius: 0 10px 10px 0;
    }
    .note b { color: #ffd078; font-weight: 600; }
    .grow { flex: 1; min-height: 14px; }
    .back {
      margin-top: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 14px;
      font: 600 13px/1 system-ui, sans-serif;
      color: #fff1d2;
      background: rgba(255, 208, 120, 0.12);
      border: 1px solid rgba(255, 208, 120, 0.4);
      border-radius: 12px;
      cursor: pointer;
      transition: background 0.2s ease;
    }
    .back:hover { background: rgba(255, 208, 120, 0.22); }
    .open {
      margin-top: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      padding: 13px 14px;
      font: 700 13.5px/1 system-ui, sans-serif;
      color: #1a1206;
      background: linear-gradient(to bottom, #ffd985, #f0b84a);
      border: 0;
      border-radius: 12px;
      cursor: pointer;
      box-shadow: 0 6px 22px rgba(255, 190, 80, 0.3);
      transition: transform 0.15s ease, box-shadow 0.2s ease;
    }
    .open:hover { transform: translateY(-1px); box-shadow: 0 8px 28px rgba(255, 190, 80, 0.45); }
    .open:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .open + .back { margin-top: 10px; }
    .bar { height: 5px; border-radius: 4px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
    .bar i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, #d9a441, #ffd078); }
    .bar.ok i { background: linear-gradient(90deg, #35c98a, #7be8b6); }
    .bar.warn i { background: linear-gradient(90deg, #d98a2b, #ffb547); }
    .cell .bar { margin-top: 10px; }

    /* ---------- clickable locations ---------- */
    .loc {
      padding: 0;
      margin: 0;
      font: inherit;
      color: inherit;
      text-align: left;
      background: none;
      border: 0;
      border-bottom: 1px dotted transparent;
      border-radius: 2px;
      cursor: pointer;
      transition: color 0.15s ease, border-color 0.15s ease;
    }
    .loc:hover { color: #ffd078; border-bottom-color: rgba(255, 208, 120, 0.7); }
    .loc:focus-visible { outline: 2px solid #ffd078; outline-offset: 2px; color: #ffd078; }

    /* ---------- bottom control area ---------- */
    .control {
      position: relative;
      z-index: 3;
      display: grid;
      grid-template-rows: minmax(0, 1.1fr) minmax(0, 1fr);
      min-height: 0;
      background: linear-gradient(to bottom, #0e151f, #0b1119);
      border-top: 1px solid rgba(255, 208, 120, 0.22);
      box-shadow: 0 -6px 30px rgba(0, 0, 0, 0.45);
    }
    .kpis {
      display: grid;
      grid-template-columns: 1fr 1fr 1.05fr 1.15fr 1.1fr 1fr 1.35fr 1.35fr;
      gap: 0;
      padding: 8px 14px 0;
      min-height: 0;
    }

    /* One KPI component for all eight indicators. */
    .kpi {
      all: unset;
      box-sizing: border-box;
      position: relative;
      display: grid;
      grid-template-rows: 14px 32px 14px 14px;
      align-content: center;
      row-gap: 5px;
      min-width: 0;
      padding: 8px 16px;
      color: #fff;
    }
    .kpi + .kpi::before {
      content: '';
      position: absolute;
      left: 0;
      top: 14px;
      bottom: 14px;
      width: 1px;
      background: rgba(255, 255, 255, 0.08);
    }
    .kpi.feature { background: linear-gradient(to bottom, rgba(255, 208, 120, 0.07), rgba(255, 208, 120, 0)); border-radius: 12px; }
    .kpi.feature.bad { background: linear-gradient(to bottom, rgba(255, 107, 120, 0.1), rgba(255, 107, 120, 0)); }
    .kpi.press { cursor: pointer; transition: background 0.2s ease; }
    .kpi.press:hover { background: rgba(255, 255, 255, 0.06); border-radius: 12px; }
    .kpi.press.on { background: rgba(255, 107, 120, 0.16); border-radius: 12px; }
    .kpi.press:focus-visible { outline: 2px solid #ffd078; outline-offset: -2px; border-radius: 12px; }
    .k-l {
      font: 600 9.5px/14px system-ui, sans-serif;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #8ea0c7;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .k-v { display: flex; align-items: baseline; gap: 6px; white-space: nowrap; min-width: 0; }
    .k-v .num { font: 500 28px/32px system-ui, -apple-system, 'Segoe UI', sans-serif; letter-spacing: -0.01em; }
    .kpi.feature .k-v .num { font-size: 31px; }
    .k-v .den { font: 400 14px/32px system-ui, sans-serif; color: #8ea0c7; }
    .k-v .unit { font: 500 12px/32px system-ui, sans-serif; color: #8ea0c7; letter-spacing: 0.04em; }
    .k-viz { display: flex; align-items: center; min-width: 0; }
    .k-viz .bar { flex: 1; }
    .k-s { font: 400 11px/14px system-ui, sans-serif; color: #8ea0c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .kpi.tone-warn .num { color: #ffb547; }
    .kpi.tone-bad .num { color: #ff8a95; }
    .segs { display: flex; gap: 2px; width: 100%; }
    .segs i { flex: 1; height: 6px; border-radius: 2px; background: var(--c); }
    .segs i.off { opacity: 0.28; }
    .dots { display: flex; gap: 6px; }
    .dots i { width: 9px; height: 9px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); }
    .chips { display: flex; gap: 5px; min-width: 0; overflow: hidden; }
    .chips span { padding: 1px 7px; font-size: 10px; line-height: 14px; color: #dbe5fb; background: rgba(255, 255, 255, 0.08); border-radius: 999px; white-space: nowrap; }
    .spark { width: 100%; height: 16px; }
    .spark path { fill: none; stroke: #ffd078; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
    .spark path.area { fill: rgba(255, 208, 120, 0.14); stroke: none; }
    .spark-note { font-size: 10px; color: #6f7f9f; }

    .ops {
      display: grid;
      grid-template-columns: 1.5fr 1.1fr 1fr;
      gap: 12px;
      padding: 6px 18px 12px;
      min-height: 0;
    }
    .card {
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      padding: 9px 14px;
      background: rgba(255, 255, 255, 0.035);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 12px;
    }
    .card h3 {
      margin: 0 0 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font: 600 9.5px/12px system-ui, sans-serif;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #8ea0c7;
    }
    .card h3 em { font-style: normal; font-weight: 500; letter-spacing: 0.08em; color: #6f7f9f; }
    .rows { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    .rows li { display: flex; align-items: baseline; gap: 10px; font-size: 12px; line-height: 16px; color: #d2dcf2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rows .tm { flex: none; width: 38px; color: #8ea0c7; }
    .rows .dt { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--c); align-self: center; box-shadow: 0 0 6px var(--c); }
    .rows .nm { color: #fff; font-weight: 600; }
    .rows .mu { color: #8ea0c7; overflow: hidden; text-overflow: ellipsis; }
    .show { display: flex; flex-direction: column; gap: 2px; }
    .show .when { font: 500 21px/24px system-ui, sans-serif; color: #fff; }
    .show .when small { font-size: 12px; font-weight: 500; color: #ffd078; margin-left: 8px; }
    .show .what { font-size: 12.5px; color: #fff7e8; font-weight: 600; }
    .show .where { font-size: 11px; color: #8ea0c7; }

    @media (max-width: 1280px) {
      .kpis { grid-template-columns: repeat(4, 1fr); overflow: auto; }
      .centre .legend .lg:nth-child(n + 4) { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .panel { animation: none; }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    if (isServer) return;
    this._now = Date.now();
    this._anchor = this._now;
    document.title = i18n.getMessage('Genève Noël 360');
    this._unsub = geneva.subscribe((s) => {
      this._installations = s.installations;
      this._jet = s.jet;
      this._lighting = s.lighting;
    });
    // Physical lighting commands go through the app's own REST API; the secret never reaches the browser.
    geneva.setTransport(lightingTransport);
    geneva.refreshDeviceStatus();
    this._onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (this._sceneOpen) this._sceneOpen = false;
      else if (this._selectedId || this._faultFilter) this._overview();
    };
    window.addEventListener('keydown', this._onKey);
    // Expose the store so workflows (and the console) can drive the scene.
    window.genevaNoel360 = Object.assign(geneva, window.genevaNoel360 || {});
    window.genevaNoel360.locate = (id) => this._locate(id);
    window.genevaNoel360.openScene = () => { this._locate('GN-001'); this._sceneOpen = true; };
    this._last = Date.now();
    this._ticks = 0;
    this._timer = setInterval(() => {
      const now = Date.now();
      geneva.accrue((now - this._last) / 1000, (i) => livePower(i, now));
      this._last = now;
      this._now = now;
      this._ticks += 1;
      if (this._ticks % 5 === 0) {
        // Real samples of the live demand since the page was opened (not simulated history).
        const kw = computeTotals(geneva.installations, now).demandKw;
        this._history = [...this._history, kw].slice(-HISTORY_MAX);
      }
    }, 1000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    this._unsub?.();
    if (!isServer) window.removeEventListener('keydown', this._onKey);
    super.disconnectedCallback();
  }

  /* ---------- shared navigation ---------- */

  /** One entry point for every "go to this installation" action (map pin, dashboard link, console). */
  _locate(id) {
    if (!this._installations.some((i) => i.id === id)) return;
    this._selectedId = id;
  }

  _select(e) {
    this._locate(e.detail.id);
  }

  _overview() {
    this._selectedId = '';
    this._faultFilter = false;
    this._sceneOpen = false;
  }

  _lightingEvent(e) {
    geneva.requestLighting('GN-001', e.detail.patch, {source: 'operator-ui', commit: e.detail.commit});
  }

  _toggleFaults() {
    if (this._faultFilter) {
      this._faultFilter = false;
    } else {
      this._selectedId = '';
      this._faultFilter = true;
    }
  }

  get _faultIds() {
    return this._installations.filter((i) => i.status === 'degraded' || i.status === 'offline').map((i) => i.id);
  }

  /** Same array instance while the content is unchanged, so the map is not re-driven every second. */
  get _highlight() {
    const ids = this._faultFilter ? this._faultIds : [];
    const key = ids.join(',');
    if (key !== this._hlKey) { this._hlKey = key; this._hlIds = ids; }
    return this._hlIds ?? [];
  }

  _loc(id, text, extraLabel = '') {
    const inst = this._installations.find((i) => i.id === id);
    const label = `${i18n.getMessage('Show on map')}: ${inst?.name ?? text}${extraLabel}`;
    return html`<button type="button" class="loc" aria-label=${label} @click=${() => this._locate(id)}>${text}</button>`;
  }

  /* ---------- header ---------- */

  _renderHeader(totals) {
    const ready = this._now > 0;
    const d = new Date(this._now);
    const time = ready ? hhmm(d) : '--:--';
    const sec = ready ? tz({second: '2-digit'}).format(d) : '--';
    const date = ready ? tz({weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}).format(d) : '';
    const zone = ready ? (tz({timeZoneName: 'short'}).formatToParts(d).find((p) => p.type === 'timeZoneName')?.value ?? '') : '';
    const dusk = ready ? nextCivilDusk(d, GENEVA.lat, GENEVA.lng) : null;
    return html`
      <header class="header">
        <div class="brand">
          <svg class="star" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 1.5l1.6 6.2 6.2 1.6-6.2 1.6L12 17.1l-1.6-6.2-6.2-1.6 6.2-1.6z" />
            <path d="M19 15l.8 2.7 2.7.8-2.7.8L19 22l-.8-2.7-2.7-.8 2.7-.8z" opacity="0.7" />
          </svg>
          <div>
            <h1 data-i18n-skip>Genève <b>Noël</b> 360</h1>
            <small>${i18n.getMessage('Festive Lighting Operations Centre')}</small>
          </div>
        </div>
        <div class="centre">
          <ul class="legend" aria-label=${i18n.getMessage('Installation status summary')}>
            ${STATUS_ORDER.map((k) => html`
              <li class="lg" data-style-skip style="--c:${STATUS_META[k].colour}">
                <i></i>${STATUS_LABEL[k]()} <b>${totals.byStatus[k] || 0}</b>
              </li>`)}
          </ul>
          <div class="mode" title=${i18n.getMessage('Civil dusk is calculated for Geneva')}>
            <span class="dot"></span>
            <span class="tag">${i18n.getMessage('AUTO')}</span>
            <span>${i18n.getMessage('Lighting follows civil dusk')}</span>
            ${dusk ? html`<span>· ${i18n.getMessage('next')} <b>${hhmm(dusk)}</b> (${i18n.getMessage('in')} ${duration(dusk - d)})</span>` : nothing}
          </div>
        </div>
        <div class="clock" role="group" aria-label=${i18n.getMessage('Geneva local time')}>
          <div class="t">${time}<span>:${sec}</span></div>
          <div class="d">${date} · ${i18n.getMessage('Geneva')} ${zone}</div>
        </div>
      </header>
    `;
  }

  /* ---------- bottom: KPI components ---------- */

  /**
   * The single KPI component. Every indicator has the same four rows:
   * label / value / visualisation / context line.
   */
  _kpi({label, value, den, unit, viz, sub, tone = '', feature = false, press = null}) {
    const cls = classMap({kpi: true, feature, press: Boolean(press), on: Boolean(press?.on), [`tone-${tone}`]: Boolean(tone), bad: tone === 'bad'});
    const body = html`
      <div class="k-l">${label}</div>
      <div class="k-v"><span class="num">${value}</span>${den ? html`<span class="den">${den}</span>` : nothing}${unit ? html`<span class="unit">${unit}</span>` : nothing}</div>
      <div class="k-viz">${viz}</div>
      <div class="k-s">${sub}</div>
    `;
    return press
      ? html`<button type="button" class=${cls} aria-pressed=${press.on ? 'true' : 'false'} aria-label=${press.label} @click=${press.action}>${body}</button>`
      : html`<div class=${cls}>${body}</div>`;
  }

  _bar(pct, tone = '') {
    return html`<div class=${classMap({bar: true, [tone]: Boolean(tone)})}><i data-style-skip style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
  }

  _sparkline() {
    const h = this._history;
    if (h.length < HISTORY_MIN) return html`<span class="spark-note">${i18n.getMessage('collecting live samples')}</span>`;
    const min = Math.min(...h);
    const max = Math.max(...h);
    const span = Math.max(max - min, 0.5);
    const pts = h.map((v, i) => [(i / (HISTORY_MAX - 1)) * 100, 14 - ((v - min) / span) * 12]);
    const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} 16 L${pts[0][0].toFixed(1)} 16 Z`;
    return html`<svg class="spark" viewBox="0 0 100 16" preserveAspectRatio="none" aria-hidden="true"><path class="area" d=${area} /><path d=${line} /></svg>`;
  }

  _renderIndicators(t) {
    const todayPct = (t.todayKwh / t.targetKwh) * 100;
    const fcPct = (t.forecastKwh / t.targetKwh) * 100;
    const ordered = [...this._installations].sort((a, b) => STATUS_META[a.status].rank - STATUS_META[b.status].rank);
    const degraded = t.byStatus.degraded || 0;
    const offline = t.byStatus.offline || 0;
    const crews = this._installations.filter((i) => i.dispatch);
    return html`
      <section class="kpis" aria-label=${i18n.getMessage('Operational indicators')}>
        ${this._kpi({
          label: i18n.getMessage('IoT devices'), value: fmt(t.devicesOnline), den: `/ ${fmt(t.devicesTotal)}`,
          viz: this._bar((t.devicesOnline / t.devicesTotal) * 100, t.availability < 95 ? 'warn' : 'ok'),
          sub: `${fmt(t.devicesTotal - t.devicesOnline)} ${i18n.getMessage('not connected')}`
        })}
        ${this._kpi({
          label: i18n.getMessage('Infrastructure'), value: fmt(t.availability, 1), unit: '%',
          viz: this._bar(t.availability, t.availability < 95 ? 'warn' : 'ok'),
          sub: i18n.getMessage('availability'), tone: t.availability < 95 ? 'warn' : ''
        })}
        ${this._kpi({
          label: i18n.getMessage('Installations'), value: fmt(t.installationsActive), den: `/ ${fmt(t.installationsTotal)}`,
          viz: html`<div class="segs">${ordered.map((i) => html`<i class=${classMap({off: i.status === 'offline' || i.status === 'standby'})} data-style-skip style="--c:${STATUS_META[i.status].colour}"></i>`)}</div>`,
          sub: i18n.getMessage('lit and active')
        })}
        ${this._kpi({
          label: i18n.getMessage('Active faults'), value: fmt(t.faults),
          viz: html`<div class="dots">${this._installations.filter((i) => i.status === 'degraded' || i.status === 'offline').map((i) => html`<i data-style-skip style="--c:${STATUS_META[i.status].colour}"></i>`)}</div>`,
          sub: `${degraded} ${i18n.getMessage('degraded')} · ${offline} ${i18n.getMessage('offline')}`,
          tone: t.faults ? 'bad' : '', feature: true,
          press: {
            on: this._faultFilter,
            label: this._faultFilter ? i18n.getMessage('Clear the faults filter') : i18n.getMessage('Show installations with faults on the map'),
            action: () => this._toggleFaults()
          }
        })}
        ${this._kpi({
          label: i18n.getMessage('Teams dispatched'), value: fmt(t.teams),
          viz: html`<div class="chips">${crews.map((i) => html`<span>${i.dispatch.team.replace('Facilities ', '')}</span>`)}</div>`,
          sub: crews.length ? crews.map((i) => i.dispatch.eta).join(' · ') : i18n.getMessage('no crew on the road'),
          feature: true
        })}
        ${this._kpi({
          label: i18n.getMessage('Live demand'), value: fmt(t.demandKw, 1), unit: 'kW',
          viz: this._sparkline(), sub: i18n.getMessage('since this page opened')
        })}
        ${this._kpi({
          label: i18n.getMessage('Energy today'), value: fmt(t.todayKwh), den: `/ ${fmt(t.targetKwh)}`, unit: 'kWh',
          viz: this._bar(todayPct, 'ok'), sub: `${fmt(todayPct)}% ${i18n.getMessage('of daily target')}`, feature: true
        })}
        ${this._kpi({
          label: i18n.getMessage('Forecast'), value: fmt(t.forecastKwh), den: `/ ${fmt(t.targetKwh)}`, unit: 'kWh',
          viz: this._bar(fcPct, fcPct > 100 ? 'warn' : 'ok'),
          sub: `${fmt(fcPct)}% ${i18n.getMessage('of daily target')}`, tone: fcPct > 100 ? 'bad' : '', feature: true
        })}
      </section>
    `;
  }

  /* ---------- bottom: live operations ---------- */

  _renderOps() {
    const byId = (id) => this._installations.find((i) => i.id === id);
    const anchor = new Date(this._anchor || this._now || 0);
    const now = new Date(this._now || 0);
    const ready = this._now > 0;

    const events = DEMO_EVENTS.slice(0, 3).map((e) => ({...e, at: new Date(anchor.getTime() - e.minutesAgo * 60000), inst: byId(e.installation)}));

    const alerts = this._installations
      .filter((i) => i.status === 'degraded' || i.status === 'offline')
      .sort((a, b) => STATUS_META[b.status].rank - STATUS_META[a.status].rank);

    const nowMin = ready ? minutesOfDay(now) : 0;
    const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
    const upcoming = DEMO_SHOWS.find((s) => toMin(s.time) > nowMin) || DEMO_SHOWS[0];
    const wait = ready ? ((toMin(upcoming.time) - nowMin + 1440) % 1440) : 0;

    return html`
      <section class="ops" aria-label=${i18n.getMessage('Live operations')}>
        <div class="card">
          <h3>${i18n.getMessage('Latest operational events')}<em>${i18n.getMessage('demonstration data')}</em></h3>
          <ul class="rows">
            ${events.map((e) => html`
              <li><span class="tm">${ready ? hhmm(e.at) : '--:--'}</span>
                <span class="nm">${this._loc(e.installation, e.inst?.name ?? e.installation)}</span><span class="mu">${e.text}</span></li>`)}
          </ul>
        </div>
        <div class="card">
          <h3>${i18n.getMessage('Faults and crews')}<em>${alerts.length}</em></h3>
          <ul class="rows">
            ${alerts.slice(0, 3).map((i) => html`
              <li><span class="dt" data-style-skip style="--c:${STATUS_META[i.status].colour}"></span>
                <span class="nm">${this._loc(i.id, i.name)}</span>
                <span class="mu">${i.dispatch ? `${i.dispatch.team} · ${i.dispatch.eta}` : i18n.getMessage('Awaiting dispatch')}</span></li>`)}
            ${alerts.length ? nothing : html`<li><span class="mu">${i18n.getMessage('No active faults')}</span></li>`}
          </ul>
        </div>
        <div class="card">
          <h3>${i18n.getMessage('Next Christmas show')}<em>${i18n.getMessage('demo schedule')}</em></h3>
          <div class="show">
            <div class="when">${upcoming.time}<small>${ready ? `${i18n.getMessage('in')} ${duration(wait * 60000)}` : ''}</small></div>
            <div class="what">${upcoming.name}</div>
            <div class="where">${upcoming.zones.map((id, k) => html`${k ? ' · ' : ''}${this._loc(id, byId(id)?.name ?? id)}`)}</div>
          </div>
        </div>
      </section>
    `;
  }

  /* ---------- detail panel ---------- */

  _renderPanel() {
    const i = this._installations.find((x) => x.id === this._selectedId);
    if (!i) return nothing;
    const meta = STATUS_META[i.status];
    const power = livePower(i, this._now);
    const target = i.nominalKw * SCHEDULE.fullCycleHours;
    const forecast = i.todayKwh + power * SCHEDULE.remainingHours;
    const todayPct = (i.todayKwh / target) * 100;
    const lvl = Math.round(i.illumination.level * 100);
    return html`
      <aside class="panel glass" aria-label=${i.name}>
        <div class="p-head">
          <div>
            <div class="p-id">${i.id}</div>
            <h2>${i.name}</h2>
            <div class="p-sub">${i.district} · ${i.category}</div>
          </div>
          <button class="x" aria-label=${i18n.getMessage('Close and return to city overview')} @click=${this._overview}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#DBE5FB" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div class="chip" data-style-skip style="--c:${meta.colour}"><i></i>${STATUS_LABEL[i.status]()}</div>
        <p class="desc">${i.description}</p>
        <div class="grid">
          <div class="cell"><div class="l">${i18n.getMessage('Illumination')}</div><div class="v">${lvl}<small>%</small></div></div>
          <div class="cell"><div class="l">${i18n.getMessage('Devices online')}</div><div class="v">${i.devices.online}<small>/ ${i.devices.total}</small></div></div>
          <div class="cell"><div class="l">${i18n.getMessage('Live demand')}</div><div class="v">${fmt(power, 1)}<small>kW</small></div></div>
          <div class="cell"><div class="l">${i18n.getMessage('Forecast today')}</div><div class="v">${fmt(forecast)}<small>kWh</small></div></div>
          <div class="cell wide">
            <div class="l">${i18n.getMessage('Energy today vs target')}</div>
            <div class="v">${fmt(i.todayKwh, 1)}<small data-i18n-skip>/ ${fmt(target)} kWh</small></div>
            ${this._bar(todayPct, 'ok')}
          </div>
        </div>
        <div class="note">
          <b>${i18n.getMessage('Latest')}</b> · ${i.lastEvent}
          ${i.dispatch ? html`<br /><b>${i18n.getMessage('Crew')}</b> · ${i.dispatch.team}, ${i.dispatch.eta}` : nothing}
        </div>
        <div class="grow"></div>
        ${i.scene === 'jet-deau' ? html`
          <button type="button" class="open" @click=${() => { this._sceneOpen = true; }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#1A1206" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M12 3l-4 5M12 3l4 5M6 21h12" /></svg>
            ${i18n.getMessage('Open lighting control')}
          </button>` : nothing}
        <button class="back" @click=${this._overview}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#FFF1D2" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
          ${i18n.getMessage('Back to city overview')}
        </button>
      </aside>
    `;
  }

  render() {
    const totals = computeTotals(this._installations, this._now || 0);
    return html`
      ${this._renderHeader(totals)}
      <main class="stage">
        <geneva-map
          .installations=${this._installations}
          .jet=${this._jet}
          .selectedId=${this._selectedId}
          .highlightIds=${this._highlight}
          .panelOpen=${Boolean(this._selectedId)}
          .paused=${this._sceneOpen}
          @gn-select=${this._select}
          @gn-overview=${this._overview}
        ></geneva-map>
        ${this._faultFilter && !this._selectedId ? html`
          <div class="filter-chip" role="status">
            ${i18n.getMessage('Showing installations with faults')}
            <button type="button" @click=${() => this._toggleFaults()}>${i18n.getMessage('Clear')}</button>
          </div>` : nothing}
        ${this._renderPanel()}
        <geneva-jet-scene
          ?open=${this._sceneOpen}
          .jet=${this._jet}
          .lighting=${this._lighting}
          .installation=${this._installations.find((i) => i.id === 'GN-001')}
          .powerKw=${livePower(this._installations.find((i) => i.id === 'GN-001') ?? {id: 'GN-001', powerKw: 0}, this._now)}
          .now=${this._now}
          @gn-lighting=${this._lightingEvent}
          @gn-scene-close=${() => { this._sceneOpen = false; }}
        ></geneva-jet-scene>
      </main>
      <footer class="control">
        ${this._renderIndicators(totals)}
        ${this._renderOps()}
      </footer>
    `;
  }
}
