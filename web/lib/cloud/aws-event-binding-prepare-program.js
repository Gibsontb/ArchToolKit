/** Local-only conversion of actual Terraform outputs into the reviewed runtime request. */
export const EVENT_BINDING_PREPARE_PROGRAM=String.raw`#!/usr/bin/env python3
import argparse,json,pathlib,runpy,sys
def pairs(items):
    result={}
    for key,value in items:
        if key in result:raise ValueError('Duplicate JSON key')
        result[key]=value
    return result
def load(file):
    with open(file,encoding='utf-8') as source:raw=source.read(1048577)
    if len(raw)>1048576:raise ValueError('Input too large')
    return json.loads(raw,object_pairs_hook=pairs)
def main():
    p=argparse.ArgumentParser(description='Local-only binding request preparation from this environment intent and actual terraform output -json. No SDK or credentials.')
    p.add_argument('--intent',required=True);p.add_argument('--terraform-output',required=True);p.add_argument('--account',required=True);p.add_argument('--region',required=True);p.add_argument('--output',required=True);a=p.parse_args();intent=load(a.intent);values=load(a.terraform_output)
    if set(intent)!={'v','region','environment','queue','vhost','consumer_identity','batch_size','batch_window_seconds'} or intent['v']!=1:raise ValueError('Exact generated intent required')
    def value(suffix):
        matches=[item['value'] for key,item in values.items() if (key==suffix or key.endswith('_'+suffix)) and isinstance(item,dict) and 'value' in item]
        if len(matches)!=1 or matches[0] is None:raise ValueError('Actual unique output missing')
        return matches[0]
    if (intent['region'] and intent['region']!=a.region) or value('event_region')!=a.region or value('event_environment')!=intent['environment']:raise ValueError('Region/environment differs from actual applied outputs')
    c={'v':1,'account':a.account,'region':a.region,'environment':intent['environment'],'queue':intent['queue'],'vhost':intent['vhost'],'consumer_username':intent['consumer_identity'],'batch_size':intent['batch_size'],'batch_window_seconds':intent['batch_window_seconds']}
    for key,suffix in {'broker_arn':'event_broker_arn','function_arn':'event_function_version_arn','function_code_sha256':'event_function_code_sha256','function_role_arn':'event_function_role_arn','secret_arn':'event_consumer_secret_arn','secret_kms_arn':'event_consumer_kms_arn','vpc_id':'event_vpc_id','broker_security_group':'event_broker_security_group','endpoint_security_group':'event_endpoint_security_group','endpoint_ids':'event_endpoint_ids','subnet_ids':'event_subnet_ids'}.items():c[key]=value(suffix)
    runtime=runpy.run_path(str(pathlib.Path(__file__).with_name('SETUP-EVENT-BINDING.py')));runtime['config'](c)
    # Request metadata only; exclusive creation prevents overwriting a reviewed/prepared identity.
    with open(a.output,'x',encoding='utf-8') as target:json.dump(c,target,sort_keys=True,indent=2)
    print(json.dumps({'status':'BINDING_REQUEST_PREPARED_NO_NETWORK','configurationSha256':runtime['digest'](c),'mappingEnabled':False}))
if __name__=='__main__':
    try:main()
    except Exception:print('HELD: supply the exact generated intent and current environment Terraform outputs with published function version/code identity. No values are echoed or overwritten.',file=sys.stderr);sys.exit(2)
`;


