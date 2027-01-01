"""Re-extract the published samples from locally downloaded government releases.
See README for file names. This performs no network requests.
"""
from pathlib import Path
from argparse import ArgumentParser
import datetime as dt
import json, re, zipfile
parser = ArgumentParser()
parser.add_argument('folder', type=Path)
parser.add_argument('--write', action='store_true')
root = Path(__file__).resolve().parent
args = parser.parse_args()
data = args.folder

def survey(stream, x, y, step, left, north, width):
    header = {}
    for _ in range(6 if step == 5 else 5):
        key, val = stream.readline().decode().split()
        header[key.lower()] = float(val)
    assert (header['xllcorner'],header['yllcorner'],header['cellsize']) == (x,y,step)
    start = int(header['nrows']) - round((north-y)/step)
    col = round((left-x)/step)
    assert 0 <= col <= header['ncols']-width and 0 <= start <= header['nrows']-48
    rows = []
    for i,line in enumerate(stream):
        if i < start: continue
        if i >= start+48: break
        row = [float(n) for n in line.split()[col:col+width]]
        assert len(row) == width and all(-5 < n < 150 for n in row)
        rows.append([int(n) if n.is_integer() else n for n in row])
    assert len(rows) == 48
    return rows

def levels(key):
    series = json.loads((data/(key+'read')).read_text())
    meta = json.loads((data/(key+'meta')).read_text())['items'][0]
    gauge = json.loads((data/('uk3' if key=='L2471' else 'uk4')).read_text())['items']
    assert meta['stationReference']==gauge['stationReference']==key
    assert meta['period']==900 and gauge['measures']['unitName']=='mAOD'
    start = dt.datetime(2015,12,26,18)
    rows = []
    for r in series['items']:
        t = (dt.datetime.fromisoformat(r['dateTime']) - start).total_seconds()/60
        if 0 <= t <= 120:
            assert r['quality']=='Good' and r['measure']['@id']==meta['@id']
            rows.append([int(t),r['value']])
    assert [t for t,v in rows]==list(range(0,121,15))
    s = meta['station']
    return dict(id=key, east=s['easting'], north=s['northing'], river=s['riverName'],
                url=series['meta']['@id'], values=rows)

# HKO December 2023 summary Table 5.1.4. Read the nested windows as
# published. The second hour on its own is a derived difference in the UI.
doc=' '.join((data/'hko.txt').read_text().split())
totals=[]
for hours, end in [(1,'24:00'),(2,'8 September 2023 01:00')]:
    match=re.search(r'Highest '+str(hours)+r'-Hour Total Rainfall \(All Months\) 7 September 2023 23:00 to ([\d.]+) mm '+end,doc)
    assert match
    totals.append([hours*60,float(match[1])])
assert totals==[[60,158.1],[120,201.0]]
with zipfile.ZipFile(data/'HKdtm.zip') as z:
    with z.open('Whole_HK_DTM_5m.asc') as stream:
        hk = survey(stream,799997.5,799997.5,5,835827.5,818227.5,64)
# 64 by 48 grid window across a National Grid tile boundary.
with (data/'SE55.asc').open('rb') as a, (data/'SE65.asc').open('rb') as b:
    left=survey(a,450000,450000,50,459000,452400,20)
    right=survey(b,460000,450000,50,460000,452400,44)
    york=[a+b for a,b in zip(left,right)]
out=dict(hk=dict(totals=totals,west=835827.5,north=818227.5,step=5,grid=hk),
         york=dict(foss=levels('L2471'),ouse=levels('L2404'),west=459000,north=452400,step=50,grid=york))
file=root/'site-surveys.json'
if args.write:
    file.write_text(json.dumps(out,separators=(',',':')).replace('],[','],\n[')+'\n')
assert json.loads(file.read_text())==out
print('Verified 2 HKO accumulation windows, 18 EA readings, 6144 national terrain cells.')
