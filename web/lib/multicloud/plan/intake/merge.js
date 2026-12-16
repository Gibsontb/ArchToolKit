/**
 * Bringing rows in again without losing what the user typed.
 *
 * Every grid row records, in `edited`, the columns a person set (by typing in
 * the grid, or by importing a CSV that filled them). A reload in merge mode
 * matches source identity first, with unambiguous name fallback: an edited cell keeps its value, and
 * every other cell takes the fresh one. Rows only in the plan stay; rows only
 * in the import are added at the end. Replace mode takes the import as it is.
 */

import { RPO_BY_CRITICALITY, RTO_BY_CRITICALITY } from '../options.js';
                                                                      
import { appsForNames, canonicalIntakeAppNames,                   } from './adapter.js';

/** What `mergeRows` needs of a row. */
                               
                      
                        
                                      
                              
                              
 

const keyOf = (row              )         => row.name.trim().toLowerCase();
/** Source IDs retain case: vCenter VM names can differ only by case. */
export const mergeSourceKey=(row             )                 =>row.sourceUid?'uid:'+row.sourceUid:row.sourceKey?'source:'+row.sourceKey:undefined;
export const mergeRowKey=(row             )       =>mergeSourceKey(row)??'name:'+keyOf(row);
function sourceRows                        (rows             )              {
 const out=new Map          (),aliases=new Map               ();
 for(const row of rows){const key=mergeSourceKey(row);if(key&&!out.has(key))out.set(key,row);if(row.sourceKey)aliases.set(row.sourceKey,(aliases.get(row.sourceKey)??0)+1);}
 for(const row of rows)if(row.sourceKey&&aliases.get(row.sourceKey)===1&&!out.has('source:'+row.sourceKey))out.set('source:'+row.sourceKey,row);
 return out;
}
/** A legacy name cannot select among several distinct modern identities. */
export function sourceIdentityConflicts(existing                        ,incoming                        )         {
 const groups=new Map                       (),oldGroups=new Map                       ();
 for(const[rows,map]of [[incoming,groups],[existing,oldGroups]]        )for(const row of rows)if(row.sourceKey){const bucket=map.get(row.sourceKey);if(bucket)bucket.push(row);else map.set(row.sourceKey,[row]);}
 return [...groups].filter(([key,rows])=>{if(new Set(rows.map(row=>row.sourceUid?'uid:'+row.sourceUid:'row:'+row.id)).size<=1)return false;const missing=rows.some(row=>!row.sourceUid);return(oldGroups.get(key)??[]).some(old=>!old.sourceUid||missing);}).map(([key])=>key);
}

/** Provenance: from the fresh import when it has it, else kept. */
const PROVENANCE = ['facts', 'sourceKey','sourceUid', 'portfolio']         ;

function mergeOne                        (existing   , incoming   )    {
  const kept = new Set        (existing.edited ?? []);
  const out                          = { ...(incoming                                      ) };
  const old = existing                                      ;
  for (const k of kept) {
    if (k in old && old[k] !== undefined) out[k] = old[k];
    else delete out[k];
  }
  out.id = existing.id;
  out.name = existing.name;
  for (const k of PROVENANCE) if (out[k] === undefined && old[k] !== undefined) out[k] = old[k];
  if (old.source !== undefined) out.source = old.source;
  // A confirmed (no longer inferred) database stays confirmed.
  if ('inferred' in old || 'inferred' in out) {
    if (old.inferred !== true) {
      if (old.inferred === undefined) delete out.inferred;
      else out.inferred = old.inferred;
    }
  }
  const edited = [...new Set([...(existing.edited ?? []), ...(incoming.edited ?? [])])];
  if (edited.length > 0) out.edited = edited;
  else delete out.edited;
  return out                ;
}

/**
 * Existing rows merged with incoming ones. `replace` returns the incoming rows;
 * `merge` keeps every existing row (with its edited cells) in its place,
 * refreshes the rest from the matching incoming row, and appends new rows.
 */
