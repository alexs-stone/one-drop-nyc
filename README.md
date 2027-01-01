# One Drop · New York, Hong Kong and York

[Explore the live investigation](https://onedrop-nyc.pages.dev/) · [Sources and licenses](NOTICE.md)

**A street sensor in Queens measured 56.01 cm of water on a day when JFK Airport recorded only a trace of rain. What would you need to know before blaming a blocked drain?**

On September 20, 2024, the highest sample on Beach 84th Street came just 76 seconds before the bay gauge's highest sample in the comparison window. The gauge at Inwood samples every six minutes. Even perfectly copied timestamps cannot tell us how fast water moved. One Drop lets residents, students and reporters investigate the distinction across five independently hosted Agentic Web sites.

## Follow the evidence

Choose **Ask an agent**. Review the editable question about which station peaked first before 10 am, then send it. The model chooses the archives. The activity panel lists the sources it actually requested, what each measures and whether each returned a usable reply. You can decline individual requests. With both records, the Inwood sample at 09:54:00 precedes the street sample at 09:59:18 by 318 seconds. Across the full five hours the order reverses.

Try **Check rain**, then **Check drainage** when available. These suggestions prepare questions for you to edit. Each send starts a fresh evidence check and the agent may choose different sources. While the answer is being written, expand **Inspect readings** to browse a returned series and set one reading aside locally. The inspector uses the complete archive, independently of the question's cutoff. It never changes the pending answer or sends a message.

For a short, verifiable answer, try “What was the last street reading at or before 10:54 EDT on Beach 84th on 20 Sep 2024 and which inlet IDs are mapped?” The answer shows the single reading and the inventory. To inspect the full series, ask for **every street reading** through the cutoff and expand **Earlier readings**. No inlet can be assigned to an individual reading from this inventory.

## Challenge one observation

Choose **Can one reading flip the result?** to read only City Records and Water, then **Omit street high**. The order changes from street first by 76 seconds to bay first by 868 seconds. Two remaining street samples tie at 54.31 cm. The calculation uses the earlier time. Pick any of 103 observations, locate the retained peak in 3D, or restore the full record. No observations or model inputs are overwritten. A missing-sample experiment cannot establish cause.

Expand **Compare depths**, then select **Compare depths ↗** to return to the Beach 84th model cell. The two rulers share a scale, with separate observation and model clocks. The offset is measured from the selected model minute to the nearest FloodNet reading. The simulation is an experiment, so the difference is not a calibration score.

Open **Shift the sampling clock** to see both measurement series and the time between observations. Keep the first remaining sample in each 6, 12 or 30 minute interval from 08:30 EDT. Empty intervals stay empty. The optional dashed lines illustrate linear interpolation and never affect the result.

Restore the full record and choose **Try a one-minute shift**. In 12-minute groups, moving the boundary from 08:30 to 08:31 changes the retained bay high from 10:30 to 10:24. Street first by 76 seconds becomes bay first by 284 seconds. Drag the boundary or use the minute buttons. Partial first and last groups keep their first available reading. The colored marks count settings, not probabilities. Reports and replay links preserve the offset.

While a sample is omitted, choose **Ask AI to recheck**. Review and send the draft. The investigator needs new replies from City Records and Water. For a broader test, **Challenge my conclusion** drafts a request for two fresh records and checks every single omission separately against the original series. Two omissions reverse the order. The panel distinguishes a tool request by the agent from a calculation by the app. Suggestions never send a question or change the scene.

Return to **Network** and select the omission and interval you want to share. **Download field report** saves a printable, script-free page with source coverage, counterexamples and a separate model comparison. **Copy experiment link** includes public test and model settings only. Opening it requires the recipient to read Street and Water and apply the settings manually. Choose **Restore** to return to all samples. Removing either timing source clears the in-app test and disables new reports. Existing downloads remain with their owners.

Try the [Agent Playground](https://onedrop-nyc.pages.dev/#playground) to run a read-only tool against the public snapshots. Inspect the GET requests and JSON, compare peaks or apply a drainage example to the model. No model call or archive permission is needed.

**For other agents** · [Four public read-only tools](archive-kit/reader/README.md) · [Machine-readable directory](https://onedrop-nyc.pages.dev/open/v1/tools.json). The static snapshot has no access to user sessions or chat. Try `node archive-kit/reader/example.mjs` against the public release.

## Try the investigation

1. **Start at your feet.** Expand **Compare depths**. The strip separates the sensor peak, the sample nearest in time, and simulated depth at your cell. Select **Sensor peak** to align the clock with the nearest model minute. **Compare depths ↗** explains the three readings. Walk with WASD or tap a destination in Queens. Choose **Test here** for an immediate same-cell preview. Apply the test to change the local model and optionally choose **Explain this result**. Alternatively choose **Ask AI to investigate** before applying anything. Edit the draft or ask your own question, then press **Send**. The unedited draft uses a guided trial. The SDK checks your cell, time and settings, applies one reversible change locally and asks permission for Atmosphere and Infrastructure. Both archives can work in parallel. Editing the draft returns control to the agent. Inspect the requests, compare the result with the model reference and try **Undo**. Depth depends on location and can stay unchanged.
2. **Start a separate four-source inquiry.** Reload for a clean session. Choose **4-site guide** beside the flood question. Read or edit the draft, then press **Send**. Review the requests to City Records, Water, Atmosphere and Infrastructure. A one-time approval covers one request. **Always allow** can authorize later requests to that site in this session. Check the four cited answers against the sampling intervals and locations.
3. **Remove one source.** After the two timed records arrive, choose **Remove Water & clear chat**. This clears the comparison and chat, then offers an editable question about the missing record. Send the unchanged draft to review Water access directly. Decline to see why the gap is unknown. This path contacts neither the model nor an archive. Approving instead asks only Water for a fresh reading. Editing the draft returns to open planning. Expand **Access changed** to see the sources available at removal, the saved records, new decisions, invalidated comparison and the app’s intervention. New replies from both sites restore the calculation. The separate **Bay ×** button simply removes the source. Previously transmitted data cannot be recalled.

Guest AI needs no key on the public site. Questions and tool results go to Google Gemini. Use public case information only. Responses and waiting times vary.

## Explore further

- **Read without AI.** Expand **Compare depths** and choose **Read 4 · no AI**, then select any sample in the two-year finding. The teal ring shows a street measurement on the ruler. Orange shows the model. Bay elevations use a different datum and stay off the ruler. Selecting a 2023 peak aligns time on the 2024 model. There is no 2023 simulation. JFK recorded 204.5 mm that day and the sampled street maximum was 42.29 cm. An airport reading does not establish rainfall on this street. Direct reads grant no AI permissions.
- **Examine the model.** The wheel or pinch takes you from the district down to the street, cutaway and layers. Shift runs, F toggles follow. Under **Ask AI → Scene command**, run `10:54 rain 85 tide 25 shift +60 86th cutaway`. Moving the rain peak one hour later changes the simulated Beach 86th Street depth at 10:54 from 37.0 to 1.3 cm versus the reference storm. This local command works without a model request. The main graph shows a simulation, the Inwood gauge marker uses measurements.
- **Change city.** In Hong Kong and York, scroll or pinch between district, block, street, walk, cutaway and four layers. Choose a transect, walk with WASD or tap a destination. Scrub the clock and choose **Test here** for a same-cell comparison. Apply or undo it locally. Read each pair manually or use **Ask both archives**. Each city keeps its own unsent draft and evidence. Switching clears AI permissions and chat. A late reply is discarded before the next question can be sent. Remove one record in its case or use **Network → Remove all** in New York to clear records across cities. Retry a failed read independently.
- **Extend the comparison.** Under **Network → Add an archive or agent**, try the [One Drop synthetic gauge](https://onedrop-gauge.pages.dev/), a [data file](archive-kit/README.md) or a [read-only agent](archive-kit/agent/README.md). Choose **Run a separate 10 min test** to set just the selected cell’s starting depth in an isolated copy of the Queens model. The table compares those ten minutes against the unmodified run with the same settings. A full ten minutes must remain on the clock. The source date and weather do not transfer. Discard the trial or remove the source without changing model history. The agent can also supply an unverified number for a draft you inspect and send. A different station stays separate. No third-party executable code is imported.

## Two more city models

The two districts have different architecture, flood mechanisms, clocks and evidence. Each uses 28 schematic cells, four selectable transects and 121 one-minute frames. These are teaching models. The buildings, street elevations and hydraulic parameters are illustrative. Street depths have no field calibration. A dashed line shows the reference for the same cell and minute. Turning a layer off changes its visibility only.

- **Hong Kong** starts at 23:00 HKT on 7 September 2023. [Hong Kong Observatory, Table 5.1.4](https://www.hko.gov.hk/en/publica/mws/files/mws202312.pdf#page=46) reports 158.1 mm through midnight and 201.0 mm through 01:00. The second hour alone contributes 42.9 mm by subtraction. **Gauge inputs** spreads each hour uniformly. Changing rainfall scales both hours, and a delay can move some of the storm outside the displayed window. **Idealized** uses one synthetic pulse.
- **York** starts at 18:00 GMT on 26 December 2015. **Gauge inputs** initializes the Foss from [L2471](https://environment.data.gov.uk/hydrology/id/measures/c489d1e9-4d40-429a-be4e-e71fe50015fc_L2471-level-i-900-m-qualified/readings.json?date=2015-12-26) and uses [L2404](https://environment.data.gov.uk/hydrology/id/measures/c489d1e9-4d40-429a-be4e-e71fe50015fc-level-i-900-m-qualified/readings.json?date=2015-12-26) for the downstream boundary. The model interpolates Ouse levels between 15-minute samples. It holds out the next eight Foss readings so you can compare them with the simulation. The 18:00 gauge values differ from the approximate levels in [the inquiry timeline](https://www.gov.uk/government/publications/foss-barrier-investigation-report). **Idealized** uses the inquiry’s starting levels and a linear Ouse rise. Both modes assume 240,000 m² storage area, 4 m³/s per pump and head-driven exchange. Neither reproduces the inquiry’s counterfactual or provides operating advice.

Open **Terrain & observations** in Records. Select a timestamp to compare at the same minute. Missing observations stay blank. Drag the elevation map for a west–east profile. Terrain and street cells have different coordinate systems. The elevation map provides geographic context only. It does not resolve a curb, a pipe or historical flood depth.

The embedded data retain their source terms, separate from the MIT software. Hong Kong terrain © HKSAR Government, Lands Department, [5 m DTM](https://www.landsd.gov.hk/en/spatial-data/open-data/kf_dtm.html), HK 1980 Grid, HKPD, ±5 m accuracy. Vegetation and raised structures can appear in it. HQ position from the [HKO station list](https://www.hko.gov.hk/en/cis/stn.htm), 22°18′07″ N 114°10′27″ E, projected to EPSG:2326. York terrain contains OS data © Crown copyright and database right 2026, [OS Terrain 50](https://osdatahub.os.uk/downloads/open/Terrain50), July 2026, 50 m grid, British National Grid, ODN. Contains Environment Agency information © Environment Agency, licensed together with OS open data under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

To verify the committed extract, run `python3 source/verify-cities.py INPUT` against a local folder with the following unmodified source data. The verifier never downloads data or writes the extract unless you pass `--write`.

- Save the [Hong Kong terrain grid](https://www.landsd.gov.hk/landsd_psi_data/SMO/data/Whole_HK_DTM_5m.zip) as `HKdtm.zip` and extract `SE55.asc` and `SE65.asc` from the OS release. Use `pdftotext -layout` on the December 2023 HKO monthly summary to produce `hko.txt`.
- Save the two EA reading responses as `L2471read` and `L2404read`. Replace the URL suffix `/readings.json?date=2015-12-26` with `.json` for the respective `L2471meta` and `L2404meta` files. Save the [Foss](https://environment.data.gov.uk/flood-monitoring/id/stations/L2471.json) and [Ouse](https://environment.data.gov.uk/flood-monitoring/id/stations/L2404.json) station metadata as `uk3` and `uk4` for the datum check.

The four scene tools work on the active city. Hong Kong and York edits require the matching `caseCity`, accept the boolean `useGauges`, use minute 0–120 and cell 1–28, and reject incompatible settings. Model controls do not grant permission to read an archive. The two historical sources for each city remain independent of the simulated timeline.

## Reading the evidence

The initial FloodNet clue is already in the case file. Only approved archive receipts count toward a cross-site answer. The peak gap in the chat panel uses the two verified records from the current turn. Removing Water clears that comparison. The local model can still use its separate bundled inputs.

**Compare 2023** asks for both events. Open **Evidence** to see the local timestamps, signed order, observations, calculations, a hypothesis and unresolved questions. In 2024 the street sample came first by 76 seconds. In 2023 the bay sample came first by 805 seconds. Only complete pairs appear. Neither offset is a travel time. Preliminary calculations can appear during synthesis and disappear if a reply fails.

Try asking **How deep did the water get on Beach 84th?**, then **Which record would help check for a blockage?** The model chooses tools and explains the evidence. The app checks archive claims against this turn’s receipts, including the station, date, units, sample time and reading. It can correct one sentence while preserving an explanation or next step. A labeled app calculation supplies peak comparisons. Hong Kong and York use separate source excerpts. The local simulation cannot establish an observed peak order.

For a focused question try **How many street readings exceeded 50 cm before 10 am?** or **What was the second highest street reading before 10:54?** Ranking uses distinct values and lists tied times. For a joint counterfactual ask **Omit street sample #18 and bay sample #21 together. Does the peak order change?** The app computes this on a fresh copy with both observations removed. The 2023 summaries cannot support these operations. The parser covers specific English and Chinese forms and can request clarification. Review the reported scope, especially when combining dates and filters.

The [optional gauge](archive-kit/agent/README.md) offers sample coverage with consent. For the same site, date and units, equal depths at different peak times conflict. Missing coverage permits at most partial agreement. Matching endpoints and sample count do not guarantee identical samples or establish authenticity. A different site stays separate.

High bay water can suppress gravity drainage. The model has no reverse flow through pipes. Direct coastal exchange is separate. Drain capacity applies across the district and the model has no field calibration. Do not use this illustration to diagnose a blockage or make safety decisions.

One Drop applies an English and Chinese wording check to final chat text before display and updates the corresponding chat history. When it detects an unsupported cause, it labels the intervention. A refused or unavailable archive triggers a stricter rebuild using only successful current receipts. The original model output may still appear in the runtime’s technical trace. This is a limited rule-based check. It can miss claims or flag correct language. Check the original records.

## Test the experience

The [optional first-visit study](https://onedrop-nyc.pages.dev/trial) uses a before/after quiz and self-reported tasks. The form never submits results to a server. Volunteers can keep or manually share their anonymous JSON. Open [trial/analyze.html](trial/analyze.html) locally in a browser to review exported files. Instructions and limitations are in [trial/README.md](trial/README.md).

On a slow connection, the records panel shows which requests are still waiting. Cancel an individual read or choose **Retry missing** when the other requests finish. A manual retry keeps the records that already arrived. Individual record reads have a 20-second limit. A full AI investigation can take longer.

With **Ask AI**, each approved archive shows a short reading from its public record while the other agents finish. These readings belong to the current question. A declined or unavailable archive contributes no preview. The final answer replaces the waiting state. Expand the archive count to inspect each reply. The elapsed time to the first valid record is separate from the final answer time. A manual read after a timeout can fill the local view without changing the AI answer or its citations.

If an approved source fails to return a record, choose **Read** next to its name to open the evidence directly. This only reads the missing file. It does not grant new AI access, contact the model or change its earlier answer. A declined source has no recovery shortcut.

For a device trial, open [the frame counter](https://onedrop-nyc.pages.dev/?trial=1) and tap **Measure FPS** while walking for ten seconds in Queens. It counts scene draws on this device and sends no measurements. Switching cases or hiding the page interrupts the trial.

## Local build

Use Node.js 22 or later, npm, and Python 3. From the repository root run:

```sh
npm ci --prefix source
npm run build --prefix source
npm test
npm start
```

Visit `http://127.0.0.1:49731/` with ports `49731–49735` available. The local five-site build supports manual investigation without a key; AI uses the provider settings in your browser. Do not commit keys or share sensitive questions. For a standalone offline scene, open `One-Drop-Lab.html` after building.

Run `npm run release` to build five production trees under `dist/` (this does not deploy them). The public guest router uses a private Cloudflare service binding; this repository contains no provider credentials.

After the release build, verify the static tables with `node --test deploy/reader.test.mjs`. For the playground, sampling and offline print checks run `node source/study.browser.cjs`. For the full browser suite run `node source/release.browser.cjs` with Playwright Chromium installed or `CHROME_BIN` pointing to Chromium. The default suite serves the compiled files in an isolated browser and simulates model calls. Use `--city-only` to check draft and evidence isolation, or `--trial-only` for cancellation, selective retry and the frame counter. The separate `--live` mode uses the public model and records both functional results and the stricter four-request overlap target.

Run `node source/release.browser.cjs --speed-only` to exercise the compiled investigation with a scripted model and a 350 ms delay on each archive configuration file. Add `--phone` for a 390 × 844 viewport. This verifies that the three files per site start together after consent, each is fetched once, all four readings are visible during synthesis and withdrawal clears the conversation. Set `RELEASE_REPORT` to save the trace at a chosen path. Timings start at the first model request and include consent. Scripted runs do not measure hosted model performance.

Run `node source/release.browser.cjs --entry-only` to check first visits at four viewport sizes. It verifies the choice between reading and asking, an editable draft, the visible input and the absence of automatic grants.

Run `node source/trial.browser.cjs` to exercise consent, export and local analysis with synthetic input.

After a visitor approves a named archive, the production investigator overlaps its read-only catalog handshake with the three metadata requests. The catalog stays separate until its origin, network, manifest and one read-only action match. The SDK opens a fresh execution frame for each action. The waiting panel shows preliminary comparisons from validated receipts, including sampling limits. The 15-second goal runs from Send to a complete answer, including consent and reconnects. The waiting panel shows elapsed time. Choose **Explore map** to leave it running, or **Inspect** to browse current readings, rainfall coverage and mapped inlet IDs locally. The Ask button shows progress and signals when a reply is ready. The app links successful archives from the current turn and removes unsupported attributions and empty source headings. Pattern checks can miss unfamiliar wording.

Run `node source/bridge-cache.browser.cjs` to exercise the official action client across two loopback origins with ordinary browser caching and a simulated 100 ms delay per response. The archive bridge packages its static manifest, adapter and SDK in one hash-checked document that the browser can reuse for up to 60 seconds. Every read fetches a fresh record, uses a separate frame and requires a new receipt. This test does not measure model latency or invoke a model.

After rebuilding the offline page, run `node source/case-lab.browser.cjs` for both 3D districts at desktop and phone sizes. The model checks run with `node --test source/basin.test.mjs`.

Run `node source/release.browser.cjs --bridge-test` to delay the Hong Kong infrastructure bridge beyond its connection deadline. A transient failure must recover automatically. A persistent failure must keep the other record and allow a manual read without changing the agent reply count. Each site gets at most one extra handshake and one independent retry for a transient configuration GET per investigation. A pending handshake can finish while its backup connects. The four-site guide starts a standby catalog after 2.75 seconds on a distinct cache key. Other connections wait 4.5 seconds. Only the first ready frame may receive a request. The first metadata deadline is 10 seconds. An executed action or model request is never replayed by this mechanism. The optional fallback window expires after 12 seconds.

An explicit request naming City Records and Infrastructure for the latest Beach 84th reading before an EDT cutoff on 20 Sep 2024 and the inlet IDs uses two parallel archive agents. Each still needs permission. The app computes the requested answer from both current receipts after the agents reply. Reversible field trials use the same approach with Atmosphere and Infrastructure. These bounded cases skip a redundant host model call. Other free-form questions retain open source selection.

## Adapting the investigation

Use the public record examples in `agent/data/` as fixtures. For each new case keep a source URL, location, unit, timestamp, and datum; derive summaries from original samples and retain the sampling interval. `source/records.py` generates the four archives. Adjust validation counts and time windows in `source/network.js` and evidence comparisons in `source/summary.mjs` for new data. Test a missing station and revoked consent before enabling a new origin.

**Hong Kong and York investigations.** The unedited **Ask both archives** question selects only the two relevant agents. Changing the draft disarms the shortcut. Each approved publisher sends its compact public case in the `X-One-Drop-Case` response header with discovery. The fresh SDK action on that origin checks the exact release, caller, case and one-use data before issuing a receipt. A missing header uses the usual publisher fetch. Changed bytes fail closed. Each responding agent evaluates its evidence and recommends a follow-up in one model call. The investigator joins current verified records and renders only recognized suggestions. No third model call is required. Manual records and the local simulator cannot supply a missing reply.

Run `node source/release.browser.cjs --city-check` against the built sites with `RELEASE_REPORT` pointing to a local JSON file. This offline check replays individual network and model delays from aa14797. It also checks missing or altered data, refusal and edited drafts. Replays do not measure current production latency.

**Parallel transfer in the four-site guide.** The consent card explains that Allow starts a fresh public file download alongside discovery. Only a new approval for the unedited guide enables this. The browser requests `/record.json` once from that archive, without credentials, referrer, redirects or cache reuse. Each publisher allows the investigator origin to receive the file and provides an integrity pin at build time. The SDK still checks the catalog and executes `read_record` in the archive's own frame. Only that action receives the file through the SDK's private data channel. It verifies the publisher's own digest before sending a receipt. A failed transfer or a mismatched release cannot supply evidence. Withdrawal aborts a pending transfer and clears its slot. The app cannot recall a request already sent. Other questions and remembered grants keep the action's normal same-origin fetch.

Run `node source/release.browser.cjs --guide-check` after the static build for an offline delay replay, changed-file refusal and withdrawal during a pending download. These checks intercept network traffic and simulate the model. The elapsed time includes approval and all four replies. This replay is a regression test, not a public latency guarantee.

**How the guide works.** The unedited **4-site guide** draft uses an explicit four-site plan. After Send, the SDK asks permission for each archive. After consent, City Records and Water can each show one published sample while their agents work. These previews use the existing manifest response, expire on access changes and appear only if the release matches. They never count as agent replies or enter the answer. The app shows validated records as they arrive. Up to four archive agents analyze their own records in parallel and suggest a next test. The guide ranks their eligible suggestions by vote and calculates the answer from the current receipts locally. Ties follow the menu order. A suggestion never triggers a new request. The timing check compares the observed gap against the actual bay cadence. A proposed challenge waits for your approval. Edit the question or open Ask AI to let the agent choose its tools instead.

**Reproducing a claim.** Teachers, students and data journalists can check the date, station, time window and quantity against the current replies. The 29 Sep 2023 event has summary peaks only. No individual omission is possible on that date. The regression suite includes 100 independently written bilingual questions, synthetic model drafts, missing permissions and additional time windows. These checks measure software behavior. They provide no evidence about human learning outcomes.

Each of the five websites exposes a specialized Agentic Web agent (`investigation`, `city_records`, `water`, `atmosphere`, `infrastructure`). The investigator accepts four named peers; arbitrary remote websites remain outside this deployment's trust boundary.

For an isolated two-station example, see [comparePeaks](source/case-template.mjs) and its [test](source/case-template.test.mjs), which compare timestamped samples across UTC offsets without mixing elevation and depth.
