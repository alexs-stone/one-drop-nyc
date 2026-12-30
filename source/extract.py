import json,os,math
from pathlib import Path
from shapely.geometry import shape,Polygon,box,Point,LineString
from shapely.ops import transform
# The coast indices and feature order below are tied to this specific export.
directory = Path(__file__).with_name('map-input')
def read(n):return json.loads((directory/(n+'.json')).read_text())
def xy(x,y):return (x+73.80996)*84650,(y-40.59136)*111060
def geo(r):return transform(xy,shape(r['the_geom']))
def coords(p):return tuple(round(z,2) for z in p)
W,S,E,N=-155,-111,34,110
b=box(W,S,E,N)
def poly(v):return Polygon([xy(*p) for p in v])
coast=read('coast')[0]['the_geom']['coordinates'][0]
land=poly(coast[2615:3055]+[[-73.8040,40.5850],[-73.818,40.5850]]).buffer(0).intersection(b)
inlets={r['unitid']:xy(float(r['longitude']),float(r['latitude'])) for r in read("catchnear") if b.contains(Point(xy(float(r['longitude']),float(r['latitude']))))}
lots=[(i,geo(r).geoms[0],r) for i,r in enumerate(read('lots')) if b.contains(geo(r).centroid)]
streets=[(r.get('full_street_name'),float(r.get('streetwidth',20))*.3048,geo(r)) for r in read('roads') if geo(r).intersects(b) and r.get('streetwidth')]
from shapely.ops import unary_union
import random
random.seed(583)
def polys(g):
 if g.is_empty: return []
 if hasattr(g,'geoms'):return [v for sub in g.geoms for v in polys(sub)]
 if g.geom_type!='Polygon' or g.area<.006:return []
 return [[[coords(p) for p in r.coords[:-1]] for r in [g.exterior,*g.interiors]]]
cut=box(-53,-112,-15,-92)
def layers(g):
 return [polys(g.difference(cut)),polys(g.intersection(cut))]
roads=unary_union([l.buffer(w/2,quad_segs=5) for _,w,l in streets]).intersection(land)
paths=unary_union([geo(r) for r in read('sidewalk')]).intersection(land).simplify(.08)
kerb=roads.buffer(.32,quad_segs=3).intersection(land)
data=dict(land=layers(land),water=polys(b.difference(land)),roads=layers(roads),kerb=layers(kerb),paths=layers(paths),bounds=[W,S,E,N],
 inlets={id:coords(v) for id,v in sorted(inlets.items())},lots=[],trees=[],lines=[])
for i,g,r in lots:
 m=g.minimum_rotated_rectangle
 q=list(m.exterior.coords)
 a=math.dist(q[0],q[1]);d=math.dist(q[1],q[2])
 j=int(a<d)
 ang=math.atan2(q[j+1][1]-q[j][1],q[j+1][0]-q[j][0])%math.pi
 data['lots'].append(dict(id='B'+str(i),geo=polys(g),area=round(g.area,1),year=r.get('construction_year'),h=round(float(r['height_roof'])*.3048,2),center=coords(m.centroid.coords[0]),a=round(ang,5),length=round(max(a,d),2),width=round(min(a,d),2),ratio=round(g.area/m.area,2)))
for n,w,l in streets:
 data['lines'].append([n,round(w,2),list(map(coords,l.intersection(b).coords))])
space=land.buffer(-2).difference(unary_union([roads.buffer(2),paths,*[g.minimum_rotated_rectangle.buffer(1) for i,g,r in lots],Point(0,0).buffer(9)]))
# A loose mixture of round tree canopies and low vegetation. Locations are scenery only.
for _ in range(2100):
 x,y=random.uniform(W,E),random.uniform(S,N)
 rad=random.uniform(1.7,3.7) if random.random()<.6 else random.uniform(.55,1.2)
 if y<-85 or (x>-77 and x<-6 and y>4 and random.random()<.7) or (-22<x<4 and -52<y<19 and rad>1.4): continue
 if space.contains(Point(x,y).buffer(rad*.8)) and all(math.hypot(x-a,y-c)>rad+d*.84+.45 for a,c,d in data['trees']):
  data['trees'].append(coords((x,y,rad)))
for k in ('land','roads','paths','kerb'):
 print(k,[len(v) for v in data[k]])
print(len(data["trees"]),len(lots),len(inlets))
Path(__file__).with_name('district.json').write_text(json.dumps(data,separators=(',',':')))
