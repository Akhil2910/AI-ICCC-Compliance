# Simplifies them and writes data/districts.geojson and data/state.geojson. Prints ULBs whose listed district differs.
import pathlib;APP=pathlib.Path(__file__).resolve().parents[2]
import json,shapely,pyarrow.parquet as pq
from shapely.geometry import shape,mapping
r=pq.read_table('work/adm.parquet').to_pylist()
d=sorted([x for x in r if x['subtype']=='county'],key=lambda x:x['names']['primary'])
g=[shapely.make_valid(shapely.from_wkb(x['geometry'])) for x in d]
s=shapely.coverage_simplify(shapely.set_precision(g,1e-6),0.0003) if shapely.coverage_is_valid(g) else shapely.coverage_simplify(g,0.0003)
print('coverage valid',shapely.coverage_is_valid(g))
u=shapely.union_all(shapely.buffer(s,0.00002));u=shapely.Polygon(u.exterior) if u.geom_type=='Polygon' else max(u.geoms,key=lambda p:p.area)
u=shapely.simplify(u,0.0002)
def rnd(c): return [rnd(x) for x in c] if isinstance(c[0],(list,tuple)) else [round(c[0],5),round(c[1],5)]
def feat(n,p):
    m=mapping(p);return {'type':'Feature','properties':{'name':n},'geometry':{'type':m['type'],'coordinates':rnd(m['coordinates'])}}
names=[x['names']['primary'].replace('–','-') for x in d]
for f,fs in(('districts',[feat(n,p) for n,p in zip(names,s)]),('state',[feat('Telangana',u)])):
    t=json.dumps({'type':'FeatureCollection','features':fs},separators=(',',':'),ensure_ascii=False);open(APP/f'data/{f}.geojson','w').write(t);print(f,len(fs),len(t)//1024,'KB',[x['geometry']['type'] for x in fs][:3])
print(u.bounds,u.area*11850)
for f in json.load(open(APP/'data/ulbs.geojson'))['features']:
    p=f['properties'];c=shapely.make_valid(shape(f['geometry']));best=max(range(len(s)),key=lambda i:s[i].intersection(c).area)
    share=s[best].intersection(c).area/c.area
    if names[best]!=p['district'] or share<.97: print('CHECK',p['name'],'listed',p['district'],'map',names[best],round(share,2))
