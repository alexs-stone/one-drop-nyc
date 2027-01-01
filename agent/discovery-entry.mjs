// esbuild injects this binding into the lab module, never into window.fetch.
import {discoveryTransport} from './discovery.mjs';
import {ActionBridgeClient} from './vendor/runtime/action-transport.js';
const transport = discoveryTransport(JSON.parse(ONE_DROP_DISCOVERY_SITES), (...args) => globalThis.fetch(...args), ActionBridgeClient);
export const wireDiscovery = transport.bind;
const startup = globalThis.dropBootFiles;
delete globalThis.dropBootFiles;
export function fetch(input,init){
  const key=typeof input==='string' && startup?.size && input.startsWith(location.origin+'/')
    ? new URL(input).href : null;
  if (startup?.has(key) && init?.credentials==='omit' &&
      Object.keys(init).every(key=>key==='credentials'||key==='cache') &&
      init.cache===(input.endsWith('/links.json')?'no-store':undefined)) {
    const pending=startup.get(key);
    startup.delete(key);
    return pending;
  }
  return transport.request(input,init);
}
