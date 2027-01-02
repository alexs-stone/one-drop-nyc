# A read-only flood investigation for your agent

Start at the [four-tool directory](https://onedrop-nyc.pages.dev/open/v1/tools.json). Use HTTPS GET for the public JSON files. For restricted networks or offline tools, see the snapshot option below. No chat session, setup, model account, One Drop checkout or key is required. A host still sees ordinary web requests. These are versioned historical extracts and precomputed model outputs. They provide no access to the visitor’s current permissions, evidence, questions or scene.

## Try it in under a minute

Copy [client.mjs](client.mjs) and [example.mjs](example.mjs) into one directory and run `node example.mjs` with Node 22+. For a browser agent, import the local copy of the client and expose only the functions you want.

```js
import {createReader} from './client.mjs';
const tools = createReader();
const result = await tools.test_sample_sensitivity({station:'street', time:'10:28:44'});
console.log(result.original.deltaSeconds, result.trial.deltaSeconds);
// -76, 868. Negative means the street sample came first.
```

| Tool | JSON under /open/v1/ | How to interpret it |
| --- | --- | --- |
| get_flood_evidence | [evidence.json](https://onedrop-nyc.pages.dev/open/v1/evidence.json) | Read each location, source link, unit and limitation. Comparison fields concern 29 Sep 2023 only. |
| compare_peak_times | [peaks.json](https://onedrop-nyc.pages.dev/open/v1/peaks.json) | Street minus bay in seconds on each date. Compare times only, never elevation against depth. |
| test_sample_sensitivity | [omissions.json](https://onedrop-nyc.pages.dev/open/v1/omissions.json) | Supply station street or bay and a 2024 EDT sample time. One row is omitted on a copy. Earliest tied sample wins. |
| compare_drainage_scenario | [drainage/30.json](https://onedrop-nyc.pages.dev/open/v1/drainage/30.json) and [drainage/65.json](https://onedrop-nyc.pages.dev/open/v1/drainage/65.json) | For a cell from 1 to 94 and a minute from 08:30 to 13:30 EDT, compare a district setting of 0–150% in steps of 5 against the same 65% reference storm. |

For direct JSON clients, use `depthCm[cell - 1][minutesAfter0830]` from both files. Cell 82 at 10:54 (minute 144) gives 44.4 cm at 30%, 44.2 cm at 65%, a +0.2 cm simulated change. Never substitute a dry starting scene for the storm reference.

The two order reversals in 103 omissions measure sensitivity to individual observations. They do not estimate probabilities, physical travel time or causation. This uncalibrated model is for teaching only. See [data sources and terms](../../NOTICE.md). The reader is an optional static interface alongside the browser Agentic Web network. It is separate from the consent-based [inbound gauge connector](../agent/README.md).

## Compatibility and offline access

Run `python3 archive-kit/reader/check.py` from this repository. This standard-library client identifies itself as OneDropPublicReader/1.0 and checks a source count, sampled peaks, a missing observation and a simulated drainage change. It sends no cookies or keys. Cloudflare Pages can return [403 / 1010](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/error-1010/) for some library defaults, including Python urllib. Use a descriptive application identifier. No browser identity is required.

For offline analysis, use **Download offline data** in the playground or save [the single snapshot](https://onedrop-nyc.pages.dev/open/v1/snapshot.json) as `one-drop.json`. Run `python3 archive-kit/reader/check.py --snapshot one-drop.json` or import the same four tools in Node.

```js
import {readFileSync} from 'node:fs';
import {createSnapshotReader} from './archive-kit/reader/client.mjs';
const offline = createSnapshotReader(JSON.parse(readFileSync('one-drop.json')));
console.log(await offline.compare_peak_times());
```

The package includes all 31 district drainage settings and the Queens observations. A missing table stops a local query. It never silently switches to a new release online.
