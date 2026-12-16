/** Current API default ownership facts only; not yet a release-policy exception. */
                                                                     
import{isCommercialNewManagedRds}from'./new-service-infrastructure.js';
import{isSourceFreeNewWorkload}from'./source-free-vm.js';
import{regionEnvironment}from'../../kit/placement-regions.js';
import{error,            }from'../../core/findings.js';
                                                                                                                                                                                                                                                                        
export function commercialDefaultApiParts(plan     )                          {
 const app=plan.apps[0],ap=plan.appPlans?.[0],region=plan.requirements.regions.aws?.primary;
 if(plan.mode!=='new'||plan.awsMigrationBoundary||plan.sharedStorage||!region||regionEnvironment('aws',region)!=='commercial'||plan.requirements.regions.aws?.dr||plan.apps.length!==1||plan.appPlans?.length!==1||!app||!ap||app.pattern!=='api'||app.route!=='new'||ap.app!==app.id||ap.origin!=='new'||ap.platform!=='aws'||plan.workloads.length!==2||plan.databases.length!==1)return;
 if(!ap.ingress||ap.ingress.exposure!=='public'||ap.ingress.lb!=='l7'||ap.ingress.tls!=='terminate'||!ap.ingress.waf||ap.ingress.fqdns.length)return;
 const cs=ap.variants.aws;if(cs?.length!==3||cs.some(c=>c.kind!=='pattern'||c.settings.blueprint))return;
 const byKind=(kind       )=>cs.filter((c)                      =>c.kind==='pattern'&&c.tierPattern===kind),fs=byKind('serverless'),gs=byKind('api-gateway'),ds=byKind('managed-db');if(fs.length!==1||gs.length!==1||ds.length!==1||new Set(cs.map(c=>c.id)).size!==3)return;
 const functions=fs[0] ,gateway=gs[0] ,relational=ds[0] ,database=plan.databases[0] ;
 if(functions.servers.length!==1||gateway.servers.length!==1||functions.databases.length||gateway.databases.length||relational.servers.length||relational.databases.length!==1||relational.databases[0]!==database.name||new Set(plan.workloads.map(w=>w.id)).size!==2||new Set(plan.workloads.map(w=>w.name)).size!==2)return;
 const functionWorkload=plan.workloads.find(w=>w.name===functions.servers[0]),gatewayWorkload=plan.workloads.find(w=>w.name===gateway.servers[0]);if(!functionWorkload||!gatewayWorkload||functionWorkload.id===gatewayWorkload.id||plan.workloads.some(w=>w.app!==app.name||!isSourceFreeNewWorkload(plan,w)))return;
 if(functions.settings.runtime&&functions.settings.runtime!=='python3.12'||functions.settings.handler&&functions.settings.handler!=='app.handler'||functions.settings.package&&functions.settings.package!=='s3'||functions.settings.artifact||Object.entries(gateway.settings).some(([key,value])=>!['network'].includes(key)&&value!==undefined&&value!==''))return;
 const databasePlan     ={...plan,workloads:[],appPlans:[{...ap,variants:{aws:[relational]}}]};if(!isCommercialNewManagedRds(databasePlan))return;
 return{functions,gateway,relational,functionWorkload,gatewayWorkload,database,databasePlan};
}
export function defaultApiCreationFindings(plan     )          {const candidate=plan.mode==='new'&&plan.apps.some(a=>a.pattern==='api'&&a.route==='new'&&plan.appPlans?.some(ap=>ap.app===a.id&&ap.origin==='new'&&ap.platform==='aws'));return!candidate||commercialDefaultApiParts(plan)?[]:[error('plan.new-api.unsupported','The default API creation profile requires exactly one source-free Python3.12 Lambda component, regional REST gateway and PostgreSQL16/MySQL8.4 RDS database, public L7 TLS termination/WAF and no custom domain. Preserve unsupported choices for review; no sample package, inferred authentication, HTTP API/WAF substitute or migration runner is emitted.',{path:'appPlans'})];}
