import {html, css, nothing, isServer} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {STATUS_META, SCHEDULE} from '../../constants/geneva-config.js';
import {geneva, computeTotals, livePower} from '../../state/geneva-store.js';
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

const clockFmt = (opts) => new Intl.DateTimeFormat('en-GB', {timeZone: SCHEDULE.timeZone, ...opts});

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
      z-index: 9000;
      display: block;
      overflow: hidden;
      background: #0b1119;
      color: #e8eefc;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      font-variant-numeric: tabular-nums;
    }
    geneva-map { position: absolute; inset: 0; }

    .glass {
      background: rgba(16, 25, 37, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.1);
      backdrop-filter: blur(16px) saturate(1.2);
      -webkit-backdrop-filter: blur(16px) saturate(1.2);
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.35);
    }

    /* ---- top bar ---- */
    .top {
      position: absolute;
      left: 24px;
      right: 24px;
      top: 18px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: start;
      gap: 16px;
      pointer-events: none;
      z-index: 6;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .star { width: 28px; height: 28px; color: #ffd58a; filter: drop-shadow(0 0 8px rgba(255, 196, 110, 0.6)); }
    .brand h1 {
      margin: 0;
      font: 400 26px/1 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
      letter-spacing: 0.01em;
      color: #fff7e8;
      text-shadow: 0 2px 18px rgba(0, 0, 0, 0.6);
    }
    .brand h1 b { font-weight: 600; color: #ffd58a; }
    .brand small {
      display: block;
      margin-top: 5px;
      font: 500 10.5px/1 system-ui, sans-serif;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: rgba(220, 232, 255, 0.7);
    }
    .legend {
      margin: 0;
      list-style: none;
      display: flex;
      gap: 4px;
      padding: 5px;
      border-radius: 999px;
      pointer-events: auto;
    }
    .lg {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px 6px 10px;
      border-radius: 999px;
      font-size: 12px;
      color: #c9d6f2;
      white-space: nowrap;
    }
    .lg i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); }
    .lg b { color: #fff; font-weight: 600; }
    .clock { justify-self: end; text-align: right; text-shadow: 0 2px 16px rgba(0, 0, 0, 0.7); }
    .clock .t { font: 300 30px/1 system-ui, sans-serif; letter-spacing: 0.02em; color: #fff; }
    .clock .t span { font-size: 15px; color: rgba(255, 255, 255, 0.6); margin-left: 2px; }
    .clock .d {
      margin-top: 6px;
      font-size: 10.5px;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: rgba(220, 232, 255, 0.7);
    }

    /* ---- bottom indicator bar ---- */
    .bar {
      position: absolute;
      left: 24px;
      right: 24px;
      bottom: 22px;
      display: grid;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      border-radius: 16px;
      z-index: 6;
      transition: right 0.5s ease;
    }
    .bar.shift { right: 24px; }
    .ind { padding: 13px 16px 12px; min-width: 0; position: relative; display: flex; flex-direction: column; gap: 0; }
    .ind + .ind::before {
      content: '';
      position: absolute;
      left: 0;
      top: 14px;
      bottom: 14px;
      width: 1px;
      background: rgba(255, 255, 255, 0.08);
    }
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
      height: 26px;
      font: 500 23px/26px system-ui, -apple-system, 'Segoe UI', sans-serif;
      letter-spacing: -0.01em;
      color: #fff;
      white-space: nowrap;
    }
    .ind .v small { font-size: 12px; font-weight: 500; letter-spacing: 0; color: #8ea0c7; }
    .ind .meter { margin-top: 7px; height: 3px; border-radius: 3px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
    .ind .meter.off { background: transparent; }
    .ind .meter i { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #d9a441, #ffd078); }
    .ind .meter.ok i { background: linear-gradient(90deg, #35c98a, #7be8b6); }
    .ind .s { margin-top: 6px; height: 14px; font-size: 11px; line-height: 14px; color: #8ea0c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ind.warn .v { color: #ffb547; }
    .ind.bad .v { color: #ff8a95; }

    /* ---- detail panel ---- */
    .panel {
      position: absolute;
      top: 92px;
      right: 24px;
      bottom: 112px;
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
      color: #dbe5fb;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 10px;
      cursor: pointer;
    }
    .x:hover { background: rgba(255, 255, 255, 0.12); }
    .x:focus-visible, .back:focus-visible { outline: 2px solid #ffd58a; outline-offset: 2px; }
    .x svg { width: 15px; height: 15px; fill: none; }
    .x svg path { stroke: #dbe5fb; stroke-width: 1.8; stroke-linecap: round; fill: none; }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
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
    .cell { padding: 12px 14px; background: rgba(16, 25, 37, 0.9); }
    .cell.wide { grid-column: span 2; }
    .cell .l { font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; color: #8ea0c7; }
    .cell .v { margin-top: 6px; font: 500 20px/1 system-ui, sans-serif; color: #fff; }
    .cell .v small { font-size: 12px; color: #8ea0c7; font-weight: 400; margin-left: 4px; }
    .cell .s { margin-top: 6px; font-size: 11.5px; color: #8ea0c7; }
    .note {
      margin-top: 14px;
      padding: 11px 13px;
      font-size: 12.5px;
      line-height: 1.45;
      color: #d7e0f5;
      border-left: 2px solid #ffd58a;
      background: rgba(255, 213, 138, 0.07);
      border-radius: 0 10px 10px 0;
    }
    .note b { color: #ffd58a; font-weight: 600; }
    .grow { flex: 1; min-height: 14px; }
    .back {
      margin-top: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 14px;
      font: 600 13px/1 system-ui, sans-serif;
      color: #fff7e8;
      background: rgba(255, 213, 138, 0.12);
      border: 1px solid rgba(255, 213, 138, 0.4);
      border-radius: 12px;
      cursor: pointer;
      transition: background 0.2s ease;
    }
    .back:hover { background: rgba(255, 213, 138, 0.22); }
    .back svg { width: 15px; height: 15px; fill: none; }
    .back svg path { stroke: #fff1d2; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; fill: none; }

    @media (max-width: 1280px) {
      .bar { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .legend .lg:nth-child(n + 4) { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .panel { animation: none; }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    if (isServer) return;
    this._now = Date.now();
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

  /* ---------- pieces ---------- */

  _renderTop(totals) {
    const ready = this._now > 0;
    const d = new Date(this._now);
    const time = ready ? clockFmt({hour: '2-digit', minute: '2-digit', hour12: false}).format(d) : '--:--';
    const sec = ready ? clockFmt({second: '2-digit'}).format(d) : '--';
    const date = ready ? clockFmt({weekday: 'long', day: 'numeric', month: 'long'}).format(d) : '';
    return html`
      <div class="top">
        <div class="brand">
          <svg class="star" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 1.5l1.6 6.2 6.2 1.6-6.2 1.6L12 17.1l-1.6-6.2-6.2-1.6 6.2-1.6z" />
            <path d="M19 15l.8 2.7 2.7.8-2.7.8L19 22l-.8-2.7-2.7-.8 2.7-.8z" opacity="0.7" />
          </svg>
          <div>
            <h1 data-i18n-skip>Genève <b>Noël</b> 360</h1>
            <small>${i18n.getMessage('Festive lighting operations')}</small>
          </div>
        </div>
        <ul class="legend glass" aria-label=${i18n.getMessage('Installation status summary')}>
          ${STATUS_ORDER.map(
            (k) => html`
              <li class="lg" data-style-skip style="--c:${STATUS_META[k].colour}">
                <i></i>${STATUS_LABEL[k]()} <b>${totals.byStatus[k] || 0}</b>
              </li>
            `
          )}
        </ul>
        <div class="clock" role="group" aria-label=${i18n.getMessage('Geneva local time')}>
          <div class="t">${time}<span>:${sec}</span></div>
          <div class="d">${date} · ${i18n.getMessage('Geneva')}</div>
        </div>
      </div>
    `;
  }

  _ind(label, value, unit, sub, cls = nothing, meter = null) {
    return html`
      <div class="ind ${cls}">
        <div class="l">${label}</div>
        <div class="v">${value}${unit ? html`<small>${unit}</small>` : nothing}</div>
        ${meter !== null
          ? html`<div class="meter ${meter.ok ? 'ok' : nothing}"><i data-style-skip style="width:${Math.min(100, meter.pct)}%"></i></div>`
          : html`<div class="meter off"></div>`}
        ${sub ? html`<div class="s">${sub}</div>` : nothing}
      </div>
    `;
  }

  _renderBar(t) {
    const todayPct = (t.todayKwh / t.targetKwh) * 100;
    const fcPct = (t.forecastKwh / t.targetKwh) * 100;
    return html`
      <div class="bar glass ${this._selectedId ? 'shift' : ''}">
        ${this._ind(
          i18n.getMessage('IoT devices'),
          fmt(t.devicesOnline),
          `/ ${fmt(t.devicesTotal)}`,
          i18n.getMessage('connected')
        )}
        ${this._ind(
          i18n.getMessage('Infrastructure'),
          fmt(t.availability, 1),
          '%',
          i18n.getMessage('availability'),
          t.availability < 95 ? 'warn' : nothing
        )}
        ${this._ind(
          i18n.getMessage('Installations'),
          fmt(t.installationsActive),
          `/ ${fmt(t.installationsTotal)}`,
          i18n.getMessage('lit and active')
        )}
        ${this._ind(
          i18n.getMessage('Active faults'),
          fmt(t.faults),
          '',
          i18n.getMessage('degraded or offline'),
          t.faults ? 'bad' : nothing
        )}
        ${this._ind(
          i18n.getMessage('Teams dispatched'),
          fmt(t.teams),
          '',
          i18n.getMessage('facilities crews')
        )}
        ${this._ind(
          i18n.getMessage('Live demand'),
          fmt(t.demandKw, 1),
          'kW',
          i18n.getMessage('right now')
        )}
        ${this._ind(
          i18n.getMessage('Energy today'),
          fmt(t.todayKwh),
          'kWh',
          `${fmt(todayPct)}% ${i18n.getMessage('of')} ${fmt(t.targetKwh)} ${i18n.getMessage('kWh target')}`,
          '',
          {pct: todayPct, ok: true}
        )}
        ${this._ind(
          i18n.getMessage('Forecast'),
          fmt(t.forecastKwh),
          'kWh',
          `${fmt(fcPct)}% ${i18n.getMessage('of daily target')}`,
          fcPct > 100 ? 'bad' : nothing,
          {pct: fcPct, ok: fcPct <= 100}
        )}
      </div>
    `;
  }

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
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div class="chip" data-style-skip style="--c:${meta.colour}"><i></i>${STATUS_LABEL[i.status]()}</div>
        <p class="desc">${i.description}</p>
        <div class="grid">
          <div class="cell">
            <div class="l">${i18n.getMessage('Illumination')}</div>
            <div class="v">${lvl}<small>%</small></div>
          </div>
          <div class="cell">
            <div class="l">${i18n.getMessage('Devices online')}</div>
            <div class="v">${i.devices.online}<small>/ ${i.devices.total}</small></div>
          </div>
          <div class="cell">
            <div class="l">${i18n.getMessage('Live demand')}</div>
            <div class="v">${fmt(power, 1)}<small>kW</small></div>
          </div>
          <div class="cell">
            <div class="l">${i18n.getMessage('Forecast today')}</div>
            <div class="v">${fmt(forecast)}<small data-i18n-skip>kWh</small></div>
          </div>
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
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
          ${i18n.getMessage('Back to city overview')}
        </button>
      </aside>
    `;
  }

  render() {
    const totals = computeTotals(this._installations, this._now || 0);
    return html`
      <geneva-map
        .installations=${this._installations}
        .jet=${this._jet}
        .selectedId=${this._selectedId}
        .panelOpen=${Boolean(this._selectedId)}
        @gn-select=${this._select}
        @gn-overview=${this._overview}
      ></geneva-map>
      ${this._renderTop(totals)} ${this._renderPanel()} ${this._renderBar(totals)}
    `;
  }
}
