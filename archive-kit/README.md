# Add an archive or agent

For a separate service that can also participate in a reviewed AI comparison, see the [read-only agent guide](agent/README.md). It supports a Queens record or a street-depth station in a different city. The instructions below cover the original file-only option.

## Publish a data archive

Host the two JSON files here at the root of a public HTTPS site. Keep the hidden .well-known directory. Serve JSON as application/json, without redirects, with Access-Control-Allow-Origin set to * on both files. Set peak to your sampled maximum for this exact FloodNet sensor on the local date, in centimetres. The example uses the NYC Open Data [FloodNet record](https://data.cityofnewyork.us/d/aq7i-eu5q).

In New York open Network → Add an archive or agent → Data file. Enter the origin, discover, then approve the read. Try https://onedrop-street.pages.dev. A different value is flagged without overwriting evidence. Removal clears the temporary result. A host can see the visitor's network address. No third-party scripts or agents are loaded. The four execution peers stay closed.

## Try a disagreement from a separate site

An independent maintainer needs only Node 22, [generate.mjs](generate.mjs) and a JSON array of readings. No One Drop checkout, token or model is needed. The included [synthetic readings](synthetic.json) deliberately disagree with the historical maximum. Keep them in a test environment.

```sh
node generate.mjs synthetic.json test-archive
```

Serve the two output files from the root of a separate HTTPS origin with the headers above. For example, in a static host that supports a `_headers` file put the following in that file in the output directory.

```text
/*
  Access-Control-Allow-Origin: *
  Content-Type: application/json
```

1. Enter the origin in **Network → Add an archive or agent → Data file**. Discover reads only the format declaration.
2. Approve the read. The sample maximum is 39.5 cm. A conflict should appear beside the 42.29 cm reference. Neither value changes the investigation or enters the agent's conversation.
3. Remove the result. For real use replace the input with the complete set of independently checked readings, regenerate into a fresh directory and document provenance at your host. The generator checks sensor, date, explicit EDT offset, unique timestamps and value range. It cannot establish completeness, authenticity or calibration.

Only the two generated files need to be public. A different sensor, date, unit or file path is intentionally unsupported in version 1.
