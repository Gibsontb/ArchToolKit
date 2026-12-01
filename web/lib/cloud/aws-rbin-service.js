                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServicePartition,awsServiceRegion} from './aws-service-module.js';
import {recycleBinInspection} from './aws-rbin-files.js';

export const AWS_RBIN_SERVICE={
  id:'aws_service_rbin_retention',label:'Protect deleted EBS snapshots or AMIs with a retention rule',
  description:'Tag-scoped recovery retention or explicitly approved locked regional protection. Applies to future deletions, retains billable data, and does not create a backup or run deletion/restore tests.',
  emits:['aws_rbin_rule'],
  inputs:[awsServiceRegion,{id:'name',label:'Retention rule label',control:'text'},
    {id:'account',label:'Expected resource owner account ID',control:'text'},
    {id:'resource_type',label:'Resources retained after deletion',control:'select',default:'EBS_SNAPSHOT',options:[{value:'EBS_SNAPSHOT',label:'EBS snapshots'},{value:'EC2_IMAGE',label:'EBS-backed AMIs'}]},
    {id:'scope',label:'Protection scope',control:'select',default:'tag',options:[{value:'tag',label:'One exact resource tag'},{value:'region_locked',label:'All selected resources in this Region — locked rule'}]},
    {id:'tag_key',label:'Protected resource tag key',control:'text',showWhen:{input:'scope',equals:['tag']}},
    {id:'tag_value',label:'Protected resource tag value',control:'text',showWhen:{input:'scope',equals:['tag']}},
    {id:'days',label:'Retention after deletion (days)',control:'number',default:'30'},
    {id:'unlock_days',label:'Locked rule unlock delay (days)',control:'number',default:'14',showWhen:{input:'scope',equals:['region_locked']}},
    {id:'approved',label:'Data owner approved scope, retention, disposal delay and retained-storage charges',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved retention and cost boundary'}]},
  ],
  build(values)                                    {
    const findings          =[],text=(k       )=>String(values[k]??'').trim(),reject=(path       ,message       )=>findings.push(error('aws.rbin.'+path,message,{path}));
    const region=text('aws_region'),partition=awsServicePartition(region),account=text('account'),name=text('name'),type=text('resource_type'),scope=text('scope'),days=Number(text('days')),unlockDays=Number(text('unlock_days')),key=text('tag_key'),value=text('tag_value');
    if(!['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].includes(region))reject('aws_region','Select a qualified US commercial or GovCloud FIPS region.');
    if(!/^\d{12}$/.test(account))reject('account','Enter the12-digit owner account.');
    if(!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(name))reject('name','Use3–40 lowercase letters/digits/internal hyphens.');
    if(!['EBS_SNAPSHOT','EC2_IMAGE'].includes(type))reject('resource_type','Select snapshots or EBS-backed AMIs. Volume retention is not qualified with provider5.100.');
    if(!['tag','region_locked'].includes(scope))reject('scope','Select tag scope or explicitly locked regional scope.');
    if(!Number.isInteger(days)||days<1||days>365)reject('days','Use1–365 whole days.');
    if(scope==='tag'){
      if(!/^[A-Za-z0-9][A-Za-z0-9_.:/+@-]{0,126}$/.test(key)||/^aws:/i.test(key))reject('tag_key','Use a nonreserved exact resource tag key.');
      if(!/^[A-Za-z0-9][A-Za-z0-9_.:/+=@-]{0,127}$/.test(value))reject('tag_value','Use a nonempty exact resource tag value.');
    }
    if(scope==='region_locked'&&(!Number.isInteger(unlockDays)||unlockDays<7||unlockDays>30))reject('unlock_days','Use7–30 whole days; this delay protects later rule changes/deletion, not resource retention.');
    if(text('approved')!=='true')reject('approved','Record actual data-owner scope, records/disposal and retained-storage cost approval.');
    const result=awsServiceModule(region,[blk('provider',{alias:'retention',region,use_fips_endpoint:true,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{}),
      res('aws_rbin_rule','configured',{provider:x('aws.retention'),description:name,resource_type:type,tags:x(hcl({Name:name}))},[
        blk('retention_period',{retention_period_unit:'DAYS',retention_period_value:days}),
        ...(scope==='tag'?[blk('resource_tags',{resource_tag_key:key,resource_tag_value:value})]:[blk('lock_configuration',{},[blk('unlock_delay',{unlock_delay_unit:'DAYS',unlock_delay_value:unlockDays})])]),
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong retention owner account.'}),
          blk('postcondition',{condition:x('startswith(self.arn, '+JSON.stringify('arn:'+partition+':rbin:'+region+':'+account+':rule/')+')'),error_message:'Unexpected retention rule owner/region.'}),
        ]),
      ]),output('rule_id','aws_rbin_rule.configured.id'),output('rule_arn','aws_rbin_rule.configured.arn'),output('rule_status','aws_rbin_rule.configured.status'),
    ],guide,findings);
    result.files['RETENTION-CONFIG.json']=JSON.stringify({region,partition,account,name,type,scope,days,...(scope==='tag'?{key,value}:{unlockDays})},null,2)+'\n';
    result.files['INSPECT.py']=recycleBinInspection;return result;
  },
}                            ;

const guide=`# Deleted-resource recovery retention

This package creates ONE new regional rule for snapshots or EBS-backed AMIs. It does not delete, deregister, restore, copy, retag or create workload resources. It does not replace backup, cross-account recovery, encryption/key retention, application recovery testing or records preservation. Applying enables retention of subsequent matching deletions and billable retained storage; there is no disabled staging mode.

## Plan and ownership
Record approved civilian/DoD/State classification, actual receiving boundary/ATO/SSP, applicable internal architecture/APL, DoDIN/CDM and exact cryptographic evidence. Rule metadata and tags must not contain secrets or sensitive descriptions. Choose the actual commercial/GovCloud region within the authorized boundary; FIPS control endpoints do not authorize data hosting. Keep encryption keys usable throughout retention and recovery. Recycle Bin does not encrypt existing unencrypted snapshots or grant an authorization.

Tag scope matches ONE exact resource tag; the rule's Name tag does not select resources. Future matching resources are included dynamically, not just the current migration wave. This workflow never retags resources and tag-level rules cannot be locked. Locked regional scope includes ALL resources of the selected type in the owner account/region, including other projects and service-managed snapshots. It has no exclusion tags. The7–30day unlock delay controls when a locked rule can be changed/deleted; it is different from the1–365day deleted-resource retention. Owner review must cover the complete scope before applying. Terraform prevent_destroy is a local guard, not immutable storage or protection from other authorized API users.

Run python INSPECT.py before generation/apply to inventory all rules of this resource type and reject a conflicting description. Review all existing rules and overlaps; the longest matching retention wins. The inspector reports counts, not resource contents or a claim of nonoverlap. Then terraform init/validate/plan, review exactly one new rule and owner-apply. Save the exact rule_id and run python INSPECT.py --rule <rule_id>. Only available rules retain resources. The first rule per type/region can take time to become effective; do not delete migration sources based only on a successful apply. New rule creation does not recover resources deleted earlier.

## Pilot, cutover and cost
Use a separately authorized disposable pilot snapshot/AMI with the approved tag, owner and key, and independently test deletion retention and restore in the authorized boundary. This package does not run that destructive test. Check actual retained resource identifiers, entry/expiry times, encryption/key accessibility, restore permissions and application integrity. For AMIs retain associated snapshots at least as long as the AMI, restore snapshots first, and verify the restored AMI can boot. Restoring can reinstate previous sharing permissions; review them before reconnecting workloads. No ready-for-cutover claim is made by metadata inspection.

DLM/AWS Backup deletions can enter Recycle Bin too; retained snapshots keep incurring storage charges. Model retained bytes and tier/rates over their actual retention, without counting the same snapshot twice between active and retained inventories. Overlapping rules can extend storage beyond this rule's chosen days. Recycle Bin is not a way to force immediate disposal: resources cannot be manually purged from the bin and expire automatically. Retention/disposal conflicts require owner resolution before enabling protection. Preserve evidence and keys until all approved recovery/records obligations finish. Restored service-created resources may no longer be managed by their original service.

No automated unlock, rule deletion, resource deletion or restore is exported. Before a later approved teardown, inventory retained resources and their actual expiry, preserve required records, account for continuing charges, and coordinate the locked rule's unlock delay/change process. Removing a rule does not shorten retention already assigned to resources in the bin. Do not remove state or weaken protections to bypass records obligations. Volume retention, exclusions and additional tag combinations require separate qualification with the pinned provider; no unsupported fields are implied.

https://docs.aws.amazon.com/ebs/latest/userguide/recycle-bin-create-rule.html
https://docs.aws.amazon.com/ebs/latest/userguide/recycle-bin-factors.html
https://docs.aws.amazon.com/ebs/latest/userguide/recycle-bin-lock.html
https://docs.aws.amazon.com/general/latest/gr/rbin.html
`;
