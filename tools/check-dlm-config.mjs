/** Exported DLM scripts reject malformed config before credentials/sessions. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_DLM_SERVICE as blueprint}from'../src/cloud/aws-dlm-service.ts';
const work=mkdtempSync(join(WORK_TMP,'dlm-config-'));
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2']){
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'reviewed-backups',account:'123456789012',volumes:'vol-12345678',keys:'arn:aws:kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',role:'arn:aws:iam::123456789012:role/service-role/dlm-execution',tag_value:'reviewed-estate'});if(result.findings.length)throw Error(JSON.stringify(result.findings));const dir=join(work,region);mkdirSync(dir);for(const name of ['INSPECT.py','CHECK-SNAPSHOTS.py','DLM-CONFIG.json'])writeFileSync(join(dir,name),result.files[name]);
}
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,socket,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;sessions=0;valid=0;invalid=0
def forbidden(*args,**kwargs):
    global sessions
    sessions+=1
    raise AssertionError('No SDK session or network permitted')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
sys.modules['boto3']=types.SimpleNamespace(Session=forbidden);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=forbidden)
for directory in sorted(p for p in root.iterdir() if p.is_dir()):
    path=directory/'DLM-CONFIG.json';raw=path.read_text();c=json.loads(raw)
    for script in ['INSPECT.py','CHECK-SNAPSHOTS.py']:
        module=runpy.run_path(str(directory/script),run_name='config_test');assert module['load_configuration']()==c;valid+=1;bad=[]
        for key in c:
            for value in [None,[],{},True]+([] if key=='retain' else [123]):
                changed=copy.deepcopy(c);changed[key]=value;bad.append(json.dumps(changed))
            changed=copy.deepcopy(c);changed.pop(key);bad.append(json.dumps(changed))
        for key,value in {'region':'us-gov-west-1','name':'bad name','account':'000000000000','volumes':c['volumes']*2,'keys':c['keys']*2,'role':'arn:aws:iam::123456789012:role/a//b','tagKey':'aws:reserved','tagValue':'','interval':5,'time':'24:00','retain':1001}.items():
            changed=copy.deepcopy(c);changed[key]=value;bad.append(json.dumps(changed))
        changed=copy.deepcopy(c);changed['extra']=True;bad.extend([json.dumps(changed),raw.strip()[:-1]+',"account":"123456789012"}',raw+' '*65537,'{"value":NaN}','{"value":1e309}','[]'])
        for value in bad:
            path.write_text(value);sys.argv=[script]+(['--policy','policy-12345678','--max-age-hours','48'] if script=='CHECK-SNAPSHOTS.py' else [])
            with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
                try:module['main']()
                except (ValueError,KeyError,TypeError,UnicodeError):pass
                else:raise AssertionError('Malformed config accepted')
            assert sessions==0;invalid+=1
        path.write_text(raw)
assert sessions==0
print(str(valid)+' valid configurations/'+str(invalid)+' invalid exported script main cases rejected before SDK sessions; sockets/DNS blocked.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
