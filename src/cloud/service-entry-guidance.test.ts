import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SERVICE_ENTRY_GUIDANCE} from './service-entry-guidance.ts';
import {addServicesFor} from './add-service-catalog.ts';
import {defaultValues} from '../kit/blueprint.ts';

test('transfer and extra-day billing labels preserve cost ownership without inventing deployments',()=>{
 for(const id of ['aws-data-transfer','aws-snowball-extra-days']){
  const entry=SERVICE_ENTRY_GUIDANCE.aws![id]!;
  assert.equal(entry.kind,'reference');assert.match(entry.message,/TCO/);
  const row=addServicesFor('aws').find(row=>row.id===id)!;
  assert.equal(row.terraform.length,0);assert.equal(row.native.length,0);
 }
 assert.match(SERVICE_ENTRY_GUIDANCE.aws!['aws-data-transfer']!.message,/same bytes are not charged twice/);
 assert.match(SERVICE_ENTRY_GUIDANCE.aws!['aws-snowball-extra-days']!.message,/included days twice/);
 assert.equal(SERVICE_ENTRY_GUIDANCE.aws!['aws-data-transfer-terminal']!.kind,'access','Physical terminal onboarding is separate from the data-transfer billing label');
});

test('Composer names share tool guidance while console shutdown preserves Toolkit authoring',()=>{
 const entries=SERVICE_ENTRY_GUIDANCE.aws!,current=entries['aws-infrastructure-composer']!;
 assert.equal(entries['taxonomy:applicationcomposer'],current);
 assert.equal(current.kind,'tool');
 assert.match(current.message,/standalone console.*October 29, 2026.*December 7, 2026/);
 assert.match(current.message,/Toolkit for Visual Studio Code continues/);
 assert.match(current.message,/Preserve and review the CloudFormation or SAM templates/);
 for(const id of ['aws-infrastructure-composer','taxonomy:applicationcomposer'])assert.notEqual(addServicesFor('aws').find(row=>row.id===id)!.availability?.status,'retired',id+' must not retire the continuing Toolkit integration');
});

test('framework retirement and containerization tooling preserve separate active hosting choices',()=>{
 assert.match(SERVICE_ENTRY_GUIDANCE.aws!['apache-mxnet-on-aws']!.message,/retired MXNet in September 2023/);assert.match(SERVICE_ENTRY_GUIDANCE.aws!['apache-mxnet-on-aws']!.message,/does not.*retire unrelated SageMaker/);
 assert.match(SERVICE_ENTRY_GUIDANCE.aws!['aws-app2container']!.message,/source-host access/);assert.match(SERVICE_ENTRY_GUIDANCE.aws!['aws-app2container']!.message,/actual ECS, EKS or App Runner/);
 assert.ok(addServicesFor('aws').find(row=>row.id==='amazon-sagemaker-ai')!.terraform.length>0);
});

test('Silk and Countdown guide browser compatibility and support engagement without invented stacks',()=>{
 assert.equal(SERVICE_ENTRY_GUIDANCE.aws!['amazon-silk']!.kind,'tool');assert.match(SERVICE_ENTRY_GUIDANCE.aws!['amazon-silk']!.message,/actual web hosting service/);
 assert.equal(SERVICE_ENTRY_GUIDANCE.aws!['aws-countdown']!.kind,'reference');assert.match(SERVICE_ENTRY_GUIDANCE.aws!['aws-countdown']!.message,/actual support fee/);assert.match(SERVICE_ENTRY_GUIDANCE.aws!['aws-countdown']!.message,/opens no support case/);
});

test('CloudShell access distinguishes standard and VPC environment setup',()=>{
 const guidance=SERVICE_ENTRY_GUIDANCE.aws!;
 assert.equal(guidance['aws-cloudshell']!.kind,'access');assert.match(guidance['aws-cloudshell']!.message,/VPC environments do not provide persistent/);assert.match(guidance['aws-cloudshell']!.message,/caller account and region/);
});
test('nondeployment guidance applies only to reviewed empty catalog entries without suppressing real resources',()=>{
 for(const [platform,entries]of Object.entries(SERVICE_ENTRY_GUIDANCE))for(const [id,guidance]of Object.entries(entries)){
  const row=addServicesFor(platform).find(s=>s.id===id)!;assert.ok(row,id);assert.equal(row.entryGuidance,guidance);assert.equal(row.terraform.length+row.ansible.length+row.native.length,0,id);assert.match(guidance.reference,/^https:\/\/(?:(?:docs\.)?aws\.amazon\.com\/|docs\.amplify\.aws\/|github\.com\/aws\/|attic\.apache\.org\/projects\/mxnet\.html$)/);
 }
 for(const id of ['amazon-elastic-compute-cloud','aws-resource-access-manager','cost-optimization-hub'])assert.equal(addServicesFor('aws').find(s=>s.id===id)?.entryGuidance,undefined,id);
 assert.ok(addServicesFor('azure').every(s=>!s.entryGuidance),'AWS guidance must never leak into Azure');
});

