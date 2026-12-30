import { scopeChainOf, scopeOf } from '@deepseek-ai/dsh-scope';
import { Config as PtcConfig, PtcToolRegistry } from '@deepseek-ai/dsh-tool-registry-ptc';
import { RUN_CODE_NAME } from '@deepseek-ai/dsh-tools';
const readersByScope = new Map();
/**
 * Read live PTC program bindings for the nearest owning `wopal` preset scope
 * in `scope`'s ancestry chain. Returns `undefined` when no wrapper is active.
 */
export function readWopalPtcBindings(scope) {
    if (!scope)
        return undefined;
    for (const key of scopeChainOf(scope)) {
        const reader = readersByScope.get(key);
        if (reader)
            return reader(scope);
    }
    return undefined;
}
export const name = 'wopal-ptc-tool-registry';
export const inject = ['tools', 'systemPrompt', 'ptcRuntime'];
export const Config = PtcConfig;
export function apply(ctx, config) {
    const registry = new PtcToolRegistry(ctx, {
        name: RUN_CODE_NAME,
        config,
        host: 'bound',
    });
    const ownerKey = scopeOf(ctx);
    const disposeRoot = registry.mountRoot();
    if (ownerKey) {
        readersByScope.set(ownerKey, scope => registry.bindings(scope));
    }
    ctx.effect(() => () => {
        if (ownerKey) {
            readersByScope.delete(ownerKey);
        }
        disposeRoot();
    }, 'wopal-ptc-tool-registry');
}
