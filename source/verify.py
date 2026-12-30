"""Validate map records against original snapshots in a local WGS84 tangent plane."""
from pathlib import Path
from math import pi, cos, sin, radians, dist
import gzip, json, hashlib
base=Path(__file__).resolve().parent
raw=lambda name:json.loads((base/'map-input'/(name+'.json')).read_text())
d=json.loads((base/'district.json').read_text())
v=json.loads((base/'observations.json').read_text())['points']
app=(base.parent/'One-Drop-Lab.html').read_bytes()
assert len(v)==52 and all(a[0]<b[0] for a,b in zip(v,v[1:]))
assert max(v,key=lambda p:p[1])==['10:28:44',56.01]
assert len({b['id'] for b in d['lots']})==43 and len(d['inlets'])==10
assert b'2nf0xc' not in app and b'Q-beach-84-st-0me680' in (base.parent/'Field-Atlas.html').read_bytes()
assert len(gzip.compress(app))<5_000_000
print('HTML',len(app),'bytes | gzip',len(gzip.compress(app)),'bytes')
print('SHA256',hashlib.sha256(app).hexdigest())
print('52 strictly ordered readings | peak 56.01 cm at 10:28:44 | 43 footprints | 10 inlets')
lat=radians(40.59136)
a=6378137
e=0.0066943799901413165
r=1-e*sin(lat)**2
sx=a*cos(lat)/r**.5*pi/180
sy=a*(1-e)/r**1.5*pi/180
def xy(p):return ((float(p[0])+73.80996)*sx,(float(p[1])-40.59136)*sy)
src={p['unitid']:xy([p['longitude'],p['latitude']]) for p in raw('catchnear')}
checks={k:dist(p,src[k]) for k,p in d['inlets'].items()}
roads=raw('roads')
drive={tuple(p) for n,w,points in d['lines'] if n=='BCH CHANNEL DR' for p in points}
for n in ['BCH 84 ST','BCH 85 ST','BCH 86 ST']:
 points={tuple(p) for name,w,line in d['lines'] if name==n for p in line}
 # Beach 84th crosses the main road at two separate centerline endpoints.
 shared=drive&points
 assert shared
 for p in shared:
  def nearest(name):
   return min(dist(p,xy(c)) for row in roads if row.get('full_street_name')==name for line in row['the_geom']['coordinates'] for c in line)
  checks[str(n)+str(p)]=max(nearest(n),nearest('BCH CHANNEL DR'))
shore=raw('coast')[0]['the_geom']['coordinates'][0]
for q in [(-78,74),(-113,44),(-132,82)]:
 p=min((p for water in d['water'] for p in water[0]),key=lambda p:dist(p,q))
 assert dist(p,q)<7
 checks['Coast '+str(p)]=min(dist(p,xy(c)) for c in shore)
assert max(checks.values())<2
print(len(checks),'inlet, street joint, and shoreline checks | maximum import difference %.3f m'%max(checks.values()))
print('This checks projection and transfer from the provided coordinates, not physical survey accuracy.')
from records import records
rec=records()
assert max(rec['bay']['points'],key=lambda row:row[1])[0]=='10:30:00'
print('Source cross-check | 52 FloodNet depths, 51 approved USGS readings, 301 forcing points, JFK T flag, 10 NYC DEP IDs')
