// esbuild injects this binding into the lab module, never into window.fetch.
import {discoveryTransport} from './discovery.mjs';
const transport = discoveryTransport(JSON.parse(ONE_DROP_DISCOVERY_SITES), (...args) => globalThis.fetch(...args));
export const wireDiscovery = transport.bind;
export const fetch = transport.request;
