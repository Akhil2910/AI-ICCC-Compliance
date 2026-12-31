// Makes map tiles (zoom 10 to 14) from the files of 2-cut.py: node 3-tiles.mjs <in> <out>
import fs from 'node:fs';import path from 'node:path';import zlib from 'node:zlib';
import gv from 'geojson-vt';import vtpbf from 'vt-pbf';
const geojsonvt=(d,o)=>new (gv.default||gv)(d,o),[inp,out]=process.argv.slice(2);
const by={};let id=0;
for(const f of fs.readdirSync(inp)) for(const x of JSON.parse(fs.readFileSync(path.join(inp,f))).features)(by[x.properties.k]??=[]).push(x);
const from={road:10,rail:10,water:10,stream:12,green:12,civic:12,place:10,building:14};
const road=(z)=>z<11?3:z<12?4:z<13?5:7;
const idx=Object.fromEntries(Object.entries(by).map(([k,features])=>[k,geojsonvt({type:'FeatureCollection',features},{maxZoom:14,indexMaxZoom:14,indexMaxPoints:0,buffer:64,tolerance:3})]));
const all=new Set();for(const i of Object.values(idx))for(const c of i.tileCoords)if(c.z>=10)all.add(`${c.z}/${c.x}/${c.y}`);
let n=0,b=0,max=0;
for(const t of all){const [z,x,y]=t.split('/').map(Number);const layers={};
 for(const [k,i] of Object.entries(idx)){if(z<from[k])continue;const tile=i.getTile(z,x,y);if(!tile)continue;
  const fs2=tile.features.filter(f=>k==='road'?f.tags.r<=road(z):k==='place'?z>=12||f.tags.b<=2:true).map(f=>{const{k:_,...tags}=f.tags;return{...f,tags}});
  if(fs2.length)layers[k]={...tile,features:fs2};}
 if(!Object.keys(layers).length)continue;
 const buf=zlib.gzipSync(vtpbf.fromGeojsonVt(layers,{version:2}),{level:9});
 fs.mkdirSync(path.join(out,String(z),String(x)),{recursive:true});fs.writeFileSync(path.join(out,t+'.pbf'),buf);n++;b+=buf.length;max=Math.max(max,buf.length);}
console.log(n,'tiles',(b/1e6).toFixed(1),'MB, largest',Math.round(max/1024),'KB');
