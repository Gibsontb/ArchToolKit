import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
export const profilerRegions=['us-east-1','us-east-2','us-west-2','ap-southeast-1','ap-southeast-2','ap-northeast-1','eu-central-1','eu-west-1','eu-west-2','eu-north-1'] as const;

/** Staging only: instrumentation and profile ingestion require a separate owner decision. */
export const AWS_PROFILER_SERVICE={
  id:'aws_service_profiler_staged',label:'Stage a disabled CodeGuru Profiler group',
  description:'New protected profiling group with agent orchestration disabled. Choose JVM/Python host or Lambda compute platform. No agent installation, resource policy, workload modification or telemetry calls. Documented commercial regions, standard TLS.',
  emits:['aws_codeguruprofiler_profiling_group'],
  inputs:[{...awsServiceRegion,options:awsServiceRegion.options!.filter(option=>(profilerRegions as readonly string[]).includes(option.value))},{id:'account',label:'Expected owner account ID',control:'text'},
    {id:'name',label:'New profiling group name',control:'text',hint:'1–255 letters, digits, underscores or hyphens; keep metadata appropriate for the approved boundary.'},
    {id:'platform',label:'Application compute platform',control:'select',default:'Default',options:[{value:'Default',label:'Host / container / on-premises JVM or Python'},{value:'AWSLambda',label:'AWS Lambda'}]},
    {id:'approved',label:'Owner approved group metadata, standard TLS boundary and separate instrumentation review',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved disabled group staging'}]},
  ],
  build(values):ReturnType<typeof awsServiceModule>{
    const findings:Finding[]=[],reject=(path:string,message:string)=>findings.push(error('aws.profiler.'+path,message,{path})),text=(key:string)=>{const value=values[key];if(value!==undefined&&typeof value!=='string')reject(key,'Use a text value, not a saved array, object, number or flag.');return typeof value==='string'?value.trim():'';};
    const region=text('aws_region'),account=text('account'),name=text('name'),platform=text('platform');
    if(!(profilerRegions as readonly string[]).includes(region))reject('aws_region','Choose a documented commercial Profiler region. No GovCloud or FIPS endpoint is qualified here.');
    if(!/^\d{12}$/.test(account))reject('account','Enter the12-digit owner account.');
    if(!/^[A-Za-z0-9_-]{1,255}$/.test(name))reject('name','Use 1–255 letters, digits, underscores or hyphens; avoid sensitive workload details.');
    if(!['Default','AWSLambda'].includes(platform))reject('platform','Choose host/container/on-premises or AWS Lambda.');
    if(values.approved!==true&&values.approved!=='true')reject('approved','Record approval for disabled group staging in the actual authorized boundary.');
    if(findings.length)return {...awsServiceModule(region,[],guide,findings),files:{}};
    const arn='arn:aws:codeguru-profiler:'+region+':'+account+':profilingGroup/'+name;
    const result=awsServiceModule(region,[blk('provider',{alias:'profiler',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.profiler')}),
      res('aws_codeguruprofiler_profiling_group','configured',{provider:x('aws.profiler'),name,compute_platform:platform,tags:x(hcl({Name:name}))},[
        blk('agent_orchestration_config',{profiling_enabled:false}),
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong profiling group account.'}),
          blk('postcondition',{condition:x('self.arn == '+JSON.stringify(arn)),error_message:'Unexpected profiling group identity.'}),
        ]),
      ]),output('profiling_group_arn','aws_codeguruprofiler_profiling_group.configured.arn'),output('profiling_group_name','aws_codeguruprofiler_profiling_group.configured.name'),
    ],guide,findings);
    result.files['PROFILER-CONFIG.json']=JSON.stringify({region,account,name,platform,arn},null,2)+'\n';
    result.files['INSPECT.py']=inspection;result.files['requirements.txt']='boto3>=1.44.12,<2\nbotocore>=1.44.12,<2\n';return result;
  },
}as const satisfies Blueprint;

const guide=`# CodeGuru Profiler disabled group staging

This creates ONE new named group with profilingEnabled=false and a protected lifecycle. It does not install/start an agent, attach a Lambda layer, change environment variables or execution roles, grant access, enable profiling, read profiles or submit telemetry. CodeGuru Profiler is distinct from retired CodeGuru Security, restricted Reviewer associations and SageMaker Profiler.

## Prepare and apply
Record actual civilian/DoD/State classification, authorized region/account and receiving boundary, SSP/ATO scope, applicable internal architecture/APL decisions, DoDIN/CDM integration and exact cryptographic requirements. This workflow uses the ten documented commercial standard-HTTPS regions; it makes no FIPS or GovCloud claim. Do not use it where that transport/boundary is unapproved. Names/tags themselves must be appropriate for the boundary. Group names support the API's 1–255 character range, including leading underscores/hyphens, with letters/digits/underscores/hyphens only.

Use current Python3/boto3 with an approved local credential chain. Run python INSPECT.py before apply: identity and exact-name absence must pass; an existing group is not adopted or overwritten. Run terraform init/validate/plan, review exactly one group creation, then owner-apply and run python INSPECT.py --created. Capture the exact group ARN, disabled orchestration, platform, ownership and metadata results. The inspector reads metadata only; it does not call ConfigureAgent/GetProfile/PostAgentProfile. IAM permissions for inspection are sts:GetCallerIdentity, codeguru-profiler:DescribeProfilingGroup, ListTagsForResource and GetPolicy; Describe/GetPolicy absence is accepted only for ResourceNotFoundException.

Use an owner-approved pinned environment satisfying requirements.txt. The inspector bounds configuration to 64 KiB, rejects duplicate/nonfinite JSON and unknown fields/types, and validates exact region/owner/name/platform/derived ARN before creating a credential session. Every client pins region/SigV4/standard TLS, disables FIPS/dual-stack, ignores configured endpoint URLs and bounds read attempts to 3 total. Raw provider errors are suppressed; protected owner diagnostics remain separate. Metadata reads are separate snapshots, not atomic access or collection proof.

The absence preflight is for initial creation. For a group already tracked in the approved Terraform state, use --created to inspect its disabled metadata and review the actual plan; do not reuse initial-name absence as an update test. Name or compute-platform changes can require replacement and are guarded by prevent_destroy. A timeout or missing state after creation requires actual group/state reconciliation and an independently approved import/recovery decision before retry. Do not remove protection or overwrite/adopt an unrelated existing group automatically.

## Instrumentation is a separate change
Default covers supported JVM/Python applications on hosts, containers and on-premises; AWSLambda selects the Lambda compute platform. Choosing a platform does not install instrumentation or prove language/runtime support. Check the current agent version and runtime/platform compatibility, dependency provenance, agent overhead, endpoint egress, credentials and rollback in an approved pilot. No application bodies, stack traces, source locations or heap summaries should leave their permitted boundary. Review exact contents, retention and possible sensitive identifiers before collecting any profile.

Disabled orchestration instructs cooperating agents through ConfigureAgent; it is not an IAM deny, network isolation or a guarantee that an already-authorized client cannot submit data. Review effective identity policies, organization boundaries, resource policies and existing instrumentation before enabling or allowing access. Do not paste bearer credentials into this package. If granting later, scope codeguru-profiler:ConfigureAgent and codeguru-profiler:PostAgentProfile to the exact group ARN and approved workload identity. ConfigureAgent is an agent operation, not this metadata inspector. Avoid AWS-wide profiling grants.

Before an owner separately enables profiling, estimate actual profiled instance-hours and applicable regional pricing; do not treat the number of groups or disabled metadata as the complete bill. Use a controlled pilot, inspect application latency/error/CPU overhead and actual profile scope, then approve each application rollout. Profile findings are diagnostic evidence, not automatic rightsizing instructions or guaranteed savings. Preserve baseline workload metrics and compare validated changes in the separate TCO module without counting CPU and RAM twice inside bundled instance pricing.

Rollback a later instrumentation change by owner-approved agent/layer/environment/permission changes and verify collection stopped; changing group orchestration alone is not an access revocation. Preserve required diagnostic/records evidence before any separately authorized group deletion. Terraform prevent_destroy protects this configuration from ordinary destroy plans, not other API users. This package exports no enable, ingest or delete operation.

https://docs.aws.amazon.com/codeguru/latest/profiler-api/API_CreateProfilingGroup.html
https://docs.aws.amazon.com/codeguru/latest/profiler-api/API_AgentOrchestrationConfig.html
https://docs.aws.amazon.com/codeguru/latest/profiler-ug/enabling-the-agent-with-code.html
https://docs.aws.amazon.com/general/latest/gr/codeguru-profiler.html
https://aws.amazon.com/codeguru/pricing/
`;

export const inspection=String.raw`import argparse,json,re,sys
from pathlib import Path
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

def load_configuration():
    def unique(pairs):
        result={}
        for key,value in pairs:
            if key in result: raise ValueError('Duplicate configuration key')
            result[key]=value
        return result
    def invalid(value): raise ValueError('Nonfinite JSON')
    with Path(__file__).with_name('PROFILER-CONFIG.json').open('rb') as source:
        raw=source.read(65537)
    if len(raw)>65536: raise ValueError('Configuration too large')
    return json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=invalid)

def inspect(config,created=False,session=None):
    if not isinstance(config,dict) or set(config)!={'region','account','name','platform','arn'} or not all(isinstance(value,str) for value in config.values()) or type(created) is not bool: raise ValueError('Invalid configuration shape/types')
    region,account,name,platform,arn=(config[k] for k in ('region','account','name','platform','arn'))
    if region not in ${JSON.stringify(profilerRegions)}: raise ValueError('Unqualified region')
    if not re.fullmatch(r'[0-9]{12}',account) or not re.fullmatch(r'[A-Za-z0-9_-]{1,255}',name) or platform not in ('Default','AWSLambda'): raise ValueError('Invalid scope')
    if arn!='arn:aws:codeguru-profiler:'+region+':'+account+':profilingGroup/'+name: raise ValueError('Invalid group ARN')
    if session is None: session=boto3.Session(region_name=region)
    sdk=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':3,'mode':'standard'})
    identity=session.client('sts',region_name=region,config=sdk).get_caller_identity()
    if identity.get('Account')!=account or not re.fullmatch('arn:aws:(?:iam|sts)::'+account+r':[^\s]+',identity.get('Arn','')): raise ValueError('Wrong caller identity')
    client=session.client('codeguruprofiler',region_name=region,config=sdk)
    def read(operation,**kwargs):
        try: return getattr(client,operation)(**kwargs)
        except ClientError as error:
            if error.response.get('Error',{}).get('Code')=='ResourceNotFoundException': return None
            raise
    response=read('describe_profiling_group',profilingGroupName=name)
    if not created:
        if response is not None: raise ValueError('Name already exists; no implicit adoption')
        return {'status':'name-absent','region':region,'account':account}
    group=(response or {}).get('profilingGroup',{})
    if group.get('name')!=name or group.get('arn')!=arn or group.get('computePlatform')!=platform: raise ValueError('Group identity/platform mismatch')
    if group.get('agentOrchestrationConfig',{}).get('profilingEnabled') is not False: raise ValueError('Agent orchestration is not disabled')
    tags=client.list_tags_for_resource(resourceArn=arn).get('tags',{})
    if tags.get('Name')!=name: raise ValueError('Missing expected owner tag')
    if read('get_policy',profilingGroupName=name) is not None: raise ValueError('Unexpected resource policy; review effective access')
    return {'status':'disabled-group-metadata-verified','region':region,'account':account,'arn':arn,'platform':platform,'collectionOrAccessProven':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Metadata only; no profile or agent calls')
    parser.add_argument('--created',action='store_true')
    args=parser.parse_args()
    try:
        print(json.dumps(inspect(load_configuration(),args.created),indent=2))
    except Exception:
        print('Profiler metadata check failed. Reconcile approved group/owner/platform/standard-TLS scope and read permissions in the protected diagnostic boundary; raw provider errors are suppressed. No agent, profile, permission or instrumentation changes were invoked.',file=sys.stderr)
        sys.exit(1)
`;
