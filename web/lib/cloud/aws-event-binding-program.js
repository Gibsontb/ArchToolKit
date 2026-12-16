/** Owner-run staged setup. Generation/tests never contact AWS or a broker. */
export const EVENT_BINDING_PROGRAM=String.raw`#!/usr/bin/env python3
import argparse,base64,getpass,hashlib,json,re,ssl,sys,urllib.error,urllib.parse,urllib.request

class Held(Exception): pass
class Partial(Held): pass
def require(ok,reason):
    if not ok: raise Held(reason)
def pairs(items):
    out={}
    for k,v in items:
        require(k not in out,'Duplicate JSON key');out[k]=v
    return out
def parse(text): return json.loads(text,object_pairs_hook=pairs)
def digest(c): return hashlib.sha256(json.dumps(c,sort_keys=True,separators=(',',':')).encode()).hexdigest()
FIELDS={'v','account','region','environment','broker_arn','function_arn','function_code_sha256','function_role_arn','secret_arn','secret_kms_arn','vpc_id','broker_security_group','endpoint_security_group','endpoint_ids','subnet_ids','queue','vhost','consumer_username','batch_size','batch_window_seconds'}
def config(c):
    require(isinstance(c,dict) and set(c)==FIELDS and c['v']==1,'Exact version1 binding configuration required')
    require(re.fullmatch(r'[0-9]{12}',str(c['account'])) is not None,'Expected account required')
    require(re.fullmatch(r'(?:us|eu|ap|ca|sa|af|me|il|mx)-(?:east|west|north|south|central|northeast|northwest|southeast|southwest)-[1-9]',str(c['region'])) is not None,'Commercial region required')
    require(c['environment'] in ('dev','test','preprod','prod'),'Bound environment required')
    stem='arn:aws:';region=re.escape(c['region']);account=c['account']
    for key,pattern in [('broker_arn',stem+'mq:'+region+':'+account+r':broker:[A-Za-z0-9_-]+:b-[a-z0-9-]+'),('function_arn',stem+'lambda:'+region+':'+account+r':function:[A-Za-z0-9_-]+:[1-9][0-9]*'),('function_role_arn',stem+'iam::'+account+r':role/[A-Za-z0-9_+=,.@/-]+'),('secret_arn',stem+'secretsmanager:'+region+':'+account+r':secret:[A-Za-z0-9/_+=.@-]+-[A-Za-z0-9]{6}'),('secret_kms_arn',stem+'kms:'+region+':'+account+r':key/[a-f0-9-]{36}')]:
        require(isinstance(c[key],str) and re.fullmatch(pattern,c[key]) is not None,'Exact same-account/region ARN and immutable function version required')
    require(re.fullmatch(r'[A-Za-z0-9+/]{43}=',str(c['function_code_sha256'])) is not None,'Exact published function code identity required')
    for key in ('vpc_id','broker_security_group','endpoint_security_group'):
        require(re.fullmatch(('vpc-' if key=='vpc_id' else 'sg-')+r'[a-f0-9]{8,17}',str(c[key])) is not None,'Actual network identity required')
    require(isinstance(c['endpoint_ids'],dict) and set(c['endpoint_ids'])=={'lambda','sts','secretsmanager'} and all(re.fullmatch(r'vpce-[a-f0-9]{8,17}',str(v)) for v in c['endpoint_ids'].values()),'Three actual private service endpoint IDs required')
    require(isinstance(c['subnet_ids'],list) and len(c['subnet_ids'])>=2 and len(set(c['subnet_ids']))==len(c['subnet_ids']) and all(re.fullmatch(r'subnet-[a-f0-9]{8,17}',str(v)) for v in c['subnet_ids']),'Actual distinct app subnet IDs required')
    for key in ('queue','vhost','consumer_username'):
        require(isinstance(c[key],str) and ((key=='vhost' and c[key]=='/') or re.fullmatch(r'[A-Za-z0-9_-]{1,100}',c[key]) is not None),'Explicit non-sensitive queue/username name or canonical existing vhost required')
    require(c['consumer_username'].lower() not in ('guest','atkadmin','admin','administrator'),'Separate nonadministrator application identity required')
    require(type(c['batch_size']) is int and 1<=c['batch_size']<=10000 and type(c['batch_window_seconds']) is int and 0<=c['batch_window_seconds']<=300,'Explicit supported batch parameters required')
    return c

def clients(c):
    # Import only after prepare mode and explicit execution intent have passed.
    import boto3
    from botocore.config import Config
    import os
    require(os.environ.get('AWS_USE_FIPS_ENDPOINT','').lower() not in ('true','1'),'This commercial standard-endpoint workflow does not qualify a FIPS-required runtime')
    require(not any(k.startswith('AWS_ENDPOINT_URL') for k in os.environ),'Custom SDK endpoint overrides are outside this workflow')
    session=boto3.Session(region_name=c['region']);require(session.get_partition_for_region(c['region'])=='aws','Commercial partition required')
    settings=Config(region_name=c['region'],retries={'mode':'standard','max_attempts':3},ignore_configured_endpoint_urls=True)
    return {name:session.client(name,config=settings) for name in ('sts','mq','lambda','secretsmanager','ec2','kms')}

def live(c,s):
    require(s['sts'].get_caller_identity()['Account']==c['account'],'Current caller account differs')
    broker=s['mq'].describe_broker(BrokerId=c['broker_arn'].rsplit(':',1)[1]);require(broker.get('BrokerArn')==c['broker_arn'] and broker.get('EngineType')=='RABBITMQ' and str(broker.get('EngineVersion','')).split('.')[:2]==['3','13'] and broker.get('BrokerState')=='RUNNING' and broker.get('PubliclyAccessible') is False,'Exact running private RabbitMQ3.13 broker required')
    require(c['broker_security_group'] in broker.get('SecurityGroups',[]) and set(broker.get('SubnetIds',[])).issubset(set(c['subnet_ids'])) and broker.get('SubnetIds'),'Broker network binding differs')
    f=s['lambda'].get_function_configuration(FunctionName=c['function_arn']);require(f.get('FunctionArn')==c['function_arn'] and f.get('CodeSha256')==c['function_code_sha256'] and f.get('Role')==c['function_role_arn'] and f.get('State')=='Active' and f.get('Version')==c['function_arn'].rsplit(':',1)[1] and f.get('LastUpdateStatus','Successful')=='Successful' and f.get('Timeout',841)<=840,'Published Lambda identity/role/state/timeout differs')
    require(f.get('VpcConfig',{}).get('VpcId')==c['vpc_id'] and set(f.get('VpcConfig',{}).get('SubnetIds',[]))==set(c['subnet_ids']),'Function VPC/subnets differ')
    subnets=s['ec2'].describe_subnets(SubnetIds=c['subnet_ids'])['Subnets'];require(len(subnets)==len(c['subnet_ids']) and all(n.get('VpcId')==c['vpc_id'] and n.get('OwnerId')==c['account'] for n in subnets) and len({n['AvailabilityZone'] for n in subnets})>=2,'Actual subnet account/VPC/AZ ownership differs')
    for attr in ('enableDnsSupport','enableDnsHostnames'):
        r=s['ec2'].describe_vpc_attribute(VpcId=c['vpc_id'],Attribute=attr);require(r.get(attr[0].upper()+attr[1:],{}).get('Value') is True,'VPC DNS prerequisite missing')
    endpoints=s['ec2'].describe_vpc_endpoints(VpcEndpointIds=list(c['endpoint_ids'].values()))['VpcEndpoints'];require(len(endpoints)==3,'Private endpoints missing')
    for service,identity in c['endpoint_ids'].items():
        matches=[e for e in endpoints if e.get('VpcEndpointId')==identity];require(len(matches)==1,'Private endpoint identity missing')
        e=matches[0];require(e.get('VpcId')==c['vpc_id'] and e.get('State')=='available' and e.get('PrivateDnsEnabled') is True and e.get('ServiceName')=='com.amazonaws.'+c['region']+'.'+service and c['endpoint_security_group'] in [g['GroupId'] for g in e.get('Groups',[])],'Private endpoint service/VPC/DNS/security binding differs')
    groups=s['ec2'].describe_security_groups(GroupIds=[c['broker_security_group'],c['endpoint_security_group']])['SecurityGroups'];require(len(groups)==2 and all(g.get('VpcId')==c['vpc_id'] and g.get('OwnerId')==c['account'] for g in groups),'Actual source/endpoint security ownership differs')
    by_id={g['GroupId']:g for g in groups}
    def edge(group,kind,port,peer):return any(r.get('IpProtocol')=='tcp' and r.get('FromPort')==port and r.get('ToPort')==port and any(p.get('GroupId')==peer for p in r.get('UserIdGroupPairs',[])) for r in by_id[group].get(kind,[]))
    require(edge(c['broker_security_group'],'IpPermissions',5671,c['broker_security_group']) and edge(c['broker_security_group'],'IpPermissionsEgress',443,c['endpoint_security_group']) and edge(c['endpoint_security_group'],'IpPermissions',443,c['broker_security_group']),'Poller AMQPS/HTTPS security edges differ')
    require(not any(i.get('CidrIp')=='0.0.0.0/0' or i.get('CidrIpv6')=='::/0' for g in groups for r in g.get('IpPermissions',[]) for i in r.get('IpRanges',[])+r.get('Ipv6Ranges',[])),'Public ingress is outside this private poller contract')
    for service,identity in c['endpoint_ids'].items():
        e=next(e for e in endpoints if e['VpcEndpointId']==identity);policy=e.get('PolicyDocument');policy=parse(urllib.parse.unquote(policy)) if isinstance(policy,str) else policy
        require(isinstance(policy,dict) and len(policy.get('Statement',[]))==1,'Endpoint policy differs')
        statement=policy['Statement'][0];action=statement.get('Action',[]);action=[action] if isinstance(action,str) else action;resources=statement.get('Resource',[]);resources=[resources] if isinstance(resources,str) else resources
        if service=='secretsmanager':require(statement.get('Effect')=='Allow' and statement.get('Principal')=='*' and action==['secretsmanager:GetSecretValue'] and resources==[c['secret_arn']] and statement.get('Condition',{}).get('ArnEquals',{}).get('aws:PrincipalArn')==c['function_role_arn'],'Consumer-secret endpoint policy differs')
        else:require(statement.get('Effect')=='Allow' and statement.get('Principal',{}).get('Service')=='lambda.amazonaws.com' and action==['lambda:InvokeFunction' if service=='lambda' else 'sts:AssumeRole'] and resources==['*'],'Lambda service-principal endpoint policy differs')
    meta=s['secretsmanager'].describe_secret(SecretId=c['secret_arn']);require(meta.get('ARN')==c['secret_arn'] and meta.get('KmsKeyId')==c['secret_kms_arn'] and not meta.get('DeletedDate'),'Existing protected consumer-secret container differs')
    key=s['kms'].describe_key(KeyId=c['secret_kms_arn'])['KeyMetadata'];require(key.get('Arn')==c['secret_kms_arn'] and key.get('KeyState')=='Enabled' and key.get('KeyManager')=='CUSTOMER','Enabled customer secret key required')
    urls=[i.get('ConsoleURL','') for i in broker.get('BrokerInstances',[])];require(urls,'Broker private management URL missing')
    url=urllib.parse.urlsplit(urls[0]);require(url.scheme=='https' and url.port in (None,443) and not url.username and not url.password and url.hostname and url.hostname.endswith('.mq.'+c['region']+'.amazonaws.com') and url.path in ('','/'),'Unexpected broker management endpoint')
    return meta,urls[0].rstrip('/')

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): raise Held('Management redirects are forbidden')
class Management:
    def __init__(self,url,user,password):
        self.url=url;self.auth='Basic '+base64.b64encode((user+':'+password).encode()).decode();self.open=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect()).open
    def call(self,method,path,body=None):
        request=urllib.request.Request(self.url+path,data=None if body is None else json.dumps(body,separators=(',',':')).encode(),headers={'Authorization':self.auth,'Content-Type':'application/json'},method=method)
        try:
            with self.open(request,timeout=30) as response:
                raw=response.read(1048577);require(len(raw)<=1048576,'Management response too large');return {'_http_status':response.status} if method!='GET' else (None if not raw else parse(raw.decode()))
        except urllib.error.HTTPError as e:
            if method=='GET' and e.code==404:return None
            raise Held('Private management operation failed; inspect independently without exposing credentials') from None
        except Held: raise
        except Exception: raise Held('Private TLS management connection failed') from None

def definitions(c,m):
    q=lambda v:urllib.parse.quote(v,safe='');v=q(c['vhost']);u=q(c['consumer_username']);queue=q(c['queue'])
    paths={'vhost':'/api/vhosts/'+v,'queue':'/api/queues/'+v+'/'+queue,'user':'/api/users/'+u,'permission':'/api/permissions/'+v+'/'+u}
    return paths,{key:m.call('GET',value) for key,value in paths.items()}
def permission(c):return {'configure':'^$','write':'^$','read':'^'+re.escape(c['queue'])+'$'}
def reconcile(c,d):
    require(all(d.values()),'Existing vhost/queue/consumer/permissions must all exist')
    queue=d['queue'];require(queue.get('durable') is True and queue.get('auto_delete') is False and queue.get('exclusive',False) is False and queue.get('type','classic')=='classic' and queue.get('arguments',{}) in ({},{'x-queue-type':'classic'}),'Existing queue conflicts; no changes performed')
    tags=d['user'].get('tags',[]);require(tags in ([],''),'Existing consumer has administrative or management tags; no changes performed')
    require(all(d['permission'].get(k)==v for k,v in permission(c).items()),'Existing consumer permissions conflict; no changes performed')

def setup(c,s,m,mode,app_password=None):
    meta,_=live(c,s);paths,d=definitions(c,m)
    if mode=='existing':
        reconcile(c,d);value=parse(s['secretsmanager'].get_secret_value(SecretId=c['secret_arn'])['SecretString']);require(set(value)=={'username','password'} and value['username']==c['consumer_username'] and isinstance(value['password'],str) and len(value['password'])>=12,'Existing application secret identity differs');return
    require(c['vhost']!='/', 'Create mode requires a fresh named vhost; canonical / is supported only for read-only existing-resource reconciliation')
    require(re.fullmatch(r'[A-Za-z0-9_-]{1,60}_[a-f0-9]{32}',c['consumer_username']) is not None,'Prepare a fresh generated consumer identity before create mode')
    require(not any(d.values()),'Create mode requires absent vhost, queue, user and permission definitions; reconcile existing resources separately')
    require(not any('AWSCURRENT' in stages for stages in meta.get('VersionIdsToStages',{}).values()),'Consumer-secret container is not empty; no secret overwritten')
    require(isinstance(app_password,str) and 16<=len(app_password)<=128 and len(set(app_password))>=4,'Explicit strong separate application password required')
    # Rabbit HTTP API has no qualified atomic create-only user operation. Require exclusive administration; fail existing definitions and never reset/delete on reconciliation.
    require(m.call('PUT',paths['vhost'],{}).get('_http_status')==201,'Vhost appeared concurrently; inspect partial setup')
    require(m.call('PUT',paths['queue'],{'durable':True,'auto_delete':False,'arguments':{'x-queue-type':'classic'}}).get('_http_status')==201,'Queue appeared concurrently; inspect partial setup')
    require(m.call('GET',paths['user']) is None,'Consumer appeared concurrently; stop without resetting it')
    require(m.call('PUT',paths['user'],{'password':app_password,'tags':''}).get('_http_status')==201,'Unexpected user update response; stop and inspect partial/race result')
    require(m.call('PUT',paths['permission'],permission(c)).get('_http_status')==201,'Unexpected permission update response; inspect partial setup')
    after=definitions(c,m)[1];reconcile(c,after);require(after['queue'].get('messages',0)==0 and after['queue'].get('consumers',0)==0,'New queue is no longer empty; stop and inspect concurrent activity')
    current=s['secretsmanager'].describe_secret(SecretId=c['secret_arn']);require(not any('AWSCURRENT' in stages for stages in current.get('VersionIdsToStages',{}).values()),'Secret filled concurrently; stop without replacing current credentials')
    token=digest(c);s['secretsmanager'].put_secret_value(SecretId=c['secret_arn'],ClientRequestToken=token,VersionStages=['ATK-PENDING-'+token[:16]],SecretString=json.dumps({'username':c['consumer_username'],'password':app_password}))
    # Without RemoveFromVersionId AWS rejects moving an already-attached AWSCURRENT stage: do not replace someone else's current version.
    s['secretsmanager'].update_secret_version_stage(SecretId=c['secret_arn'],VersionStage='AWSCURRENT',MoveToVersionId=token)

def expected_access(c):return [{'Type':'BASIC_AUTH','URI':c['secret_arn']},{'Type':'VIRTUAL_HOST','URI':c['vhost']}]
def mapping_matches(c,value):
    return value.get('EventSourceArn')==c['broker_arn'] and value.get('FunctionArn')==c['function_arn'] and value.get('Queues')==[c['queue']] and sorted(value.get('SourceAccessConfigurations',[]),key=lambda x:x['Type'])==sorted(expected_access(c),key=lambda x:x['Type']) and value.get('BatchSize')==c['batch_size'] and value.get('MaximumBatchingWindowInSeconds')==c['batch_window_seconds']
def conflicting_consumers(c,s,exclude=None):
    pages=s['lambda'].get_paginator('list_event_source_mappings').paginate(EventSourceArn=c['broker_arn']);count=0
    for page in pages:
        for summary in page.get('EventSourceMappings',[]):
            count+=1;require(count<=10000,'Too many broker mappings to reconcile completely')
            require(summary.get('UUID'),'Mapping metadata identity missing')
            value=s['lambda'].get_event_source_mapping(UUID=summary['UUID'])
            if value.get('UUID')==exclude:continue
            if c['queue'] not in value.get('Queues',[]):continue
            hosts=[a.get('URI') for a in value.get('SourceAccessConfigurations',[]) if a.get('Type')=='VIRTUAL_HOST']
            require(len(hosts)<=1,'Ambiguous broker virtual host consumer; reconcile privately')
            if (hosts[0] if hosts else '/')==c['vhost']:raise Held('Another mapping already consumes this queue/vhost, possibly through an older version/function; no duplicate/disable/delete performed')

def mapping(c,s,action,identity=None,management=None):
    require(management is not None,'Read-only queue/user reconciliation is required immediately before mapping changes');reconcile(c,definitions(c,management)[1])
    live(c,s);secret=parse(s['secretsmanager'].get_secret_value(SecretId=c['secret_arn'])['SecretString']);require(set(secret)=={'username','password'} and secret['username']==c['consumer_username'] and isinstance(secret['password'],str) and len(secret['password'])>=12,'Distinct prepared consumer secret required')
    if action=='create':
        conflicting_consumers(c,s)
        return s['lambda'].create_event_source_mapping(EventSourceArn=c['broker_arn'],FunctionName=c['function_arn'],Queues=[c['queue']],SourceAccessConfigurations=expected_access(c),BatchSize=c['batch_size'],MaximumBatchingWindowInSeconds=c['batch_window_seconds'],Enabled=False,Tags={'atk_binding_hash':digest(c)})
    require(identity and re.fullmatch(r'[a-f0-9-]{36}',identity),'Exact existing mapping UUID required');value=s['lambda'].get_event_source_mapping(UUID=identity);require(mapping_matches(c,value) and value.get('State')=='Disabled','Mapping differs or is not disabled; no activation performed')
    tags=s['lambda'].list_tags(Resource=value['EventSourceMappingArn'])['Tags'];require(tags.get('atk_binding_hash')==digest(c),'Mapping source binding changed; no activation performed')
    # Recheck immutable function/broker/secret metadata immediately before explicit activation.
    conflicting_consumers(c,s,identity);live(c,s);return s['lambda'].update_event_source_mapping(UUID=identity,Enabled=True)

def main():
    parser=argparse.ArgumentParser(description='Prepare by default. Explicit actions change only reviewed owner resources; no messages are sent or consumed by this helper.')
    parser.add_argument('config');parser.add_argument('--action',choices=('prepare','prepare-create','setup-create','setup-existing','mapping-create','mapping-enable'),default='prepare');parser.add_argument('--expected-config-sha256');parser.add_argument('--acknowledge-effects',action='store_true');parser.add_argument('--exclusive-administration-reference');parser.add_argument('--mapping-uuid');parser.add_argument('--consumer-prefix');parser.add_argument('--prepared-config');parser.add_argument('--acknowledge-existing-queue-delivery',action='store_true');args=parser.parse_args()
    with open(args.config,encoding='utf-8') as source:raw=source.read(65537)
    require(len(raw)<=65536,'Configuration too large');c=config(parse(raw))
    if args.action=='prepare-create':
        import secrets,os
        require(c['vhost']!='/', 'Create preparation requires a fresh named vhost; retain / only for existing-resource reconciliation')
        require(args.consumer_prefix and re.fullmatch(r'[A-Za-z0-9_-]{1,60}',args.consumer_prefix) and args.prepared_config,'Explicit non-sensitive username prefix and new prepared-config path required')
        c['consumer_username']=args.consumer_prefix+'_'+secrets.token_hex(16);config(c)
        with os.fdopen(os.open(args.prepared_config,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w',encoding='utf-8') as target:json.dump(c,target,sort_keys=True,indent=2)
        print(json.dumps({'status':'NEW_IDENTITY_PREPARED_NO_NETWORK','configurationSha256':digest(c),'mappingEnabled':False}));return
    h=digest(c)
    if args.action=='prepare':print(json.dumps({'status':'PREPARED_NO_NETWORK','configurationSha256':h,'mappingEnabled':False}));return
    require(args.expected_config_sha256==h and args.acknowledge_effects,'Reprepare and explicitly acknowledge the exact current configuration before execution');s=clients(c)
    result={}
    _,url=live(c,s);admin=getpass.getpass('Broker administrator username (not saved): ');password=getpass.getpass('Broker administrator password (not saved): ');require(admin!=c['consumer_username'],'Administrator must differ from consumer');m=Management(url,admin,password);app=None
    if args.action.startswith('setup-'):
        if args.action=='setup-create':
            require(args.exclusive_administration_reference and args.exclusive_administration_reference.strip(),'Create mode requires a real exclusive-administration window reference; HTTP user creation is not atomic against another administrator')
            app=getpass.getpass('Distinct consumer password (stored only in reviewed Secrets Manager container): ');require(app!=password,'Consumer must not reuse administrator credentials')
        try:setup(c,s,m,'create' if args.action=='setup-create' else 'existing',app)
        except Exception:
            if args.action=='setup-create':raise Partial('Create setup stopped; resources or a pending secret version may exist. Inspect the exact prepared identity; never reset/delete or regenerate identity to retry.') from None
            raise
    else:
        require(args.action!='mapping-enable' or args.acknowledge_existing_queue_delivery,'Explicit enable can deliver existing queue records to owner code; acknowledge separately')
        result=mapping(c,s,'create' if args.action=='mapping-create' else 'enable',args.mapping_uuid,m)
    identity=result.get('UUID');require(identity is None or re.fullmatch(r'[a-f0-9-]{36}',identity),'Unexpected mapping response identity')
    if identity:
        require(result.get('EventSourceMappingArn')=='arn:aws:lambda:'+c['region']+':'+c['account']+':event-source-mapping:'+identity and result.get('State') in ('Creating','Disabled','Enabling','Enabled'),'Unexpected mapping receipt metadata')
        require(args.action!='mapping-create' or result.get('State') in ('Creating','Disabled'),'Mapping create did not report disabled/creating; inspect privately, never auto-disable/delete')
    print(json.dumps({'status':'OWNER_ACTION_COMPLETED','configurationSha256':h,'mappingUuid':identity,'mappingArn':result.get('EventSourceMappingArn'),'mappingState':result.get('State'),'enableRequested':args.action=='mapping-enable','liveProcessingVerified':False}))
if __name__=='__main__':
    try:main()
    except Partial:print('PARTIAL_OR_RACE: setup stopped; inspect the exact prepared identity and pending secret version. No reset/delete/rollback was performed. No credentials or raw responses are logged.',file=sys.stderr);sys.exit(3)
    except Held as e:print('HELD: '+str(e).replace(chr(10),' ').replace(chr(13),' ')[:240],file=sys.stderr);sys.exit(2)
    except Exception:print('HELD: action failed; inspect owner configuration and service state privately. No credentials, payloads or raw service errors are logged.',file=sys.stderr);sys.exit(2)
`;

