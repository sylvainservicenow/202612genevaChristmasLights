/**
 * GenevaLighting – reusable server-side command interface for installation illumination.
 *
 * One entry point, `execute(input, source)`, callable from:
 *   - the Lux operator interface (via the scripted REST API  POST /api/x_snc_geneva_noel/lighting/command)
 *   - ServiceNow workflows / flows     new x_snc_geneva_noel.GenevaLighting().execute({...}, 'workflow')
 *   - Otto / an AI agent (later)       same call, source 'otto'
 *
 * Input:
 *   { installationId: 'GN-001', on: true, colour: '#FF2038', brightness: 80 }   // brightness 0..100
 *
 * Result keeps three things apart (never conflated):
 *   requested  what was asked for
 *   execution  what happened when the command was sent
 *                accepted        the Home Assistant webhook returned HTTP 2xx (it ACCEPTED the request)
 *                failed          the webhook was reached and returned an error, or the call failed
 *                unavailable     physical control is switched off (property) or no credential could be read
 *                not-configured  no usable connection (alias, base URL or webhook id missing)
 *   device     the CONFIRMED physical state. The webhook has no read-back, so this is always
 *              { confirmed: false }. "accepted" is NOT "the strip is that colour".
 *
 * Secrets: the webhook id is resolved at send time from a Connection & Credential alias, kept in
 * memory, and never logged, returned or sent to a browser.
 */
