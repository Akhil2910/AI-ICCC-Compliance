# Downloads the district and state boundaries of Telangana.
import os;os.makedirs('work',exist_ok=True)
import os,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.parquet as pq
s3=fs.S3FileSystem(anonymous=True, region='us-west-2')
d=ds.dataset('overturemaps-us-west-2/release/2026-12-16.0/theme=divisions/type=division_area/',filesystem=s3,format='parquet')
print(d.schema.names)
t=d.to_table(columns=['id','geometry','names','sources','subtype','class','region','is_land'],filter=(pc.field('country')=='IN')&pc.field('region').isin(['IN-TG','IN-TS'])&pc.field('subtype').isin(['region','county']))
pq.write_table(t,'work/adm.parquet')
import shapely
for r in t.to_pylist(): print(r['subtype'],r['class'],r['names']['primary'],dict(r['names']['common'] or []).get('en'),r['sources'][0]['dataset'],round(shapely.from_wkb(r['geometry']).area*11850))
