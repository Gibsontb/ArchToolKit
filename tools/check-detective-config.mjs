/** Bounded exported configuration validation, no credential sessions or network. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_DETECTIVE_SERVICE as blueprint}from'../src/cloud/aws-detective-service.ts';
const work=mkdtempSync(join(WORK_TMP,'detective-config-'));for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2']){const r=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'reviewed-investigation',account:'123456789012',approved:true});if(r.findings.length)throw Error(JSON.stringify(r.findings));const dir=join(work,region);mkdirSync(dir);for(const name of ['INSPECT.py','DETECTIVE-CONFIG.json'])writeFileSync(join(dir,name),r.files[name]);}
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,socket,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;sessions=0;valid=0;invalid=0
def forbidden(*args,**kwargs):
    global sessions
    sessions+=1
    raise AssertionError('SDK/network forbidden')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
sys.modules['boto3']=types.SimpleNamespace(Session=forbidden);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=forbidden)
for directory in sorted(p for p in root.iterdir() if p.is_dir()):
    path=directory/'DETECTIVE-CONFIG.json';raw=path.read_text();c=json.loads(raw);module=runpy.run_path(str(directory/'INSPECT.py'),run_name='config_test');assert module['load_configuration']()==c;valid+=1;bad=[]
    for key in c:
        for value in [None,[],{},True,123]:
            changed=copy.deepcopy(c);changed[key]=value;bad.append(json.dumps(changed))
        changed=copy.deepcopy(c);changed.pop(key);bad.append(json.dumps(changed))
    for key,value in [('region','us-gov-west-1'),('account','bad'),('name','bad name'),('approvedPackages',['DETECTIVE_CORE']),('approvedPackages',c['approvedPackages'][:2]+['EKS_AUDIT']),('approvedPackages',c['approvedPackages']+['UNKNOWN'])]:
        changed=copy.deepcopy(c);changed[key]=value;bad.append(json.dumps(changed))
    changed=copy.deepcopy(c);changed['extra']=True;bad.extend([json.dumps(changed),raw.strip()[:-1]+',"account":"123456789012"}',raw+' '*65537,'{"value":NaN}','{"value":1e309}','[]'])
    for value in bad:
        path.write_text(value);sys.argv=['INSPECT.py']
        with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
            try:module['main']()
            except (ValueError,KeyError,TypeError,UnicodeError):pass
            else:raise AssertionError('Malformed config accepted')
        assert sessions==0;invalid+=1
    path.write_text(raw)
    for arn in ['', 'arn:aws:detective:'+c['region']+':000000000000:graph:'+'a'*32,'arn:aws:detective:'+c['region']+':'+c['account']+':graph:short']:
        sys.argv=['INSPECT.py','--graph',arn]
        try:module['main']()
        except ValueError:pass
        else:raise AssertionError('Invalid graph argument accepted')
        assert sessions==0;invalid+=1
print(str(valid)+' valid/'+str(invalid)+' invalid actual configuration/graph main cases passed before SDK sessions; sockets/DNS blocked.')
`);
const r=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000});process.stdout.write((r.stdout||'')+(r.stderr||''));if(r.error)throw r.error;if(r.status!==0)throw Error('Inspect '+work);console.log(work);
