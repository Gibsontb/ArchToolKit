/** Actual exported scripts: malformed files must fail before creating sessions. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_COGNITO_IDENTITY_SERVICE as blueprint}from'../src/cloud/aws-cognito-identity-service.ts';
const work=mkdtempSync(join(WORK_TMP,'cognito-identity-config-'));
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1']){
 const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'reviewed-identity',account:'123456789012',user_pool:region+'_Approved123',client:'approvedclient12345',bucket:'approved-shared-documents',kms:'arn:'+partition+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',approved:true});if(result.findings.length)throw Error(JSON.stringify(result.findings));const dir=join(work,region);mkdirSync(dir);for(const[name,body]of Object.entries(result.files))writeFileSync(join(dir,name),body);
}
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,socket,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;sessions=0;valid=0;invalid=0
def forbidden(*args,**kwargs):
    global sessions
    sessions+=1
    raise AssertionError('No session or network permitted')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
sys.modules['boto3']=types.SimpleNamespace(Session=forbidden)
sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=forbidden);sys.modules['botocore.exceptions']=types.SimpleNamespace(ClientError=RuntimeError)
for directory in sorted(p for p in root.iterdir() if p.is_dir()):
    path=directory/'IDENTITY-CONFIG.json';raw=path.read_text();c=json.loads(raw)
    for script in ['INSPECT.py','FEDERATE-CHECK.py']:
        module=runpy.run_path(str(directory/script),run_name='config_test')
        assert module['load_configuration']()==c
        assert module['expected_policy'](c)==json.loads((directory/'ACCESS-POLICY-REVIEW.json').read_text());valid+=1
        bad=[]
        for key in c:
            for value in [None,[],{},True,123]:
                changed=copy.deepcopy(c);changed[key]=value;bad.append(json.dumps(changed))
            changed=copy.deepcopy(c);changed.pop(key);bad.append(json.dumps(changed))
        for key,value in {'region':'eu-west-1','partition':'aws-cn','name':'bad name','account':'bad','userPool':'us-east-1_bad/foreign','client':'invalid/client','bucket':'192.0.2.1','prefix':'../','kms':'alias/aws/s3','providerName':'other','roleName':'other','roleArn':'other','bucketArn':'other'}.items():
            changed=copy.deepcopy(c);changed[key]=value;bad.append(json.dumps(changed))
        changed=copy.deepcopy(c);changed['extra']=True;bad.extend([json.dumps(changed),raw.strip()[:-1]+',"account":"123456789012"}',raw+' '*65537,'{"value":NaN}','{"value":1e309}','[]'])
        for value in bad:
            path.write_text(value)
            sys.argv=[script]+(['--identity-pool',c['region']+':12345678-abcd-4bcd-8bcd-123456789abc','--confirm-approved-federation'] if script=='FEDERATE-CHECK.py' else [])
            with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
                try:module['main']()
                except (ValueError,KeyError,TypeError,UnicodeError):pass
                else:raise AssertionError('Malformed configuration accepted')
            assert sessions==0;invalid+=1
        path.write_text(raw)
assert sessions==0
print(str(valid)+' valid configurations/policy derivations and '+str(invalid)+' invalid actual exported-script main cases rejected before SDK session; sockets/DNS blocked.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
