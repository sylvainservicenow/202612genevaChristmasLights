import {html, css, nothing, isServer, unsafeCSS} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import {AIUXElement} from '@servicenow/aiux/aiux-components-core';
import {i18n} from '@servicenow/aiux/aiux-services';
import {MAP, CAMERA_PRESET} from '../../../constants/geneva-config.js';
import {MAP_CSS} from '../../../map/generated/maplibre-css.js';
import {buildStyle, festivePaint, TWINKLE_KEYS} from '../../../map/geneva-style.js';
import {JetLayer} from '../../../map/geneva-jet.js';
import {registerPinImages} from '../../../map/geneva-pins.js';
import {
  installationsGeoJSON, selectionGeoJSON, jetGeoJSON, festiveObjectsGeoJSON
} from '../../../map/geneva-geo.js';

const STATUS_LABEL = {
  operational: () => i18n.getMessage('Operational'),
  'show-active': () => i18n.getMessage('Show active'),
  degraded: () => i18n.getMessage('Degraded'),
  offline: () => i18n.getMessage('Offline'),
  standby: () => i18n.getMessage('Standby')
};

const PIN_LAYERS = ['pins', 'pins-alert', 'pins-sel', 'lbl-other', 'lbl-landmark', 'lbl-alert', 'lbl-sel'];
const DIAG_MAX = 60;

/**
 * Geographical city view (MapLibre GL JS + OpenFreeMap + OpenStreetMap data).
 *
 * Pins and labels are native symbol layers fed by the `inst` GeoJSON source,
 * so MapLibre handles anchoring, constant screen size and label collision.
 * The page owns state; this component renders it and emits
 * `gn-select` / `gn-overview` events.
 */
@customElement('geneva-map')
export default class GenevaMap extends AIUXElement {
  @property({type: Array}) installations = [];
  @property({attribute: false}) jet = null;
  @property({type: String}) selectedId = '';
  @property({type: Boolean}) panelOpen = false;

  @state() _status = 'loading'; // loading | ready | error
  @state() _tilt = false;

  static styles = [unsafeCSS(MAP_CSS), css`
    :host {
      position: absolute;
      inset: 0;
      display: block;
      overflow: hidden;
      background: #0b1119;
    }
    .map { position: absolute; inset: 0; }
    .map .maplibregl-canvas { outline: none; }
    .veil {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(ellipse 130% 105% at 50% 48%, transparent 60%, rgba(5, 8, 14, 0.55) 100%),
        linear-gradient(to bottom, rgba(5, 8, 14, 0.6) 0, transparent 13%),
        linear-gradient(to top, rgba(5, 8, 14, 0.7) 0, transparent 18%);
    }
    .boot {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      color: #8ea0c7;
      font: 500 12px/1 system-ui, sans-serif;
      letter-spacing: 0.24em;
      text-transform: uppercase;
      pointer-events: none;
      transition: opacity 1.2s ease;
    }
    .boot.done { opacity: 0; }
    .boot.err { opacity: 1; color: #ffb547; letter-spacing: 0.06em; text-transform: none; text-align: center; padding: 0 24px; }

    /* Keyboard / screen-reader access to the installations. */
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
      list-style: none;
    }
    .sr button:focus-visible { position: fixed; left: 96px; bottom: 120px; width: auto; height: auto; clip: auto; padding: 8px 12px; z-index: 10; }

    /* ---- left vertical navigation ---- */
    .nav {
      position: absolute;
      left: 24px;
      top: 50%;
      transform: translateY(-50%);
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px;
      border-radius: 16px;
      background: rgba(16, 25, 37, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.1);
      backdrop-filter: blur(16px) saturate(1.2);
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.35);
      z-index: 5;
    }
    .nav hr { width: 22px; margin: 4px auto; border: 0; border-top: 1px solid rgba(255, 255, 255, 0.14); }
    .nb {
      position: relative;
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      padding: 0;
      color: #dbe5fb;
      background: none;
      border: 0;
      border-radius: 11px;
      cursor: pointer;
      transition: background 0.2s ease;
    }
    .nb:hover { background: rgba(255, 255, 255, 0.1); }
    .nb.on { background: rgba(255, 208, 120, 0.16); }
    .nb:focus-visible { outline: 2px solid #ffd078; outline-offset: 1px; }
    /* The stroke colour is set as an SVG attribute on each icon (immune to CSS inheritance). */
    .nb svg { display: block; }
    .nb:hover svg { stroke: #ffffff; }
    .nb.on svg { stroke: #ffd078; }
    .nb::after {
      content: attr(data-label);
      position: absolute;
      left: 100%;
      top: 50%;
      margin-left: 12px;
      transform: translateY(-50%);
      padding: 5px 9px;
      font: 500 11.5px/1 system-ui, sans-serif;
      white-space: nowrap;
      color: #eef3ff;
      background: rgba(16, 25, 37, 0.95);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 7px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.15s ease;
    }
    .nb:hover::after, .nb:focus-visible::after { opacity: 1; }

    /* ---- MapLibre attribution, lifted clear of the indicator bar ---- */
    .maplibregl-ctrl-bottom-right { bottom: 96px; right: 14px; }
    .maplibregl-ctrl-attrib {
      font: 400 10px/1.3 system-ui, sans-serif;
      color: rgba(200, 214, 245, 0.75);
      background: rgba(11, 17, 25, 0.6);
      border-radius: 6px;
      padding: 2px 6px;
    }
    .maplibregl-ctrl-attrib a { color: rgba(220, 232, 255, 0.9); }
  `];

