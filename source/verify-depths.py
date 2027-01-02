"""Reproduce the City Records subset from Long & Duan, Zenodo v2. No network or writes."""
import csv
import hashlib
import io
import json
from decimal import Decimal
from pathlib import Path
import statistics
import sys

from pyproj import Transformer

def extract(raw):
    # Never substitute the paper's modeled column or the simulation raster.
    expected = '47c7f536b32464059d25e6d4660748196da62be328eb5d18e6d2f3c27d60f314'
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError('Expected the original validation CSV from Zenodo 15226732 v2')
    lines = io.StringIO(raw.decode('utf-8-sig'))
    next(lines)
    next(lines)
    rows = list(csv.DictReader(lines))
    assert [int(r['ID']) for r in rows] == list(range(1, 63))
    transform = Transformer.from_crs(4326, 2326, always_xy=True).transform
    selected = []
    for row in rows:
        # Published longitude and latitude treated as WGS84. Same HK80 window as prepare-wts.
        e, n = transform(float(row['Longitude']), float(row['Latitude']))
        if 837400 <= e <= 838600 and 821950 <= n <= 823050:
            cm = Decimal(row['Observed Maximum Water Depth (m)']) * 100
            assert cm == int(cm) and cm >= 0
            selected.append([int(row['ID']), round(e - 838000), round(n - 822500), int(cm)])
    assert len(set((x, y) for _, x, y, _ in selected)) == 22
    assert [r[0] for r in selected] == [*range(6, 30), 62]
    depths = [r[3] for r in selected]
    assert (min(depths), statistics.median(depths), max(depths)) == (12, 68, 212)
    return json.dumps(selected, separators=(',', ':'))

if __name__ == '__main__':
    data = extract(Path(sys.argv[1]).read_bytes())
    root = Path(__file__).resolve().parent
    street = json.loads((root / 'cases.json').read_text())['hk']['street']
    archive = json.loads((root.parent / 'agent/data/street.json').read_text())['cases']['hk']
    assert street == archive and street['maxima'] == data, 'Survey extract differs from source'
    print('Verified 62 rows, 25 in frame, 22 coordinate pairs, 12 / 68 / 212 cm (min/median/max)')
