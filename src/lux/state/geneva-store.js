/**
 * Genève Noël 360 – shared scene state.
 *
 * ONE model for every surface (city map, Jet d'Eau scene, lighting panel, console,
 * and later workflows / AI). It holds installation status, illumination and energy,
 * plus the Jet d'Eau lighting and the state of physical command execution.
 *
 * Four concepts stay separate for the Jet d'Eau (GN-001):
 *   status        operational status of the installation (setStatus)
 *   water         the fountain runs regardless of lighting (always true here)
 *   lighting      `jet`: { on, colour, brightness 0..1 }  - what the operator WANTS shown
 *   physical      `lighting.command` / `lighting.device`: what was SENT and what is KNOWN
 *
 * Console (always available as window.genevaNoel360):
 *   setJet({colour:'#FF2038', brightness:1})       visual preview only, nothing is sent to the device
 *   setLighting('GN-001', {colour, brightness, on}) full pipeline: visual + physical command
 *   setIllumination / setStatus / update           unchanged
 */
import {INSTALLATIONS, JET_DEAU, SCHEDULE} from '../constants/geneva-config.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const clamp01 = (v) => Math.max(0, Math.min(1, Number(v)));
const PUMP_KW = 22;   // pumps of the Jet d'Eau, independent of lighting
const LIGHT_KW = 12;  // lighting at full brightness (PUMP + LIGHT = rated 34 kW)
const DEBOUNCE_MS = 500;

/** '#abc' / 'abc' / '#AABBCC' -> '#AABBCC', or null. */
export const normaliseHex = (v) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v ?? '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return `#${h.toUpperCase()}`;
};

class GenevaStore {
  constructor() {
    this.installations = clone(INSTALLATIONS);
    this.jet = clone(JET_DEAU);
    this.lighting = {
      mode: 'manual',
      device: {configured: null, physicalEnabled: null, reason: null, confirmed: false, readback: 'unavailable', name: 'Office LED strip'},
      command: null
    };
    this._listeners = new Set();
    this._seq = 0;
    this._timer = null;
    this._transport = null;
    this._mirrorJet(false);
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    // New identities so Lit properties see the change.
    this.installations = this.installations.map((i) => ({...i}));
    this.jet = {...this.jet};
    this.lighting = {...this.lighting, device: {...this.lighting.device}};
    this._listeners.forEach((fn) => fn(this));
  }

  _find(id) {
    return this.installations.find((i) => i.id === id);
  }

  setStatus(id, status) {
    const i = this._find(id);
    if (i) { i.status = status; this._emit(); }
  }

  /** Visual illumination only – never touches status. */
  setIllumination(id, patch) {
    const i = this._find(id);
    if (i) { i.illumination = {...i.illumination, ...patch}; this._emit(); }
  }

  update(id, patch) {
    const i = this._find(id);
    if (i) { Object.assign(i, patch); this._emit(); }
  }

  /* ---------- Jet d'Eau lighting ---------- */

  /** Effective brightness 0..1 (0 when the lights are off). */
  get jetEffective() {
    return this.jet.on === false ? 0 : clamp01(this.jet.brightness);
  }

  /** Keeps GN-001's map decorations and energy consistent with the lighting state. */
  _mirrorJet(emit = true) {
    const i = this._find('GN-001');
    if (i) {
      const eff = this.jetEffective;
      i.illumination = {...i.illumination, level: eff};
      i.festiveColour = this.jet.colour;
      i.powerKw = PUMP_KW + LIGHT_KW * eff;
    }
    if (emit) this._emit();
  }

  /** Visual state only. Accepts colour (hex), brightness (0..1), on, pulse. */
  setJet(patch = {}) {
    const next = {...this.jet};
    if (patch.colour !== undefined) {
      const c = normaliseHex(patch.colour);
      if (c) next.colour = c;
    }
    if (patch.brightness !== undefined && Number.isFinite(Number(patch.brightness))) next.brightness = clamp01(patch.brightness);
    if (patch.on !== undefined) next.on = Boolean(patch.on);
    if (patch.pulse !== undefined) next.pulse = Boolean(patch.pulse);
    this.jet = next;
    this._mirrorJet();
  }

  /* ---------- physical command pipeline ---------- */

  /** The page injects the transport: {send(request) -> result, status() -> status}. */
  setTransport(transport) {
    this._transport = transport;
  }

  _patchLighting(patch) {
    this.lighting = {...this.lighting, ...patch, device: {...this.lighting.device, ...(patch.device || {})}};
    this._emit();
  }

