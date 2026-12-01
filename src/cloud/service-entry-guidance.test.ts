import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SERVICE_ENTRY_GUIDANCE} from './service-entry-guidance.ts';
import {addServicesFor} from './add-service-catalog.ts';
test('nondeployment guidance applies only to reviewed empty catalog entries without suppressing real resources',()=>{
 for(const [platform,entries]of Object.entries(SERVICE_ENTRY_GUIDANCE))for(const [id,guidance]of Object.entries(entries)){
  const row=addServicesFor(platform).find(s=>s.id===id)!;assert.ok(row,id);assert.equal(row.entryGuidance,guidance);assert.equal(row.terraform.length+row.ansible.length+row.native.length,0,id);assert.match(guidance.reference,/^https:\/\/(?:docs\.)?aws\.amazon\.com\//);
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
 for(const id of ['taxonomy:cli','aws-cloud-development-kit-aws-cdk','aws-serverless-application-model','aws-sdk-for-c','aws-deep-learning-amis','aws-deep-learning-containers']){const row=rows.find(s=>s.id===id)!;assert.equal(row.entryGuidance,entries[id]);assert.equal(row.terraform.length+row.native.length+row.ansible.length,0,id);assert.equal(row.setupAliasOf,undefined,id);}
 assert.ok(rows.find(s=>s.id==='amazon-elastic-compute-cloud')!.terraform.length>0);assert.ok(rows.find(s=>s.id==='aws-lambda')!.terraform.length>0);
});
