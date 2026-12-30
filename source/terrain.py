"""Sample the elevation raster in its returned geotransform, not the requested bounds."""
import json,math,os
from pathlib import Path
import numpy as np,tifffile
from shapely.geometry import Polygon, Point,LineString,box
from shapely.ops import unary_union
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from datetime import datetime
os.chdir(Path(__file__).parent)
D=json.load(open('district.json'))
with tifffile.TiffFile('map-input/elevation.tif') as tif:
 grid=tif.asarray()
 m=tif.geotiff_metadata
 sx,sy,_=m['ModelPixelScale']; lon,lat=m['ModelTiepoint'][3:5]
def height(x,y):
 i=((lat-40.59136)-y/111060)/sy-.5;j=((x/84650-73.80996)-lon)/sx-.5
 a=map_coordinates(grid,[[i,i-1,i+1,i,i],[j,j,j,j-1,j+1]],order=1,mode='nearest')
 return round(float(np.median(a)),3)
nodes=[];edges=[];idmap={}
# Street segments share a cell at common endpoints. Only the street network exchanges runoff.
for name,w,pts in D['lines']:
 l=LineString(pts);n=math.ceil(l.length/8)
 for j in range(n+1):
  p=l.interpolate(j/n,normalized=True)
  k=round(p.x,2),round(p.y,2)
  x,y=k
  if k not in idmap:
   idmap[k]=len(nodes)
   nodes.append(dict(x=x,y=y,z=height(x,y),area=0,w=w,road=name,
    coast=False,k=0))
  i=idmap[k];node=nodes[i]
  node['area']+=w*l.length/n*(.5 if j in (0,n) else 1)
  node['w']=max(w,node['w'])
  if j:edges.append([prev,i])
  prev=i
tree=cKDTree(list(idmap))
for i,node in enumerate(nodes):
 x,y=node['x'],node['y']
 distance=min(math.dist([x,y],pt) for pt in D['inlets'].values())
 node['k']=round(.18+1.35*math.exp(-(distance/16)**2),3)
 node['area']=round(node['area'],2);node['catchment']=round(node['area']*4,2)
 # Hypothetical exchange at the north ends only, not an assertion of surveyed pipe connections.
 node['coast']=bool((node['road']=='BCH 85 ST' and y>35) or (node['road']=='BCH 84 ST' and y>91))
def idx(x,y):return int(tree.query([x,y])[1])
sites=[idx(-4,0),idx(-98,-17),idx(-144,-26),idx(-44,-99)]
# Surface overlay sampled in metres. Display mask ends at buildings and the district edge.
road=unary_union([Polygon(p[0],p[1:]) for part in D['roads'] for p in part])
walls=unary_union([Polygon(f['geo'][0][0]) for f in D['lots']])
zone=road.buffer(4.75).difference(walls.buffer(.16)).intersection(box(*D['bounds']))
pts=[];ids={}
for y in range(-111,111):
 for x in range(-155,35):
  p=Point(x,y)
  if not zone.covers(p):continue
  ds,ix=tree.query((x,y),k=2)
  ids[x,y]=len(pts)
  pts.append([x,y,int(ix[0]),int(ix[1]),round(ds[0]/(sum(ds)+1e-8)*100),round(p.distance(road)*100)])
# USGS archive value in ft NAVD88 at six-minute cadence. Interpolate the external boundary in time.
r=json.load(open('map-input/inwood.json'))
ts=[datetime.fromisoformat(t).timestamp() for t,h in r]
assert len(ts)==51 and all(b-a==360 for a,b in zip(ts,ts[1:]))
forcing=np.interp(np.arange(301),np.arange(0,301,6),[h*.3048 for _,h in r]).round(5).tolist()
json.dump(dict(nodes=nodes,edges=edges,sites=sites,forcing=forcing,pts=pts),open('mesh.json','w'),separators=(',',':'))
print(len(nodes),len(edges),len(pts),min(forcing),max(forcing))
for i in sites:print(i,nodes[i])
# A separate relief plate for the exploded view, sampled at 2 m. Negative water raster cells are masked.
land=unary_union([Polygon(p[0],p[1:]) for part in D['land'] for p in part])
raster=[]
for y in range(-111,111,2):
 for x in range(-155,35,2):
  raster.append(round(height(x,y)*100) if land.covers(Point(x,y)) else None)
json.dump(raster,open('relief.json','w'),separators=(',',':'))
