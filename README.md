# One Drop · New York, Hong Kong and York

[Explore the live investigation](https://onedrop-nyc.pages.dev/) · [Sources and licenses](NOTICE.md)

**One question, four independent public records. Each source is reviewed before it is read.**

On September 20, 2024, a street sensor on Beach 84th Street in Queens recorded **56.01 cm** of water while JFK Airport reported only a **trace** of rain. One Drop is a live 3D flood investigation across **five independently published Agentic Web sites** — an investigator plus four specialized public-archive agents — built so coastal residents, local journalists, and educators can test urban-flood explanations against primary data without confusing a model with evidence.

## 90-second walkthrough (live site, no key needed)

1. **Test a physical hypothesis in 3D** — Open [One Drop](https://onedrop-nyc.pages.dev/), click **Ask AI**, expand **Scene command**, and run `10:54 rain 85 tide 25 shift +60 86th cutaway`. Moving the rain peak an hour later changes simulated depth on Beach 86th Street from **37.0 cm to 1.3 cm** at 10:54 EDT. Click **Undo** to restore the previous view.
2. **Interrogate four independent archive agents with consent** — In **Ask AI**, click the starter prompt (or type your own question) and approve each archive card (`City Records`, `Water`, `Atmosphere`, `Infrastructure`). Each archive runs on its own origin and returns timestamped values, units, and explicit limits (76 s between peak samples across a 6-minute bay gauge cannot prove travel time; 10 mapped inlets cannot prove a blockage).
3. **Withdraw one source and watch conclusions narrow** — Click **Withdraw Bay** (or open **Network** → **Remove all**). Dependent peak comparisons and conversation memory clear immediately; declining re-access forces the investigator to state what evidence is missing.

## Explore further

- **Model-free comparison & 2023 counterexample** — Click **Read 4 archives ↗** in the top bar (or **Read 4 sites · no AI** inside **Ask AI**) to load all four public records directly, then expand the **September 29, 2023** record: JFK logged **204.5 mm** of rain, yet Beach 84th peaked lower (**42.29 cm**). Airport precipitation cannot establish local rainfall.
- **Walk & Test here** — Zoom with wheel/pinch between district, street, cutaway, and four layers. Walk with `WASD` (`Shift` to run, `F` to follow, or tap a destination) and click **Test here** to inspect the nearest mapped inlet and compare district drainage at the exact same cell and minute. On the dry default scene, **Apply storm test** loads the reference storm (`85 mm/h` rain, `+25 cm` bay) with reduced district drainage so the effect is visible in 3D, and **Undo** restores the dry state cleanly.
- **Switch cities (Hong Kong & York)** — Use the city selector beside the title. In **Hong Kong**, switch **Below ground** to compare the September 2023 Observatory rainfall record with the drainage briefing. In **York**, choose **Open gate** or **Keep shut** before reading the 2015 Foss Barrier river levels and official inquiry. Both illustrated cases use paired archive agents and keep the Queens simulation separate.
- **Data-only external archive (`Add an archive`)** — Open **Network** in New York, click **Add an archive**, and test the [archive kit](archive-kit/README.md). Discovery asks consent before reading a fixed JSON comparison value; no third-party code runs.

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

## Adapting the investigation

Use the public record examples in `agent/data/` as fixtures. For each new case keep a source URL, location, unit, timestamp, and datum; derive summaries from original samples and retain the sampling interval. `source/records.py` generates the four archives. Adjust validation counts and time windows in `source/network.js` and evidence comparisons in `source/summary.mjs` for new data. Test a missing station and revoked consent before enabling a new origin.

Each of the five websites exposes a specialized Agentic Web agent (`investigation`, `city_records`, `water`, `atmosphere`, `infrastructure`). The investigator accepts four named peers; arbitrary remote websites remain outside this deployment's trust boundary.

For an isolated two-station example, see [comparePeaks](source/case-template.mjs) and its [test](source/case-template.test.mjs), which compare timestamped samples across UTC offsets without mixing elevation and depth.
