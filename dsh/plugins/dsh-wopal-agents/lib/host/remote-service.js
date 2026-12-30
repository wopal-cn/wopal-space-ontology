import { isConfigFieldName } from '../shared/contract.js';
import { buildCapabilitiesReportForRole } from './capability-registry.js';
import { ConfigOperationError } from './config-service.js';
export const API_BASE_PATH = '/api/wopal-agents';
const MAX_BODY_BYTES = 256 * 1024;
function sendJson(res, status, body) {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
    });
    res.end(payload);
}
async function readJsonBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += buf.length;
        if (size > MAX_BODY_BYTES) {
            throw new Error('Request body exceeds 256 KiB limit.');
        }
        chunks.push(buf);
    }
    const text = Buffer.concat(chunks).toString('utf8').trim();
    if (!text)
        return {};
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Expected a JSON object body.');
    }
    return parsed;
}
function statusForConfigError(error) {
    switch (error.code) {
        case 'CONFIG_INVALID_FIELD':
            return 400;
        case 'CONFIG_REVISION_CONFLICT':
        case 'CONFIG_HOME_OVERRIDDEN':
        case 'CONFIG_OVERLAY_OVERRIDDEN':
        case 'CONFIG_HOME_AND_OVERLAY_OVERRIDDEN':
            return 409;
        case 'CONFIG_UNAVAILABLE':
        case 'CONFIG_EDIT_REJECTED':
            return 503;
    }
}
export function registerWopalAgentsHttpRoutes(ctx, configService) {
    const webServer = ctx.get('webServer');
    if (!webServer?.register) {
        return () => { };
    }
    const disposers = [];
    disposers.push(webServer.register({
        kind: 'exact',
        path: `${API_BASE_PATH}/config`,
        handler: async (req, res) => {
            if (req.method !== 'GET') {
                sendJson(res, 405, { error: 'Method not allowed' });
                return;
            }
            try {
                sendJson(res, 200, configService.getSnapshot());
            }
            catch (error) {
                sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
            }
        },
    }));
    disposers.push(webServer.register({
        kind: 'exact',
        path: `${API_BASE_PATH}/config/set`,
        handler: async (req, res) => {
            if (req.method !== 'POST') {
                sendJson(res, 405, { error: 'Method not allowed' });
                return;
            }
            try {
                const body = await readJsonBody(req);
                const field = typeof body.field === 'string' ? body.field : '';
                const revision = typeof body.revision === 'string' ? body.revision : '';
                if (!isConfigFieldName(field) || !revision) {
                    sendJson(res, 400, { error: 'Valid `field` and `revision` are required.' });
                    return;
                }
                const updated = await configService.setField(field, body.value, revision);
                sendJson(res, 200, updated);
            }
            catch (error) {
                if (error instanceof ConfigOperationError) {
                    sendJson(res, statusForConfigError(error), {
                        code: error.code,
                        error: error.message,
                        diagnostic: error.diagnostic,
                    });
                    return;
                }
                sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) });
            }
        },
    }));
    disposers.push(webServer.register({
        kind: 'exact',
        path: `${API_BASE_PATH}/config/reset`,
        handler: async (req, res) => {
            if (req.method !== 'POST') {
                sendJson(res, 405, { error: 'Method not allowed' });
                return;
            }
            try {
                const body = await readJsonBody(req);
                const field = typeof body.field === 'string' ? body.field : '';
                const revision = typeof body.revision === 'string' ? body.revision : '';
                if (!isConfigFieldName(field) || !revision) {
                    sendJson(res, 400, { error: 'Valid `field` and `revision` are required.' });
                    return;
                }
                const updated = await configService.resetField(field, revision);
                sendJson(res, 200, updated);
            }
            catch (error) {
                if (error instanceof ConfigOperationError) {
                    sendJson(res, statusForConfigError(error), {
                        code: error.code,
                        error: error.message,
                        diagnostic: error.diagnostic,
                    });
                    return;
                }
                sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) });
            }
        },
    }));
    disposers.push(webServer.register({
        kind: 'exact',
        path: `${API_BASE_PATH}/capabilities`,
        handler: async (req, res) => {
            if (req.method !== 'GET') {
                sendJson(res, 405, { error: 'Method not allowed' });
                return;
            }
            try {
                const url = new URL(req.url ?? '/', 'http://127.0.0.1');
                const roleParam = url.searchParams.get('role') ?? 'wopal';
                if (roleParam !== 'wopal' && roleParam !== 'fae' && roleParam !== 'rook') {
                    sendJson(res, 400, { error: `Invalid role "${roleParam}".` });
                    return;
                }
                const role = roleParam;
                const cwd = url.searchParams.get('cwd') ?? undefined;
                const effective = configService.getSnapshot().effective;
                const baselineTools = role === 'fae'
                    ? effective.faeTools
                    : role === 'rook'
                        ? effective.rookTools
                        : [];
                const report = await buildCapabilitiesReportForRole({ ctx, role, cwd, baselineTools });
                sendJson(res, 200, report);
            }
            catch (error) {
                sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
            }
        },
    }));
    return () => {
        for (const dispose of disposers) {
            dispose();
        }
    };
}