  /** Reads non-secret integration state (never calls the device). */
  async refreshDeviceStatus() {
    if (!this._transport?.status) return;
    try {
      const s = await this._transport.status();
      this._patchLighting({device: {
        configured: Boolean(s.configured), physicalEnabled: Boolean(s.physicalEnabled), reason: s.reason ?? null,
        readback: s.readback ? 'available' : 'unavailable', name: 'Office LED strip'
      }});
    } catch (err) {
      this._patchLighting({device: {configured: null, reason: 'Status unavailable'}});
    }
  }

  /**
   * Operator / workflow / agent entry point.
   * The preview is immediate. The physical command is debounced while a value is being dragged
   * (`commit: false`) and sent at once when the interaction finishes (`commit: true`).
   */
  requestLighting(id, patch = {}, {source = 'operator-ui', commit = true} = {}) {
    if (id !== 'GN-001') return {ok: false, message: `Installation ${id} has no lighting device.`};
    this.setJet(patch);
    clearTimeout(this._timer);
    this._seq += 1;
    const seq = this._seq;
    this._patchLighting({command: {
      id: null, seq, status: 'pending', source, requestedAt: Date.now(),
      requested: this._requested(), message: commit ? 'Sending to the device…' : 'Waiting for the change to settle…'
    }});
    if (commit) this._send(seq, source);
    else this._timer = setTimeout(() => this._send(seq, source), DEBOUNCE_MS);
    return {ok: true, seq};
  }

  _requested() {
    return {on: this.jet.on !== false, colour: this.jet.colour, brightness: Math.round(clamp01(this.jet.brightness) * 100)};
  }

  async _send(seq, source) {
    const requested = this._requested();
    if (!this._transport?.send) {
      this._patchLighting({command: {...this.lighting.command, status: 'unavailable', message: 'No command transport is available.', requested}});
      return;
    }
    this._patchLighting({command: {...this.lighting.command, status: 'pending', message: 'Sending to the device…', requested}});
    try {
      const r = await this._transport.send({installationId: 'GN-001', ...requested});
      if (seq !== this._seq) return; // a newer command replaced this one
      const ex = r?.execution || {};
      this._patchLighting({
        command: {
          id: r?.commandId ?? null, seq, source, requested, requestedAt: this.lighting.command?.requestedAt ?? Date.now(),
          completedAt: Date.now(), status: ex.status || 'failed', httpStatus: ex.httpStatus ?? null,
          message: ex.message || '', payloadMode: r?.payloadMode ?? null
        },
        device: {confirmed: Boolean(r?.device?.confirmed), readback: r?.device?.readback ?? 'unavailable',
          configured: ex.status === 'not-configured' ? false : this.lighting.device.configured}
      });
    } catch (err) {
      if (seq !== this._seq) return;
      this._patchLighting({command: {
        ...this.lighting.command, status: 'failed', completedAt: Date.now(), requested,
        message: 'The command could not be sent to ServiceNow.'
      }});
    }
  }

  /** Advance accumulated energy by `seconds` of live demand. */
  accrue(seconds, powerOf) {
    this.installations.forEach((i) => {
      i.todayKwh += (powerOf(i) * seconds) / 3600;
    });
    this._emit();
  }
}

export const geneva = new GenevaStore();

/** Console-friendly full pipeline. */
geneva.setLighting = (id, patch, opts) => geneva.requestLighting(id, patch, {source: 'console', commit: true, ...opts});

/** Small deterministic drift so the live demand breathes but sums stay exact. */
export const livePower = (inst, nowMs) => {
  if (inst.powerKw < 1) return inst.powerKw;
  const phase = [...inst.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return inst.powerKw * (1 + 0.012 * Math.sin(nowMs / 7000 + phase));
};

/** Derive every headline figure from the installation list. */
export const computeTotals = (installations, nowMs) => {
  const sum = (fn) => installations.reduce((a, i) => a + fn(i), 0);
  const devicesTotal = sum((i) => i.devices.total);
  const devicesOnline = sum((i) => i.devices.online);
  const demandKw = sum((i) => livePower(i, nowMs));
  const todayKwh = sum((i) => i.todayKwh);
  const targetKwh = sum((i) => i.nominalKw * SCHEDULE.fullCycleHours);
  const forecastKwh = todayKwh + demandKw * SCHEDULE.remainingHours;
  const faults = installations.filter((i) => i.status === 'degraded' || i.status === 'offline');
  return {
    devicesTotal,
    devicesOnline,
    availability: devicesTotal ? (devicesOnline / devicesTotal) * 100 : 0,
    installationsTotal: installations.length,
    installationsActive: installations.filter((i) => i.status !== 'offline' && i.status !== 'standby').length,
    faults: faults.length,
    teams: installations.filter((i) => i.dispatch).length,
    demandKw,
    todayKwh,
    targetKwh,
    forecastKwh,
    byStatus: installations.reduce((m, i) => ({...m, [i.status]: (m[i.status] || 0) + 1}), {})
  };
};
