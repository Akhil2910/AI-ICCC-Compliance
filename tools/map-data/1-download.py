# Downloads one kind of Overture Maps data around the 26 ULBs: python 1-download.py <theme> <type> [columns]
import os;os.makedirs('work',exist_ok=True)
import sys,json,os,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.parquet as pq,time
theme,typ,cols=sys.argv[1],sys.argv[2],[c for c in ''.join(sys.argv[3:]).split(',') if c]
s3=fs.S3FileSystem(anonymous=True, region='us-west-2')
B=[79.088375,16.845508,80.860551,18.606387]
t=time.time()
d=ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={typ}/',filesystem=s3,format='parquet')
b=lambda k:pc.field('bbox',k)
f=(b('xmin')<B[2])&(b('xmax')>B[0])&(b('ymin')<B[3])&(b('ymax')>B[1])
tb=d.to_table(columns=['id','geometry','names','sources']+cols,filter=f)
pq.write_table(tb,f'work/{typ}.parquet');print(typ,tb.num_rows,round(time.time()-t))
