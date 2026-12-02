/** Execute exported Python config guards before any credential session; no network. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_DSQL_SERVICE} from '../src/cloud/aws-dsql-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'dsql-config-'));
const result=AWS_DSQL_SERVICE.build({...defaultValues(AWS_DSQL_SERVICE),aws_region:'us-east-1',name:'reviewed-database',account:'123456789012',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',subnets:'subnet-12345678,subnet-abcdef12',clients:'sg-12345678',role:'arn:aws:iam::123456789012:role/application'});
if(result.findings.length)throw new Error(JSON.stringify(result.findings));
for(const name of ['INSPECT.py','CHECK-CONNECTION.py','DSQL-CONFIG.json'])writeFileSync(join(work,name),result.files[name]);
writeFileSync(join(work,'test.py'),String.raw`import copy,json,runpy,socket,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent
config=root/'DSQL-CONFIG.json'
base=json.loads(config.read_text())
sessions=0
def blocked(*args,**kwargs):
    raise AssertionError('Network forbidden')
socket.socket=blocked
socket.create_connection=blocked
socket.getaddrinfo=blocked
def session(*args,**kwargs):
    global sessions
    sessions+=1
    raise AssertionError('Credential session forbidden')
sys.modules['boto3']=types.SimpleNamespace(Session=session)
sys.modules['botocore']=types.ModuleType('botocore')
sys.modules['botocore.config']=types.SimpleNamespace(Config=blocked)
sys.modules['psycopg']=types.SimpleNamespace(connect=blocked)
valid=[]
for region in ['us-east-1','us-east-2','us-west-2']:
    for multi in [False,True]:
        for mrk in [False,True]:
            c=copy.deepcopy(base)
            c['region']=region
            c['kms']=base['kms'].replace('us-east-1',region)
            if mrk:
                c['kms']=c['kms'].split(':key/')[0]+':key/mrk-'+'a'*32
            if multi:
                c['peerRegion'],c['witnessRegion']=[r for r in ['us-east-1','us-east-2','us-west-2'] if r!=region]
            valid.append(json.dumps(c))
invalid=[]
for key in base:
    c=copy.deepcopy(base);del c[key];invalid.append(json.dumps(c))
    for value in [None,True,7,{},[]]:
        c=copy.deepcopy(base);c[key]=value;invalid.append(json.dumps(c))
for patch in [{'region':'us-west-1'},{'account':'123'},{'roleName':'other'},{'kms':base['kms'].upper()},{'kms':base['kms'].replace('4bcd-8bcd','abcd-abcd')},{'subnets':[base['subnets'][0]]*2},{'clients':['sg-12345678']*2},{'dbRole':'pg_admin'},{'schema':'public'},{'peerRegion':'us-west-2'},{'witnessRegion':'us-east-2'},{'peerRegion':'us-east-1','witnessRegion':'us-west-2'},{'extra':'unexpected'}]:
    c=copy.deepcopy(base);c.update(patch);invalid.append(json.dumps(c))
invalid+=['[]','null','{}','{"region":"us-east-1","region":"us-west-2"}',json.dumps(base)[:-1]+',"extra":NaN}',json.dumps(base)[:-1]+',"extra":Infinity}',' '*65537,'{']
checked=0
for filename in ['INSPECT.py','CHECK-CONNECTION.py']:
    module=runpy.run_path(str(root/filename),run_name='config_test')
    for raw in valid:
        config.write_text(raw);assert module['load_config']()==json.loads(raw);checked+=1
    for raw in invalid:
        config.write_text(raw)
        try:
            module['load_config']()
        except RuntimeError:
            pass
        else:
            raise AssertionError('Invalid configuration accepted')
        checked+=1
    config.write_text(invalid[-1])
    sys.argv=[filename]+([] if filename=='INSPECT.py' else ['--hostname','a'*26+'.dsql-cell1.us-east-1.on.aws','--ca',str(root/'absent.pem'),'--confirm-approved-connect'])
    try:
        module['main']()
    except RuntimeError:
        pass
    else:
        raise AssertionError('Invalid main configuration accepted')
    assert sessions==0
print(str(checked)+' exported configuration cases passed; both main entry points rejected malformed input before credential sessions; sockets blocked')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});
process.stdout.write((check.stdout||'')+(check.stderr||''));
if(check.error)throw check.error;
if(check.status!==0)throw new Error('Inspect '+work);
console.log(work);
