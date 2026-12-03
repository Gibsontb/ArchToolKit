/** Exported configuration validation before any SDK session, with real IANA zone data. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_SCHEDULER_SERVICE as blueprint}from'../src/cloud/aws-scheduler-service.ts';
const work=mkdtempSync(join(WORK_TMP,'scheduler-config-')),fixtures=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const mode of ['RATE','DAILY','WEEKLY','MONTHLY','ONCE']){
 const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',r=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'nightly',target:'arn:'+partition+':lambda:'+region+':123456789012:function:ApprovedJob:3',kms:'arn:'+partition+':kms:'+region+':123456789012:key/mrk-'+'a'.repeat(32),mode,timestamp:'2027-01-01T03:00:00',timezone:mode==='RATE'?'UTC':'America/New_York',attempts:mode==='ONCE'?0:185,age:86400,payload:'{"x":true,"n":0,"list":[1,2]}'});
 if(r.findings.length)throw Error('Invalid config fixture');const directory=join(work,'case-'+fixtures.length);mkdirSync(directory);for(const name of['INSPECT.py','SCHEDULE-CONFIG.json'])writeFileSync(join(directory,name),r.files[name]);fixtures.push(directory);
}
writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,io,json,pathlib,runpy,sys,types
root=pathlib.Path(__file__).parent;sessions=0;valid=0;invalid=0
def session(**kwargs):
    global sessions
    sessions+=1
    raise AssertionError('Unexpected SDK session')
boto3=types.ModuleType('boto3');boto3.Session=session;sys.modules['boto3']=boto3
botocore=types.ModuleType('botocore');botocore.__path__=[];sys.modules['botocore']=botocore
module=types.ModuleType('botocore.config');module.Config=object;sys.modules['botocore.config']=module
for directory in json.loads((root/'fixtures.json').read_text()):
    directory=pathlib.Path(directory);file=directory/'SCHEDULE-CONFIG.json';original=json.loads(file.read_text());script=directory/'INSPECT.py';scope={'__file__':str(script)}
    exec(script.read_text().split('parser=argparse.ArgumentParser',1)[0],scope)
    assert scope['load_configuration']()==original;valid+=1
    if valid>1:continue
    cases=[]
    for key,value in original.items():
        missing=dict(original);del missing[key];cases.append(json.dumps(missing))
        values=[None,[],{},0,1,'true'] if type(value) is bool else [None,[],{},True,False,'1',0.5,-1] if type(value) is int else [None,[],{},True,False,0,1]
        for changed in values:
            c=dict(original);c[key]=changed;cases.append(json.dumps(c))
    for key,value in [('timezone','Bad/Zone'),('expression','rate(1 hours)'),('expression','cron(60 2 * * ? *)'),('expression','at(2027-02-30T03:00:00)'),('input','{"x":1,"x":2}'),('input','{"x":1e309}'),('input','{"x":NaN}'),('input','[]')]:
        c=dict(original);c[key]=value;cases.append(json.dumps(c))
    cases += [json.dumps(original)[:-1]+',"account":"234567890123"}',json.dumps(original)[:-1]+',"unknown":1}',' '*65537,'[]','null']
    for raw in cases:
        file.write_text(raw);failure=None;sys.argv=['INSPECT.py']
        with contextlib.redirect_stdout(io.StringIO()):
            try:runpy.run_path(str(script),run_name='__main__')
            except Exception as error:failure=error
        assert failure is not None and sessions==0,(raw,failure,sessions)
        invalid+=1
print(str(valid)+' valid configurations/'+str(invalid)+' malformed actual-main cases rejected before SDK sessions; no AWS calls.')
`);
const checked=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((checked.stdout||'')+(checked.stderr||''));if(checked.error)throw checked.error;if(checked.status!==0)throw Error('Inspect '+work);console.log(work);
