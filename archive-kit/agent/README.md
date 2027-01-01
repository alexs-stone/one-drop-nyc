# Run a separate street-depth agent

This example serves a public [A2A 0.3](https://a2a-protocol.org/v0.3.0/specification/) Agent Card and a narrow synchronous JSON-RPC `message/send` operation. It computes a maximum from a configured series. No model, account, cookies or API key are required by the example. It does not implement arbitrary tasks, streaming, authentication or full A2A conformance.

[Try the project-owned example](https://onedrop-gauge.pages.dev/) or [open the connection panel](https://onedrop-nyc.pages.dev/?example=gauge). Opening the panel selects the demo. Only **Discover** requests its card. The optional [demo homepage](demo.mjs) and [Pages entry](pages.mjs) are specific to this synthetic dataset. Use the generic handler below for your own station.

## Try both outcomes on your machine

1. Build One Drop using the [local instructions](../../README.md#local-build) and run `npm start`.
2. In a second terminal run `node archive-kit/agent/serve.mjs` with Node 22 or later. The example listens on a separate origin at `http://127.0.0.1:49736`. Only the development server provides this loopback exception.
3. Visit `http://127.0.0.1:49731/`. In New York choose **Network → Add an archive or agent → Read-only A2A agent · Beach 84th**. Leave the development example address in place. **Discover** requests the card. Check the station and date before **Allow read** sends the fixed query.
4. On 29 September 2023 the fictional 39.5 cm reading conflicts with the saved 42.29 cm. Check the measurement window, calibration and original data. The app keeps both readings separate. The 2024 example intentionally differs too.
5. Switch to **A2A agent · other station (UTC)** and discover again. The fictional station GBLIV-7 reports 18.2 cm. A different location or time window cannot corroborate a Queens measurement.
6. Optional **Prepare AI comparison** creates an editable draft. Inspect the station, date and value. The reading is attached separately from your editable question. Choose **Detach** or clear the question to exclude the reading. Undoing a text edit cannot restore an attachment. Only **Send** contacts your configured model, which may incur usage. The address and remote prose are excluded. Approve City Records to compare the same sensor against a fresh archive reply. A missing match stays unresolved. **Remove** clears the external result and resets shared chat and permissions. Previous transmissions cannot be recalled.

Discovery and reading reveal the visitor's network address and browser origin to the remote host. No chat, provider credentials or cookies are included in either request. The service is a synthetic example under project control. It does not establish independent adoption.

## Connect your own data

Copy [handler.mjs](handler.mjs) and [index.mjs](index.mjs) to a separate service supporting the Fetch API. Use the default export in index.mjs as the request handler. Deploy at a dedicated HTTPS origin on the standard port with no redirects. Serve the card at `/.well-known/agent-card.json` and requests at `/a2a`. The handler includes public CORS and OPTIONS responses. Paste the origin alone into One Drop. Only publish data that can be read by anyone.

For a station outside the case study, pass `null` for the Queens series and supply your own UTC day. The five-letter location code and numeric station suffix identify your record. Publish provenance, license, units, coverage, UTC conversion and calibration separately at the host.

```js
import {handle} from './handler.mjs';
const station = {
  sensor: 'GBLIV-7', date: '2025-07-01',
  rows: [{at:'06:30:00',cm:5.7}, {at:'08:40:00',cm:18.2}]
};
export default {fetch: request => handle(request, null, {station})};
```

The example defaults to synthetic. Only set `synthetic: false` after replacing all examples with real, independently checked records. The client still marks them unverified. Use a date in 2000–2099, unique HH:MM:SS timestamps and finite street depths in cm from 0 to 1000. Ties use the earliest maximum. The agent advertises the sensor and date under `urn:one-drop:street-depth:1` for the `street_depth_peak_utc` skill. The fixed `floodnet_peak` skill instead uses the two Beach 84th EDT dates in index.mjs. Use local EDT times only for that sensor.

Requests contain one data part with skill, sensor, date and unit. Responses contain one data part with sensor, date, unit, at, peak and synthetic. Agents advertising the optional `urn:one-drop:sample-window:1` extension accept an extra `window: true` request field. They return a `window` object with the earliest and latest timestamps (`start`, `end`), sample `count` and `zone` (EDT or UTC). The client checks origin, request ID, schema, limits, clock and coverage consistency.

For the same Queens sensor, date and units, different depths or peak times conflict. Matching depth with an unknown time, missing window, different endpoints or different count gives partial agreement. Full agreement covers only those fields. An unrelated station or missing primary receipt cannot support a comparison. Invalid replies are rejected. This cannot establish authenticity or data coverage. No supplement can grant tool access, overwrite case files or drive the scene.
