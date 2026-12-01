                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServicePartition,awsServiceRegion} from './aws-service-module.js';

export const AWS_SWF_SERVICE={
  id:'aws_service_swf_domain',label:'Register a protected SWF workflow domain',
  description:'New named workflow boundary with explicit completed-history retention. No workflow/activity registration, workers, task polling, executions or data transfer. Commercial/GovCloud FIPS control endpoints.',
  emits:['aws_swf_domain'],
  inputs:[awsServiceRegion,{id:'account',label:'Expected owner account ID',control:'text'},
    {id:'name',label:'New domain name',control:'text'},
    {id:'days',label:'Completed workflow history retention',control:'select',default:'90',options:[{value:'7',label:'7 days'},{value:'30',label:'30 days'},{value:'60',label:'60 days'},{value:'90',label:'90 days (service maximum)'}]},
    {id:'approved',label:'Owner approved workflow boundary and history retention / records handling',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved new workflow domain'}]},
  ],
  build(values)                                    {
    const text=(key       )=>String(values[key]??'').trim(),findings          =[],reject=(path       ,message       )=>findings.push(error('aws.swf.'+path,message,{path}));
    const region=text('aws_region'),partition=awsServicePartition(region),account=text('account'),name=text('name'),days=text('days');
    if(!['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].includes(region))reject('aws_region','Choose a qualified US commercial or GovCloud FIPS region.');
    if(!/^\d{12}$/.test(account))reject('account','Enter the12-digit owner account.');
    if(!/^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/.test(name))reject('name','Use3–80 letters/digits/underscores/hyphens without sensitive data.');
    if(!['7','30','60','90'].includes(days))reject('days','Select a reviewed7/30/60/90day history retention. Zero/NONE discards closed history and is not offered here.');
    if(text('approved')!=='true')reject('approved','Record actual data-owner domain and retention approval.');
    const arn='arn:'+partition+':swf:'+region+':'+account+':domain/'+name;
    const result=awsServiceModule(region,[blk('provider',{alias:'workflow',region,use_fips_endpoint:true,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{}),
      res('aws_swf_domain','configured',{provider:x('aws.workflow'),name,description:'Owner-approved workflow domain',workflow_execution_retention_period_in_days:days,tags:x(hcl({Name:name}))},[
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong workflow domain account.'}),
          blk('postcondition',{condition:x('self.arn == '+JSON.stringify(arn)),error_message:'Unexpected workflow domain identity.'}),
        ]),
      ]),output('domain_name','aws_swf_domain.configured.name'),output('domain_arn','aws_swf_domain.configured.arn'),
    ],guide,findings);
    result.files['WORKFLOW-CONFIG.json']=JSON.stringify({region,partition,account,name,days,arn},null,2)+'\n';
    result.files['INSPECT.py']=swfInspection;return result;
  },
}                            ;

const guide=`# SWF domain setup and application handoff

This package registers ONE new domain with completed-execution history retention. It does not register workflow/activity types, run a decider/worker, start or poll executions, read execution histories, send signals, cancel/terminate work, migrate state or grant IAM access. A registered domain is a prerequisite, not a complete running application. New SWF adoption should be justified against Step Functions and the actual application's orchestration semantics.

## Ownership and plan
Record civilian/DoD/State classification, approved account/region/boundary, ATO/SSP scope, applicable internal architecture/APL and exception decisions, DoDIN/CDM applicability, cryptographic validation evidence, records retention and access roles. FIPS HTTPS controls transport; it does not approve a payload classification or authorize a receiving cloud. Names/descriptions/tags must be appropriate for the boundary. Payloads, task tokens, signals and histories may contain sensitive application data: separately approve their content, worker access, logs and retention before any executions.

Run python INSPECT.py with an approved Python3/boto3 credential chain. It verifies STS account/partition and exact-name absence, including deprecated domains; an existing domain cannot be implicitly adopted. Run terraform init/validate/plan and review one new domain and its selected history period. Owner-apply, then python INSPECT.py --created verifies exact ARN/name, REGISTERED status, selected retention and Name tag. It reads only DescribeDomain/ListTagsForResource metadata, never application history or task payloads. AccessDenied and other SDK failures are not absence.

## Retention and replacement
Choose7/30/60/90days after execution completion; SWF's service maximum is90days. This is history visibility retention, not workflow execution timeout or an archival/records system. Zero/NONE would discard execution history immediately and is not offered. Longer legal/operational preservation requires a separately designed authorized evidence path. Provider5.100 treats name, description and retention changes as replacement; prevent_destroy deliberately blocks such replacement. Choose correctly before creation and design a new-domain transition if requirements change. Do not weaken protections or remove state as a workaround.

## Application migration sequence
Inventory existing workflow and activity types/versions, decision logic, workers, task-list names, external dependencies, timeouts, heartbeat behavior, retry/backoff, cancellation and child policies. Classify payloads/results/history/logs, identify unique business transaction keys and define side-effect idempotency/compensation. Register reviewed types in the approved target domain, deploy versioned workers and deciders with exact-domain/task-list permissions, and verify runtime/SDK dependencies and connectivity. Those application-specific components are not generated by this domain baseline.

Use a separately authorized synthetic pilot, measure task scheduling/activity/decision latency, retries/timeouts/worker failures, verify expected business outcomes and compensation, and test recovery without repeating external actions. SWF and other orchestration systems are not state-format-compatible by assumption. Drain or coordinate existing executions before routing new starts to the new domain; preserve source histories and required records. Domains scope resources within an account and cannot directly interact with workflows in another domain. Do not claim existing running executions moved merely because a new domain exists.

Model actual workflow starts, tasks, timers/signals/markers, execution duration and regional pricing rather than estimating charges from domain count. Include worker compute, network, logs and evidence storage separately without duplicating bundled compute costs. Compare validated workload behavior and actual bill dimensions in the TCO module; no automatic savings are assumed.

## Rollback and retirement
Rollback routing of NEW starts under change control and preserve idempotency so a transaction is not executed twice. Old executions and workers need explicit drain/reconciliation. Provider5.100 destroy deprecates a domain rather than deleting its history; deprecation blocks new executions/types but existing executions continue. It is not a kill switch, purge or rollback of business effects. This package exports no deprecate/delete/terminate operations. Preserve required history/evidence before a later owner-authorized retirement; verify actual in-flight work independently.

https://docs.aws.amazon.com/amazonswf/latest/apireference/API_RegisterDomain.html
https://docs.aws.amazon.com/amazonswf/latest/developerguide/swf-dev-domains.html
https://docs.aws.amazon.com/general/latest/gr/swf-service.html
https://aws.amazon.com/swf/pricing/
`;

export const swfInspection=String.raw`import argparse,json,re
from pathlib import Path
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

def inspect(config,created=False,session=None):
    region,partition,account,name,days,arn=(config[k] for k in ('region','partition','account','name','days','arn'))
    if region not in ('us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'): raise ValueError('Unqualified region')
    expected_partition='aws-us-gov' if region.startswith('us-gov-') else 'aws'
    if partition!=expected_partition or not re.fullmatch(r'\d{12}',account) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{2,79}',name) or days not in ('7','30','60','90'): raise ValueError('Invalid workflow scope')
    if arn!='arn:'+partition+':swf:'+region+':'+account+':domain/'+name: raise ValueError('Invalid domain ARN')
    session=session or boto3.Session()
    sdk=Config(region_name=region,use_fips_endpoint=True,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=sdk).get_caller_identity()
    if identity.get('Account')!=account or not identity.get('Arn','').startswith('arn:'+partition+':'): raise ValueError('Wrong caller identity')
    client=session.client('swf',config=sdk)
    try: response=client.describe_domain(name=name)
    except ClientError as error:
        if error.response.get('Error',{}).get('Code')!='UnknownResourceFault': raise
        if created: raise ValueError('Created domain not visible') from error
        return {'status':'name-absent','region':region,'account':account}
    if not created: raise ValueError('Domain already exists, including deprecated names; no implicit adoption')
    info=response.get('domainInfo',{});settings=response.get('configuration',{})
    if info.get('name')!=name or info.get('arn')!=arn or info.get('status')!='REGISTERED': raise ValueError('Domain identity/status mismatch')
    if settings.get('workflowExecutionRetentionPeriodInDays')!=days: raise ValueError('Wrong closed-history retention')
    tags=client.list_tags_for_resource(resourceArn=arn).get('tags',[])
    if sum(tag.get('key')=='Name' and tag.get('value')==name for tag in tags)!=1: raise ValueError('Missing/duplicate expected Name tag')
    return {'status':'registered-domain-metadata-verified','arn':arn,'closedHistoryDays':days,'applicationExecutionProven':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Domain metadata only; no execution or task operations')
    parser.add_argument('--created',action='store_true');args=parser.parse_args()
    print(json.dumps(inspect(json.loads(Path(__file__).with_name('WORKFLOW-CONFIG.json').read_text()),args.created),indent=2))
`;
