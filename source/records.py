"""Rebuild four station documents from public extracts. No network calls."""
from pathlib import Path
from datetime import datetime, timedelta, timezone
import json
from html import escape
root=Path(__file__).resolve().parent
def read(name):return json.loads((root/name).read_text())
def records():
 raw=read('map-input/records.json')
 east=timezone(timedelta(hours=-4))
 e=raw['street']
 assert e['sensor_id']=='Q-beach-84-st-0me680'
 start=datetime.fromisoformat(e['flood_start_time']).replace(tzinfo=timezone.utc).astimezone(east)
 assert start.date().isoformat()=='2024-09-20'
 times,depths=[json.loads(e['flood_profile_'+k]) for k in ['time_secs','depth_inches']]
 assert len(times)==len(depths)==52
 street=[[(start+timedelta(seconds=t)).strftime('%H:%M:%S'), round(h*2.54,2)] for t,h in zip(times,depths)]
 assert street==read('observations.json')['points']
 bay=[]
 archived=read('map-input/inwood.json')
 for p in sorted(raw['bay'],key=lambda p:p['time']):
  assert (p['monitoring_location_id'],p['parameter_code'],p['unit_of_measure'],p['approval_status'])==('USGS-01311850','62620','ft','Approved')
  dt=datetime.fromisoformat(p['time']).astimezone(east)
  assert dt==start.replace(hour=8,minute=30,second=0,microsecond=0)+timedelta(minutes=6*len(bay))
  assert [p['time'],float(p['value'])]==archived[len(bay)]
  bay.append([dt.strftime('%H:%M:%S'),round(float(p['value'])*.3048,5)])
 assert len(bay)==len(archived)==51
 mesh=read('mesh.json')
 for i,h in enumerate(mesh['forcing']):
  a=i//6
  assert abs(h-((6-i%6)*bay[a][1]+(i%6)*bay[min(50,a+1)][1])/6)<1.1e-5
 r=raw['rain']
 assert r['DATE']=='2024-09-20' and r['STATION']=='USW00094789' and r['PRCP_ATTRIBUTES'].split(',')[0]=='T'
 basins=sorted(read('district.json')['inlets'])
 assert len(basins)==10 and set(basins)<={c['unitid'] for c in read('map-input/catchnear.json')}
 return dict(street={'points':street},bay={'points':bay},rain={'trace':True},drain={'ids':basins,'verified':False})
def write_stations():
 out=root.parent/'stations'
 out.mkdir(exist_ok=True)
 tpl=(root/'station.html').read_text()
 meta={
 'street':('City Records','Beach 84th Street','FloodNet  ·  NYU & CUNY','Street depth in cm','52 samples at one sensor. Gaps are unsampled time. The record cannot show the depth on another street.','neardata','#126860'),
 'bay':('Water','Inwood, Jamaica Bay','USGS  ·  01311850','Elevation in m NAVD88','51 readings, six minutes apart. This gauge is outside the neighborhood. Its elevation cannot be compared directly to a street depth.','observed','#245380'),
 'rain':('Atmosphere','JFK Airport','NOAA  ·  USW00094789','Daily precipitation','The T flag means trace precipitation on the local calendar day. The airport did not measure the weather at the street corner.','rain','#866134'),
 'drain':('Infrastructure','Rockaway Peninsula','NYC DEP  ·  catch basins','Mapped inlets','These inventory IDs locate inlets in the selected district. Records may postdate the event. Connections, blockage and historical capacity are unknown.','catchnear','#9f4b30')}
 for key,payload in records().items():
  name,loc,by,unit,detail,src,color=meta[key]
  storm=read('map-input/storm-20230929.json').get(key)
  comparison=''
  if storm:
   if key=='rain':
    value=str(storm['mm'])+' mm at JFK over the calendar day'
    payload['comparison']={'mm':storm['mm']}
   else:
    at,peak=max(storm['points'],key=lambda r:r[1])
    payload['comparison']={'at':at,'value':peak,'n':len(storm['points'])}
    value=f"{peak} {'cm' if key=='street' else 'm NAVD88'} at {at} EDT · {len(storm['points'])} samples"
    first,last=storm['points'][0][0],storm['points'][-1][0]
    payload['comparison'].update(first=first,last=last)
    if key=='bay':value+=' · 05:36–11:30 morning window'
   comparison='<details><summary>29 Sep 2023 · Storm comparison</summary><p>'+escape(value)+'</p><a href="'+escape(storm['url'])+'" target="_blank" rel="noreferrer">Comparison source ↗</a></details>'
  fields=dict(key=key,name=name,place=loc,by=by,unit=unit,detail=detail,url=read('map-input/records.json')['queries'][src],color=color)
  cases={c:v[key] for c,v in read('cases.json').items() if key in v}
  for c,v in cases.items():
   comparison+='<details><summary>'+('Hong Kong · 2023' if c=='hk' else 'York · 2015')+'</summary><p>'+escape(v['text']+' '+v['limit'])+'</p><a href="'+escape(v['url'])+'" target="_blank" rel="noreferrer">'+escape(v['source'])+' ↗</a></details>'
  data=root.parent/'agent/data'
  data.mkdir(parents=True,exist_ok=True)
  (data/(key+'.json')).write_text(json.dumps(dict(**fields,cases=cases,payload=payload,comparisonURL=storm['url'] if storm else None),indent=2,ensure_ascii=False)+'\n')
  page=tpl.replace('@comparison@',comparison).replace('@payload@',json.dumps(payload,separators=(',',':')).replace('<',r'\u003c'))
  for k,value in fields.items():page=page.replace('@'+k+'@',escape(value))
  (out/(key+'.html')).write_text(page)
if __name__=='__main__':print({k:len(d.get('points',d.get('ids',d))) for k,d in records().items()})
