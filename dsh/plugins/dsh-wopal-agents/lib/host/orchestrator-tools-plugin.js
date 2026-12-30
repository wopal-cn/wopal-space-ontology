import { createSpecializedDelegationTool } from './delegation.js';
import { createManagementTool } from './management-tool.js';
let activeBridge;
export function setOrchestratorBridge(bridge) {
    activeBridge = bridge;
}
export function getOrchestratorBridge() {
    return activeBridge;
}
export const name = 'wopal-orchestrator-tools';
export const inject = ['tools', 'subagents'];
export function apply(ctx) {
    const bridge = activeBridge;
    if (!bridge) {
        throw new Error('wopal-orchestrator-tools requires an active wopal-agents host instance.');
    }
    const disposers = [
        ctx.tools.register(createSpecializedDelegationTool('fae', bridge.delegation)),
        ctx.tools.register(createSpecializedDelegationTool('rook', bridge.delegation)),
        ctx.tools.register(createManagementTool(bridge.management)),
    ];
    ctx.effect(() => () => {
        for (const dispose of disposers)
            dispose();
    }, 'wopal-orchestrator-tools');
}
