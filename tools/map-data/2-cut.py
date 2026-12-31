# Cuts the OpenStreetMap part of Overture Maps to the 26 ULB boundaries. Needs pyarrow and shapely.
import json,os,collections,re,sys
import pathlib;APP=pathlib.Path(__file__).resolve().parents[2]
import pyarrow.parquet as pq,pyarrow.compute as pc,shapely
from shapely.geometry import shape
from shapely import STRtree
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
fc=json.load(open(APP/'data/ulbs.geojson'))['features']
polys=[shapely.make_valid(shape(f['geometry'])) for f in fc];codes=[f['properties']['code'] for f in fc]
for p in polys: shapely.prepare(p)
tree=STRtree(polys)
def rows(t):
    tb=pq.read_table(f'work/{t}.parquet');n=tb.num_rows
    osm=pc.equal(pc.struct_field(pc.list_element(tb['sources'],0),'dataset'),'OpenStreetMap');tb=tb.filter(osm)
    g=shapely.from_wkb(tb['geometry'].to_numpy(zero_copy_only=False))
    a,b=tree.query(g,predicate='intersects')
    s=tb.drop(['geometry','sources']).take(sorted(set(a.tolist()))).to_pylist();pos={i:k for k,i in enumerate(sorted(set(a.tolist())))}
    for i,j in zip(a.tolist(),b.tolist()):
        yield codes[j],polys[j],g[i],s[pos[i]]
def name(r):
    n=r.get('names') or {};p=n.get('primary') or ''
    if re.search(r'[^\x00-\u024f]',p): p=dict(n.get('common') or []).get('en','')
    return p.strip()
ROAD={'motorway':1,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'residential':5,'unclassified':5,'living_street':5,'service':6,'track':6,'unknown':6,'pedestrian':7,'path':7,'footway':7,'steps':7,'cycleway':7,'bridleway':7}
def ref(r):
    for x in r.get('routes') or []:
        m=re.sub(r'^NH-?\s*','',x.get('ref') or '')
        if (x.get('network') or '').startswith('IN:NH') and re.match(r'^\d',m): return 'NH '+m
    for x in r.get('routes') or []:
        if re.match(r'^SH ?\d',x.get('ref') or ''): return x['ref'].replace('SH','SH ').replace('  ',' ')
    return ''
G=collections.defaultdict(lambda:collections.defaultdict(list)) # code -> props -> parts
def parts(g,kind):
    if g.is_empty: return
    for q in getattr(g,'geoms',[g]):
        if kind in q.geom_type: yield from (q.geoms if hasattr(q,'geoms') else [q])
def add(code,poly,g,kind,**p):
    if not poly.contains(g): g=shapely.intersection(poly,g)
    for q in parts(g,kind): G[code][json.dumps(p,ensure_ascii=False)].append(q)
for c,poly,g,r in rows('segment'):
    if r['subtype']=='rail': add(c,poly,g,'Line',k='rail')
    elif r['class'] in ROAD: add(c,poly,g,'Line',k='road',r=ROAD[r['class']],n=name(r),f=ref(r))
for c,poly,g,r in rows('water'):
    if g.geom_type.endswith('Polygon'): add(c,poly,g,'Polygon',k='water',n=name(r))
    elif g.geom_type.endswith('LineString'): add(c,poly,g,'Line',k='stream',n=name(r))
LU={'park':'green','horticulture':'green','managed':'green','recreation':'green','cemetery':'green','education':'civic','medical':'civic','religious':'civic'}
for c,poly,g,r in rows('land_use'):
    t=LU.get(r['subtype'])
    if t and g.geom_type.endswith('Polygon'): add(c,poly,g,'Polygon',k=t,n=name(r))
for c,poly,g,r in rows('division'):
    n=name(r)
    if n and g.geom_type=='Point': add(c,poly,g,'Point',k='place',n=n,b=1 if r['class'] in('city','town') else 2 if r['class']=='village' else 3)
for c,poly,g,r in rows('building'):
    if g.geom_type.endswith('Polygon'): add(c,poly,g,'Polygon',k='building',**({'n':name(r)} if name(r) else {}))
def co(q,kind):
    f=lambda cs:[[round(x,5),round(y,5)] for x,y in cs]
    if kind=='Line':
        o=f(q.coords);return [p for i,p in enumerate(o) if i==0 or p!=o[i-1]]
    if kind=='Point': return f(q.coords)[0]
    return [f(q.exterior.coords)]+[f(h.coords) for h in q.interiors]
tot=0
for c in codes:
    fs=[]
    for k,ps in sorted(G[c].items(),key=lambda x:x[0]):
        p={a:b for a,b in json.loads(k).items() if b!=''}
        kind='Point' if p['k']=='place' else 'Line' if p['k'] in('road','rail','stream') else 'Polygon'
        if kind=='Line':
            m=shapely.line_merge(shapely.MultiLineString(ps));ps=list(getattr(m,'geoms',[m]))
            ps=[shapely.simplify(q,0.000008) for q in ps]
        cs=[co(q,kind) for q in ps]
        if kind=='Line': cs=[x for x in cs if len(x)>1]
        if kind=='Point':
            for x in cs: fs.append({'type':'Feature','properties':p,'geometry':{'type':'Point','coordinates':x}})
        else: fs.append({'type':'Feature','properties':p,'geometry':{'type':'Multi'+('LineString' if kind=='Line' else 'Polygon'),'coordinates':cs}})
    t=json.dumps({'type':'FeatureCollection','features':fs},ensure_ascii=False,separators=(',',':'))
    open(f'{OUT}/{c}.json','w',encoding='utf8').write(t);tot+=len(t);print(c,len(fs),len(t)//1024,'KB',{k:sum(len(v) for a,v in G[c].items() if json.loads(a)['k']==k) for k in('road','building','water','place')})
print('total MB',tot/1e6)