  firstUpdated() {
    if (!isServer) this._init();
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    clearInterval(this._repaint);
    this._map?.remove();
    if (this._workerUrl) URL.revokeObjectURL(this._workerUrl);
    super.disconnectedCallback();
  }

  async _init() {
    try {
      const [mod, worker] = await Promise.all([
        import('maplibre-gl'),
        import('../../../map/generated/maplibre-worker-source.js')
      ]);
      const ml = mod.default ?? mod;
      // The worker ships inside the app bundle (only images are public assets).
      this._workerUrl = URL.createObjectURL(new Blob([worker.WORKER_SOURCE], {type: 'text/javascript'}));
      ml.setWorkerUrl(this._workerUrl);
      const map = new ml.Map({
        container: this.renderRoot.querySelector('.map'),
        style: buildStyle(this.installations),
        center: CAMERA_PRESET.center,
        zoom: CAMERA_PRESET.zoom,
        pitch: CAMERA_PRESET.pitch,
        bearing: CAMERA_PRESET.bearing,
        padding: CAMERA_PRESET.padding,
        maxPitch: 78,
        minZoom: MAP.minZoom,
        maxZoom: MAP.maxZoom,
        maxBounds: MAP.maxBounds,
        attributionControl: false,
        canvasContextAttributes: {antialias: true}
      });
      this._map = map;
      map.addControl(new ml.AttributionControl({compact: false}), 'bottom-right');
      this._wireDiagnostics(map);
      map.on('load', () => {
        registerPinImages(map);
        this._addJet(ml, map);
        this._status = 'ready';
        this._syncAll();
        this._wireInteraction();
        this._startTicker();
      });
    } catch (err) {
      this._status = 'error';
      this._err = err;
    }
  }

