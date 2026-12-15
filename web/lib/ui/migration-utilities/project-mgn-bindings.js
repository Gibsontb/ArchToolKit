import {parseUniqueJson} from '../../core/strict-json.js';
import {MGN_BINDING_RUNTIME} from '../../multicloud/plan/execute/paths/mgn-binding-runtime.js';
import {mgnBindingFiles,mgnBindingSha256,MGN_BINDING_BYTE_LIMIT,                    } from '../../vmware/aws-mgn-binding.js';
import {reportMgnEvidenceFiles,                      } from '../../multicloud/plan/governance/mgn-evidence-files.js';
import{isGovMgnRegion,mgnSourceArn,GOV_MGN_REGIONS}from'../../cloud/aws-gov-endpoints.js';
import{parseAwsMigrationBoundary}from'../../multicloud/plan/aws-migration-boundary.js';

                                                                                           
                                
const object=(value        )    =>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid MGN project evidence object.');return value       ;};
const require=(ok        ,message='Current project MGN identity or wave does not match reviewed binding.')=>{if(!ok)throw Error(message);};
const parse=(text       ,maxCharacters=MGN_BINDING_BYTE_LIMIT)=>object(parseUniqueJson(text,{maxCharacters,maxNodes:maxCharacters>MGN_BINDING_BYTE_LIMIT?1000000:100000}));
const uuid=(value        )=>typeof value==='string'?value.replaceAll('-','').toLowerCase():'';

/** Extract the fixed metadata from a project already validated by projectWithMgnBindings. */
export function reportMgnEvidence(project             )                  {
 const prefix=project.root+'/reviewed-mgn/';
 const value={sourceBindings:project.files[prefix+'source-bindings.json'] ,csv:project.files[prefix+'source-bindings.csv'] ,markdown:project.files[prefix+'SOURCE-LINKAGE.md'] ,pilotHints:project.files[prefix+'pilot-input-hints.json'] };
 reportMgnEvidenceFiles(value,[]);
 require(value.sourceBindings===project.files[project.root+'/migration/execute/paths/aws-mgn/source-bindings.json'],'MGN metadata must come from a current validated project attachment.');
 return value;
}

