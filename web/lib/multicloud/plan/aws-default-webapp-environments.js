                                                   
                                                     
import{environmentStacks,                                        }from'./pipeline/environments.js';
import{commercialDefaultWebAppParts}from'./aws-default-webapp.js';
import{newPostgresEnvironments}from'./new-service-infrastructure.js';
import{managedFoundationNetwork,managedComponentNetwork}from'./managed-foundation-network.js';
import{WEB_APP_ARTIFACT_ID,WEB_APP_CACHE_ID,webArtifactValues,webCacheValues}from'../../cloud/aws-new-webapp-profile.js';
import{topLevelBlocks}from'../../terraform/stack.js';
import{ident}from'../../terraform/blueprints/migration/common.js';
export function defaultWebAppEnvironments(plan     ,override                ){const parts=commercialDefaultWebAppParts(plan);return parts?newPostgresEnvironments(parts.databasePlan,override):undefined;}
export function defaultWebAppEnvironmentStacks(plan     ,stacks           ,options                   ,design             ){
 const parts=commercialDefaultWebAppParts(plan),ingress=plan.appPlans?.[0]?.ingress;if(!parts||!ingress)throw Error('Unsupported default web-app scope.');
 if(options.isolation&&options.isolation!=='shared'||!options.environments.length||options.environments.includes('dr'))throw Error('The default web application requires selected non-DR environments on the shared Foundation.');
 const result=environmentStacks(stacks,options,design),seenNetworks=new Set        ();
 return{...result,stacks:result.stacks.map(root=>{
  const selection=managedFoundationNetwork(parts.databasePlan,root,design,ingress.exposure==='public'?{public:2,app:2,db:2}:{web:2,app:2,db:2});
  const row=plan.networks?.aws?.networks.find(n=>n.id===selection.foundation.id);if(!row||row.state!=='new'||row.existingId||selection.foundation.existingId)throw Error('This finite private-endpoint web profile requires an actual new Foundation VPC; existing VPC endpoint ownership must be reconciled separately.');
  if(seenNetworks.has(selection.network))throw Error('Selected web environments must use distinct Foundation networks so that private-DNS endpoints have one owner. Select separate production/nonproduction VPCs or one environment.');seenNetworks.add(selection.network);
  const expected=new Map([[parts.web.id,{component:parts.web,base:'aws_app_paas_web',profile:WEB_APP_ARTIFACT_ID}],[parts.cache.id,{component:parts.cache,base:'aws_app_managed_cache',profile:WEB_APP_CACHE_ID}]]),seen=new Set        ();
  const items=root.items.map(item=>{const spec=expected.get(item.id);if(!spec)return item;if(item.blueprintId!==spec.base||seen.has(item.id))throw Error('Web component builder/ownership mismatch.');seen.add(item.id);const network=managedComponentNetwork(selection,spec.component.settings.network);
   if(spec.component===parts.web){const declared=parts.web.settings.exposure;if(declared&&declared!==ingress.exposure)throw Error('Component exposure contradicts the saved application public/internal ingress choice. Reconcile both declarations.');return{...item,blueprintId:spec.profile,values:webArtifactValues(item.values,root.env                                 ,network,ingress.exposure,ingress.waf,ingress.fqdns[0]??'')};}
   return{...item,blueprintId:spec.profile,values:webCacheValues(item.values,root.env                                 ,network)};
  });if(seen.size!==2)throw Error('Both actual Beanstalk and managed cache component items must be present in every selected environment.');return{...root,items};
 })};
}
                                                                                                                                                                                                                                                                                                                                                                             