export function mergeRows                        (existing              , incoming              , mode           )      {
  if (mode === 'replace') {
    const seen = new Set        ();
    return incoming.filter(row => {
      if (!row.sourceUid) return true;
      if (seen.has(row.sourceUid)) return false;
      seen.add(row.sourceUid);
      return true;
    });
  }
  if(sourceIdentityConflicts(existing,incoming).length)return [...existing];
  const sourceCounts=new Map               (),oldSourceCounts=new Map               ();
  for(const row of incoming){const key=mergeSourceKey(row);if(key)sourceCounts.set(key,(sourceCounts.get(key)??0)+1);}
  for(const row of existing){const key=mergeSourceKey(row);if(key)oldSourceCounts.set(key,(oldSourceCounts.get(key)??0)+1);}
  const stableSource=(row             )=>!!mergeSourceKey(row)&&(!!row.sourceUid||sourceCounts.get(mergeSourceKey(row) )===1)&&(oldSourceCounts.get(mergeSourceKey(row) )??0)<=1;
  const fresh = new Map           ();
  for (const row of incoming){const key=mergeRowKey(row)+(!row.sourceUid&&mergeSourceKey(row)&&(sourceCounts.get(mergeSourceKey(row) )??0)>1?'|name:'+keyOf(row):'');if(!fresh.has(key))fresh.set(key,row);}
  const bySource=new Map([...fresh.values()].filter(stableSource).map(row=>[mergeSourceKey(row) ,row]));
  const legacy=new Map            (),oldLegacy=new Map               ();for(const row of fresh.values())if(row.sourceKey){const bucket=legacy.get(row.sourceKey);if(bucket)bucket.push(row);else legacy.set(row.sourceKey,[row]);}for(const row of existing)if(row.sourceKey)oldLegacy.set(row.sourceKey,(oldLegacy.get(row.sourceKey)??0)+1);
  const byName=new Map            (),oldNames=new Map               ();
  for(const row of fresh.values()){const key=keyOf(row),bucket=byName.get(key);if(bucket)bucket.push(row);else byName.set(key,[row]);}
  for(const row of existing)oldNames.set(keyOf(row),(oldNames.get(keyOf(row))??0)+1);
  const oldSources=new Set(existing.flatMap(row=>mergeSourceKey(row)?[mergeSourceKey(row) ]:[]));
  const used = new Set   ();
  const out      = existing.map((row) => {
    let match=mergeSourceKey(row)?bySource.get(mergeSourceKey(row) ):undefined;
    if(!match&&row.sourceKey&&oldLegacy.get(row.sourceKey)===1){const aliases=legacy.get(row.sourceKey)??[];if(aliases.length===1&&(!row.sourceUid||!aliases[0] .sourceUid))match=aliases[0];}
    if(match&&used.has(match))match=undefined;
    if(!match&&oldNames.get(keyOf(row))===1){
      const candidates=(byName.get(keyOf(row))??[]).filter(next=>!used.has(next)&&!(row.sourceUid&&next.sourceUid&&row.sourceUid!==next.sourceUid)&&(!row.sourceKey||!next.sourceKey||row.sourceKey===next.sourceKey)&&!(mergeSourceKey(next)&&oldSources.has(mergeSourceKey(next) )&&mergeSourceKey(row)!==mergeSourceKey(next))&&!(next.sourceKey&&oldLegacy.has(next.sourceKey)&&row.sourceKey!==next.sourceKey));
      if(candidates.length===1)match=candidates[0];
    }
    if (!match) return row;
    used.add(match);
    return mergeOne(row, match);
  });
  const names=new Set(out.map(keyOf)),ids=new Set(out.map(row=>row.id)),sources=new Set(out.flatMap(row=>mergeSourceKey(row)?[mergeSourceKey(row) ]:[]));
  for(const row of fresh.values()){
    if(used.has(row)||stableSource(row)&&sources.has(mergeSourceKey(row) ))continue;
    if(!mergeSourceKey(row)&&names.has(keyOf(row)))continue;
    let name=row.name,id=row.id,n=2;
    while(names.has(name.trim().toLowerCase()))name=row.name+'-'+n++;
    n=2;while(ids.has(id))id=row.id+'-'+n++;
    const added=name===row.name&&id===row.id?row:{...row,name,id};out.push(added);
    names.add(keyOf(added));ids.add(id);if(mergeSourceKey(row))sources.add(mergeSourceKey(row) );
  }
  return out;
}

/**
 * A grid edit: the patch applied, its changed keys added to `edited`, and an
 * inferred database confirmed. A key patched to undefined is cleared.
 */
export function editRow                        (row   , patch            )    {
  const out                          = { ...(row                                      ) };
  const changed           = [];
  for (const [k, v] of Object.entries(patch                                      )) {
    if (k === 'id' || k === 'edited') continue;
    if (JSON.stringify(out[k]) === JSON.stringify(v)) continue;
    changed.push(k);
    if (v === undefined) delete out[k];
    else out[k] = v;
  }
  if (changed.length === 0) return row;
  out.edited = [...new Set([...(row.edited ?? []), ...changed])];
  if (out.inferred === true) out.inferred = false;
  return out                ;
}

const isEdited = (row                                         , key        )          => (row.edited ?? []).includes(key);

/**
 * Screen 3's "Hosts" link: a workload named as a database host gets role db,
 * unless its role was edited.
 */
export function applyDbHostRoles(workloads                     , databases                     )             {
  const hosts = new Set(databases.flatMap((d) => d.hosts.map((h) => h.trim().toLowerCase())));
  return workloads.map((w)           => (w.role !== 'db' && hosts.has(w.name.toLowerCase()) && !isEdited(w, 'role') ? { ...w, role: 'db' } : w));
}

