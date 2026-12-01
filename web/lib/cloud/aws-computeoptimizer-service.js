                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,output,res,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.js';
import {computeOptimizerInspection} from './aws-computeoptimizer-files.js';

export const AWS_COMPUTEOPTIMIZER_SERVICE={
  id:'aws_service_computeoptimizer_ec2',label:'Set analysis history for one existing standalone EC2 instance',
  description:'Resource-level recommendation preferences in an already-enrolled account. Baseline14days or paid enhanced93days. No account/organization enrollment, workload resize, instance stop or purchase. Standard TLS endpoints; no FIPS access claim.',
  emits:['aws_computeoptimizer_recommendation_preferences'],
  inputs:[awsServiceRegion,{id:'account',label:'Expected enrolled account ID',control:'text'},
    {id:'instance',label:'Existing standalone EC2 instance ID',control:'text'},
    {id:'history',label:'Analysis history / billing',control:'select',default:'baseline',options:[{value:'baseline',label:'Baseline —14days; enhanced metrics off'},{value:'enhanced',label:'Enhanced —93days; paid feature'}]},
    {id:'approved',label:'Owner approved existing enrollment, standard TLS access, instance preferences and applicable charges',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved scoped analysis preference'}]},
  ],
  build(values)                                    {
    const findings          =[],text=(key       )=>String(values[key]??'').trim(),reject=(path       ,message       )=>findings.push(error('aws.computeoptimizer.'+path,message,{path}));
    const region=text('aws_region'),account=text('account'),instance=text('instance'),history=text('history');
    if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))reject('aws_region','Initial workflow covers four US commercial regions using standard TLS. No unqualified GovCloud/FIPS endpoint is assumed.');
    if(!/^\d{12}$/.test(account))reject('account','Use the12-digit existing enrolled account.');
    if(!/^i-(?:[a-f0-9]{8}|[a-f0-9]{17})$/.test(instance))reject('instance','Use one existing EC2 instance ID; Auto Scaling instances require group-scoped preferences.');
    if(!['baseline','enhanced'].includes(history))reject('history','Choose baseline14days or paid enhanced93days.');
    if(text('approved')!=='true')reject('approved','Record existing-account collection/transport authorization and any enhanced metrics charges.');
    const arn='arn:aws:ec2:'+region+':'+account+':instance/'+instance,enhanced=history==='enhanced'?'Active':'Inactive',lookback=history==='enhanced'?'DAYS_93':'DAYS_14';
    const result=awsServiceModule(region,[blk('provider',{alias:'analysis',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{}),dat('aws_instance','existing',{instance_id:instance}),
      res('aws_computeoptimizer_recommendation_preferences','configured',{provider:x('aws.analysis'),resource_type:'Ec2Instance',enhanced_infrastructure_metrics:enhanced,look_back_period:lookback},[
        blk('scope',{name:'ResourceArn',value:arn}),
        blk('lifecycle',{prevent_destroy:true},[blk('precondition',{
          condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)+' && data.aws_instance.existing.arn == '+JSON.stringify(arn)+' && !contains(keys(coalesce(data.aws_instance.existing.tags, {})), "aws:autoscaling:groupName") && contains(["running", "stopped"], data.aws_instance.existing.instance_state)'),
          error_message:'Wrong instance owner/region, terminated instance or Auto Scaling membership. Run the enrollment/preference inspector before apply.',
        })]),
      ]),output('analyzed_instance_arn',JSON.stringify(arn)),output('preference_id','aws_computeoptimizer_recommendation_preferences.configured.id'),
    ],guide,findings);
    result.files['ANALYSIS-CONFIG.json']=JSON.stringify({region,account,instance,arn,history,enhanced,lookback},null,2)+'\n';result.files['INSPECT.py']=computeOptimizerInspection;return result;
  },
}                            ;