/** Optional reviewed evidence only. UI must assert fresh inventory/context/review again after archive generation. */
export async function projectWithMgnBindings                        (project  ,batch                 )           {
 if(batch===undefined)return project;
 require(/^[A-Za-z0-9._-]+$/.test(project.root)&&project.root!=='.'&&project.root!=='..','Invalid project root for MGN evidence.');
 const prefix=project.root+'/',execution='migration/execute/',base=prefix+execution;
 const manifestText=project.files[base+'manifest/items.json'],script=project.files[base+'paths/aws-mgn/mgn.sh'];
 require(typeof manifestText==='string'&&typeof script==='string'&&['--require-complete-wave','verb_prepare()','verb_test()','verb_cutover()','verb_rollback()'].every(part=>script.includes(part))&&typeof project.files[base+'paths/aws-mgn/README.md']==='string'&&project.files[base+'paths/aws-mgn/verify-source-binding.py']===MGN_BINDING_RUNTIME,'MGN attachment requires the current execution kit, procedures and exact binding guard.');
 const manifest=parse(manifestText ,134217728),items=manifest.items;
 require(manifest.kind==='archtoolkit.migration-manifest'&&manifest.v===1&&manifest.planId===batch.planId&&Array.isArray(items));
 const rows=(items             ).map(object),byId=new Map(rows.map(row=>[row.id,row]));require(byId.size===rows.length);
 require(Number.isSafeInteger(batch.wave)&&batch.wave>0&&/^[0-9]{12}$/.test(batch.account)&&typeof batch.region==='string'&&['us-east-1','us-west-2',...GOV_MGN_REGIONS].includes(batch.region)&&batch.liveIdentityVerified===false&&batch.readyForPilot===false);
 if(isGovMgnRegion(batch.region)){
  const record=parseAwsMigrationBoundary(batch.awsMigrationBoundary),current=parseAwsMigrationBoundary(manifest.awsMigrationBoundary);
  const canonical=(v        )       =>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>JSON.stringify(k)+':'+canonical(x)).join(',')+'}':JSON.stringify(v)??'null';
  require(!!record.review&&record.account===batch.account&&record.region===batch.region&&canonical(record)===canonical(current),'GovCloud project boundary/account/region must exactly match the current reviewed binding.');
 }
 require(Array.isArray(batch.bindings)&&batch.bindings.length>=1&&batch.bindings.length<=200&&Array.isArray(batch.originals)&&batch.originals.length===batch.bindings.length);
 const servers=parse(project.files[base+'paths/aws-mgn/servers.json']??'');
 const ids=new Set        (),uids=new Set        (),bios=new Set        (),arns=new Set        (),users=new Set        (),launchPaths         =[];
 const configs=new Map                                       ();
 let originalBytes=0;
 for(const original of batch.originals){
  require(typeof original.config==='string'&&typeof original.handoff==='string');
  const configBytes=new TextEncoder().encode(original.config).length,handoffBytes=new TextEncoder().encode(original.handoff).length;
  originalBytes+=configBytes+handoffBytes;require(configBytes<=65536&&handoffBytes<=16384&&originalBytes<=MGN_BINDING_BYTE_LIMIT,'MGN original evidence exceeds its bounded allowance.');
  const sha=await mgnBindingSha256(original.config);require(!configs.has(sha));configs.set(sha,original);
 }
 for(const binding of batch.bindings){
  const item=byId.get(binding.itemId);require(item);const source=object(item .source),target=object(item .target),server=object(servers[binding.itemId]);
  require(item .kind==='workload'&&item .path==='aws-mgn'&&item .wave===batch.wave&&source.platform==='vsphere'&&source.sourceUid===binding.sourceUid&&typeof binding.sourceUid==='string'&&binding.sourceUid.length>0&&target.platform==='aws'&&target.region===batch.region&&typeof item .resource==='string'&&item .resource.length>0&&server.file===item .resource);
  require(typeof item .resource==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,199}$/.test(item .resource),'Invalid current MGN resource file token.');
  for(const phase of ['test','cutover']){const path=execution+'paths/aws-mgn/launch/'+item .resource+'.'+phase+'.json';require(typeof project.files[prefix+path]==='string','MGN attachment requires each emitted test and cutover launch file.');parse(project.files[prefix+path] );launchPaths.push(path);}
  require(binding.account===batch.account&&binding.region===batch.region&&binding.wave===batch.wave&&/^s-[A-Za-z0-9]{17}$/.test(binding.sourceServerID)&&binding.sourceArn===mgnSourceArn(batch.region,batch.account,binding.sourceServerID)&&/^lt-[0-9a-f]{17}$/.test(binding.ec2LaunchTemplateID)&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(binding.userProvidedID));
  const identity=uuid(binding.biosUuid);require(/^[0-9a-f]{32}$/.test(identity)&&identity!=='0'.repeat(32)&&identity!=='f'.repeat(32));
  require(!ids.has(binding.itemId)&&!uids.has(binding.sourceUid)&&!bios.has(identity)&&!arns.has(binding.sourceArn)&&!users.has(binding.userProvidedID));
  require(rows.filter(row=>row.kind==='workload'&&object(row.source).sourceUid===binding.sourceUid).length===1);
  ids.add(binding.itemId);uids.add(binding.sourceUid);bios.add(identity);arns.add(binding.sourceArn);users.add(binding.userProvidedID);
  const original=configs.get(binding.configSha256);require(original);const c=parse(original .config,65536),h=parse(original .handoff,16384);
  require(c.version===1&&c.approved===true&&c.diskScope==='NONE_CONFIRMED'&&c.account===batch.account&&c.region===batch.region&&uuid(c.biosUuid)===identity&&c.userId===binding.userProvidedID&&(c.os==='LINUX'||c.os==='WINDOWS'));
  require(h.stage==='handoff'&&h.readOnly===true&&h.readyForPilot===false&&h.nextBuilder==='aws_service_mgn_pilot'&&h.configSha256===binding.configSha256&&h.account===batch.account&&h.region===batch.region&&h.sourceServerID===binding.sourceServerID&&h.sourceArn===binding.sourceArn&&uuid(h.biosUuid)===identity&&h.userProvidedID===binding.userProvidedID&&h.ec2LaunchTemplateID===binding.ec2LaunchTemplateID);
 }
 require(configs.size===ids.size);
 const waveRows=rows.filter(row=>row.kind==='workload'&&row.path==='aws-mgn'&&row.wave===batch.wave),pending=waveRows.filter(row=>!ids.has(row.id          )).map(row=>row.id          ).sort();
 require(Array.isArray(batch.pending)&&JSON.stringify(batch.pending.map(row=>row.itemId).sort())===JSON.stringify(pending)&&batch.waveCoverageComplete===(pending.length===0),'Reviewed MGN pending coverage differs from the current selected manifest wave.');
 const otherWaves=rows.filter(row=>row.kind==='workload'&&row.path==='aws-mgn'&&row.wave!==batch.wave).map(row=>({itemId:row.id,wave:row.wave}));
 const generated=mgnBindingFiles(batch),additions                      ={};
 for(const [path,text] of Object.entries(generated))additions['reviewed-mgn/'+path.slice('mgn/'.length)]=text;
 const originalJson=generated['mgn/source-bindings.json'] ;require(new TextEncoder().encode(originalJson).length<=MGN_BINDING_BYTE_LIMIT,'Serialized MGN binding exceeds the runtime16MiB allowance.');
 const runtime=execution+'paths/aws-mgn/source-bindings.json';additions[runtime]=originalJson;
 const files={...project.files};for(const [path,text]of Object.entries(additions)){require(!Object.hasOwn(files,prefix+path),'MGN evidence cannot overwrite an existing archive file.');files[prefix+path]=text;}
 const status=batch.waveCoverageComplete?'Selected-wave binding coverage is complete.':'PARTIAL BATCH: read-only status only; all mutating verbs remain blocked.';
 const qualification=`Wave ${batch.wave}: ${batch.bindings.length} bound, ${pending.length} pending in this wave; ${otherWaves.length} MGN items in other waves are outside this attachment. ${status} Recorded unsigned evidence and fresh metadata checks do not establish authorization, application readiness or atomic protection from concurrent changes. The expected account is owner-reviewed input, checked against the current design scope when that scope is a12-digit account; account approval is not inferred from the emitted manifest. Live caller account remains unverified until runtime. Use only the selected wave; other waves require their own current reviewed complete batch. The200-source bound is a software limit, not an AWS limit.`;
 const links                                    =[['Recorded originals and exact runtime binding','reviewed-mgn/source-bindings.json'],['Source linkage and pending coverage','reviewed-mgn/SOURCE-LINKAGE.md'],['Source linkage CSV','reviewed-mgn/source-bindings.csv'],['Pilot input hints','reviewed-mgn/pilot-input-hints.json'],['Installed optional runtime binding',runtime],['Existing-source prepare, isolated test, cutover and rollback procedures',execution+'paths/aws-mgn/README.md'],['Execution commands and state guards',execution+'paths/aws-mgn/mgn.sh'],['Exact source binding runtime verifier',execution+'paths/aws-mgn/verify-source-binding.py'],...launchPaths.map(path=>['Emitted '+(path.endsWith('.test.json')?'isolated test':'production cutover')+' launch settings',path]         )];
 const markdown=(relative       )=>'\n\n## Reviewed MGN source linkage and execution handoff\n\n'+qualification+'\n\n'+links.map(([label,path])=>`- [${label}](${relative}${path})`).join('\n')+(batch.awsMigrationBoundary?'\n\nGovCloud uses the linked existing-source execution kit only; standalone bootstrap, pilot and cutover builders remain unqualified for this profile. Exact original metadata is preserved in the binding. No owner authorization is established. Start with read-only status on the reviewed controller.\n':'\n\nBootstrap reference: `aws_service_mgn_bootstrap`; exact original `BOOTSTRAP-CONFIG.json` and `PILOT-HANDOFF.json` byte strings are preserved inside the binding JSON. Pilot reference: `aws_service_mgn_pilot`; cutover reference: `aws_service_mgn_cutover`. These separate builders still require their reviewed target network, IAM, KMS, launch and owner inputs. The included execution kit also implements isolated test, cutover, rollback and finalize with its existing independent gates. Start with read-only `status --wave '+batch.wave+'`; follow the linked procedures rather than treating this attachment as approval. No installer or AWS command runs during export.\n');
 for(const [path,relative]of [['reports/migration-project-plan.md','../'],['README.md','']]         ){require(typeof files[prefix+path]==='string','MGN attachment requires project plan and README.');files[prefix+path]+=markdown(relative);}
 const html=prefix+'reports/migration-project-plan.html';require(typeof files[html]==='string'&&files[html].includes('</body>'),'MGN attachment requires project plan HTML.');
 files[html]=files[html] .replace('</body>','<section><h2>Reviewed MGN source linkage and execution handoff</h2><p>'+qualification+'</p><ul>'+links.map(([label,path])=>`<li><a href="../${path}">${label}</a></li>`).join('')+'</ul><p>Bootstrap: aws_service_mgn_bootstrap. Pilot: aws_service_mgn_pilot. Cutover: aws_service_mgn_cutover. Original config and handoff byte strings are preserved in the binding JSON. Follow existing independent execution gates and the linked procedures.</p></section></body>');
 const indexPath=prefix+'reports/generated-code-index.json';if(typeof files[indexPath]==='string'){const index=parse(files[indexPath],134217728);require(!Object.hasOwn(index,'mgnEvidence'),'MGN index already contains evidence.');files[indexPath]=JSON.stringify({...index,mgnEvidence:{account:batch.account,region:batch.region,accountProvenance:'OWNER_EXPECTED_ACCOUNT_WITH_CURRENT_DESIGN_SCOPE_CONFLICT_CHECK',contextSha256:batch.contextSha256,inventorySha256:batch.inventorySha256,wave:batch.wave,bound:batch.bindings.length,pending,otherWaveItems:otherWaves,completeSelectedWave:batch.waveCoverageComplete,liveIdentityVerified:false,readyForPilot:false,builders:batch.awsMigrationBoundary?[]:['aws_service_mgn_bootstrap','aws_service_mgn_pilot','aws_service_mgn_cutover'],...(batch.awsMigrationBoundary?{workflow:'existing-source-execution-kit',standaloneBuildersQualified:false}:{}),files:Object.keys(additions).map(path=>'../'+path),procedureFiles:links.filter(([,path])=>path.startsWith(execution)).map(([,path])=>'../'+path)}},null,2)+'\n';}
 return{...project,files:Object.fromEntries(Object.entries(files).sort(([a],[b])=>a.localeCompare(b)))};
}
