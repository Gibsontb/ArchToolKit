import{error,            }from'../../core/findings.js';
import{sha256}from'../../core/sha256.js';
import{DEFAULT_GENERATE}from'./options.js';
import{osKind}from'./os.js';
import{parseGovWindowsTransport,govWindowsSourceAddress,                        }from'./aws-gov-windows.js';
import{parseGovGreenfieldImage,govGreenfieldScopeError,                       }from'./aws-gov-greenfield.js';
                                               

                                                               
                                                                                         
                                                                                                                                                                                                                                                                                 
/** Owner-supplied planning declaration, never an independently verified authority or ATO. */
                                      
                                                                                                                                                                                                       
                                              
                                                                                                                                                                            
                                                                                                                                                                                                                                     
                                                                                                                                        
                                                                                                        
                                                
                                                                                                                 
 
const obj=(v        )                            =>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=(v        )            =>typeof v==='string'&&v.length>0&&v.length<=512&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
function exact(v        ,keys                  )                                    {if(!obj(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error('Invalid migration boundary record fields.');}
function texts(v                       ,keys                  ){if(keys.some(k=>!text(v[k])))throw Error('Complete the migration boundary references and handling details.');}
export function parseAwsMigrationBoundary(value        ,options                          ={})                     {
 exact(value,['v','workflow','partition','account','region','classification','boundaries','authorityRef','dataOwner','transfer','retention','clientCrypto','approvedProduct','architecture','metadata',...(obj(value)&&value.review!==undefined?['review']:[]),...(obj(value)&&value.windowsTransport!==undefined?['windowsTransport']:[]),...(obj(value)&&value.greenfieldImage!==undefined?['greenfieldImage']:[])]);
 if(value.v!==1||!['MGN_VM','GREENFIELD_LINUX_VM'].includes(String(value.workflow))||value.partition!=='aws-us-gov'||!['us-gov-east-1','us-gov-west-1'].includes(String(value.region))||!['UNCLASSIFIED','CUI'].includes(String(value.classification))||typeof value.account!=='string'||!/^\d{12}$/.test(value.account))throw Error('Use one exact GovCloud account/region, an existing VM migration or new Linux VM service workflow, and UNCLASSIFIED or CUI declaration only.');
 texts(value,['authorityRef']);exact(value.boundaries,['source','receiving','controller','logs','backup']);texts(value.boundaries,['source','receiving','controller','logs','backup']);
 for(const key of['dataOwner','transfer','retention']){const fields=key==='transfer'?['sourceBoundary','destinationBoundary']:key==='retention'?['schedule','disposal']:[];const d=value[key];exact(d,['decision','reference',...fields]);if(d.decision!=='APPROVED')throw Error('Record the responsible owner decisions explicitly.');texts(d,['reference',...fields]);}
 const transfer=value.transfer                          ;if(transfer.sourceBoundary!==value.boundaries.source||transfer.destinationBoundary!==value.boundaries.receiving)throw Error('Transfer boundaries must match the declared source and receiver.');
 exact(value.metadata,['exportControlled','reference','handling']);if(value.metadata.exportControlled!==false)throw Error('Exported workflow metadata must not contain export-controlled data.');texts(value.metadata,['reference','handling']);
 for(const key of['clientCrypto','approvedProduct','architecture']){const d=value[key];if(!obj(d)||!['REQUIRED','NOT_APPLICABLE'].includes(String(d.applicability)))throw Error('Record authority-reviewed applicability.');const fields=['applicability','authorityRef','reason',...(d.applicability==='REQUIRED'?key==='clientCrypto'?['module','version','mode','validationRef']:['approvalRef']:[])];exact(d,fields);texts(d,fields.filter(k=>k!=='applicability'));}
 if(value.workflow==='GREENFIELD_LINUX_VM'){parseGovGreenfieldImage(value.greenfieldImage);if(value.windowsTransport!==undefined)throw Error('Windows transport is outside the Linux greenfield profile.');}else if(value.greenfieldImage!==undefined)throw Error('Approved greenfield image is not an MGN migration declaration.');
 if(value.windowsTransport!==undefined)parseGovWindowsTransport(value.windowsTransport);
 if(value.review!==undefined){exact(value.review,['role','date','reference','snapshot']);texts(value.review,['role','date','reference']);if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value.review.date))||new Date(String(value.review.date)+'T00:00:00Z').toISOString().slice(0,10)!==value.review.date)throw Error('Use a valid review date.');if(typeof value.review.snapshot!=='string'||!/^sha256:[a-f0-9]{64}$/.test(value.review.snapshot))throw Error('Invalid reviewed migration snapshot.');}
 const parsed=JSON.parse(JSON.stringify(value))                        ;
 if(options.portableImport){const{review,...draft}=parsed;return draft;}return parsed;
}
function canonical(value        )       {if(Array.isArray(value))return'['+value.map(v=>canonical(v??null)).join(',')+']';if(obj(value))return'{'+Object.keys(value).filter(k=>value[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';return JSON.stringify(value)??'null';}
/** Descriptive exact binding, not a cryptographic signature or verified approval. */
export function awsMigrationBoundarySnapshot(plan     ,design                               )       {
 const{review,...declaration}=plan.awsMigrationBoundary??{};
 const value=canonical({v:1,planId:plan.id,mode:plan.mode,workloads:plan.workloads,databases:plan.databases,apps:plan.apps,edges:plan.edges,requirements:plan.requirements,designOverrides:plan.designOverrides,waveSettings:plan.waveSettings,appPlans:plan.appPlans,execution:plan.execution,networks:plan.networks,sharedStorage:plan.sharedStorage,generate:{...DEFAULT_GENERATE,...plan.generate},governance:plan.governance,design:design.platforms,declaration});
 if(value.length>32*1024*1024)throw Error('Migration review binding exceeds the bounded supported scope.');return'sha256:'+sha256(value);
}
export function reviewAwsMigrationBoundary(plan     ,design                               ,record                     ,review                                                             )                     {
 const draft=parseAwsMigrationBoundary(record,{portableImport:true}),next={...plan,awsMigrationBoundary:draft};return parseAwsMigrationBoundary({...draft,review:{...review,snapshot:awsMigrationBoundarySnapshot(next,design)}});
}
export function awsMigrationBoundaryFindings(plan     ,design                               ,options                            ={})          {
 const fail=(message       )=>[error('plan.aws-migration-boundary',message,{path:'awsMigrationBoundary'})];
 try{if(!plan.awsMigrationBoundary)return fail('Record the GovCloud migration receiving-boundary declaration and review the current design in Constraints.');const record=parseAwsMigrationBoundary(plan.awsMigrationBoundary),aws=design.platforms.filter(p=>p.platform==='aws');
 if(options.appIds){const all=new Set(plan.apps.map(a=>a.id)),selected=new Set(options.appIds);if(all.size!==selected.size||options.appIds.length!==selected.size||[...selected].some(id=>!all.has(id)))return fail('This GovCloud profile binds the complete current VM/application scope. Select every reviewed application; subset and independently changed child-scope generation remain unqualified.');}
 if(!record.review||record.review.snapshot!==awsMigrationBoundarySnapshot(plan,design))return fail('The GovCloud migration declaration is unreviewed or its bound plan/design/wave/source scope changed. Review the current scope in Constraints.');
 if(!aws.length||aws.some(p=>p.region!==record.region||!!p.drRegion)||plan.requirements.regions.aws?.primary!==record.region||!!plan.requirements.regions.aws?.dr||plan.requirements.sovereignty==='air-gapped')return fail('The declared GovCloud account/region scope does not match the actual single-region design.');
 if(aws.some(p=>p.scope&&p.scope!==record.account))return fail('The actual AWS account scope contradicts the reviewed receiving account.');
 if(record.workflow==='GREENFIELD_LINUX_VM'){const problem=govGreenfieldScopeError(plan,design);return problem?fail(problem):[];}
 if(plan.workloads.some(w=>osKind(w.os)==='windows')&&(!record.windowsTransport||plan.workloads.some(w=>osKind(w.os)==='windows'&&w.os!=='win-2022')))return fail("Windows guests require this GovCloud profile's reviewed, certificate-validated Windows Server 2022 transport with existing client-certificate authentication. Other Windows guests and missing transport declarations remain withheld.");
 if(record.windowsTransport&&plan.workloads.some(w=>osKind(w.os)==='windows'&&!govWindowsSourceAddress(w)))return fail('The Gov Windows certificate profile requires each Windows source to have an exact reviewed RFC1918 IPv4 inventory endpoint. Correct the source IPs before code export; IPv6, missing or public source endpoints are outside this profile.');
 const compute=aws.flatMap(p=>p.compute),workloadIds=new Set(plan.workloads.map(w=>w.id)),computeIds=new Set(compute.map(c=>c.workload));
 if(!compute.length||workloadIds.size!==plan.workloads.length||computeIds.size!==compute.length||compute.length!==plan.workloads.length||compute.some(c=>(c.method!==undefined&&c.method!=='replicate')||c.image.kind!=='replicated'||!workloadIds.has(c.workload))||plan.workloads.some(w=>!computeIds.has(w.id))||aws.some(p=>p.databases.length||p.relocate))return fail('Only one explicit replicated EC2 target per uniquely identified existing VM source is qualified by this GovCloud profile.');
 if((plan.appPlans??[]).some(a=>a.origin==='new'||(a.variants.aws??[]).some(c=>c.kind!=='pattern'||c.databases.length>0||!!c.tierPattern&&c.tierPattern!=='vm')))return fail('Additional resource/configuration components, new services and non-VM application patterns are outside this GovCloud migration workflow.');
 if(plan.databases.length||plan.execution?.mgn?.replication==='agentless'||plan.workloads.length===0||plan.workloads.some(w=>!w.sourceUid)||new Set(plan.workloads.map(w=>w.sourceUid)).size!==plan.workloads.length)return fail('This bounded GovCloud workflow supports uniquely identified existing VM sources with agent-based MGN only; database, agentless, empty and unresolved scopes remain unqualified.');
 return[];}catch(cause){return fail(cause instanceof Error?cause.message:String(cause));}
}
export const AWS_MIGRATION_BOUNDARY_STATUS={status:'DECLARED_PLANNING_BOUNDARY_ONLY',independentlyVerified:false,authorizationGranted:false,liveAcceptanceVerified:false}        ;
