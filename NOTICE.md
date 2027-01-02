# Credits and reuse

The root MIT license covers original One Drop code. Third-party software and public records retain their respective terms.

- [Cognizant Agentic Web](https://github.com/cognizant-ai-labs/agentic-web/tree/c1083748806d7c1d84fea06e85142630c39f73cb) compiler, templates and browser runtime in agent/vendor, Apache 2.0. See agent/vendor/LICENSE, runtime/LICENSE.txt and runtime/README.md. Production builds bundle and minify the runtime entry points with esbuild. The production lab bundle adds a module-scoped adapter in agent/discovery.mjs to overlap the three configuration GETs for each approved archive. The original runtime still parses and validates the responses. The adapter leaves the vendored files and the page's global fetch untouched.
- Three.js r180, MIT, see source/LICENSE. Geist and Newsreader fonts, SIL Open Font License, see source/fonts.
- [FloodNet](https://data.cityofnewyork.us/d/aq7i-eu5q), NYU and CUNY, event depths from sensor Q-beach-84-st-0me680. [USGS Inwood](https://waterdata.usgs.gov/monitoring-location/USGS-01311850/) observed water levels, NAVD88. [NOAA daily summaries](https://www.ncei.noaa.gov/access/search/data-search/daily-summaries), JFK USW00094789.
- [NYC Open Data](https://opendata.cityofnewyork.us/) building footprints, street geometry, shoreline, sidewalks and DEP inlet inventory. [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) terrain. Source queries and dates are retained in source/map-input and agent/data.

This educational case uses illustrative buildings, drainage connections and characters. Do not use the model for warnings, navigation or engineering decisions.

## Illustrated cases

The two illustrations in source/plates are original renderings. The historical summaries draw on the [Hong Kong Observatory September 2023 report](https://www.hko.gov.hk/en/wxinfo/pastwx/mws2023/mws202309.htm) and the [8 September government briefing](https://www.info.gov.hk/gia/general/202309/08/P2023090800724.htm). The [Observatory photographs](https://www.hko.gov.hk/en/publica/tc/tc2023/figure346.html) are linked at source. The illustrations and storage experiment provide no operational advice.

## Kowloon flood survey

Zhiyong Long and H. F. Duan (2025), [Maximum Flood Depth Survey Data for Hong Kong Kowloon (September 7-8, 2023) and Maximum simulated depth](https://doi.org/10.5281/zenodo.15226732), version 2, Zenodo, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). One Drop selects 25 observations in the Wong Tai Sin map window, retains source IDs, converts metres to centimetres and projects and rounds coordinates to local Hong Kong 1980 Grid metres. Summary statistics, distances and the map are calculated by One Drop. The dataset retains its own licence. The MIT licence applies to the code.
