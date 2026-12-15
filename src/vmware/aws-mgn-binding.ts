import {parseUniqueJson} from '../core/strict-json.ts';
import {toCsv} from '../core/csv.ts';
import {validateMgnSourceMetadata} from '../cloud/aws-mgn-bootstrap-service.ts';
import{isGovMgnRegion,mgnSourceArn}from'../cloud/aws-gov-endpoints.ts';
import{awsMigrationBoundaryFindings,parseAwsMigrationBoundary}from'../multicloud/plan/aws-migration-boundary.ts';
import {inventoryVmSourceUid,isWorkload,type Inventory} from './inventory.ts';
import {movePathFor} from '../multicloud/plan/execute/paths.ts';
import type {Plan,PlanDecision,TargetDesign} from '../multicloud/plan/types.ts';
import type {WaveView} from '../multicloud/plan/governance/comms.ts';

export const MGN_BINDING_PAIR_LIMIT=200;
export const MGN_BINDING_BYTE_LIMIT=16*1024*1024;
export interface MgnBindingContext{readonly plan:Plan;readonly decision:PlanDecision;readonly design:TargetDesign;readonly waves:readonly WaveView[]}
export interface MgnBindingInput{readonly config:string;readonly handoff:string}
type Obj=Record<string,unknown>;
const object=(value:unknown):Obj=>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Expected a JSON object.');return value as Obj;};
const canonical=(value:unknown):string=>JSON.stringify(sort(value));
function sort(value:unknown):unknown{return Array.isArray(value)?value.map(sort):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,v])=>[key,sort(v)])):value;}
export function mgnBiosUuid(value:unknown):string|undefined{
 if(typeof value!=='string')return;const compact=value.trim().replace(/-/g,'').toLowerCase();
 if(!/^[a-f0-9]{32}$/.test(compact)||/^0+$|^f+$/.test(compact))return;
 return [compact.slice(0,8),compact.slice(8,12),compact.slice(12,16),compact.slice(16,20),compact.slice(20)].join('-');
}
/** SHA256 binds local context, not a signature, authorization or validated crypto claim. */
export async function mgnBindingSha256(text:string):Promise<string>{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('');}
export function mgnBindingContextSignature(ctx:MgnBindingContext):string{
 return canonical({planId:ctx.plan.id,workloads:ctx.plan.workloads.map(w=>({id:w.id,name:w.name,sourceUid:w.sourceUid,origin:w.origin,os:w.os,chosen:ctx.decision.items[w.id]?.chosen?.platform,path:movePathFor(w,ctx.plan,ctx.decision)})),execution:ctx.plan.execution??null,...(ctx.plan.awsMigrationBoundary?{awsMigrationBoundary:ctx.plan.awsMigrationBoundary}:{}),aws:ctx.design.platforms.filter(p=>p.platform==='aws'),waves:ctx.waves.map(w=>({n:w.n,items:w.items.map(i=>({id:i.id,kind:i.kind}))}))});
}
export function mgnBindingInventorySignature(inventory:Inventory):string{
 return canonical(inventory.vms.filter(isWorkload).map(vm=>({uid:inventoryVmSourceUid(vm)??'',smbios:mgnBiosUuid(vm.smbiosUuid)??'',vcpu:vm.vcpu,memoryGib:vm.memoryGib,guestOs:vm.guestOs,rdmGib:vm.rdmGib,disks:vm.disks??[]})).sort((a,b)=>a.uid.localeCompare(b.uid)||a.smbios.localeCompare(b.smbios)));
}
function approvedConfig(raw:string):Obj{
 if(new TextEncoder().encode(raw).length>65536)throw Error('Bootstrap config exceeds64KiB.');const c=object(parseUniqueJson(raw,{maxCharacters:65536,maxNodes:5000}));
 const strings=['region','account','os','osRelease','biosUuid','hostname','userId','installerSha512','staging','kms','authorization','diskScope'];
 if(strings.some(key=>typeof c[key]!=='string')||c.approved!==true||c.version!==1)throw Error('Use the exact approved bootstrap config; coerced fields are not accepted.');
 const built=validateMgnSourceMetadata({aws_region:c.region as string,account:c.account as string,os:c.os as string,os_release:c.osRelease as string,bios_uuid:c.biosUuid as string,hostname:c.hostname as string,user_id:c.userId as string,installer_sha512:c.installerSha512 as string,staging:c.staging as string,kms:c.kms as string,authorization:c.authorization as string,disk_scope:c.diskScope as string,groups:JSON.stringify(c.groups),disks:JSON.stringify(c.disks),approved:'true'},isGovMgnRegion(c.region as string)?'gov-existing-source':'commercial-bootstrap');
 if(built.findings.some(f=>f.severity==='error')||canonical(built.config)!==canonical(c))throw Error('Config shape or approved source metadata changed.');return c;
}
export interface MgnSourceBinding{
 readonly itemId:string;readonly sourceUid:string;readonly name:string;readonly vcenter:string;readonly wave:number;
 readonly biosUuid:string;readonly userProvidedID:string;readonly sourceServerID:string;readonly sourceArn:string;readonly ec2LaunchTemplateID:string;
 readonly account:string;readonly region:string;readonly configSha256:string;
}
export async function reconcileMgnBindingBatch(inputs:readonly MgnBindingInput[],inventory:Inventory,ctx:MgnBindingContext,expectedAccount:string,wave:number){
 if(!/^[0-9]{12}$/.test(expectedAccount)||!Number.isSafeInteger(wave)||wave<1)throw Error('Choose an exact target account and positive wave.');
 if(inputs.length<1||inputs.length>MGN_BINDING_PAIR_LIMIT||inputs.reduce((n,p)=>n+new TextEncoder().encode(p.config+p.handoff).length,0)>MGN_BINDING_BYTE_LIMIT)throw Error('Use1–200 config/handoff pairs and at most16MiB per wave batch.');
 if((ctx.plan.execution?.mgn?.replication??'agent')!=='agent')throw Error('These recorded bootstrap handoffs are agent-based. Agentless registration requires its separate reviewed binding evidence.');
 const aws=ctx.design.platforms.filter(p=>p.platform==='aws');if(aws.length!==1)throw Error('An exact single AWS target design is required.');const target=aws[0]!;
 const gov=isGovMgnRegion(target.region);if(gov&&(awsMigrationBoundaryFindings(ctx.plan,ctx.design).some(f=>f.severity==='error')||ctx.plan.awsMigrationBoundary?.account!==expectedAccount))throw Error('Review the exact current GovCloud migration boundary/account before linking existing sources.');
 if(/^\d{12}$/.test(target.scope??'')&&target.scope!==expectedAccount)throw Error('Target design account conflicts with the expected account.');
 if(new Set(ctx.waves.map(w=>w.n)).size!==ctx.waves.length||ctx.waves.filter(w=>w.n===wave).length!==1)throw Error('Missing or duplicate selected wave.');
 const workloads=ctx.plan.workloads;if(new Set(workloads.map(w=>w.id)).size!==workloads.length)throw Error('Duplicate plan workload IDs.');
 const planByUid=new Map<string,typeof workloads[number][]>();for(const w of workloads)if(w.sourceUid){const rows=planByUid.get(w.sourceUid)??[];rows.push(w);planByUid.set(w.sourceUid,rows);}
 const invByBios=new Map<string,typeof inventory.vms[number][]>(),uidCounts=new Map<string,number>();
 for(const vm of inventory.vms.filter(isWorkload)){const bios=mgnBiosUuid(vm.smbiosUuid),uid=inventoryVmSourceUid(vm);if(uid)uidCounts.set(uid,(uidCounts.get(uid)??0)+1);if(bios){const rows=invByBios.get(bios)??[];rows.push(vm);invByBios.set(bios,rows);}}
 const bindings:MgnSourceBinding[]=[],usedUid=new Set<string>(),usedBios=new Set<string>(),usedArn=new Set<string>(),usedUser=new Set<string>(),originals:{config:string;handoff:string}[]=[];
 for(const input of inputs){
  const c=approvedConfig(input.config),h=object(parseUniqueJson(input.handoff,{maxCharacters:16384,maxNodes:1000})),sha=await mgnBindingSha256(input.config);
  const required=['stage','sourceServerID','sourceArn','biosUuid','userProvidedID','configSha256','region','account','observedBeforeActionReplicationState','readyForPilot','readOnly','ec2LaunchTemplateID','nextBuilder'];
  if(canonical(Object.keys(h).sort())!==canonical(required.sort())||h.stage!=='handoff'||h.readOnly!==true||h.readyForPilot!==false||h.nextBuilder!=='aws_service_mgn_pilot')throw Error('Only the exact recorded bootstrap handoff is accepted; no readiness or mutation report.');
  if(h.observedBeforeActionReplicationState!==null&&(typeof h.observedBeforeActionReplicationState!=='string'||!/^[A-Z_]{1,64}$/.test(h.observedBeforeActionReplicationState)))throw Error('Unexpected recorded replication-state metadata.');
  if(h.account!==expectedAccount||h.account!==c.account||h.region!==c.region||h.region!==target.region||h.configSha256!==sha||h.biosUuid!==c.biosUuid||h.userProvidedID!==c.userId)throw Error('Handoff config hash, account, region or source identity mismatch.');
  if(typeof h.sourceServerID!=='string'||!/^s-[a-zA-Z0-9]{17}$/.test(h.sourceServerID)||h.sourceArn!==mgnSourceArn(h.region as string,h.account as string,h.sourceServerID)||typeof h.ec2LaunchTemplateID!=='string'||!/^lt-[0-9a-f]{17}$/.test(h.ec2LaunchTemplateID))throw Error('Invalid exact MGN source ARN/ID or per-source launch-template pointer.');
  const bios=mgnBiosUuid(c.biosUuid)!;const matches=invByBios.get(bios)??[];
  if(matches.length!==1)throw Error('Current inventory needs one unique explicit SMBIOS UUID for this source across vCenters. Capture/reconcile SMBIOS UUID metadata; generic UUID, MoRef and names are not BIOS evidence.');
  const vm=matches[0]!,uid=inventoryVmSourceUid(vm);if(!uid||uidCounts.get(uid)!==1)throw Error('Missing or duplicate stable inventory identity; reconcile the current source inventory.');
  if((vm.rdmGib??0)>0||vm.disks?.some(d=>d.raw||/multiwriter/i.test(d.sharing??'')||(/physical|virtual/i.test(d.sharedBus??'')&&d.sharedBus!=='noSharing')))throw Error('Known RDM/shared/cluster disks require their separate consistency and recovery design.');
  const planned=planByUid.get(uid)??[];if(planned.length!==1)throw Error('Stable source UID must identify exactly one plan workload; no name fallback.');const w=planned[0]!;
  if(ctx.decision.items[w.id]?.chosen?.platform!=='aws'||movePathFor(w,ctx.plan,ctx.decision)!=='aws-mgn')throw Error('The workload must currently choose AWS and the MGN execution path.');
  const memberships=ctx.waves.flatMap(v=>v.items.filter(i=>i.kind==='workload'&&i.id===w.id).map(()=>v.n));if(memberships.length!==1||memberships[0]!==wave)throw Error('Workload is absent from, duplicated in, or assigned to another wave.');
  if(usedUid.has(uid)||usedBios.has(bios)||usedArn.has(h.sourceArn as string)||usedUser.has(c.userId as string))throw Error('Duplicate stable source, BIOS UUID, user-provided ID or MGN ARN in this batch.');
  usedUid.add(uid);usedBios.add(bios);usedArn.add(h.sourceArn as string);usedUser.add(c.userId as string);originals.push({config:input.config,handoff:input.handoff});
  bindings.push({itemId:w.id,sourceUid:uid,name:w.name,vcenter:vm.vcenter??'',wave,biosUuid:bios,userProvidedID:c.userId as string,sourceServerID:h.sourceServerID,sourceArn:h.sourceArn as string,ec2LaunchTemplateID:h.ec2LaunchTemplateID,account:expectedAccount,region:h.region as string,configSha256:sha});
 }
 const eligible=ctx.waves.find(w=>w.n===wave)!.items.filter(i=>i.kind==='workload').map(i=>workloads.find(w=>w.id===i.id)).filter(w=>w&&ctx.decision.items[w.id]?.chosen?.platform==='aws'&&movePathFor(w,ctx.plan,ctx.decision)==='aws-mgn');
 const pending=eligible.filter(w=>!usedUid.has(w!.sourceUid??'')).map(w=>({itemId:w!.id,sourceUid:w!.sourceUid??'',reason:'No binding in this incremental wave batch'}));
 const contextSignature=mgnBindingContextSignature(ctx),inventorySignature=mgnBindingInventorySignature(inventory);
 return{planId:ctx.plan.id,planName:ctx.plan.name,wave,account:expectedAccount,region:target.region,...(gov?{awsMigrationBoundary:parseAwsMigrationBoundary(ctx.plan.awsMigrationBoundary)}:{}),bindings,originals,pending,waveCoverageComplete:pending.length===0,contextSignature,inventorySignature,contextSha256:await mgnBindingSha256(contextSignature),inventorySha256:await mgnBindingSha256(inventorySignature),liveIdentityVerified:false,readyForPilot:false};
}
export type MgnBindingBatch=Awaited<ReturnType<typeof reconcileMgnBindingBatch>>;
export function mgnBindingFiles(value:MgnBindingBatch):Record<string,string>{
 const limitations=(value.awsMigrationBoundary?'GovCloud existing-source execution only: standalone bootstrap/pilot builders are not qualified; exact current runtime preflight and independent owner authorization remain mandatory. ':'')+'Recorded unsigned owner-run handoffs bound to local inventory and plan context at export only. No replication health, licensing, application readiness or authorization is established. Existing pilot preflight remains mandatory. The optional execution-kit runtime guard rechecks current AWS source identity and template metadata; it cannot reread browser inventory. Legacy tag selection without the binding file is not BIOS verification.';
 const safe=(v:string)=>/^[=+@\t\r\n-]/.test(v.trimStart())?"'"+v:v;
 const csv=toCsv(value.bindings.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,typeof v==='string'?safe(v):v]))));
 const report={kind:'archtoolkit.mgn-source-bindings',version:1,planId:value.planId,wave:value.wave,account:value.account,region:value.region,...(value.awsMigrationBoundary?{awsMigrationBoundary:value.awsMigrationBoundary}:{}),bindings:value.bindings,pending:value.pending,waveCoverageComplete:value.waveCoverageComplete,contextSha256:value.contextSha256,inventorySha256:value.inventorySha256,liveIdentityVerified:false,readyForPilot:false,limitations,originals:value.originals};
 const markdown=['# Reviewed MGN source linkage','',`Plan ID: ${value.planId.replace(/[\r\n<>`]/g,' ')}. Wave ${value.wave}. ${value.bindings.length} bound sources; ${value.pending.length} MGN workloads pending in this batch.`, '',limitations,'','Each selected source is linked by explicit inventory SMBIOS UUID and stable source UID, never display name. A batch contains at most200 pairs; use incremental wave batches. Runtime mutating verbs require complete current manifest MGN-wave coverage of at most200 sources; this is a software bound, not an AWS limit. Split/replan larger waves before executing; partial batches support read-only status and cannot authorize a partial wave mutation.','After owner review, copy mgn/source-bindings.json to migration/execute/paths/aws-mgn/source-bindings.json in the exact current execution kit. Protect the original metadata. Python3 and AWS CLIv2 are required on the approved controller. A present invalid file never falls back to legacy tags. Run read-only status first; the guard checks the full current plan/wave/source UID, caller account, exact current MGN BIOS/user ID/source ARN and launch-template pointer before source selection.','The original config and handoff bytes are in source-bindings.json. SHA256 detects local context changes and does not authenticate those files or establish FIPS validation. Regenerate/review the binding when browser inventory or plan context changes; the controller cannot inspect browser IndexedDB.','No executable script is included or run by this attachment. Pilot input hints omit target IAM/network/KMS/launch/approval fields that still require independent review. The existing execution kit contains the optional read-only guard; normal verb effects and independent approvals still apply.',''].join('\n');
 return{'mgn/source-bindings.json':JSON.stringify(report,null,2)+'\n','mgn/source-bindings.csv':csv,'mgn/SOURCE-LINKAGE.md':markdown,'mgn/pilot-input-hints.json':JSON.stringify({nextBuilder:value.awsMigrationBoundary?null:'aws_service_mgn_pilot',...(value.awsMigrationBoundary?{workflow:'existing-source-execution-kit',standalonePilotQualified:false}:{}),readyForPilot:false,records:value.bindings.map(b=>({itemId:b.itemId,sourceUid:b.sourceUid,account:b.account,region:b.region,sourceArn:b.sourceArn,ec2LaunchTemplateID:b.ec2LaunchTemplateID,bootstrapConfigSha256:b.configSha256})),missing:'Review all other pilot builder fields, current source state, target launch settings and independent owner approval.'},null,2)+'\n'};
}
