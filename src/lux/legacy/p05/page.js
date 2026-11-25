import {html, css, nothing, isServer} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {STATUS_META, SCHEDULE, GENEVA, DEMO_SHOWS, DEMO_EVENTS} from '../../constants/geneva-config.js';
import {geneva, computeTotals, livePower} from '../../state/geneva-store.js';
import {nextCivilDusk} from '../../map/geneva-sun.js';
import './components/geneva-map.js';

const STATUS_LABEL = {
  operational: () => i18n.getMessage('Operational'),
  'show-active': () => i18n.getMessage('Show active'),
  degraded: () => i18n.getMessage('Degraded'),
  offline: () => i18n.getMessage('Offline'),
  standby: () => i18n.getMessage('Standby')
};
const STATUS_ORDER = ['operational', 'show-active', 'degraded', 'offline', 'standby'];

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
  @state() _selectedId = '';
  @state() _now = 0;

  static styles = css`
    :host {
      position: fixed;
      inset: 0;
      z-index: 2147483000;
      display: grid;
      grid-template-rows: minmax(76px, 9vh) minmax(0, 1fr) minmax(176px, 19vh);
      overflow: hidden;
      background: #0b1119;
      color: #e8eefc;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      font-variant-numeric: tabular-nums;
    }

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

    .meter { height: 3px; border-radius: 3px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
    .meter i { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #d9a441, #ffd078); }
    .meter.ok i { background: linear-gradient(90deg, #35c98a, #7be8b6); }
    .meter.off { background: transparent; }
    .cell .meter { margin-top: 10px; }

    /* ---------- bottom control area ---------- */
    .control {
      position: relative;
      z-index: 3;
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      min-height: 0;
      background: linear-gradient(to bottom, #0e151f, #0b1119);
      border-top: 1px solid rgba(255, 208, 120, 0.22);
      box-shadow: 0 -6px 30px rgba(0, 0, 0, 0.45);
    }
    .indicators {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr 1.2fr 1.15fr 1fr 1.5fr 1.5fr;
      padding: 4px 12px 0;
    }
    .ind { position: relative; min-width: 0; padding: 12px 16px 8px; display: flex; flex-direction: column; }
    .ind + .ind::before {
      content: '';
      position: absolute;
      left: 0;
      top: 16px;
      bottom: 10px;
      width: 1px;
      background: rgba(255, 255, 255, 0.08);
    }
    .ind.key::after {
      content: '';
      position: absolute;
      left: 16px;
      right: 16px;
      top: 4px;
      height: 2px;
      border-radius: 2px;
      background: linear-gradient(90deg, #ffd078, rgba(255, 208, 120, 0));
    }
    .ind.key.bad::after { background: linear-gradient(90deg, #ff6b78, rgba(255, 107, 120, 0)); }
    .ind .l {
      font-size: 9.5px;
      line-height: 12px;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #8ea0c7;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ind .v {
      display: flex;
      align-items: baseline;
      gap: 5px;
      margin-top: 6px;
      height: 30px;
      font: 500 26px/30px system-ui, -apple-system, 'Segoe UI', sans-serif;
      letter-spacing: -0.01em;
      color: #fff;
      white-space: nowrap;
    }
    .ind.key .v { font-size: 30px; }
    .ind .v small { font-size: 12px; font-weight: 500; letter-spacing: 0; color: #8ea0c7; }
    .ind .meter { margin-top: 6px; }
    .ind .s { margin-top: 6px; height: 14px; font-size: 11px; line-height: 14px; color: #8ea0c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ind.warn .v { color: #ffb547; }
    .ind.bad .v { color: #ff8a95; }

    .ops {
      display: grid;
      grid-template-columns: 1.5fr 1.1fr 1fr;
      gap: 12px;
      padding: 8px 20px 14px;
      min-height: 0;
    }
    .card {
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      padding: 10px 14px;
      background: rgba(255, 255, 255, 0.035);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 12px;
    }
    .card h3 {
      margin: 0 0 7px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font: 600 9.5px/12px system-ui, sans-serif;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #8ea0c7;
    }
    .card h3 em { font-style: normal; font-weight: 500; letter-spacing: 0.08em; color: #6f7f9f; }
    .rows { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; }
    .rows li { display: flex; align-items: baseline; gap: 10px; font-size: 12px; line-height: 16px; color: #d2dcf2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rows .tm { flex: none; width: 38px; color: #8ea0c7; }
    .rows .dt { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--c); align-self: center; box-shadow: 0 0 6px var(--c); }
    .rows .nm { color: #fff; font-weight: 600; }
    .rows .mu { color: #8ea0c7; }
    .show { display: flex; flex-direction: column; gap: 3px; }
    .show .when { font: 500 22px/26px system-ui, sans-serif; color: #fff; }
    .show .when small { font-size: 12px; font-weight: 500; color: #ffd078; margin-left: 8px; }
    .show .what { font-size: 12.5px; color: #fff7e8; font-weight: 600; }
    .show .where { font-size: 11px; color: #8ea0c7; }

    @media (max-width: 1280px) {
      .indicators { grid-template-columns: repeat(4, 1fr); }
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
    });
    this._onKey = (e) => {
      if (e.key === 'Escape' && this._selectedId) this._selectedId = '';
    };
    window.addEventListener('keydown', this._onKey);
    // Expose the store so workflows (and the console) can drive the scene.
    window.genevaNoel360 = geneva;
    this._last = Date.now();
    this._timer = setInterval(() => {
      const now = Date.now();
      geneva.accrue((now - this._last) / 1000, (i) => livePower(i, now));
      this._last = now;
      this._now = now;
    }, 1000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    this._unsub?.();
    if (!isServer) window.removeEventListener('keydown', this._onKey);
    super.disconnectedCallback();
  }

  _select(e) {
    this._selectedId = e.detail.id;
  }

  _overview() {
    this._selectedId = '';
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

  /* ---------- bottom: indicators ---------- */

  _ind(label, value, unit, sub, {cls = '', meter = null, key = false} = {}) {
    return html`
      <div class="ind ${key ? 'key' : nothing} ${cls}">
        <div class="l">${label}</div>
        <div class="v">${value}${unit ? html`<small>${unit}</small>` : nothing}</div>
        ${meter !== null
          ? html`<div class="meter ${meter.ok ? 'ok' : nothing}"><i data-style-skip style="width:${Math.min(100, meter.pct)}%"></i></div>`
          : html`<div class="meter off"></div>`}
        <div class="s">${sub}</div>
      </div>
    `;
  }

  _renderIndicators(t) {
    const todayPct = (t.todayKwh / t.targetKwh) * 100;
    const fcPct = (t.forecastKwh / t.targetKwh) * 100;
    return html`
      <section class="indicators" aria-label=${i18n.getMessage('Operational indicators')}>
        ${this._ind(i18n.getMessage('IoT devices'), fmt(t.devicesOnline), `/ ${fmt(t.devicesTotal)}`, i18n.getMessage('connected'))}
        ${this._ind(i18n.getMessage('Infrastructure'), fmt(t.availability, 1), '%', i18n.getMessage('availability'), {cls: t.availability < 95 ? 'warn' : ''})}
        ${this._ind(i18n.getMessage('Installations'), fmt(t.installationsActive), `/ ${fmt(t.installationsTotal)}`, i18n.getMessage('lit and active'))}
        ${this._ind(i18n.getMessage('Active faults'), fmt(t.faults), '', i18n.getMessage('degraded or offline'), {cls: t.faults ? 'bad' : '', key: true})}
        ${this._ind(i18n.getMessage('Teams dispatched'), fmt(t.teams), '', i18n.getMessage('facilities crews'), {key: true})}
        ${this._ind(i18n.getMessage('Live demand'), fmt(t.demandKw, 1), 'kW', i18n.getMessage('right now'))}
        ${this._ind(i18n.getMessage('Energy today'), fmt(t.todayKwh), 'kWh',
          `${fmt(todayPct)}% ${i18n.getMessage('of')} ${fmt(t.targetKwh)} ${i18n.getMessage('kWh daily target')}`,
          {key: true, meter: {pct: todayPct, ok: true}})}
        ${this._ind(i18n.getMessage('Forecast'), fmt(t.forecastKwh), 'kWh',
          `${fmt(fcPct)}% ${i18n.getMessage('of daily target')}`,
          {cls: fcPct > 100 ? 'bad' : '', key: true, meter: {pct: fcPct, ok: fcPct <= 100}})}
      </section>
    `;
  }

  /* ---------- bottom: live operations ---------- */

  _renderOps() {
    const byId = (id) => this._installations.find((i) => i.id === id);
    const anchor = new Date(this._anchor || this._now || 0);
    const now = new Date(this._now || 0);
    const ready = this._now > 0;

    const events = DEMO_EVENTS.map((e) => ({...e, at: new Date(anchor.getTime() - e.minutesAgo * 60000), inst: byId(e.installation)}));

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
                <span class="nm">${e.inst?.name ?? e.installation}</span><span class="mu">${e.text}</span></li>`)}
          </ul>
        </div>
        <div class="card">
          <h3>${i18n.getMessage('Faults and crews')}<em>${alerts.length}</em></h3>
          <ul class="rows">
            ${alerts.slice(0, 3).map((i) => html`
              <li><span class="dt" data-style-skip style="--c:${STATUS_META[i.status].colour}"></span>
                <span class="nm">${i.name}</span>
                <span class="mu">${i.dispatch ? `${i.dispatch.team} · ${i.dispatch.eta}` : i18n.getMessage('Awaiting dispatch')}</span></li>`)}
            ${alerts.length ? nothing : html`<li><span class="mu">${i18n.getMessage('No active faults')}</span></li>`}
          </ul>
        </div>
        <div class="card">
          <h3>${i18n.getMessage('Next Christmas show')}<em>${i18n.getMessage('demo schedule')}</em></h3>
          <div class="show">
            <div class="when">${upcoming.time}<small>${ready ? `${i18n.getMessage('in')} ${duration(wait * 60000)}` : ''}</small></div>
            <div class="what">${upcoming.name}</div>
            <div class="where">${upcoming.zones}</div>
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
            <div class="meter ok"><i data-style-skip style="width:${Math.min(100, todayPct)}%"></i></div>
          </div>
        </div>
        <div class="note">
          <b>${i18n.getMessage('Latest')}</b> · ${i.lastEvent}
          ${i.dispatch ? html`<br /><b>${i18n.getMessage('Crew')}</b> · ${i.dispatch.team}, ${i.dispatch.eta}` : nothing}
        </div>
        <div class="grow"></div>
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
          .panelOpen=${Boolean(this._selectedId)}
          @gn-select=${this._select}
          @gn-overview=${this._overview}
        ></geneva-map>
        ${this._renderPanel()}
      </main>
      <footer class="control">
        ${this._renderIndicators(totals)}
        ${this._renderOps()}
      </footer>
    `;
  }
}
