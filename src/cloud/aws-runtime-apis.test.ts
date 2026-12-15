import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addServicesFor } from './add-service-catalog.ts';
import { AWS_RUNTIME_APIS } from './aws-runtime-apis.ts';

test('AppConfig Data offers an existing-resource reader while creation remains a separate prerequisite',()=>{
 const rows=addServicesFor('aws'),reader=rows.find(row=>row.id==='aws-appconfig-data')!,parent=rows.find(row=>row.id==='aws-appconfig')!;
 assert.deepEqual(reader.terraform.map(build=>build.id),['aws_service_appconfig_session_read']);
 assert.ok(parent.terraform.some(build=>build.id==='aws_service_appconfig'));
 assert.ok(!parent.terraform.some(build=>build.id==='aws_service_appconfig_session_read'));
 assert.equal(reader.runtimeApi?.setupService,parent.id);
 assert.match(reader.runtimeApi!.message,/does not poll or apply configuration/);
});

test('Bedrock runtime exports an existing-role client without creating a policy',()=>{
 const runtime=addServicesFor('aws').find(row=>row.id==='amazon-bedrock-runtime')!;
 assert.deepEqual(runtime.terraform.map(b=>b.id),['aws_service_bedrock_existing_role_client']);
 assert.deepEqual(runtime.terraform[0]!.emits,[]);
 assert.ok(!runtime.terraform[0]!.inputs.some(input=>input.id==='name'));
});

test('EKS Auth opens existing-cluster Pod Identity setup rather than a new generic application',()=>{
 const entry=AWS_RUNTIME_APIS['amazon-eks-auth'];
 assert.equal(entry.setupService,'amazon-elastic-kubernetes-service');
 assert.equal(entry.setupEngine,'terraform');
 assert.equal(entry.setupBlueprint,'aws_service_eks_pod_identity_s3');
 const rows=addServicesFor('aws'),runtime=rows.find(row=>row.id==='amazon-eks-auth')!,parent=rows.find(row=>row.id===entry.setupService)!;
 assert.equal(runtime.terraform.length,0);assert.equal(runtime.native.length,0);
 assert.ok(parent.terraform.some(build=>build.id===entry.setupBlueprint));
 assert.notEqual(parent.terraform[0]?.id,entry.setupBlueprint,'Explicit preset must not rely on the generic parent default');
});

test('model runtime entries explicitly select the existing bounded client setup builders',()=>{
 const rows=addServicesFor('aws');
 for(const [id,parent,blueprint] of [
  ['amazon-bedrock-runtime','amazon-bedrock','aws_service_bedrock_inference'],
  ['amazon-sagemaker-runtime','amazon-sagemaker-ai','aws_service_sagemaker_endpoint'],
 ] as const){
  const entry=AWS_RUNTIME_APIS[id],runtime=rows.find(row=>row.id===id)!,setup=rows.find(row=>row.id===parent)!;
  assert.equal(entry.setupService,parent);assert.equal(entry.setupEngine,'terraform');assert.equal(entry.setupBlueprint,blueprint);
  assert.ok(setup.terraform.some(build=>build.id===blueprint));
  assert.deepEqual(runtime.terraform.map(b=>b.id),id==='amazon-bedrock-runtime'?['aws_service_bedrock_existing_role_client']:[]);assert.equal(runtime.native.length,0);
 }
 assert.match(AWS_RUNTIME_APIS['amazon-bedrock-runtime'].message,/Converse\/ConverseStream/);
 assert.match(AWS_RUNTIME_APIS['amazon-bedrock-runtime'].message,/invokes nothing/);
});

test('API Gateway callback API routes to V2 setup with explicit WebSocket and mutation distinctions',()=>{
 const entry=AWS_RUNTIME_APIS['amazonapigatewaymanagementapi'];
 assert.equal(entry.setupService,'amazonapigatewayv2');assert.equal(entry.setupBlueprint,'cfn:AWS::ApiGatewayV2::Api');assert.equal(entry.setupEngine,'cloudformation');
 for(const word of ['WEBSOCKET','SigV4','execute-api:ManageConnections','GoneException','disconnects nobody','custom-domain','end-user authorization'])assert.ok(entry.message.includes(word),word);
 const row=addServicesFor('aws').find(row=>row.id==='amazonapigatewaymanagementapi')!;
 assert.equal(row.runtimeApi?.setupService,'amazonapigatewayv2');assert.equal(row.terraform.length,0);assert.equal(row.native.length,0);
 assert.ok(addServicesFor('aws').find(row=>row.id==='amazonapigatewayv2')!.native.includes('AWS::ApiGatewayV2::Api'));
});
import {withAwsServiceEligibility} from './aws-service-eligibility.ts';

