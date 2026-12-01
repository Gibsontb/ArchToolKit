                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServicePartition,awsServiceRegion} from './aws-service-module.js';
import {ecsScalingInspection} from './aws-ecs-scaling-files.js';

export const AWS_ECS_SCALING_SERVICE={
  id:'aws_service_ecs_cpu_scaling',label:'Add CPU target tracking to one existing Fargate service',
  description:'New owned scalable target and CPU policy, staged suspended or explicitly active. Registration can adjust task count to bounds even while suspended; current desired count must already fit. No existing target takeover or service/task-definition rewrite.',
  emits:['aws_appautoscaling_target','aws_appautoscaling_policy'],
  inputs:[awsServiceRegion,{id:'name',label:'New CPU scaling policy name',control:'text'},
    {id:'account',label:'Expected ECS owner account ID',control:'text'},
    {id:'cluster',label:'Existing ECS cluster name',control:'text'},
    {id:'service',label:'Existing Fargate service name',control:'text'},
    {id:'minimum',label:'Minimum tasks',control:'number',default:'1'},
    {id:'maximum',label:'Maximum tasks',control:'number',default:'4'},
    {id:'cpu',label:'Target average CPU (%)',control:'number',default:'60'},
    {id:'scale_out',label:'Scale-out cooldown (seconds)',control:'number',default:'60'},
    {id:'scale_in',label:'Scale-in cooldown (seconds)',control:'number',default:'300'},
    {id:'activation',label:'Policy activation',control:'select',default:'staged',options:[{value:'staged',label:'Stage — dynamic and scheduled scaling suspended'},{value:'active',label:'Activate CPU scaling — can change running task count'}]},
    {id:'direction',label:'Allowed dynamic scaling',control:'select',default:'out_only',options:[{value:'out_only',label:'Scale out only'},{value:'in_out',label:'Scale out and scale in'}]},
    {id:'approved',label:'Workload owner approved bounds, registration effects, service role, alarms, cost and selected activation',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved scoped scaling change'}]},
  ],
  build(values)                                    {
    const findings          =[],text=(key       )=>String(values[key]??'').trim(),reject=(path       ,message       )=>findings.push(error('aws.ecs-scaling.'+path,message,{path}));
    const region=text('aws_region'),partition=awsServicePartition(region),account=text('account'),name=text('name'),cluster=text('cluster'),service=text('service'),minimum=Number(text('minimum')),maximum=Number(text('maximum')),cpu=Number(text('cpu')),scaleOut=Number(text('scale_out')),scaleIn=Number(text('scale_in')),activation=text('activation'),direction=text('direction');
    if(!['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].includes(region))reject('aws_region','Select a qualified US commercial or GovCloud region.');
    if(!/^\d{12}$/.test(account))reject('account','Use the12-digit owner account.');
    if(!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(name))reject('name','Use3–40 lowercase letters/digits/internal hyphens.');
    for(const key of ['cluster','service'])if(!/^[A-Za-z0-9_-]{1,128}$/.test(text(key)))reject(key,'Use the exact existing ECS name,1–128 letters/digits/underscores/hyphens.');
    if(!Number.isInteger(minimum)||minimum<1||minimum>1000)reject('minimum','Use1–1000 tasks; CPU tracking cannot bootstrap from zero without another signal.');
    if(!Number.isInteger(maximum)||maximum<minimum||maximum>1000)reject('maximum','Use an integer maximum between the minimum and1000; qualify actual service quotas/capacity.');
    if(!Number.isFinite(cpu)||cpu<10||cpu>90)reject('cpu','Use a workload-approved CPU target from10–90%.');
    for(const [key,value]of [['scale_out',scaleOut],['scale_in',scaleIn]]        )if(!Number.isInteger(value)||value<60||value>3600)reject(key,'Use60–3600 whole seconds.');
    if(!['staged','active'].includes(activation))reject('activation','Choose suspended staging or approved active scaling.');
    if(!['out_only','in_out'].includes(direction))reject('direction','Choose scale-out only or explicitly approved scale-in/out.');
    if(text('approved')!=='true')reject('approved','Approve registration effects, desired-count bounds, role/alarms/cost and the selected activation/direction.');
    const active=activation==='active',allowIn=direction==='in_out',clusterArn='arn:'+partition+':ecs:'+region+':'+account+':cluster/'+cluster,serviceArn='arn:'+partition+':ecs:'+region+':'+account+':service/'+cluster+'/'+service,resourceId='service/'+cluster+'/'+service,endpoint='https://application-autoscaling.'+region+'.amazonaws.com',targetPrefix='arn:'+partition+':application-autoscaling:'+region+':'+account+':scalable-target/',policyPrefix='arn:'+partition+':autoscaling:'+region+':'+account+':scalingPolicy:';
    const result=awsServiceModule(region,[
      blk('provider',{alias:'metadata',region,use_fips_endpoint:true,allowed_account_ids:[account]},[],['aws']),
      blk('provider',{alias:'scaling',region,use_fips_endpoint:false,allowed_account_ids:[account]},[blk('endpoints',{appautoscaling:endpoint})],['aws']),
      dat('aws_caller_identity','current',{provider:x('aws.metadata')}),dat('aws_ecs_service','existing',{provider:x('aws.metadata'),cluster_arn:clusterArn,service_name:service}),
      res('aws_appautoscaling_target','configured',{provider:x('aws.scaling'),service_namespace:'ecs',scalable_dimension:'ecs:service:DesiredCount',resource_id:resourceId,min_capacity:minimum,max_capacity:maximum,tags:x(hcl({Name:name}))},[
        blk('suspended_state',{dynamic_scaling_in_suspended:!active||!allowIn,dynamic_scaling_out_suspended:!active,scheduled_scaling_suspended:true}),
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)+' && data.aws_ecs_service.existing.arn == '+JSON.stringify(serviceArn)+' && data.aws_ecs_service.existing.launch_type == "FARGATE" && data.aws_ecs_service.existing.scheduling_strategy == "REPLICA" && data.aws_ecs_service.existing.desired_count >= '+minimum+' && data.aws_ecs_service.existing.desired_count <= '+maximum),error_message:'Wrong owner/service/type or desired count outside approved bounds. Registration can resize even while suspended; rerun preflight immediately before apply.'}),
          blk('postcondition',{condition:x('startswith(self.arn, '+JSON.stringify(targetPrefix)+')'),error_message:'Unexpected scalable target owner/region.'}),
        ]),
      ]),
      res('aws_appautoscaling_policy','configured',{provider:x('aws.scaling'),name,policy_type:'TargetTrackingScaling',service_namespace:x('aws_appautoscaling_target.configured.service_namespace'),scalable_dimension:x('aws_appautoscaling_target.configured.scalable_dimension'),resource_id:x('aws_appautoscaling_target.configured.resource_id')},[
        blk('target_tracking_scaling_policy_configuration',{target_value:cpu,scale_in_cooldown:scaleIn,scale_out_cooldown:scaleOut,disable_scale_in:!allowIn},[blk('predefined_metric_specification',{predefined_metric_type:'ECSServiceAverageCPUUtilization'})]),
        blk('lifecycle',{prevent_destroy:true},[blk('postcondition',{condition:x('startswith(self.arn, '+JSON.stringify(policyPrefix)+') && endswith(self.arn, '+JSON.stringify(':resource/ecs/'+resourceId+':policyName/'+name)+')'),error_message:'Unexpected CPU scaling policy identity.'})]),
      ]),output('scalable_target_arn','aws_appautoscaling_target.configured.arn'),output('scaling_policy_arn','aws_appautoscaling_policy.configured.arn'),
    ],guide,findings);
    result.files['SCALING-CONFIG.json']=JSON.stringify({region,partition,account,name,cluster,service,clusterArn,serviceArn,resourceId,minimum,maximum,cpu,scaleIn,scaleOut,activation,direction,endpoint,targetPrefix,policyPrefix,suspended:{DynamicScalingInSuspended:!active||!allowIn,DynamicScalingOutSuspended:!active,ScheduledScalingSuspended:true},disableScaleIn:!allowIn},null,2)+'\n';result.files['INSPECT.py']=ecsScalingInspection;return result;
  },
}                            ;

