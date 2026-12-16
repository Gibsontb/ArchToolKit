import type{Plan,PlanDecision,TargetDesign}from'./types.ts';
import{defaultRequirements}from'./options.ts';
import{osKind}from'./os.ts';
import{error,info,type Finding}from'../../core/findings.ts';
export interface AzureLinuxGuestIdentity{readonly excludedWorkloadIds:readonly string[];readonly cloudOnlyApps:readonly string[];readonly findings:readonly Finding[];}
/** Current Azure/Linux targets only. App intent never rewrites global identity or another app's join policy. */
export function azureLinuxGuestIdentity(plan:Plan,decision:PlanDecision,design:TargetDesign):AzureLinuxGuestIdentity|undefined{
 const actual=new Set(design.platforms.filter(p=>p.platform==='azure').flatMap(p=>p.compute.map(c=>c.workload))),apps=new Map(plan.apps.map(a=>[a.name,a])),plans=new Map((plan.appPlans??[]).map(a=>[a.app,a])),excluded:string[]=[],cloudApps=new Set<string>(),hybridApps=new Set<string>();
 for(const w of plan.workloads){if(osKind(w.os)!=='linux'||decision.items[w.id]?.chosen?.platform!=='azure'||!actual.has(w.id))continue;const app=apps.get(w.app),ap=app?plans.get(app.id):undefined;if(!app||ap?.platform!=='azure')continue;const identity=ap.design?.answers.identityModel;if(identity==='cloud-iam-only'){excluded.push(w.id);cloudApps.add(app.name);}else if(identity==='hybrid-ad-entra')hybridApps.add(app.name);}
 if(!excluded.length)return;const findings:Finding[]=[info('plan.ansible.azure-cloud-identity','Explicit cloud-IAM-only Azure Linux targets receive no AD join or AD credential requirement. Other applications and global identity/DNS declarations are retained; no global requirement is claimed satisfied.')],declared=plan.requirements.identity,defaults=defaultRequirements().identity;
 const globalAdConflict=declared.adStrategy!=='none'&&(['adStrategy','domain','computerOu','linuxJoin']as const).some(k=>declared[k]!==defaults[k]),extended=plan.designOverrides['azure:identity:extend-ad']==='yes';
 if(globalAdConflict||extended||declared.adStrategy==='none'&&hybridApps.size)findings.push(error('plan.identity.azure-linux-conflict','Reconcile explicit cloud-IAM-only Azure Linux application(s) '+[...cloudApps].join(', ')+' with current owner-declared global AD/domain or Azure AD-extension choices. No cloud-only host will be joined, and conflicting executable exports are withheld; global requirements are not silently overridden.',{path:'requirements.identity'}));
 return{excludedWorkloadIds:excluded,cloudOnlyApps:[...cloudApps],findings};
}
export function azureLinuxGuestIdentityFindings(plan:Plan,decision:PlanDecision,design:TargetDesign):readonly Finding[]{return azureLinuxGuestIdentity(plan,decision,design)?.findings??[];}
export function assertAzureLinuxGuestIdentityAllowed(plan:Plan,decision:PlanDecision,design:TargetDesign):void{const errors=azureLinuxGuestIdentityFindings(plan,decision,design).filter(f=>f.severity==='error');if(errors.length)throw Error(errors.map(f=>f.message).join(' '));}
