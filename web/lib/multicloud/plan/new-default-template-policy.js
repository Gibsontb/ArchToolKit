import{commercialNewRdsEfsParts}from'./aws-new-rds-efs.js';
import{commercialNewEfsParts}from'./aws-new-efs.js';
import{commercialNewKafkaParts}from'./aws-new-kafka.js';
import{commercialVdiPersonalParts}from'./aws-vdi-personal.js';
import{commercialDefaultFileShareParts}from'./aws-default-file-share.js';
import{commercialDefaultStaticParts}from'./aws-default-static-site.js';
import{commercialDefaultMessagingParts}from'./aws-default-messaging.js';
/** Deny-only release findings for genuinely observed unfinished NEW default workflows. */
                                           import{error,            }from'../../core/findings.js';
const defaults=new Map               ([['file-share','file-service'],['vdi','vdi-service'],['messaging','managed-messaging'],['static-site','static-site']]);
const sourceFree=(w         )=>w.synthetic===true&&w.source==='manual'&&w.disposition==='new'&&!w.sourceUid&&!w.sourceRef;
export function newDefaultTemplateReleaseFindings(plan     )          {
 if(plan.mode!=='new'||commercialNewRdsEfsParts(plan)||commercialNewEfsParts(plan)||commercialNewKafkaParts(plan)||commercialVdiPersonalParts(plan)||commercialDefaultFileShareParts(plan)||commercialDefaultStaticParts(plan)||commercialDefaultMessagingParts(plan))return[];const findings          =[];
 for(const app of plan.apps){const tier=defaults.get(app.pattern??'');if(!tier||app.route!=='new')continue;
  const plans=plan.appPlans?.filter(p=>p.app===app.id&&p.origin==='new'&&p.platform==='aws')??[];if(!plans.length)continue;
  const components=plans.flatMap(p=>p.variants.aws??[]).filter(c=>c.kind==='pattern'&&c.tierPattern===tier);if(!components.length)continue;
  const owned=plan.workloads.filter(w=>w.app===app.name),databases=plan.databases.filter(d=>d.app===app.name);
  // These restrictions never authorize code and never reclassify discovered/existing sources.
  if(!owned.length||!owned.every(sourceFree)||databases.some(d=>d.source!=='manual'||d.sourceUid||d.sourceKey||d.hosts.length||d.inferred))continue;
  const pools=app.pattern==='vdi'&&components.some(c=>c.kind==='pattern'&&(c.settings.persistent===undefined||c.settings.persistent===''||c.settings.persistent==='no'));
  findings.push(error('plan.new-default-template.unqualified',pools?'The default nonpersistent WorkSpaces Pools path is not qualified: Pools stopped accepting new customers July 31, 2026 and ends support December 31, 2027. Confirm actual account eligibility and a reviewed POOLS directory/SAML setup; the existing PERSONAL-directory fallback cannot deploy a pool. Keep your selected mode for review; no automatic substitution.':app.pattern==='file-share'?'This new File Share requires one owned FSx Windows SMB component, exact SSD32–65536GiB (default2048), baseline128MBps, tier2/3 Single-AZ2 or tier0/1 Multi-AZ1, actual Foundation app subnets and exact owner AD/secret/private-access inputs. ONTAP, NFS, invalid capacity, conflicting mode/throughput or literal directory settings remain review-only; no source/guest/pending fallback is emitted.':app.pattern==='messaging'?'The selected standalone Messaging declaration is outside its finite RabbitMQ or ActiveMQ5.19/mq.m5 contract. Review explicit engine/version/class, actual Foundation network and source-free scope; incompatible declarations are held, not overwritten. Parent EKS/Event compositions remain RabbitMQ-only.':'The new '+app.pattern+' default currently has no qualified complete source-free deployment workflow. Its placeholder deploy runner, source collectors and guest automation must not be exported as a working service. Keep this plan for review; reconcile owner service prerequisites or use a separately qualified explicit component scope. Existing migrations and expert resource authoring are unchanged.',{path:'appPlans:'+app.id,...(pools?{source:'https://docs.aws.amazon.com/workspaces/latest/adminguide/wsp-pools-end-of-support.html'}:{})}));
 }
 return findings;
}
export function assertNewDefaultTemplateReleaseAllowed(plan     )     {const findings=newDefaultTemplateReleaseFindings(plan);if(findings.length)throw Error(findings.map(f=>f.message).join(' '));}