test('Chime cost and seller labels preserve SDK availability without duplicating deployment forms',()=>{
 const rows=addServicesFor('aws');for(const id of ['amazon-chime-features','amazon-chime-services','amazon-chime-voice-connector-a-service-sold-by-amcs-llc']){const row=rows.find(s=>s.id===id)!;assert.equal(row.entryGuidance?.kind,'reference');assert.equal(row.availability,undefined);assert.equal(row.terraform.length+row.native.length,0);}
 assert.match(SERVICE_ENTRY_GUIDANCE.aws!['amazon-chime-features']!.message,/active Chime SDK usage/);assert.match(SERVICE_ENTRY_GUIDANCE.aws!['amazon-chime-services']!.message,/neither availability/);assert.match(SERVICE_ENTRY_GUIDANCE.aws!['amazon-chime-voice-connector-a-service-sold-by-amcs-llc']!.message,/seller and invoicing/);
 assert.ok(rows.find(row=>row.id==='amazon-chime-sdk-voice')!.native.includes('AWS::Chime::VoiceConnector'));assert.equal(rows.find(row=>row.id==='amazon-chime-business-calling-a-service-sold-by-amcs-llc')!.availability?.status,'retired');
});
test('support plan billing entries preserve current versus legacy offerings and cannot purchase infrastructure',()=>{
 const rows=addServicesFor('aws');
 assert.equal(rows.find(s=>s.id==='aws-business-support')!.name,'AWS Business Support+');
 assert.match(SERVICE_ENTRY_GUIDANCE.aws!['aws-business-support']!.message,/Business Support\+/);
 for(const id of ['aws-support-business','aws-support-developer']){assert.match(SERVICE_ENTRY_GUIDANCE.aws![id]!.message,/January 1, 2027/);assert.match(SERVICE_ENTRY_GUIDANCE.aws![id]!.message,/GovCloud/);}
 assert.match(SERVICE_ENTRY_GUIDANCE.aws!['aws-support-enterprise']!.message,/separate from Enterprise On-Ramp/);
 assert.equal(rows.find(s=>s.id==='aws-support')?.entryGuidance,undefined,'Support API is an actual service workflow, separate from plan billing entries');
 assert.equal(rows.find(s=>s.id==='aws-support-app')?.entryGuidance,undefined,'SupportApp has native resources and must not become billing-only guidance');
});
test('coding agent tools distinguish explicit connections and CodeWhisperer migration from chat infrastructure',()=>{
 const guidance=SERVICE_ENTRY_GUIDANCE.aws!;assert.match(guidance['amazon-codewhisperer']!.message,/separate from Q Developer in chat applications/);assert.match(guidance['amazon-codewhisperer']!.message,/re-enable features/);assert.match(guidance['agent-toolkit-for-aws']!.message,/connects no account/);
 assert.ok(addServicesFor('aws').find(row=>row.id==='amazon-q-developer-in-chat-applications')!.terraform.length>0);
});

test('Java and operating-system distributions guide actual hosting without fake independent resources',()=>{
 const rows=addServicesFor('aws');
 for(const id of ['amazon-corretto','amazon-linux']){const row=rows.find(s=>s.id===id)!;assert.ok(row.entryGuidance);assert.equal(row.terraform.length+row.native.length+row.ansible.length,0);assert.match(row.entryGuidance!.message,/architecture/);assert.match(row.entryGuidance!.message,/cost/);}
 assert.equal(rows.find(s=>s.id==='amazon-elastic-compute-cloud')!.entryGuidance,undefined);
 assert.equal(rows.find(s=>s.id==='aws-license-manager-linux-subscriptions')!.entryGuidance,undefined,'Subscription discovery is a different API service');
});

