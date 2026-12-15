import{error,type Finding}from'../../core/findings.ts';
import type{Plan,DependencyEdge}from'./types.ts';
type Scope=Pick<Plan,'workloads'|'edges'>&Partial<Pick<Plan,'apps'|'databases'|'requirements'>>;
const key=(value:string)=>value.trim().toLowerCase();
/** Domain consumers use exact application foreign keys. Do not silently lose pins or membership. */
export function applicationReferenceFindings(plan:Scope):Finding[]{
 if(!plan.apps)return[];const names=new Map<string,string[]>();for(const app of plan.apps){const k=key(app.name);names.set(k,[...(names.get(k)??[]),app.name]);}
 const findings:Finding[]=[];
 for(const[kind,rows]of[['workloads',plan.workloads],['databases',plan.databases??[]]]as const)rows.forEach((row,index)=>{const matches=names.get(key(row.app))??[];if(matches.length===1&&row.app!==matches[0])findings.push(error('plan.apps.app-reference-case',`${row.name}: application reference “${row.app}” must exactly match “${matches[0]}”. Application pins and metadata cannot be applied safely until this is reconciled.`,{path:`${kind}[${index}].app`,remediation:`Select the exact current application name “${matches[0]}”; then review the wave pin and target design again.`}));});
 return findings;
}
/** Named endpoints remain the supported domain format. Never guess a scoped ID or a collision. */
export function dependencyResolver(plan:Scope){
 const names=new Map<string,{name:string;app?:string}[]>();
 const add=(name:string,app?:string)=>{const k=key(name),rows=names.get(k)??[];rows.push({name,...(app?{app}:{})});names.set(k,rows);};
 for(const row of plan.workloads)add(row.name,row.app);
 for(const row of plan.databases??[])add(row.name,row.app);
 for(const row of plan.apps??[])add(row.name,row.name);
 const sites=new Map<string,string[]>();for(const site of plan.requirements?.sites??[]){const k=key(site.name);sites.set(k,[...(sites.get(k)??[]),site.name]);}
 return(reference:string):{name:string;app?:string;status:'resolved'|'unknown'|'ambiguous'}=>{
  const site=/^site:(.+)$/i.exec(reference.trim());
  if(site){const matches=sites.get(key(site[1]!))??[];return matches.length===1?{name:'site:'+matches[0]!,status:'resolved'}:{name:reference,status:matches.length?'ambiguous':'unknown'};}
  const rows=names.get(key(reference))??[];
  return rows.length===1?{...rows[0]!,status:'resolved'}:{name:reference,status:rows.length?'ambiguous':'unknown'};
 };
}
export function dependencyEndpoint(plan:Scope,reference:string){return dependencyResolver(plan)(reference);}
export function assertDependencyExportAllowed(plan:Scope):void{
 const errors=resolvedDependencies(plan).findings.filter(f=>f.severity==='error');
 if(errors.length)throw Error('Resolve dependency endpoints before exporting execution code: '+errors.map(f=>f.message).join(' '));
}
/** Canonical named explicit edges and server Depends on, with no last-name-wins mapping. */
export function resolvedDependencies(plan:Scope):{edges:DependencyEdge[];findings:Finding[]}{
 const edges:DependencyEdge[]=[],findings:Finding[]=[...applicationReferenceFindings(plan)],seen=new Set<string>(),explicitPairs=new Set<string>(),resolve=dependencyResolver(plan);
 const input=[...plan.edges.map((edge,index)=>({edge,path:`edges[${index}]`})),...plan.workloads.flatMap((w,index)=>(w.dependsOn??[]).map((to,n)=>({edge:{from:w.name,to,kind:'sync' as const},path:`workloads[${index}].dependsOn[${n}]`})) )];
 for(const{edge,path}of input){const from=resolve(edge.from),to=resolve(edge.to);let valid=true;
  for(const endpoint of[from,to])if(endpoint.status!=='resolved'){valid=false;findings.push(error('plan.apps.edge-'+endpoint.status,`Dependency ${edge.from} → ${edge.to}: endpoint “${endpoint.name}” is ${endpoint.status}.`+(endpoint.status==='ambiguous'?' Multiple named entities match, even if they belong to the same application.':''),{path,remediation:'Use a unique current workload, database or application name (or site:name). Rename colliding rows; do not guess a scoped identity or use a stale ItemId.'}));}
  if(!valid)continue;const pair=from.name+'\u0000'+to.name;if(path.startsWith('workloads[')&&explicitPairs.has(pair))continue;if(path.startsWith('edges['))explicitPairs.add(pair);const id=pair+'\u0000'+edge.kind;if(seen.has(id))continue;seen.add(id);edges.push({...edge,from:from.name,to:to.name});
 }
 return{edges,findings};
}