var GenevaLighting = Class.create();
GenevaLighting.prototype = {
  initialize: function () {},

  PROP_ALIAS: 'x_snc_geneva_noel.lighting.connection_alias',
  PROP_ENABLED: 'x_snc_geneva_noel.lighting.physical_enabled',
  PROP_TIMEOUT: 'x_snc_geneva_noel.lighting.timeout_ms',
  LOG_TABLE: 'x_snc_geneva_noel_lighting_command',

  /** Installations that have a physical counterpart. */
  DEVICES: {
    'GN-001': {name: "Jet d'Eau", device: 'Office LED strip (Home Assistant webhook)'}
  },

  /** Colour names the existing Home Assistant light automation is documented to understand. */
  NAMED_HUES: [['red', 0], ['orange', 30], ['yellow', 55], ['green', 130]],

  /* ---------------------------------------------------------------- public API */

  /** Non-secret configuration state for the UI. Never calls the device. */
  getStatus: function () {
    var enabled = this._enabled();
    var alias = gs.getProperty(this.PROP_ALIAS, '');
    var conn = this._connection(false);
    return {
      physicalEnabled: enabled,
      alias: alias || null,
      configured: Boolean(conn.ok),
      reason: conn.ok ? null : conn.reason,
      device: this.DEVICES['GN-001'].device,
      readback: false,
      contract: 'webhook: colour names, plus rgb_color / hex / brightness_pct fields for an automation that reads them'
    };
  },

  execute: function (input, source) {
    source = source || 'rest';
    var v = this._validate(input);
    var commandId = gs.generateGUID();
    var now = new GlideDateTime().getValue();
    if (!v.ok) {
      return this._result(commandId, input && input.installationId, null, {status: 'failed', message: v.error, httpStatus: 400}, now);
    }
    var req = v.request;
    var effectiveOn = req.on && req.brightness > 0;
    var named = this._nearestName(req.rgb);
    var payload = effectiveOn
      ? {
        state: 'on',
        color: named || 'custom',
        rgb_color: req.rgb,
        hex: req.colour,
        brightness_pct: req.brightness,
        flash: false
      }
      : {state: 'off'};
    payload.source = 'geneva-noel-360';
    payload.installation = req.installationId;
    payload.command_id = commandId;

    var exec;
    if (!this._enabled()) {
      exec = {status: 'unavailable', message: 'Physical control is switched off (' + this.PROP_ENABLED + ' = false).'};
    } else {
      exec = this._deliver(payload);
    }
    this._log(commandId, req, source, effectiveOn, exec, named ? 'named' : 'rgb');
    var out = this._result(commandId, req.installationId, req, exec, now);
    out.payloadMode = named ? 'named' : 'rgb';
    out.requested.effectiveOn = effectiveOn;
    return out;
  },

  /* ---------------------------------------------------------------- validation */

  _validate: function (input) {
    if (!input || typeof input !== 'object') return {ok: false, error: 'Request body is required.'};
    var id = String(input.installationId || '');
    if (!this.DEVICES[id]) return {ok: false, error: 'Installation "' + id + '" has no physical lighting device.'};
    var colour = String(input.colour || '').toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(colour)) return {ok: false, error: 'colour must be a #RRGGBB hex value.'};
    var b = Number(input.brightness);
    if (!isFinite(b) || b < 0 || b > 100) return {ok: false, error: 'brightness must be a number from 0 to 100.'};
    var on = input.on === true || input.on === 'true';
    var n = parseInt(colour.slice(1), 16);
    return {
      ok: true,
      request: {
        installationId: id,
        on: on,
        colour: colour,
        brightness: Math.round(b),
        rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      }
    };
  },

  _nearestName: function (rgb) {
    var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (max < 0.35 || d / (max || 1) < 0.55) return null; // dark, white or washed out
    var h;
    if (d === 0) return null;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    for (var i = 0; i < this.NAMED_HUES.length; i++) {
      var diff = Math.abs(h - this.NAMED_HUES[i][1]);
      if (diff > 180) diff = 360 - diff;
      if (diff <= 18) return this.NAMED_HUES[i][0];
    }
    return null;
  },

  /* ---------------------------------------------------------------- delivery */

  _enabled: function () {
    return gs.getProperty(this.PROP_ENABLED, 'true') === 'true';
  },

  /** Resolves the webhook URL from Connections & Credentials. `withUrl` keeps it in memory only. */
  _connection: function (withUrl) {
    var aliasId = gs.getProperty(this.PROP_ALIAS, '');
    if (!aliasId) return {ok: false, reason: 'No connection alias is configured.'};
    var a = new GlideRecord('sys_alias');
    a.addQuery('id', aliasId);
    a.setLimit(1);
    a.query();
    if (!a.next()) return {ok: false, reason: 'Connection alias "' + aliasId + '" does not exist.'};
    try {
      var info = new sn_cc.ConnectionInfoProvider().getConnectionInfo(a.getUniqueValue());
      var base = info ? info.getAttribute('connection_url') : '';
      var key = info ? info.getCredentialAttribute('api_key') : '';
      if (!base) return {ok: false, reason: 'The connection has no base URL.'};
      if (!key) return {ok: false, reason: 'The credential has no webhook id, or this user may not read credentials.'};
      return withUrl ? {ok: true, url: String(base).replace(/\/?$/, '/') + key} : {ok: true};
    } catch (e) {
      return {ok: false, reason: 'The connection could not be resolved (' + String(e && e.message || e).slice(0, 80) + ').'};
    }
  },

  _deliver: function (payload) {
    var conn = this._connection(true);
    if (!conn.ok) return {status: 'not-configured', message: conn.reason};
    try {
      var r = new sn_ws.RESTMessageV2();
      r.setEndpoint(conn.url);
      r.setHttpMethod('POST');
      r.setRequestHeader('Content-Type', 'application/json');
      r.setRequestBody(JSON.stringify(payload));
      r.setHttpTimeout(Number(gs.getProperty(this.PROP_TIMEOUT, '4000')) || 4000);
      var resp = r.execute();
      var code = resp.getStatusCode();
      if (code >= 200 && code < 300) {
        return {status: 'accepted', httpStatus: code, message: 'Home Assistant accepted the request. The strip state is not confirmed.'};
      }
      return {status: 'failed', httpStatus: code, message: 'Home Assistant answered HTTP ' + code + '.'};
    } catch (e) {
      // Fixed categories only: the exception text could contain the webhook URL.
      var m = String(e && e.message || e).toLowerCase();
      var cat = m.indexOf('time') > -1 ? 'Timeout' : (m.indexOf('unknown host') > -1 || m.indexOf('resolve') > -1) ? 'DNS failure' : 'Network error';
      return {status: 'failed', message: cat + ' contacting Home Assistant.'};
    }
  },

  /* ---------------------------------------------------------------- audit + result */

  _log: function (commandId, req, source, effectiveOn, exec, mode) {
    try {
      var g = new GlideRecord(this.LOG_TABLE);
      g.initialize();
      g.setValue('command_id', commandId);
      g.setValue('installation_id', req.installationId);
      g.setValue('requested_state', effectiveOn ? 'on' : 'off');
      g.setValue('colour', req.colour);
      g.setValue('brightness', req.brightness);
      g.setValue('payload_mode', mode);
      g.setValue('source', source);
      g.setValue('status', exec.status);
      g.setValue('http_status', exec.httpStatus || 0);
      g.setValue('message', String(exec.message || '').slice(0, 200));
      g.insert();
    } catch (e) {
      gs.warn('GenevaLighting: could not write the command log (' + (e && e.message) + ')');
    }
  },

  _result: function (commandId, installationId, req, exec, at) {
    return {
      commandId: commandId,
      installationId: installationId || null,
      requested: req ? {on: req.on, colour: req.colour, brightness: req.brightness} : null,
      execution: {status: exec.status, httpStatus: exec.httpStatus || null, message: exec.message, at: at},
      device: {confirmed: false, readback: 'unavailable'}
    };
  },

  type: 'GenevaLighting'
};