const literal=(text       ,key       )                 =>new RegExp('^\\s*'+key+'\\s*=\\s*"([^"\\n]*)"','m').exec(text)?.[1];
const setting=(text       ,key       )                 =>{for(const m of text.matchAll(/\bsetting\s*\{([\s\S]*?)\n\s*\}/g))if(literal(m[1]??'','name')===key)return literal(m[1]??'','value');return;};
const scalar=(text       ,key       )                         =>{const raw=new RegExp('^\\s*'+key+'\\s*=\\s*(true|false|[0-9]+)\\s*$','m').exec(text)?.[1];return raw===undefined?undefined:raw==='true'?true:raw==='false'?false:Number(raw);};
export function defaultWebAppTargets(plan     ,stacks                                                    ,files                                )                               {
 const parts=commercialDefaultWebAppParts(plan);if(!parts)throw Error('Unsupported default web-app target scope.');const roots=stacks.filter(s=>s.platform==='aws');if(!roots.length||new Set(roots.map(r=>r.env)).size!==roots.length)throw Error('Default web-app requires distinct actual environment roots.');
 const targets                      =[],physicalNames=new Set        ();
 for(const root of roots){
  const blocks=Object.entries(files).filter(([n])=>n.startsWith(root.dir+'/')&&n.endsWith('.tf')).flatMap(([,t])=>topLevelBlocks(t)).filter(b=>b.kind==='resource');
  for(const[component,type,kind,item]of[[parts.web,'aws_elastic_beanstalk_environment','beanstalk-environment',parts.webWorkload.id],[parts.cache,'aws_elasticache_replication_group','valkey-cache',parts.cacheDatabase.id]]        ){
   const owned=blocks.filter(b=>b.labels[0]===type&&literal(b.text,'atk_component')===component.id&&literal(b.text,'atk_env')===root.env);
   if(owned.length!==1)throw Error('Exact '+kind+' component/environment tags absent or ambiguous in '+root.dir);
   const block=owned[0] ,physicalField=kind==='beanstalk-environment'?'name':'replication_group_id',physical=new RegExp('^\\s*'+physicalField+'\\s*=\\s*(.+)$','m').exec(block.text)?.[1];
   if(!physical||physicalNames.has(type+':'+physical))throw Error('Managed web/cache physical name expressions collide across environment roots.');physicalNames.add(type+':'+physical);
   const supporting=kind==='beanstalk-environment'?blocks.filter(b=>b.labels[0]==='aws_elastic_beanstalk_application_version'||b.labels[0]==='aws_elastic_beanstalk_application'||b.labels[0]==='aws_wafv2_web_acl_association').map(b=>b.labels.join('.')):[];
   if(kind==='beanstalk-environment'&&(supporting.filter(n=>n.startsWith('aws_elastic_beanstalk_application_version.')).length!==1||!/^\s*version_label\s*=\s*aws_elastic_beanstalk_application_version\./m.test(block.text)))throw Error('Owner application version is absent or not linked to the actual Beanstalk environment.');
   const actualSpecification                                     =kind==='beanstalk-environment'?{runtime:parts.runtime,instanceType:setting(block.text,'InstanceTypes')??'',minimumInstances:Number(setting(block.text,'MinSize')??'-1'),maximumInstances:Number(setting(block.text,'MaxSize')??'-1'),ownerArtifactRequired:true,sampleApplication:false,frontdoorTls:'ALB termination; private HTTP backend',exposure:plan.appPlans [0] .ingress .exposure,waf:plan.appPlans [0] .ingress .waf}:{engine:literal(block.text,'engine')??'',engineVersion:literal(block.text,'engine_version')??'',nodeType:literal(block.text,'node_type')??'',replicasPerNodeGroup:scalar(block.text,'replicas_per_node_group')??-1,multiAz:scalar(block.text,'multi_az_enabled')??false,shards:scalar(block.text,'num_node_groups')??-1,planningEngine:parts.cacheDatabase.engine,planningVersion:parts.cacheDatabase.version,recommendationIsNotDeployment:true};
   if(kind==='valkey-cache'&&(actualSpecification.engine!=='valkey'||actualSpecification.engineVersion!=='8.0'||actualSpecification.shards!==1))throw Error('Actual generated cache contradicts the finite default Valkey8.0 topology.');
   targets.push({item,component:component.id,kind,env:root.env,terraformDir:root.dir,terraformResource:type+'.'+block.labels[1],supportingTerraformResources:supporting,actualSpecification});
  }
  const label=ident(parts.relationalDatabase.name+(root.env==='prod'?'':'-'+root.env)),db=blocks.filter(b=>b.labels[0]==='aws_db_instance'&&b.labels[1]===label);if(db.length!==1)throw Error('Actual relational target missing or duplicated in '+root.dir);
  targets.push({item:parts.relationalDatabase.id,component:parts.relational.id,kind:'rds-database',env:root.env,terraformDir:root.dir,terraformResource:'aws_db_instance.'+label,supportingTerraformResources:[],actualSpecification:{engine:literal(db[0] .text,'engine')??'',engineVersion:literal(db[0] .text,'engine_version')??'',class:literal(db[0] .text,'instance_class')??''}});
 }return targets;
}
