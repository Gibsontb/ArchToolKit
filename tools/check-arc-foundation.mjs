/** Actual botocore model tests for exported read-only ARC foundation preflight; no AWS calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';import {defaultValues} from '../src/kit/blueprint.ts';import {AWS_ARC_SERVICE as b} from '../src/cloud/aws-arc-service.ts';import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'arc-foundation-')),variants=[];
for(const cluster_mode of ['NEW','EXISTING']){const r=b.build({...defaultValues(b),aws_region:'us-west-2',account:'123456789012',name:'payments',cluster_mode,cluster:'arn:aws:route53-recovery-control::123456789012:cluster/12345678-abcd-4bcd-8bcd-123456789abc',approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,cluster_mode+'-PREFLIGHT.py'),r.files['PREFLIGHT.py']);variants.push(JSON.parse(r.files['ARC-CONFIG.json']));}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'VERIFY-FOUNDATION.py'),b.build({...defaultValues(b),aws_region:'us-west-2',account:'123456789012',name:'payments',cluster_mode:'EXISTING',cluster:variants[1].cluster,approved:'true'}).files['VERIFY-FOUNDATION.py']);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());original=boto3.Session;count=0
for c in variants:
    for scenario in (('valid','account','partition') if c['mode']=='NEW' else ('valid','account','partition','owner','cluster-arn','pending','denied')):
        count+=1;(root/'ARC-CONFIG.json').write_text(json.dumps(c));s=original(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-west-2');sts=s.client('sts');api=s.client('route53-recovery-control-config');a,b=Stubber(sts),Stubber(api)
        class Session:
            def __init__(self,region_name):assert region_name=='us-west-2'
            def client(self,name,config,endpoint_url):
                assert config.region_name=='us-west-2' and config.use_fips_endpoint is False
                assert endpoint_url=='https://'+('sts' if name=='sts' else 'route53-recovery-control-config')+'.us-west-2.amazonaws.com'
                return sts if name=='sts' else api
        identity={'Account':'000000000000' if scenario=='account' else c['account'],'Arn':('arn:aws-us-gov:' if scenario=='partition' else 'arn:aws:')+'iam::'+c['account']+':role/Approved','UserId':'TESTUSER'}
        a.add_response('get_caller_identity',identity,{})
        if c['mode']=='EXISTING' and scenario not in ('account','partition'):
            request={'ClusterArn':c['cluster']}
            if scenario=='denied':b.add_client_error('describe_cluster',service_error_code='AccessDeniedException',expected_params=request)
            else:b.add_response('describe_cluster',{'Cluster':{'ClusterArn':c['cluster'].replace(c['account'],'000000000000') if scenario=='cluster-arn' else c['cluster'],'Owner':'000000000000' if scenario=='owner' else c['account'],'Name':'approved-cluster','Status':'PENDING' if scenario=='pending' else 'DEPLOYED'}},request)
        a.activate();b.activate();boto3.Session=Session;failure=None
        try:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                try:runpy.run_path(str(root/(c['mode']+'-PREFLIGHT.py')),run_name='__main__')
                except Exception as exc:failure=exc
            assert (failure is None)==(scenario=='valid'),(scenario,failure)
            if scenario=='valid':assert 'nothing changed' in out.getvalue()
            a.assert_no_pending_responses();b.assert_no_pending_responses()
        finally:boto3.Session=original;a.deactivate();b.deactivate()
m=runpy.run_path(str(root/'VERIFY-FOUNDATION.py'));c=variants[1];prefix='arn:aws:route53-recovery-control::'+c['account']+':';panel=prefix+'controlpanel/'+'a'*32
values={'cluster_arn':c['cluster'],'control_panel_arn':panel,'primary_control_arn':panel+'/routingcontrol/'+'b'*32,'secondary_control_arn':panel+'/routingcontrol/'+'c'*32,'primary_health_check_id':'12345678-abcd-4bcd-8bcd-123456789abc','secondary_health_check_id':'12345678-abcd-4bcd-8bcd-abcdef123456'}
outputs={key:{'value':value,'type':'string','sensitive':False} for key,value in values.items()}
for scenario in ('valid','foreign-output','same-control','sensitive-output','account','cluster-owner','cluster-state','endpoints','endpoint-region','panel-cluster','panel-owner','control-panel','control-owner','control-state','health-link','health-type','health-inverted','health-disabled'):
    count+=1;s=original(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-west-2');sts=s.client('sts');api=s.client('route53-recovery-control-config');dns=s.client('route53');stubs=[Stubber(sts),Stubber(api),Stubber(dns)];o=copy.deepcopy(outputs)
    if scenario=='foreign-output':o['cluster_arn']['value']=c['cluster'].replace(c['account'],'000000000000')
    if scenario=='same-control':o['secondary_control_arn']['value']=values['primary_control_arn']
    if scenario=='sensitive-output':o['primary_control_arn']['sensitive']=True
    class Factory:
        def client(self,name,config,endpoint_url):
            assert config.use_fips_endpoint is False
            assert config.region_name==('us-east-1' if name=='route53' else 'us-west-2')
            assert endpoint_url=={'sts':'https://sts.us-west-2.amazonaws.com','route53-recovery-control-config':'https://route53-recovery-control-config.us-west-2.amazonaws.com','route53':'https://route53.amazonaws.com'}[name]
            return {'sts':sts,'route53-recovery-control-config':api,'route53':dns}[name]
    assert m['clients'](Factory())==(sts,api,dns)
    identity={'Account':'000000000000' if scenario=='account' else c['account'],'Arn':'arn:aws:iam::'+c['account']+':role/Approved','UserId':'TESTUSER'}
    regions=('us-east-1','us-west-2','eu-west-1','ap-northeast-1','ap-southeast-2');endpoints=[{'Region':region,'Endpoint':'https://fixture.route53-recovery-cluster.'+region+'.amazonaws.com/v1'} for region in regions]
    cluster={'ClusterArn':c['cluster'],'Owner':'000000000000' if scenario=='cluster-owner' else c['account'],'Status':'PENDING' if scenario=='cluster-state' else 'DEPLOYED','ClusterEndpoints':endpoints}
    if scenario=='endpoints':cluster['ClusterEndpoints']=endpoints[:4]
    if scenario=='endpoint-region':cluster['ClusterEndpoints'][1]['Region']=endpoints[0]['Region']
    p={'ControlPanelArn':panel,'ClusterArn':c['cluster'].replace(c['account'],'000000000000') if scenario=='panel-cluster' else c['cluster'],'Owner':'000000000000' if scenario=='panel-owner' else c['account'],'Status':'DEPLOYED'}
    calls=[(0,'get_caller_identity',identity,{}),(1,'describe_cluster',{'Cluster':cluster},{'ClusterArn':c['cluster']}),(1,'describe_control_panel',{'ControlPanel':p},{'ControlPanelArn':panel})]
    for cell in ('primary','secondary'):
        control={'RoutingControlArn':values[cell+'_control_arn'],'ControlPanelArn':panel.replace('a'*32,'d'*32) if scenario=='control-panel' and cell=='primary' else panel,'Owner':'000000000000' if scenario=='control-owner' and cell=='primary' else c['account'],'Status':'PENDING' if scenario=='control-state' and cell=='primary' else 'DEPLOYED'}
        config={'Type':'HTTP' if scenario=='health-type' and cell=='primary' else 'RECOVERY_CONTROL','RoutingControlArn':values['secondary_control_arn'] if scenario=='health-link' and cell=='primary' else values[cell+'_control_arn'],'Inverted':scenario=='health-inverted' and cell=='primary','Disabled':scenario=='health-disabled' and cell=='primary'}
        health={'Id':values[cell+'_health_check_id'],'CallerReference':'DO_NOT_RETAIN_CALLER_REFERENCE','HealthCheckVersion':1,'HealthCheckConfig':config}
        calls.extend([(1,'describe_routing_control',{'RoutingControl':control},{'RoutingControlArn':values[cell+'_control_arn']}),(2,'get_health_check',{'HealthCheck':health},{'HealthCheckId':values[cell+'_health_check_id']})])
    stop= -1 if scenario in ('foreign-output','same-control','sensitive-output') else 0 if scenario=='account' else 1 if scenario.startswith('cluster-') or scenario in ('endpoints','endpoint-region') else 2 if scenario.startswith('panel-') else 3 if scenario.startswith('control-') else 4 if scenario.startswith('health-') else 6
    for index,(client,method,response,params) in enumerate(calls):
        if index<=stop:stubs[client].add_response(method,response,params)
    for stub in stubs:stub.activate()
    failure=None
    try:
        try:result=m['check'](c,o,sts,api,dns)
        except Exception as exc:failure=exc
        assert (failure is None)==(scenario=='valid'),(scenario,failure)
        if scenario=='valid':
            assert result['state']=='RESOURCE_LINKS_VERIFIED' and result['routingStatesRead'] is False and result['applicationReady'] is False and result['safetyRulesVerified'] is False
            assert len(result['clusterEndpoints'])==5 and 'DO_NOT_RETAIN' not in json.dumps(result)
        for stub in stubs:stub.assert_no_pending_responses()
    finally:
        for stub in stubs:stub.deactivate()
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'work':str(root),'awsCalls':False}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
