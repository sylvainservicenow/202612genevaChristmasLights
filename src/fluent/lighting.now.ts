import '@servicenow/sdk/global'
import { ScriptInclude, RestApi, Table, StringColumn, IntegerColumn, Property } from '@servicenow/sdk/core'

/**
 * Lighting command interface (P07).
 * Logic lives in src/server/GenevaLighting.server.js so workflows and agents can call the
 * same Script Include that the Lux operator interface reaches through the REST API.
 */

export const x_snc_geneva_noel_lighting_command = Table({
    name: 'x_snc_geneva_noel_lighting_command',
    label: 'Lighting command',
    display: 'command_id',
    schema: {
        command_id: StringColumn({ label: 'Command id', maxLength: 40 }),
        installation_id: StringColumn({ label: 'Installation', maxLength: 20 }),
        requested_state: StringColumn({ label: 'Requested state', maxLength: 10 }),
        colour: StringColumn({ label: 'Colour', maxLength: 9 }),
        brightness: IntegerColumn({ label: 'Brightness (%)' }),
        payload_mode: StringColumn({ label: 'Payload mode', maxLength: 10 }),
        source: StringColumn({ label: 'Source', maxLength: 40 }),
        status: StringColumn({ label: 'Execution status', maxLength: 20 }),
        http_status: IntegerColumn({ label: 'HTTP status' }),
        message: StringColumn({ label: 'Message', maxLength: 200 }),
    },
})

ScriptInclude({
    $id: Now.ID['script-include-genevalighting'],
    name: 'GenevaLighting',
    active: true,
    accessibleFrom: 'public',
    callerAccess: 'tracking',
    description: 'Reusable command interface for installation illumination (Lux, workflows, Otto).',
    script: Now.include('../server/GenevaLighting.server.js'),
})

Property({
    $id: Now.ID['prop-lighting-alias'],
    name: 'x_snc_geneva_noel.lighting.connection_alias',
    type: 'string',
    value: 'x_snc_lux1.Race_Control_HA_Light_Webhook',
    description:
        'Connection & Credential alias used to reach the Home Assistant light webhook. Defaults to the existing office LED strip alias; point it at a Genève-owned alias to decouple.',
})

Property({
    $id: Now.ID['prop-lighting-enabled'],
    name: 'x_snc_geneva_noel.lighting.physical_enabled',
    type: 'boolean',
    value: true,
    description: 'Kill switch. When false, commands are logged as "unavailable" and nothing is sent to the device.',
})

Property({
    $id: Now.ID['prop-lighting-timeout'],
    name: 'x_snc_geneva_noel.lighting.timeout_ms',
    type: 'integer',
    value: 4000,
    description: 'Outbound timeout for the light webhook, in milliseconds.',
})

RestApi({
    $id: Now.ID['rest-lighting'],
    name: 'Geneve Noel lighting',
    serviceId: 'lighting',
    active: true,
    consumes: 'application/json',
    produces: 'application/json',
    shortDescription: 'Lighting control for Genève Noël 360 installations.',
    routes: [
        {
            $id: Now.ID['rest-lighting-command'],
            name: 'Send lighting command',
            method: 'POST',
            path: '/command',
            authentication: true,
            shortDescription: 'Body: { installationId, on, colour (#RRGGBB), brightness (0-100) }',
            requestExample: '{"installationId":"GN-001","on":true,"colour":"#FF2038","brightness":80}',
            script: `(function process(request, response) {
  var out = new GenevaLighting().execute(request.body.data, 'operator-ui');
  response.setStatus(out.execution.httpStatus === 400 ? 400 : 200);
  response.setBody(out);
})(request, response);`,
        },
        {
            $id: Now.ID['rest-lighting-status'],
            name: 'Lighting integration status',
            method: 'GET',
            path: '/status',
            authentication: true,
            shortDescription: 'Non-secret configuration state of the physical lighting integration.',
            script: `(function process(request, response) {
  response.setStatus(200);
  response.setBody(new GenevaLighting().getStatus());
})(request, response);`,
        },
    ],
})
