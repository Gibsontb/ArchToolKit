/** Reviewed control/runtime endpoint intersection; not a model availability assertion. */
export const bedrockInferenceRegions=['us-east-1','us-east-2','us-west-2','ap-south-1','ap-south-2','ap-northeast-1','ap-northeast-2','ap-northeast-3','ap-southeast-1','ap-southeast-2','ca-central-1','eu-central-1','eu-central-2','eu-west-1','eu-west-2','eu-west-3','eu-south-1','eu-south-2','eu-north-1','sa-east-1','us-gov-east-1','us-gov-west-1'];
export const bedrockFipsRegions=['us-east-1','us-east-2','us-west-2','ca-central-1','us-gov-east-1','us-gov-west-1'];
export const bedrockClient=String.raw`"""Run only with owner-approved model, project, identity and input/output boundaries."""
import argparse
import json
import re
import sys
from pathlib import Path
import boto3
from botocore.config import Config

def require(condition):
    if not condition:
        raise RuntimeError('Invalid or unapproved inference configuration or metadata')

def bounded(path):
    with path.open('rb') as source:
        raw=source.read(65537)
    require(len(raw)<=65536)
    return raw.decode('utf-8')

def configuration():
    def unique(pairs):
        result={}
        for key,value in pairs:
            require(key not in result)
            result[key]=value
        return result
    def invalid(value):
        raise RuntimeError('Nonfinite configuration')
    c=json.loads(bounded(Path(__file__).with_name('client-config.json')),object_pairs_hook=unique,parse_constant=invalid)
    base={'region','model','mode','tokens','role','project','endpointMode'}
    require(isinstance(c,dict) and set(c) in (base,base|{'guardrail','guardrail_version'}))
    require(all(isinstance(c[k],str) for k in base-{'tokens'}))
    require(c['region'] in ${JSON.stringify(bedrockInferenceRegions)})
    require(c['endpointMode'] in ['STANDARD','FIPS'] and (c['endpointMode']!='FIPS' or c['region'] in ${JSON.stringify(bedrockFipsRegions)}))
    partition='aws-us-gov' if c['region'].startswith('us-gov-') else 'aws-cn' if c['region'].startswith('cn-') else 'aws-eusc' if c['region'].startswith('eusc-') else 'aws'
    role=re.fullmatch(r'arn:'+partition+r':iam::([0-9]{12}):role/([A-Za-z0-9+=,.@_/-]+)',c['role'])
    require(bool(role))
    name=role[2].rsplit('/',1)[-1]
    require(bool(re.fullmatch(r'[A-Za-z0-9+=,.@_-]{1,64}',name)) and len('/'+role[2][:role[2].rfind('/')+1])<=512)
    require(bool(re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._:-]{0,199}',c['model'])) and c['mode'] in ['SYNC','STREAM'])
    require(type(c['tokens']) is int and 1<=c['tokens']<=4096)
    if partition=='aws':
        require(bool(re.fullmatch(r'arn:aws:bedrock:'+re.escape(c['region'])+':'+role[1]+r':project/[A-Za-z0-9_-]{1,64}',c['project'])))
    else:
        require(c['project']=='')
    if 'guardrail' in c:
        require(isinstance(c['guardrail'],str) and isinstance(c['guardrail_version'],str))
        require(bool(re.fullmatch('arn:'+partition+':bedrock:'+re.escape(c['region'])+':'+role[1]+r':guardrail/[a-z0-9]+',c['guardrail'])))
        require(bool(re.fullmatch(r'DRAFT|[1-9][0-9]{0,7}',c['guardrail_version'])))
    return c,partition,role[1],name

def main():
    parser=argparse.ArgumentParser(description='One explicitly approved regional inference request; no automatic retries')
    parser.add_argument('--text-file',type=Path)
    parser.add_argument('--confirm-approved-invoke',action='store_true')
    args=parser.parse_args()
    require(args.confirm_approved_invoke)
    c,partition,account,role_name=configuration()
    text=bounded(args.text_file) if args.text_file else 'Reply with hello.'
    require(bool(text.strip()))
    session=boto3.Session(region_name=c['region'])
    cfg=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=c['endpointMode']=='FIPS',use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':1})
    def client(name):
        return session.client(name,region_name=c['region'],config=cfg)
    caller=client('sts').get_caller_identity()
    require(caller.get('Account')==account and bool(re.fullmatch('arn:'+partition+':sts::'+account+':assumed-role/'+re.escape(role_name)+r'/[^/]+',caller.get('Arn',''))))
    request={'modelId':c['model'],'messages':[{'role':'user','content':[{'text':text}]}],'inferenceConfig':{'maxTokens':c['tokens']}}
    if c['project']:
        project=client('bedrock').get_project(projectIdentifier=c['project'])
        require(project.get('arn')==c['project'] and project.get('id')==c['project'].split('/')[-1] and project.get('status')=='active')
        request['projectIdentifier']=c['project']
    if c.get('guardrail'):
        request['guardrailConfig']={'guardrailIdentifier':c['guardrail'],'guardrailVersion':c['guardrail_version']}
    runtime=client('bedrock-runtime')
    if c['mode']=='STREAM':
        response=runtime.converse_stream(**request)
        stream=response['stream']
        try:
            for event in stream:
                if any(key.endswith('Exception') for key in event):
                    raise RuntimeError('Partial stream; do not automatically repeat the request')
                if 'contentBlockDelta' in event:
                    print(event['contentBlockDelta'].get('delta',{}).get('text',''),end='',flush=True)
                elif 'metadata' in event:
                    print('\nUsage:',json.dumps(event['metadata'].get('usage',{})))
            print()
        finally:
            if hasattr(stream,'close'):
                stream.close()
    else:
        response=runtime.converse(**request)
        for block in response['output']['message']['content']:
            if 'text' in block:
                print(block['text'])
        print('Usage:',json.dumps(response.get('usage',{})))

if __name__=='__main__':
    try:
        main()
    except Exception:
        sys.exit('Inference check failed or returned a partial stream. Raw provider errors and input are suppressed. Reconcile request usage before any approved retry; no automatic replay was requested.')
`;