const guide=`# Standalone EC2 rightsizing analysis preferences

This package changes ONLY a resource-level Compute Optimizer preference for one existing standalone EC2 instance. It requires an already Active enrolled account. It neither opts in an account/organization nor creates a service role, installs a guest agent, changes account/org preferences, ingests external metrics, resizes/stops/restarts an instance, modifies an Auto Scaling group, purchases capacity or moves application data.

Baseline explicitly sets enhanced infrastructure metrics Inactive and DAYS_14. Enhanced explicitly sets Active and DAYS_93 and is a PAID feature. A resource override can replace an inherited account/organization preference for this instance. It does not prove the entire account is free of paid features. Existing specific resource preferences must be reconciled/imported through a separately reviewed workflow; this initial preflight blocks an existing exact-scope preference rather than silently taking it over. Auto Scaling instances cannot use this resource scope: group-level preferences apply to their members. Membership can change after preflight; coordinate automation and repeat checks before applying.

## Authorization and prerequisites
Initial four US commercial regions use standard TLS Compute Optimizer control endpoints. The published service endpoint table does not establish a qualified FIPS path for this workflow. Do not synthesize a FIPS hostname or infer offering availability in GovCloud. If actual civilian/DoD/State policy requires cryptographic access or hosting that this offering cannot demonstrate, do not apply. Record classification/handling for configuration, metrics, recommendations and cost metadata; approved actual service/account/region/boundary/ATO/SSP, internal architecture/APL, applicable CDM/DoDIN, residency/retention and cryptographic evidence. Existing enrollment already collects account resource configuration/utilization; this one-instance preference does not narrow that collection boundary or authorize it retroactively.

Run python INSPECT.py before apply with approved boto3/botocore. It verifies exact caller, Active enrollment, exact EC2 reservation owner/instance and running/stopped state, absence of Auto Scaling membership from BOTH EC2 tags and Auto Scaling API, and paginated existing Ec2Instance preferences for this ResourceArn. Permission/OptInRequired/throttling errors block. It does not call update-enrollment, token, metrics-body or recommendation APIs. Review any inherited effective preference and account charges independently; existing exact-scope preferences are not overwritten by this workflow.

Then terraform init/validate/plan, review precisely one ResourceArn preference, desired lookback and any paid charges, and owner-apply. Run python INSPECT.py --deployed to verify the exact stored scope/resource type/history and effective recommendation preference. Preference refresh can take up to24hours; a stored setting is not proof the latest generated recommendation uses it. A mismatch blocks acceptance; do not repeatedly toggle settings to force a refresh. Terraform prevent_destroy prevents accidental removal of this override in the local plan; removing it later can restore a paid inherited setting, not necessarily disable analysis.

## Retrieve and review recommendations
After adequate supported utilization history and the preference refresh, an authorized owner may run this READ request with their approved AWS CLI, supplying the same instance ARN/account/region from ANALYSIS-CONFIG.json:
aws compute-optimizer get-ec2-instance-recommendations --instance-arns <exact-instance-arn> --account-ids <owner-account> --region <approved-region> --recommendation-preferences '{"cpuVendorArchitectures":["CURRENT"]}'
No credentials are embedded and the package does not automatically run it. Store any response only in the authorized evidence boundary; it can contain sensitive workload/utilization/cost metadata. An empty/insufficient-data response is not evidence of zero cost or an optimized instance. Check response errors, instanceArn/accountId, lastRefreshTimestamp, lookBackPeriodInDays and effectiveRecommendationPreferences against the desired analysis history before using recommendations.

Treat recommendationOptions as ALTERNATIVES for the SAME instance. Do not sum their savings or costs, multiply all alternatives by the estate count, or count an instance both as standalone and an Auto Scaling member. Compare one explicitly selected candidate per unique instance ARN. Record current/candidate instance types, rank, performance risk, projected CPU/memory, migration effort, architecture/OS/license/network/EBS compatibility and assumptions. Memory recommendations need actual supported memory telemetry; allocated RAM alone does not prove utilization. Recommendations and estimated monthly savings are model outputs, not an AWS quote or total bill. No savings is guaranteed and the toolkit must not force cloud to appear cheaper.

For pricing/TCO, qualify region/currency/term/discount mode, actual running hours and compute SKU; bundle CPU/RAM included in an instance price rather than adding them again. Separately price EBS capacity/IOPS/throughput, snapshots, transfers, OS/software licenses, support, operations, commitments and temporary dual-run. Keep BeforeDiscounts/AfterDiscounts estimates distinct and never subtract savings from an unrelated on-prem baseline. Reconcile RVTools source VMs with destination instance ARNs before scenario comparison; this module does not automatically join inventories or replace the independent pricing calculator.

Pilot a chosen size only through a separately approved workload change with backup/rollback, capacity/AZ checks, licensing/architecture validation, performance/load tests and application sign-off. No resize code is exported because a recommendation does not authorize disruption. Preserve the source configuration and evidence through acceptance. For later preference removal, first record inherited account/org settings and likely charges/refresh behavior; separately approve removing the override and verify resulting effective settings. Do not opt out the entire account or delete the shared service role to remove one instance preference.

https://docs.aws.amazon.com/compute-optimizer/latest/APIReference/API_PutRecommendationPreferences.html
https://docs.aws.amazon.com/compute-optimizer/latest/ug/enhanced-infrastructure-metrics.html
https://docs.aws.amazon.com/compute-optimizer/latest/APIReference/API_GetEffectiveRecommendationPreferences.html
https://docs.aws.amazon.com/general/latest/gr/compute-optimizer.html
`;