test('Cognito Sync routes to its identity-pool prerequisite without becoming user-pool or S3 access provisioning',()=>{
 const rows=addServicesFor('aws'),sync=rows.find(row=>row.id==='amazon-cognito-sync')!;
 assert.equal(sync.availability?.status,'existing-customers-only');
 assert.equal(sync.runtimeApi?.setupService,'amazon-cognito-identity');
 assert.equal(sync.runtimeApi?.setupBlueprint,'res_aws_cognito_identity_pool');
 assert.equal(sync.terraform.length,0);
 assert.match(sync.runtimeApi!.message,/reuse the existing pool/);
 assert.match(sync.runtimeApi!.message,/does not establish Sync eligibility/);
 assert.match(sync.runtimeApi!.message,/No identities, datasets/);
 assert.equal(rows.find(row=>row.id==='amazon-cognito-identity')?.availability,undefined);
});

test('CloudTrail Data routes only to gated Lake channel setup without duplicating a trail or sending events',()=>{
 const metadata=AWS_RUNTIME_APIS['aws-cloudtrail-data-service'];assert.equal(metadata.setupService,'aws-cloudtrail');assert.equal(metadata.setupEngine,'cloudformation');assert.equal(metadata.setupBlueprint,'cfn:AWS::CloudTrail::Channel');assert.match(metadata.message,/does not submit records/);assert.match(metadata.message,/successful and failed entries/);assert.match(metadata.message,/external ID/);
});
test('Location V2 setup selects optional key management rather than incompatible V1 resource forms',()=>{
  for(const id of ['amazon-location-service-maps-v2','amazon-location-service-places-v2','amazon-location-service-routes-v2'] as const){
    const entry=AWS_RUNTIME_APIS[id];
    assert.equal(entry.setupBlueprint,'cfn:AWS::Location::APIKey');
    assert.match(entry.message,/SigV4/);
    assert.match(entry.message,/optional|Optional/);
  }
  assert.match(AWS_RUNTIME_APIS['amazon-location-service-places-v2'].message,/IntendedUse Storage/);
});
test('Runtime APIs point to existing setup services without becoming infrastructure aliases', () => {
  const rows = addServicesFor('aws');
  for (const [id, metadata] of Object.entries(AWS_RUNTIME_APIS)) {
    const runtime = rows.find(row => row.id === id)!;
    assert.deepEqual(runtime.runtimeApi, metadata);
    assert.equal(runtime.setupAliasOf, undefined);
    assert.deepEqual(runtime.terraform.map(build=>build.id), id==='aws-appconfig-data'?['aws_service_appconfig_session_read']:id==='amazon-bedrock-runtime'?['aws_service_bedrock_existing_role_client']:[]);
    const related = rows.find(row => row.id === metadata.setupService)!;
    assert.ok(related, metadata.setupService + ' must exist');
    assert.ok(related.terraform.length || related.native.length, metadata.setupService + ' must expose setup');
    if('setupBlueprint' in metadata){
      if(metadata.setupEngine==='cloudformation')assert.ok(related.native.includes(metadata.setupBlueprint.slice(4)),id);
      else assert.ok(related.terraform.some(build=>build.id===metadata.setupBlueprint),id);
    }
    assert.match(metadata.reference, /^https:\/\/docs\.aws\.amazon\.com\//);
  }
});

test('A2I control definitions reuse SageMaker review resources and keep runtime disclosure separate',()=>{
 const rows=addServicesFor('aws'),review=rows.find(row=>row.id==='amazon-augmented-ai')!,source=rows.find(row=>row.id==='amazon-sagemaker-ai')!,alias=rows.find(row=>row.id==='amazon-a2i')!;
 const raw=review.terraform.filter(b=>b.id.startsWith('res_'));
 assert.deepEqual(raw.map(b=>b.id).sort(),['res_aws_sagemaker_flow_definition','res_aws_sagemaker_human_task_ui','res_aws_sagemaker_workforce','res_aws_sagemaker_workteam'].sort());
 for(const build of raw)assert.ok(source.terraform.includes(build),'Use the actual existing form, not a clone');
 for(const build of review.terraform){const guarded=withAwsServiceEligibility(build,review.availability);assert.deepEqual(guarded.build({service_existing_customer:false},'review').files,{},build.id+' must reject unqualified new-customer generation');}
 assert.ok(review.native.every(type=>/^AWS::SageMaker::(?:FlowDefinition|HumanTaskUi|Workforce|Workteam)$/.test(type)));
 assert.equal(alias.setupAliasOf,review.id);assert.deepEqual(alias.terraform,review.terraform);assert.equal(review.availability?.status,'existing-customers-only');
 assert.equal(AWS_RUNTIME_APIS['amazon-augmented-ai-runtime'].setupBlueprint,'aws_service_a2i_private_loop');
 assert.match(AWS_RUNTIME_APIS['amazon-augmented-ai-runtime'].message,/human workers/);
});

test('payment data-plane setup uses Payment Cryptography keys and AgentCore Control reuses its actual resources',()=>{
 const rows=addServicesFor('aws'),runtime=AWS_RUNTIME_APIS['payment-cryptography-data-plane'];assert.equal(runtime.setupBlueprint,'res_aws_paymentcryptography_key');assert.equal(runtime.setupService,'aws-payment-cryptography');assert.match(runtime.message,/not ordinary KMS keys/);
 const alias=rows.find(row=>row.id==='amazon-bedrock-agentcore-control')!,canonical=rows.find(row=>row.id==='amazon-bedrock-agentcore')!;assert.equal(alias.setupAliasOf,canonical.id);assert.deepEqual(alias.terraform,canonical.terraform);assert.deepEqual(alias.native,canonical.native);
 assert.ok(alias.terraform.length>0);assert.ok(alias.terraform.every(build=>build.id.startsWith('res_aws_bedrockagentcore_')),'Control plane must not route to base Bedrock model invocation');
});

test('IVS real-time exposes stage resources without copying low-latency channel forms',()=>{
 const rows=addServicesFor('aws'),realtime=rows.find(row=>row.id==='amazon-interactive-video-service-realtime')!,lowLatency=rows.find(row=>row.id==='amazon-interactive-video-service')!;
 assert.deepEqual([...realtime.native].sort(),['AWS::IVS::IngestConfiguration','AWS::IVS::PublicKey','AWS::IVS::Stage','AWS::IVS::StorageConfiguration']);
 assert.equal(realtime.terraform.length,0,'No qualified Terraform real-time workflow is implied by native wiring');
 assert.ok(lowLatency.terraform.some(build=>build.id==='aws_service_ivs_channel'));
 assert.ok(lowLatency.native.includes('AWS::IVS::Channel'));
});
test('ARC umbrella preserves its four capability families and scopes readiness access restrictions',()=>{
 const rows=addServicesFor('aws'),arc=rows.find(row=>row.id==='amazon-application-recovery-controller-arc')!,alias=rows.find(row=>row.id==='aws-route-53-application-recovery-controller')!;
 const families=['aws-route53-recovery-control-config','aws-route53-recovery-readiness','aws-arc-zonal-shift','arc-region-switch'].map(id=>rows.find(row=>row.id===id)!);
 assert.deepEqual(new Set(arc.terraform),new Set(families.flatMap(row=>row.terraform)));assert.deepEqual(new Set(arc.native),new Set(families.flatMap(row=>row.native)));
 assert.equal(alias.setupAliasOf,arc.id);assert.deepEqual(alias.terraform,arc.terraform);assert.deepEqual(alias.native,arc.native);
 for(const build of arc.terraform){const guarded=withAwsServiceEligibility(build,arc.availability);if(build.id.startsWith('res_aws_route53recoveryreadiness_'))assert.deepEqual(guarded.build({service_existing_customer:false},'review').files,{},build.id);else assert.ok(!guarded.inputs.some(input=>input.id==='service_existing_customer'),build.id);}
 assert.equal(AWS_RUNTIME_APIS['route53-recovery-cluster'].setupBlueprint,'aws_service_arc_routing_foundation');
 assert.ok(!arc.terraform.some(build=>/^res_aws_route53_(?:record|zone|health_check)$/.test(build.id)),'Do not substitute ordinary Route53 DNS setup for ARC');
});
test('CodeGuru umbrella keeps blocked new Reviewer associations separate from active Profiler setup',()=>{
 const rows=addServicesFor('aws'),umbrella=rows.find(row=>row.id==='amazon-codeguru')!,profiler=rows.find(row=>row.id==='amazon-codeguru-profiler')!,reviewer=rows.find(row=>row.id==='amazon-codeguru-reviewer')!;
 assert.deepEqual(new Set(umbrella.terraform),new Set([...profiler.terraform,...reviewer.terraform]));assert.deepEqual(new Set(umbrella.native),new Set([...profiler.native,...reviewer.native]));
 for(const build of reviewer.terraform){const guarded=withAwsServiceEligibility(build,umbrella.availability);assert.deepEqual(guarded.build({service_existing_customer:true},'review').files,{},'Existing customer must not bypass blocked NEW associations');}
 for(const build of profiler.terraform)assert.equal(withAwsServiceEligibility(build,umbrella.availability),build,'Reviewer restriction must not alter Profiler setup');
 assert.ok(!umbrella.terraform.some(build=>build.id.includes('codegurusecurity')));
});