test('licensing fee labels remain cost references without buying or duplicating infrastructure',()=>{
 const rows=addServicesFor('aws');
 for(const id of ['amazon-ec2-optimize-cpu-license-included-third-party-fees','amazon-rds-optimize-cpu-license-included-third-party-fees','amazon-evs-license-included-fees']){
  const row=rows.find(s=>s.id===id)!;assert.equal(row.entryGuidance?.kind,'reference');assert.equal(row.setupAliasOf,undefined);assert.equal(row.terraform.length+row.ansible.length+row.native.length,0);assert.match(row.entryGuidance!.message,/TCO/);
 }
 assert.match(rows.find(s=>s.id==='amazon-evs-license-included-fees')!.entryGuidance!.message,/BYOS/);
});

test('IaC clients, SDK libraries and image distributions guide actual services without fake deployments',()=>{
 const entries=SERVICE_ENTRY_GUIDANCE.aws!,rows=addServicesFor('aws');assert.equal(entries['taxonomy:cli'],entries['aws-command-line-interface']);
 for(const id of ['taxonomy:cli','aws-cloud-development-kit-aws-cdk','aws-serverless-application-model','aws-sdk-for-c','aws-deep-learning-amis','aws-deep-learning-containers','aws-amplify-aws-mobile-sdk-for-android','aws-amplifyios-aws-mobile-sdk-for-ios','aws-mobile-sdk-for-unity','aws-cloud-digital-interface-sdk']){const row=rows.find(s=>s.id===id)!;assert.equal(row.entryGuidance,entries[id]);assert.equal(row.terraform.length+row.native.length+row.ansible.length,0,id);assert.equal(row.setupAliasOf,undefined,id);}
 assert.ok(rows.find(s=>s.id==='amazon-elastic-compute-cloud')!.terraform.length>0);assert.ok(rows.find(s=>s.id==='aws-lambda')!.terraform.length>0);
});

test('Deep Archive opens the actual S3 lifecycle workflow with the storage class preset',()=>{
 const route=SERVICE_ENTRY_GUIDANCE.aws!['amazon-s3-glacier-deep-archive']!;assert.equal(route.kind,'feature');assert.ok(route.setup);
 const rows=addServicesFor('aws'),source=rows.find(row=>row.id==='amazon-s3-glacier-deep-archive')!,destination=rows.find(row=>row.id===route.setup!.service)!;
 assert.equal(source.setupAliasOf,undefined);assert.equal(source.terraform.length,0);
 const blueprint=destination.terraform.find(b=>b.id===route.setup!.blueprint)!;assert.ok(blueprint);
 const r=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',bucket_name:'archtoolkit-archive-test',...route.setup.values},'deep-archive');assert.deepEqual(r.findings,[]);assert.match(r.files['main.tf']!,/storage_class\s+= "DEEP_ARCHIVE"/);
 assert.doesNotMatch(r.files['main.tf']!,/aws_glacier_vault/);
});

test('Fargate offers the actual ECS and EKS setup variants without inventing an independent resource',()=>{
 const rows=addServicesFor('aws'),row=rows.find(r=>r.id==='aws-fargate')!;assert.equal(row.entryGuidance?.kind,'feature');assert.equal(row.setupAliasOf,undefined);assert.equal(row.terraform.length+row.ansible.length+row.native.length,0);
 const routes=row.entryGuidance!.setups!;assert.equal(routes.length,3);
 assert.deepEqual(routes.map(route=>route.blueprint),['aws_service_ecs_application','aws_service_ecs','res_aws_eks_fargate_profile']);
 for(const route of routes)assert.ok(rows.find(r=>r.id===route.service)!.terraform.some(b=>b.id===route.blueprint),route.blueprint);
});

test('commercial onboarding access is bounded and unknown support-managed identity remains open',()=>{
 const g=SERVICE_ENTRY_GUIDANCE.aws!;
 for(const id of ['aws-training-and-certification','aws-professional-services','aws-enterprise-on-ramp','aws-incident-detection-and-response','aws-managed-services','aws-unified-operations','aws-data-transfer-terminal']){assert.equal(g[id]!.kind,'access');assert.equal(g[id]!.setup,undefined);assert.equal(g[id]!.setups,undefined);}
 assert.equal(g['aws-support-managed-services'],undefined);
 assert.match(g['aws-incident-detection-and-response']!.message,/primary onboarding path/);assert.match(g['aws-incident-detection-and-response']!.message,/operations are not implemented/);
 assert.match(g['aws-managed-services']!.message,/API interfaces/);assert.match(g['aws-managed-services']!.message,/implements none/);
 assert.match(g['aws-data-transfer-terminal']!.message,/Enterprise Support eligibility/);
});
