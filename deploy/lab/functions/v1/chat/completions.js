// The direct service binding preserves the inbound request and never exposes the Worker secret.
// All other paths, including manifests, bridges and runtime assets, remain static.
export function onRequest({ request, env }) {
  return env.GUEST.fetch(request);
}