  /**
   * Lightweight diagnostics. Errors are kept (last 60) and the first few are
   * logged, so a browser console report shows what failed. In the console:
   *   genevaNoel360.diagnostics()
   */
  _wireDiagnostics(map) {
    const diag = {startedAt: new Date().toISOString(), errors: [], counts: {}, contextLost: 0, contextRestored: 0};
    this._diag = diag;
    const note = (kind, detail) => {
      diag.counts[kind] = (diag.counts[kind] || 0) + 1;
      if (diag.errors.length < DIAG_MAX) diag.errors.push({t: Math.round(performance.now()), kind, ...detail});
      if (diag.counts[kind] <= 5) console.warn(`[GenevaNoel360] ${kind}`, detail);
    };
    map.on('error', (e) => note('map-error', {
      source: e?.sourceId || null,
      tile: e?.tile?.tileID?.canonical ? `${e.tile.tileID.canonical.z}/${e.tile.tileID.canonical.x}/${e.tile.tileID.canonical.y}` : null,
      status: e?.error?.status ?? null,
      message: String(e?.error?.message || e?.message || '').slice(0, 160)
    }));
    map.on('sourcedataabort', (e) => note('source-abort', {source: e?.sourceId || null}));
    const canvas = map.getCanvas();
    canvas.addEventListener('webglcontextlost', (e) => { diag.contextLost += 1; note('webgl-context-lost', {}); e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', () => { diag.contextRestored += 1; note('webgl-context-restored', {}); map.triggerRepaint(); });
    if (window.genevaNoel360) window.genevaNoel360.diagnostics = () => ({...diag, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), center: map.getCenter().toArray()});
  }

  /** The water is a custom WebGL layer; if it cannot start, fall back to a simple plume. */
  _addJet(ml, map) {
    const inst = this._inst('GN-001');
    if (!inst) return;
    try {
      this._jetLayer = new JetLayer(ml, {lng: inst.lng, lat: inst.lat, heightM: this.jet?.heightM || 150});
      map.addLayer(this._jetLayer, 'lbl-other');
    } catch (err) {
      this._jetLayer = null;
      this._diag?.errors.push({kind: 'jet-layer-failed', message: String(err?.message || err)});
      console.warn('[GenevaNoel360] jet-layer-failed, using fallback plume', err);
      map.setLayoutProperty('jet-plume', 'visibility', 'visible');
    }
  }

  /* ---------- state -> map ---------- */

  _inst(id) {
    return this.installations.find((i) => i.id === id);
  }

  _labelOf(status) {
    return STATUS_LABEL[status]?.() ?? status;
  }

  /** Selection-dependent data (cheap). */
  _syncSelection() {
    const map = this._map;
    map.getSource('inst')?.setData(installationsGeoJSON(this.installations, this.selectedId, (s) => this._labelOf(s)));
    map.getSource('sel')?.setData(selectionGeoJSON(this._inst(this.selectedId)));
  }

  /** Everything that depends on installation state. */
  _syncAll() {
    const map = this._map;
    if (!map || this._status !== 'ready') return;
    this._syncSelection();
    map.getSource('jet')?.setData(jetGeoJSON(this._inst('GN-001'), this.jet));
    map.getSource('xmas')?.setData(festiveObjectsGeoJSON(this.installations));
    const paint = festivePaint(this.installations);
    Object.entries(paint).forEach(([layer, props]) => {
      Object.entries(props).forEach(([k, v]) => map.setPaintProperty(layer, k, v));
    });
    // Lighting only: the water keeps running whatever the light does.
    const j = this.jet;
    if (j) this._jetLayer?.setLight(j.colour, j.on === false ? 0 : j.brightness);
  }

  _wireInteraction() {
    const map = this._map;
    map.on('click', PIN_LAYERS, (e) => {
      const id = e.features?.[0]?.properties?.id;
      if (id) this.dispatchEvent(new CustomEvent('gn-select', {detail: {id}, bubbles: true, composed: true}));
    });
    PIN_LAYERS.forEach((layer) => {
      map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
    });
  }

  /**
   * Gentle life. One timer: twinkle values go into MapLibre global state
   * (a few numbers, not per-light work); a second cadence keeps the fountain
   * and ground effects repainting. Groups use different phases so the lights
   * never flash in unison, and zero-level installations stay dark because
   * their layers multiply every twinkle by their own level.
   */
  _startTicker() {
    clearInterval(this._tick);
    clearInterval(this._repaint);
    const phase = (key) => [...key].reduce((a, c) => a + c.charCodeAt(0) * 7.3, 0);
    const keys = TWINKLE_KEYS.map((k) => ({k, ph: phase(k)}));
    const start = performance.now();
    const value = (k, ph, t) => {
      if (k.endsWith('_a')) return 0.6 + 0.4 * Math.sin(t * 2.3 + ph);
      if (k.endsWith('_b')) return 0.55 + 0.45 * Math.sin(t * 1.9 + ph + 2.1);
      if (k.endsWith('_acc')) return 0.5 + 0.5 * Math.max(0.3, Math.sin(t * 2.7 + ph + 4));
      if (k.endsWith('_spark')) return Math.pow(Math.max(0, Math.sin(t * 1.15 + ph)), 9);
      if (k.startsWith('tree_')) return 0.62 + 0.38 * Math.sin(t * 1.7 + ph);
      if (k === 'breathe') return 0.84 + 0.16 * Math.sin(t * 0.9);
      if (k === 'water_a') return 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(t * 1.3 + ph)), 3);
      return 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(t * 1.0 + ph)), 3);
    };
    this._tick = setInterval(() => {
      const map = this._map;
      if (document.hidden || !map) return;
      const t = (performance.now() - start) / 1000;
      keys.forEach(({k, ph}) => map.setGlobalStateProperty(k, value(k, ph, t)));
      const k = 0.5 + 0.5 * Math.sin(t * 2.2);
      if (this.selectedId) {
        map.setPaintProperty('sel-ring', 'circle-stroke-opacity', 0.45 + 0.5 * k);
        map.setPaintProperty('sel-fill', 'circle-opacity', 0.12 + 0.16 * k);
      }
      const p = (t % 3) / 3;
      const f = 1 + 1.7 * p;
      map.setPaintProperty('alert-ping', 'circle-radius', ['interpolate', ['exponential', 2], ['zoom'], 13, 10 * f, 19, 120 * f]);
      map.setPaintProperty('alert-ping', 'circle-stroke-opacity', 0.7 * (1 - p));
    }, 110);
    this._repaint = setInterval(() => {
      if (!document.hidden) this._map?.triggerRepaint();
    }, 40);
  }

  updated(changed) {
    if (this._status !== 'ready') return;
    if (changed.has('installations') || changed.has('jet')) {
      this._syncAll();
    } else if (changed.has('selectedId')) {
      this._syncSelection();
    }
    if (changed.has('selectedId') || changed.has('panelOpen')) {
      const inst = this._inst(this.selectedId);
      if (inst) this._flyTo(inst);
      else if (changed.get('selectedId')) this.overview();
    }
  }

  /* ---------- camera ---------- */

  _flyTo(inst) {
    this._map.flyTo({
      center: [inst.lng, inst.lat],
      zoom: inst.mapZoom || 16.8,
      pitch: 62,
      bearing: this._map.getBearing(),
      padding: {top: 30, bottom: 30, left: 90, right: this.panelOpen ? 420 : 0},
      speed: 0.7,
      curve: 1.5,
      essential: true
    });
  }

  overview() {
    this._map?.flyTo({
      center: CAMERA_PRESET.center,
      zoom: CAMERA_PRESET.zoom,
      pitch: CAMERA_PRESET.pitch,
      bearing: CAMERA_PRESET.bearing,
      padding: CAMERA_PRESET.padding,
      speed: 0.75,
      curve: 1.4,
      essential: true
    });
    this._tilt = false;
  }

  _overviewClick() {
    this.dispatchEvent(new CustomEvent('gn-overview', {bubbles: true, composed: true}));
    this.overview();
  }

  _zoom(d) { this._map?.easeTo({zoom: this._map.getZoom() + d, duration: 500}); }
  _rotate(d) { this._map?.easeTo({bearing: this._map.getBearing() + d, duration: 700}); }
  _toggleTilt() {
    this._tilt = !this._tilt;
    this._map?.easeTo({pitch: this._tilt ? 18 : 62, duration: 900});
  }
  _pick(id) {
    this.dispatchEvent(new CustomEvent('gn-select', {detail: {id}, bubbles: true, composed: true}));
  }

  /* ---------- render ---------- */

  _btn(tip, onClick, svg, on = false) {
    return html`<button class="nb ${on ? 'on' : nothing}" data-label=${tip} aria-label=${tip} @click=${onClick}>${svg}</button>`;
  }

  render() {
    const I = (d) => html`<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#DBE5FB" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d=${d} /></svg>`;
    return html`
      <div class="map"></div>
      <div class="veil"></div>
      <div class="boot ${this._status === 'ready' ? 'done' : this._status === 'error' ? 'err' : nothing}">
        ${this._status === 'error'
          ? i18n.getMessage('The 3D city map could not start. WebGL may be unavailable in this browser.')
          : i18n.getMessage('Loading Geneva')}
      </div>
      <ul class="sr" aria-label=${i18n.getMessage('Installations')}>
        ${this.installations.map((i) => html`
          <li><button @click=${() => this._pick(i.id)}>${i.name}, ${this._labelOf(i.status)}</button></li>`)}
      </ul>
      <nav class="nav" aria-label=${i18n.getMessage('Map navigation')}>
        ${this._btn(i18n.getMessage('City overview'), this._overviewClick, I('M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10'))}
        <hr />
        ${this._btn(i18n.getMessage('Zoom in'), () => this._zoom(0.8), I('M12 5v14M5 12h14'))}
        ${this._btn(i18n.getMessage('Zoom out'), () => this._zoom(-0.8), I('M5 12h14'))}
        <hr />
        ${this._btn(i18n.getMessage('Rotate left'), () => this._rotate(-30), I('M4 12a8 8 0 1 0 3-6.2M4 4v4h4'))}
        ${this._btn(i18n.getMessage('Rotate right'), () => this._rotate(30), I('M20 12a8 8 0 1 1-3-6.2M20 4v4h-4'))}
        ${this._btn(i18n.getMessage('Top-down / oblique view'), this._toggleTilt, I('M3 8l9-4 9 4-9 4zM3 13l9 4 9-4M3 17.5l9 4 9-4'), this._tilt)}
      </nav>
    `;
  }
}