/**
 * Workloads inherit their app's criticality (and the RPO and RTO that follow
 * from it) unless those cells were edited.
 */
export function applyAppDefaults(workloads                     , apps                )             {
  const byName = new Map(apps.map((a) => [a.name.trim().toLowerCase(), a]));
  return workloads.map((w)           => {
    const app = byName.get(w.app.trim().toLowerCase());
    if (!app || isEdited(w, 'criticality') || w.criticality === app.criticality) return w;
    const c = app.criticality;
    return {
      ...w,
      criticality: c,
      ...(isEdited(w, 'rpo') ? {} : { rpo: RPO_BY_CRITICALITY[c] }),
      ...(isEdited(w, 'rto') ? {} : { rto: RTO_BY_CRITICALITY[c] }),
    };
  });
}

/** App rows for every app name on a workload or database that has none yet, appended. */
export function ensureApps(apps                , workloads                     , databases                     )        {
  const have = new Set(apps.map((a) => a.name.trim().toLowerCase()));
  const missing = [...workloads.map((w) => w.app), ...databases.map((d) => d.app)].filter((n) => n.trim() && !have.has(n.trim().toLowerCase()));
  return [...apps, ...appsForNames(missing, 'manual')];
}

                             
                                          
                                          
                                
 

/**
 * An intake result merged into the plan's rows: each list merged by name,
 * missing app rows added, database hosts marked, app criticality inherited.
 * In replace mode, a list the import did not fill is kept as it was (loading
 * the portfolio does not empty the Workloads screen).
 */
export function mergeIntake(current            , incoming              , mode           )                                                                {
  if(mode==='merge'&&sourceIdentityConflicts(current.workloads,incoming.workloads).length)return{workloads:[...current.workloads],databases:[...current.databases],apps:[...current.apps]};
  const pick =                         (have              , got              )      =>
    mode === 'replace' && got.length === 0 ? [...have] : mergeRows(have, got, mode);
  const oldHosts=new Map                           ();for(const w of current.workloads){const key=keyOf(w);oldHosts.set(key,oldHosts.has(key)?undefined:w);}
  const hostDbCounts=new Map               ();for(const db of current.databases)for(const host of db.hosts)hostDbCounts.set(host.trim().toLowerCase(),(hostDbCounts.get(host.trim().toLowerCase())??0)+1);
  const oldDatabases=current.databases.map(db=>{
    if(db.sourceUid||db.source!=='estate'||db.hosts.length!==1)return db;
    const host=db.hosts[0] .trim().toLowerCase(),row=hostDbCounts.get(host)===1?oldHosts.get(host):undefined;
    return row?.sourceKey?{...db,sourceKey:db.sourceKey??row.sourceKey,...(row.sourceUid?{sourceUid:row.sourceUid}:{})}:db;
  });
  // Apps: an app from a richer source (the portfolio, a CSV) replaces the
  // estate's default row of the same name unless that row was edited.
  const apps0 = pick(current.apps, incoming.apps);
  // The existing application label/ID wins a refresh. Canonicalize only the
  // incoming generated references; deliberately edited/manual saved FKs remain
  // untouched and continue through the normal validation guards.
  const incomingWorkloads=canonicalIntakeAppNames(incoming.workloads,apps0);
  const wl0 = pick(current.workloads, incomingWorkloads);
  const freshSources=sourceRows(incoming.workloads),mergedSources=sourceRows(wl0);
  const incomingDatabases=canonicalIntakeAppNames(incoming.databases,apps0).map(db=>{
    if(!mergeSourceKey(db)||db.edited?.includes('hosts'))return db;
    const from=freshSources.get(mergeSourceKey(db) )?.name,to=mergedSources.get(mergeSourceKey(db) )?.name;if(!from||!to)return db;
    return {...db,hosts:db.hosts.map(host=>host.trim().toLowerCase()===from.trim().toLowerCase()?to:host)};
  });
  const databases = pick(oldDatabases, incomingDatabases);
  const peerLabels=new Map               ();for(const fresh of incoming.workloads){const key=mergeSourceKey(fresh),target=key?mergedSources.get(key):undefined;if(target)peerLabels.set(keyOf(fresh),target.name);}
  const linked=wl0.map(w=>{
    const fresh=(mergeSourceKey(w)?freshSources.get(mergeSourceKey(w) ):undefined)??(w.sourceKey?freshSources.get('source:'+w.sourceKey):undefined);
    if(w.edited?.includes('dependsOn')||!fresh||w.sourceUid&&fresh.sourceUid&&w.sourceUid!==fresh.sourceUid)return w;
    return {...w,dependsOn:w.dependsOn.map(name=>peerLabels.get(name.trim().toLowerCase())??name)};
  });
  const apps = ensureApps(apps0, linked, databases);
  const workloads = applyAppDefaults(applyDbHostRoles(linked, databases), apps);
  return { workloads, databases, apps };
}
