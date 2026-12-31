# One Drop · New York, Hong Kong and York

[Explore the investigation](https://onedrop-nyc.pages.dev/) · [Sources and licenses](NOTICE.md)

A sensor on Beach 84th Street in Queens recorded 56.01 cm of water on September 20, 2024. JFK Airport reported a trace of rain that day. What can four public archives actually tell us?

**Read 4 archives** opens a model-free comparison. Expand the September 2023 record for a counterexample. The airport total was much higher that day, yet the sampled street peak was lower. Airport precipitation cannot establish local rainfall.

**Ask AI** lets you draft an investigation, approve each archive request and withdraw a source. Check the time gap against the bay sampling interval before drawing conclusions. Removing a source clears dependent findings and chat history. Previously transmitted messages cannot be recalled. The local simulator keeps its bundled inputs.

**Test a storm** changes the model only. Use the wheel or pinch to move between the district, street, cutaway and four layers. Walk with WASD, hold Shift to run, press F to follow, or tap a destination. Compare numbered model cells separately from the time-stamped sensor sample. In Scene command, run the preset to move the reference storm peak by an hour at 10:54 and inspect 86th Street. Undo restores the prior view.

**Test here** pauses your walk. It uses the nearest mapped inlet and compares two district drainage settings at the same cell and minute, under current weather and a reference storm. Apply the current-weather change, undo it or draft an investigation. On a dry starting scene, a nonzero rain shift with no rain value loads reference rain and the default bay offset unless explicitly overridden. Explicit zero rain stays dry.

**Choose a city** beside the title. In Hong Kong switch to the cutaway and compare a rainfall record with the drainage briefing. In York choose a gate position, then read the river levels and the inquiry. These two illustrated cases use paired archives and do not run the Queens simulation. The visitor can ask a new question in every city.

**Add an archive** in Network discovers a compatible public data source, then asks before reading a comparison value. Try the [archive kit](archive-kit/README.md). This extension cannot execute a third-party agent.

## Local build

Use Node.js 22 or later, npm and Python 3. From the repository root run

```sh
npm ci --prefix source
npm run build --prefix source
npm test
npm start
```

Visit http://127.0.0.1:49731/ with ports 49731–49735 available. The local five-site build supports manual investigation without a key. AI uses the provider settings in your browser. Do not commit keys or share sensitive questions. For an offline scene open One-Drop-Lab.html after building.

Run npm run release to build five production trees under dist. This does not deploy them. The public guest router uses a private service binding. The repository contains no provider credentials. The production origins are pinned to the demonstration sites.

## Adapting the investigation

Use the public record examples in agent/data as fixtures. For each new case keep a source URL, location, unit, timestamp and datum. Derive summaries from the original samples and retain the sampling interval. source/records.py generates the four archives. Adjust the validation counts and time windows in source/network.js and the evidence comparisons in source/summary.mjs for new data. Review the map and scenario separately. Test a missing station and revoked consent before enabling a new origin.

The five websites each expose a specialized agent. The investigator accepts four named peers. Arbitrary remote websites are outside this deployment's trust boundary.

For an isolated two-station example, see [comparePeaks](source/case-template.mjs) and its [test](source/case-template.test.mjs). These functions compare timestamped samples across UTC offsets without mixing elevation and depth.
