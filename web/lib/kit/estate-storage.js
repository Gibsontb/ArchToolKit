/** Atomic estate storage below Chromium's per-value structured-clone ceiling. */
import {open} from './idb.js';
                                                    

const CURRENT='current',KIND='archtoolkit.estate-chunks',ROWS=250,BYTES=8*1024*1024;
                                                                        
                    
                                                    
                             
                                                
                         
                                                           
 
                                         
const isManifest=(v        )              =>!!v&&typeof v==='object'&&(v            ).kind===KIND;
const keys=(v         )         =>[...Object.values(v.arrays),v.findings,...v.files??[]].flatMap(p=>[...p.keys]);

/** Every inventory row and original file byte is retained; only the storage layout changes. */
export function estateParts(entry             )                                                     {
 const snapshot=crypto.randomUUID(),chunks=new Map              ();
 const add=(value      )=>{const key='estate-chunk:'+snapshot+':'+chunks.size;chunks.set(key,value);return key;};
 const rows=(value                   )      =>({length:value.length,keys:Array.from({length:Math.ceil(value.length/ROWS)},(_,n)=>add(value.slice(n*ROWS,(n+1)*ROWS)))});
 const arrays                     ={},inventory={...entry.inventory};
 for(const[name,value]of Object.entries(inventory))if(Array.isArray(value)){arrays[name]=rows(value);Object.defineProperty(inventory,name,{value:[],enumerable:true,writable:true,configurable:true});}
 const files=entry.sourceFiles?.map(file=>({name:file.name,length:file.bytes.length,keys:Array.from({length:Math.ceil(file.bytes.length/BYTES)},(_,n)=>add(file.bytes.slice(n*BYTES,(n+1)*BYTES)))}));
 const {sourceFiles:_,...metadata}=entry;
 return{manifest:{kind:KIND,snapshot,entry:{...metadata,inventory,findings:[]},arrays,findings:rows(entry.findings),...(files?{files}:{})},chunks};
}

export function restoreEstateParts(manifest         ,chunks                            )             {
 const listed=keys(manifest),prefix='estate-chunk:'+manifest.snapshot+':';
 if(new Set(listed).size!==listed.length||listed.some(k=>!k.startsWith(prefix)||!chunks.has(k)))throw Error('Incomplete estate snapshot.');
 const rows=(p      )          =>{const out          =[];for(const key of p.keys){const value=chunks.get(key);if(!Array.isArray(value))throw Error('Invalid estate row chunk.');for(const row of value)out.push(row);}if(out.length!==p.length)throw Error('Incomplete estate rows.');return out;};
 const inventory={...manifest.entry.inventory};
 for(const[name,parts]of Object.entries(manifest.arrays)){if(!Object.hasOwn(inventory,name)||!Array.isArray(inventory[name                          ]))throw Error('Invalid estate array.');Object.defineProperty(inventory,name,{value:rows(parts),enumerable:true,writable:true,configurable:true});}
 const sourceFiles=manifest.files?.map(file=>{if(!Number.isSafeInteger(file.length)||file.length<0)throw Error('Invalid estate source length.');const bytes=new Uint8Array(file.length);let offset=0;for(const key of file.keys){const part=chunks.get(key);if(!(part instanceof Uint8Array)||offset+part.length>bytes.length)throw Error('Invalid estate source chunk.');bytes.set(part,offset);offset+=part.length;}if(offset!==bytes.length)throw Error('Incomplete estate source file.');return{name:file.name,bytes};});
 return{...manifest.entry,inventory,findings:rows(manifest.findings)                                       ,...(sourceFiles?{sourceFiles}:{})};
}

/** Read manifest and chunks in one transaction, so an import cannot mix snapshots. */
export async function readEstate()                           {
 const db=await open();if(!db)return null;
 return new Promise(resolve=>{let value        =null,manifest                   ;const chunks=new Map                ();let tx               ;
  const fail=()=>{db.close();resolve(null);};
  try{tx=db.transaction('estate','readonly');const request=tx.objectStore('estate').get(CURRENT);request.onsuccess=()=>{value=request.result;if(isManifest(value)){manifest=value;try{const ids=keys(manifest);if(ids.length>100000)throw Error('Invalid estate manifest.');for(const key of ids){const get=tx.objectStore('estate').get(key);get.onsuccess=()=>chunks.set(key,get.result);}}catch{tx.abort();}}};
   tx.oncomplete=()=>{db.close();try{resolve(manifest?restoreEstateParts(manifest,chunks):value&&typeof value==='object'&&(value                ).version===1?value                :null);}catch{resolve(null);}};tx.onerror=fail;tx.onabort=fail;
  }catch{fail();}
 });
}

/** Replace/delete every chunk and its manifest together; failures retain the prior snapshot. */
export async function writeEstate(entry                  )                 {
 let packed                                         ;try{if(entry)packed=estateParts(entry);}catch{return false;}
 const db=await open();if(!db)return false;
 return new Promise(resolve=>{let tx               ;const fail=()=>{db.close();resolve(false);};
  try{tx=db.transaction('estate','readwrite');const store=tx.objectStore('estate');
   // This store holds only the current estate. Clear and replacement are one
   // transaction: failed puts also roll back this cleanup and retain old data.
   tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=fail;tx.onabort=fail;
   try{store.clear();if(packed){for(const[key,value]of packed.chunks)store.put(value,key);store.put(packed.manifest,CURRENT);}}catch{tx.abort();}
  }catch{fail();}
 });
}
