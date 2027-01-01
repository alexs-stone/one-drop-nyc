# A read-only flood investigation for your agent

Start at the [four-tool directory](https://onedrop-nyc.pages.dev/open/v1/tools.json). Any HTTPS client can read the public JSON files with GET. No chat session, setup, model account, One Drop checkout or key is required. A host still sees ordinary web requests. These are versioned historical extracts and precomputed model outputs. They provide no access to the visitor’s current permissions, evidence, questions or scene.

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