const guide=`# Scoped ECS Fargate CPU scaling

Creates one NEW Application Auto Scaling target and CPU target-tracking policy for one existing owned FARGATE/REPLICA service using the ECS deployment controller. It does not create/rewrite the service/task definition, adopt an existing target/policy, change task IAM/network/image/secrets, run a deployment or create scheduled scaling actions. Registering the target may automatically create the account ECS Application Auto Scaling service-linked role; approve that dependency and permissions. Target tracking creates/manages CloudWatch alarms even when dynamic scaling is suspended; review their cost and retention/monitoring ownership.

## Registration is a workload change
RegisterScalableTarget can adjust current capacity to the specified minimum/maximum EVEN WHILE scaling is suspended. Before applying, current desired count MUST be inside the chosen bounds. The package checks this in Terraform and in the inspector, but external controllers or deployments can race those checks. Coordinate a change window and pause conflicting automation, recheck immediately before apply, and retain workload rollback evidence. Do not describe suspended staging as guaranteed zero workload effect. Minimum1 is intentional: CPU metrics alone cannot reliably scale a zero-task service back up.

Staged mode suspends dynamic in/out and scheduled scaling. Active mode permits CPU-driven scale-out immediately; scale-in is additionally allowed only if explicitly selected. Scale-out-only uses BOTH dynamic scale-in suspension and target-policy disableScaleIn. Scheduled scaling remains suspended in every mode. Active scaling can start/stop billable tasks and affect application capacity; owner approval must cover selected bounds/direction/alarms, HA requirements and quotas. Changing the form back to Staged and applying reconciles desired state; don't manually resume out of band and then forget Terraform will reset it.

## Data and service boundary
Record actual civilian/DoD/State data classification, workload/account/region/ATO/SSP, architecture/APL, applicable CDM/DoDIN, crypto and telemetry/records handling approval. ECS/STS metadata uses FIPS endpoints. Application Auto Scaling is pinned to its HTTPS regional endpoint with the SDK FIPS switch OFF: commercial endpoints are standard TLS, while AWS's FIPS service table lists the ordinary GovCloud application-autoscaling endpoints themselves. The workflow does not invent an application-autoscaling-fips hostname. This endpoint distinction is not blanket application/data-path or agency authorization. If required evidence for the actual boundary is missing, do not apply.

## Preflight and apply
Run python INSPECT.py. It checks exact owner/service/cluster/ACTIVE/FARGATE/REPLICA/ECS controller, no capacity-provider strategy in this initial variant, current desired count inside bounds, and absent exact scalable target. Existing registered targets must use a separately reviewed ownership/import/change flow; do not delete them to make the new-target workflow fit. Review deployment/traffic health and quotas separately. The Terraform ECS data source does not expose all these API fields; the inspector is a required owner-run check, not an assertion that schema fields exist when they don't.

Confirm the SERVICE's existing IaC/controller will not keep resetting desired_count; the service owner must review the appropriate ignore_changes/control handoff in their own configuration. This package never rewrites another service's Terraform. Run terraform init/validate/plan, review target/policy/role/alarms/bounds/activation and existing desired count, owner-apply and run python INSPECT.py --deployed. It verifies exact owned target/policy, bounds, service-linked role ARN, suspension flags, CPU metric/target/cooldowns/direction, owned alarm metadata, and absence of competing policies or scheduled actions. It does not prove metric freshness, application health, IAM policy correctness or available Fargate capacity.

## Pilot, activation and rollback
Keep a known healthy desired count and capacity floor across AZ/failure scenarios; qualify load-balancer health, task draining, database/connection limits, startup/warmup time, licenses and external quotas. Use owner-approved load to validate CPU behavior/latency/error/SLOs and scaling activity, not just policy existence. Application Auto Scaling can suppress scale-in during ECS deployments while still allowing scale-out; external deployment-controller cases require separate qualification. Empty/insufficient CPU metrics are not evidence that scaling works. Do not manually edit service-managed CloudWatch alarms; reconcile policy settings instead.

For staged-to-active cutover choose Active in this form, obtain actual workload-owner acceptance and apply the reviewed change; test out-only before allowing scale-in. Verify scaling activity through describe-scaling-activities and service desired/running/healthy task counts. Treat steady-state min/max as constraints, not guaranteed reserved capacity or a hard currency cap. Cost scenarios must price task CPU/RAM/hours, OS/architecture, storage/network/LB/logging, alarms and service dependencies without adding both per-task bundled pricing and its included resources again. No guaranteed savings or automatic TCO/inventory integration is claimed.

If acceptance fails, review current bounds/desired count and reapply Staged; note re-registration itself can clamp out-of-range capacity, so coordinate bounds before this rollback. Restore approved task capacity through the workload's authorized controller, with application validation. Preserve prior settings/activities/metrics/evidence; no stop-service, target deregistration, policy/alarm deletion or shared service-role deletion is exported automatically. Protected Terraform resources require a separately approved decommission plan, consumer check and workload-control handoff. Other ECS capacity-provider/EC2 services, ALB request metrics, step/scheduled/predictive policies and other service namespaces remain additional workflows.

https://docs.aws.amazon.com/autoscaling/application/APIReference/API_RegisterScalableTarget.html
https://docs.aws.amazon.com/autoscaling/application/userguide/services-that-can-integrate-ecs.html
https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-auto-scaling.html
https://docs.aws.amazon.com/general/latest/gr/as-app.html
https://aws.amazon.com/compliance/fips/
`;
