"""Public, read-only compatibility check with a network-free snapshot mode."""
import argparse
import json
import math
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = "https://onedrop-nyc.pages.dev/open/v1/"


def check(snapshot=None):
    files = None
    if snapshot is not None:
        bundle = json.loads(Path(snapshot).read_bytes())
        if bundle.get("version") != 1 or not isinstance(bundle.get("files"), dict):
            raise ValueError("Expected a One Drop v1 snapshot")
        files = bundle["files"]

    def read(name):
        if files is not None:
            return files[name]
        request = Request(ROOT + name, headers={"User-Agent": "OneDropPublicReader/1.0",
                                                 "Accept": "application/json"})
        with urlopen(request, timeout=18) as response:
            if response.url != ROOT + name:
                raise ValueError("Unexpected snapshot location")
            return json.load(response)

    directory = read("tools.json")
    if directory.get("version") != 1 or directory.get("case") != "queens":
        raise ValueError("Unexpected tool directory")
    rows = read("evidence.json")["records"]
    if set(rows) != {"street", "bay", "rain", "drain"} or not all(
            row.get("name") and row.get("by") and row.get("url", "").startswith("https://")
            for row in rows.values()):
        raise ValueError("Incomplete archive sources")
    if rows["rain"].get("trace") is not True or len(set(rows["drain"]["ids"])) != 10:
        raise ValueError("Missing rain or inlet evidence")
    peaks = []
    for name, count in (("street", 52), ("bay", 51)):
        points = rows[name]["points"]
        times = [t for t, _ in points]
        if len(points) != count or times != sorted(set(times)) or not all(
                math.isfinite(v) and v >= 0 for _, v in points):
            raise ValueError("Incomplete sample series")
        peaks.append(max(points, key=lambda row: row[1])[0])
    if peaks != ["10:28:44", "10:30:00"]:
        raise ValueError("Observed peaks do not match the reference")
    if files is not None:
        for drain in range(0, 151, 5):
            table = read(f"drainage/{drain}.json")
            cells = table["depthCm"]
            if table["settings"]["drain"] != drain or len(cells) != 94 or any(
                    len(cell) != 301 or any(not math.isfinite(x) or x < 0 for x in cell)
                    for cell in cells):
                raise ValueError("Incomplete drainage table")
    pairs = read("peaks.json")["pairs"]
    trials = read("omissions.json")["trials"]
    if len(trials) != 103 or len(pairs) != 2 or pairs[1]["deltaSeconds"] != 805:
        raise ValueError("Incomplete comparison tables")
    omitted = next(r for r in trials if r["omitted"]["station"] == "street"
                   and r["omitted"]["time"] == "10:28:44")
    # Cell 82 at 10:54 EDT, 144 minutes after 08:30.
    depths = [read(f"drainage/{drain}.json")["depthCm"][81][144] for drain in (65, 30)]
    result = [len(rows), pairs[0]["deltaSeconds"], omitted["trial"]["deltaSeconds"], *depths]
    if result != [4, -76, 868, 44.2, 44.4]:
        raise ValueError("Snapshot does not match the published reference cases")
    return {"sources": result[0], "streetMinusBaySeconds": result[1],
            "withoutPeakSeconds": result[2], "modelDepthCm": depths}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--snapshot", help="Local snapshot JSON. Disables HTTP.")
    try:
        print(json.dumps(check(cli.parse_args().snapshot)))
    except (OSError, KeyError, ValueError, StopIteration, IndexError, TypeError, AttributeError) as exc:
        cli.exit(1, f"Reader check failed ({exc}). Check the input or use --snapshot.\n")
