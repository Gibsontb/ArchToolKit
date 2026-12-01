/** Execute exported config guards before SDK session creation; no AWS access. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_MGN_SERVICE} from '../src/cloud/aws-mgn-service.ts';
import {AWS_MGN_CUTOVER_SERVICE} from '../src/cloud/aws-mgn-cutover-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'mgn-config-test-')),packages=[];
for(const region of ['us-east-1','eu-west-1','us-gov-west-1'])for(const production of [false,true]){
 const blueprint=production?AWS_MGN_CUTOVER_SERVICE:AWS_MGN_SERVICE,partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'config-test',source:`arn:${partition}:mgn:${region}:123456789012:source-server/s-0123456789abcdef0`,template:'lt-0123456789abcdef0',subnet:'subnet-0123456789abcdef0',staging:'subnet-0123456789abcdef1',groups:'sg-0123456789abcdef0',staging_groups:'sg-0123456789abcdef1',kms:`arn:${partition}:kms:${region}:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc`});
 if(result.findings.length)throw new Error(JSON.stringify(result.findings));
 packages.push({region,production,files:result.files});
}
writeFileSync(join(work,'packages.json'),JSON.stringify(packages));
writeFileSync(join(work,'harness.py'),String.raw`import copy,json,pathlib,runpy,sys,types,socket,contextlib,io
root=pathlib.Path(__file__).resolve().parent
class SessionReached(BaseException): pass
def session(**kwargs): raise SessionReached()
def blocked(*args,**kwargs): raise AssertionError('Network forbidden')
socket.socket=blocked; socket.getaddrinfo=blocked
boto=types.ModuleType('boto3'); boto.Session=session; sys.modules['boto3']=boto
core=types.ModuleType('botocore'); core.__path__=[]; sys.modules['botocore']=core
module=types.ModuleType('botocore.config'); module.Config=object; sys.modules['botocore.config']=module
cases=0
for package in json.loads((root/'packages.json').read_bytes()):
    config_name='CUTOVER-CONFIG.json' if package['production'] else 'PILOT-CONFIG.json'
    for name,value in package['files'].items():
        if name.endswith('.py'): (root/name).write_text(value)
    original=json.loads(package['files'][config_name])
    variants=[('valid',json.dumps(original),True),('duplicate','{"region":"invalid",'+json.dumps(original)[1:],False),('nonfinite',json.dumps(original)[:-1]+',"extra":NaN}',False),('oversize',' '*1048577,False),('array','[]',False)]
    changes=[('version',True),('version',0),('lag',True),('lag',3601),('fips','true'),('partition','aws-cn'),('region','unknown'),('account','000'),('sourceID','s-bad'),('source',original['source'].replace('123456789012','000000000000')),('name','!'),('template','lt-bad'),('subnet','subnet-bad'),('staging',None),('groups',[]),('groups',[original['groups'][0]]*2),('stagingGroups',[None]),('kms',original['kms'].replace('key/','alias/')),('instance','m6iXlarge'),('profile','arn:aws:iam::000000000000:instance-profile/wrong'),('production',not package['production'])]
    if package['region'].startswith('us-gov-'): changes.append(('fips',False))
    for key,value in changes:
        changed=copy.deepcopy(original); changed[key]=value
        variants.append((key,json.dumps(changed),False))
    scripts=['OPERATE.py']+(['CHECK-TARGET.py','DECIDE.py'] if package['production'] else [])
    for script in scripts:
        for label,raw,valid in variants:
            (root/config_name).write_text(raw); reached=False; rejected=False
            sys.argv=[script]+(['--job','mgnjob-0123456789abcdef0'] if script!='OPERATE.py' else [])
            with contextlib.redirect_stdout(io.StringIO()):
                try: runpy.run_path(str(root/script),run_name='__main__')
                except SessionReached: reached=True
                except (RuntimeError,ValueError,TypeError): rejected=True
            assert reached==valid and rejected!=valid,(package['region'],script,label,reached,rejected)
            cases+=1
print('Passed',cases,'exported pre-session config cases; network disabled, no AWS operations.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'harness.py')],{cwd:work,encoding:'utf8',timeout:60000,windowsHide:true});
process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.error)throw result.error;
console.log(work);process.exitCode=result.status??1;
