/** Source-free commercial VM deployment semantics, independent of no-guest Gov profiles. */
import type{Env,Plan,TargetDesign}from'./types.ts';import{AWS_REGIONS}from'../../kit/regions.ts';import{regionEnvironment}from'../../kit/placement-regions.ts';import{parseVms}from'../../terraform/blueprints/migration/common.ts';import{topLevelBlocks}from'../../terraform/stack.ts';import{environmentStacks,type EnvironmentStack,type EnvironmentOptions}from'./pipeline/environments.ts';import type{PlanStacks}from'./generate/terraform.ts';import{awsAnsibleIdentity}from'./generate/inventory.ts';
import{osKind}from'./os.ts';
import{defaultRequirements}from'./options.ts';import{info,error,type Finding}from'../../core/findings.ts';
export function isCommercialNewLinuxDeployment(plan:Plan):boolean{
 const region=plan.requirements.regions.aws?.primary??'';
 if(plan.mode!=='new'||plan.awsMigrationBoundary||!AWS_REGIONS.includes(region)||regionEnvironment('aws',region)!=='commercial'||plan.requirements.regions.aws?.dr||plan.databases.length||plan.sharedStorage||!plan.workloads.length||!plan.apps.length||plan.appPlans?.length!==plan.apps.length)return false;
 const names=new Set(plan.workloads.map(w=>w.name));if(names.size!==plan.workloads.length||new Set(plan.workloads.map(w=>w.id)).size!==plan.workloads.length)return false;
 if(!plan.workloads.every(w=>w.synthetic===true&&w.source==='manual'&&!w.sourceUid&&!w.sourceRef&&w.disposition==='new'&&osKind(w.os)==='linux'))return false;
 const assigned:string[]=[],byName=new Map(plan.workloads.map(w=>[w.name,w]));
 for(const app of plan.apps){const ap=plan.appPlans?.find(p=>p.app===app.id);if(app.route!=='new'||ap?.origin!=='new'||ap.platform!=='aws'||!ap.variants.aws?.length)return false;for(const c of ap.variants.aws){if(c.kind!=='pattern'||c.tierPattern!=='vm'||c.databases.length||!c.servers.length)return false;for(const name of c.servers){if(byName.get(name)?.app!==app.name)return false;assigned.push(name);}}}
 return assigned.length===names.size&&new Set(assigned).size===names.size;
}
export function newLinuxDeploymentEnvironments(plan:Plan,override?:readonly Env[]):{environments:readonly Env[];source:string;nonprodPct:number}|undefined{
 if(!isCommercialNewLinuxDeployment(plan))return;
 const pct=new Set(plan.appPlans!.map(p=>p.load?.nonprodPct??25));if(pct.size!==1)throw Error('New Linux apps require one explicit shared nonproduction sizing policy.');
 if(override!==undefined)return{environments:override,source:'explicit generation selection',nonprodPct:[...pct][0]!};
 if(plan.governance)return{environments:plan.governance.environments,source:'saved Governance selection',nonprodPct:[...pct][0]!};
 const selected=plan.appPlans!.map(p=>p.load?.environments??(['prod'] as const));if(selected.some(e=>JSON.stringify(e)!==JSON.stringify(selected[0])))throw Error('New Linux apps have different environment selections; select an explicit project environment scope.');
 return{environments:selected[0]!,source:'new-service load profile',nonprodPct:[...pct][0]!};
}
export interface AwsNewLinuxTarget{readonly workload:string;readonly name:string;readonly env:Env;readonly terraformDir:string;readonly terraformResource:string;readonly identityTags:{readonly atk_plan:string;readonly atk_item:string;readonly atk_env:Env};readonly guestGroup:string;readonly guestLimit:string}
export function newLinuxGuestIdentity(plan:Plan):{joinWorkloadIds:readonly string[];cloudOnlyApps:readonly string[];findings:readonly Finding[]}|undefined{
 if(!isCommercialNewLinuxDeployment(plan))return;
 const cloudOnlyApps=plan.apps.filter(app=>plan.appPlans?.find(ap=>ap.app===app.id)?.design?.answers.identityModel==='cloud-iam-only').map(app=>app.name),excluded=new Set(cloudOnlyApps),findings:Finding[]=[];
 if(cloudOnlyApps.length){findings.push(info('plan.ansible.new-linux-cloud-identity','Explicit cloud-IAM-only applications receive no AD join or AD credential requirement. Global identity/DNS declarations remain unchanged and are not claimed satisfied by these guest procedures.'));
  const declared=plan.requirements.identity,defaults=defaultRequirements().identity;
  if(declared.adStrategy!=='none'&&(['adStrategy','domain','computerOu','linuxJoin'] as const).some(key=>declared[key]!==defaults[key]))findings.push(error('plan.ansible.new-linux-identity-conflict','Cloud-IAM-only applications ('+cloudOnlyApps.join(', ')+') conflict with nondefault global AD requirements. Reconcile the application identity choice and current Constraints identity/domain requirements with the owner; no AD join is emitted for these hosts and global requirements are not satisfied.',{path:'requirements.identity'}));
 }
 return{joinWorkloadIds:plan.workloads.filter(w=>!excluded.has(w.app)).map(w=>w.id),cloudOnlyApps,findings};
}
/** New VM sizing already creates separate per-environment items. Do not clone them again. */
export function newLinuxEnvironmentStacks(plan:Plan,stacks:PlanStacks,options:EnvironmentOptions,design:TargetDesign):ReturnType<typeof environmentStacks>{
 if(!isCommercialNewLinuxDeployment(plan))throw Error('Not a supported new Linux environment projection.');
 const result=environmentStacks(stacks,options,design),byId=new Map(plan.workloads.map(w=>[w.id,w])),source=stacks.perPlatform.aws?.items??[];
 return{...result,stacks:result.stacks.map(root=>({...root,items:root.items.map(item=>item.blueprintId!=='aws_mig_compute'?item:{...item,values:{...item.values,vms:String(source.find(i=>i.id===item.id&&i.blueprintId===item.blueprintId)?.values.vms??'').split('\n').filter(r=>r.trim()).filter(r=>byId.get(r.split(' | ')[17]?.trim()??'')?.env===root.env).join('\n')}})}))};
}
/** Bind every target to the actual generated environment grids AND emitted compute code. */
export function awsNewLinuxTargets(plan:Plan,design:TargetDesign,stacks:readonly EnvironmentStack[],files:Readonly<Record<string,string>>):readonly AwsNewLinuxTarget[]{
 if(!isCommercialNewLinuxDeployment(plan))throw Error('Not a supported source-free commercial Linux VM deployment.');
 const pd=design.platforms.find(p=>p.platform==='aws');if(!pd||pd.region!==plan.requirements.regions.aws?.primary||pd.compute.length!==plan.workloads.length||pd.compute.some(c=>c.method!==undefined&&c.method!=='rebuild'||!plan.workloads.some(w=>w.id===c.workload)))throw Error('Current new Linux VM target design is incomplete or contradicted.');
 const roots=stacks.filter(s=>s.platform==='aws');if(!roots.length||new Set(roots.map(s=>s.env)).size!==roots.length)throw Error('New Linux deployment requires distinct actual application environment roots.');
 const targets:AwsNewLinuxTarget[]=[];
 for(const root of roots){const expected=plan.workloads.filter(w=>w.env===root.env),dir='apps/'+root.folder,texts=Object.entries(files).filter(([n])=>n.startsWith(dir+'/')&&n.endsWith('.tf')).map(([,t])=>t),blocks=texts.flatMap(topLevelBlocks),resource=blocks.filter(b=>b.kind==='resource'&&b.labels[0]==='aws_instance'&&/for_each\s*=\s*local\.[A-Za-z0-9_]*mig_rebuild/.test(b.text));if(resource.length!==1)throw Error('New Linux compute resource is absent or ambiguous in '+dir);const findings:import('../../core/findings.ts').Finding[]=[];const vms=root.items.filter(i=>i.blueprintId==='aws_mig_compute').flatMap(i=>parseVms(String(i.values.vms??''),'gp3',findings,plan.id,true));if(findings.some(f=>f.severity==='error')||!expected.length||vms.length!==expected.length)throw Error('New Linux environment grid is incomplete in '+dir);
  for(const w of expected){const candidates=vms.filter(v=>v.resourceKey===w.id),vm=candidates[0];if(candidates.length!==1||!vm||vm.method!=='rebuild'||vm.env!==root.env||vm.name!==w.name)throw Error('New Linux item/environment identity is absent or ambiguous for '+w.id+' in '+dir);const text=texts.join('\n');if(!text.includes('atk_item = '+JSON.stringify(w.id))||!text.includes('atk_env = '+JSON.stringify(root.env)))throw Error('New Linux generated target tags are absent in '+dir);targets.push({workload:w.id,name:vm.name,env:root.env,terraformDir:dir,terraformResource:'aws_instance.'+resource[0]!.labels[1]+'['+JSON.stringify(w.id)+']',identityTags:{atk_plan:plan.id,atk_item:w.id,atk_env:root.env},guestGroup:awsAnsibleIdentity(plan.id,w.id).target,guestLimit:'platform_aws:&env_'+root.env});}
 }
 return targets;
}
export const AWS_NEW_LINUX_GUIDE=`# New commercial AWS Linux VM deployment

These are new VMs, not discovered source machines. Review and apply Foundation first, then each selected application environment using the actual protected landing_zone output. Environment targets are identified by plan/item/environment tags and their exact Terraform root; dev and prod are distinct resources even when they share the planning item ID.

The commercial compute module retains cloud-init: a key-only, password-locked ansible user, sudo and Python3. Supply the public SSH key through the declared variable and hold the private key in the approved controller secret boundary. Confirm the chosen image supports cloud-init and the package source; a configured user_data value does not prove completion. Review management routing/security groups and verify actual host keys through an approved independent channel before Ansible; keep host-key checking enabled. Optional golden-image/Packer and guest baseline artifacts remain legitimate commercial deployment tools and require their own owner-approved build/runtime prerequisites. No image build or guest command runs during export.

Run guest configuration only for the selected platform/environment after its Terraform apply and inventory refresh. Stable EC2 instance IDs and exact item/environment tags distinguish targets; never use a display name alone or configure all environments accidentally. Review generated baseline/application tasks, vault values and actual application-specific code, then verify service reachability and an owner-approved workload test. This is not proof of application deployment or authorization.

No source discovery, source freeze, migration replication, cutover or retirement is applicable. Recovery concerns the newly created resources/data and shared dependencies; preserve approved state/backups and review the saved Terraform change plan before removal. If an earlier export already produced incorrectly cloned environment rows, compare actual Terraform state, identities, backups and saved plans before adopting this corrected layout. Do not automatically move state or delete old clones. Keyed instance prevent_destroy remains enabled; reconcile ownership and retained data first. Price each environment, image build, storage/backup, network and guest operations separately. No data transfer, live AWS/SSH operation, crypto/product/ATO acceptance or savings is implied.
`;



