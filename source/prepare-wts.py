"""Recreate the Wong Tai Sin teaching mesh. See the public README for sources."""
import base64, json, math, sys, zipfile
from pathlib import Path
import pyogrio as ogr
import shapely as sh

from pyproj import Transformer

source = Path(sys.argv[1])
target = Path(__file__).with_name('wts.json')
west, south, east, north = bounds = 837400, 821950, 838600, 823050
window = sh.box(*bounds)
offset = (838000, 822500)
to_local = Transformer.from_crs(4326, 2326, always_xy=True).transform

def xy(x,y):
    return [round(x-offset[0],1),round(y-offset[1],1)]

def line(g,closed=False):
    return [xy(x,y) for x,y,*_ in list(g.coords)[:(-1 if closed else None)]]

# Grid centres, north to south. Heights are integral m HKPD.
with zipfile.ZipFile(source/'HKdtm.zip') as z:
    f = z.open('Whole_HK_DTM_5m.asc')
    h = {k.decode():float(v) for k,v in (f.readline().split() for _ in range(6))}
    assert h['cellsize']==5 and h['xllcorner']==h['yllcorner']==799997.5 and h['nrows']==9601
    heights = []
    for j,row in enumerate(f):
        n = 848000-j*5
        if n>north:continue
        if n<=south:break
        for v in row.split()[(west-800000)//5:(east-800000)//5]:
            assert 0<=float(v)<=255 and float(v).is_integer()
            heights.append(int(float(v)))
    assert len(heights)==240*220
roads = []
for feature in json.loads((source/'roads').read_text())['features']:
    geom = sh.geometry.shape(feature['geometry'])
    if not sh.box(114.18,22.33,114.21,22.36).intersects(geom):continue
    attr = feature['properties']
    name = attr['ENGLISHSTREETNAME'] or ''
    for segment in sh.get_parts(sh.transform(geom,to_local,interleaved=False).intersection(window)):
        if segment.length<1:continue
        roads.append([name.title(),attr['STREETTYPE']=='Main Road',line(segment.simplify(.35))])
meta,_,geometries,fields=ogr.raw.read(source/'urban.gpkg',layer='Building',bbox=bounds)
assert meta['crs']=='EPSG:2326'
lots=[]
for data,vals in zip(geometries,zip(*fields)):
    attrs=dict(zip(meta['fields'],vals))
    if attrs['Status']!='Active' or attrs['BuildingBlockType'] not in ('Tower','Podium'):continue
    base,top=map(float,(attrs['BaseHeight'],attrs['TopHeight']))
    surveyed=math.isfinite(base) and math.isfinite(top) and 0<top-base<260 and base>=0
    for b in sh.get_parts(sh.make_valid(sh.from_wkb(data)).intersection(window)):
        if b.area<18 or b.geom_type!='Polygon':continue
        b=b.simplify(.6)
        rings=[line(c,True) for c in [b.exterior,*b.interiors]]
        lots.append([round(base,1) if surveyed else None,round(top,1) if surveyed else None,attrs['BuildingBlockType']=='Podium',rings])
result=dict(grid=base64.b64encode(bytes(heights)).decode(),roads=roads,lots=lots)
data=json.dumps(result,separators=(',',':'),allow_nan=False)+'\n'
if sys.argv[2:]==['--write']:target.write_text(data)
else:assert not sys.argv[2:] and target.read_text()==data
print(len(heights),'elevations',len(roads),'road segments',len(lots),'footprints',sum(b[0] is not None for b in lots),'height pairs')
