/**
 * Browser side of the lighting command interface. Talks only to the app's own
 * scripted REST API; the physical endpoint and its secret never reach the browser.
 */
import {aiuxFetch} from '@servicenow/aiux-components-core';

const BASE = '/api/x_snc_geneva_noel/lighting';

const json = async (resp) => {
  const body = await resp.json().catch(() => null);
  // Scripted REST wraps the response body in { result }.
  return body?.result ?? body;
};

export const lightingTransport = {
  async send(request) {
    const resp = await aiuxFetch(`${BASE}/command`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify(request)
    });
    const out = await json(resp);
    if (!out || typeof out !== 'object') throw new Error(`Unexpected response (HTTP ${resp.status})`);
    return out;
  },

  async status() {
    const resp = await aiuxFetch(`${BASE}/status`, {headers: {Accept: 'application/json'}});
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return json(resp);
  }
};
