/** Invalid exported configurations must fail before creating an SDK session. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_PIPES_SERVICE as blueprint}from'../src/cloud/aws-pipes-service.ts';
const work=mkdtempSync(join(WORK_TMP,'pipes-config-'));
const r=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'application',source:'arn:aws:sqs:us-east-1:123456789012:source',dlq:'arn:aws:sqs:us-east-1:123456789012:failed',target:'arn:aws:lambda:us-east-1:123456789012:function:ApprovedBatch:3',kms:'arn:aws:kms:us-east-1:123456789012:key/mrk-'+'a'.repeat(32)});
if(r.findings.length)throw Error('Invalid fixture');for(const name of['INSPECT.py','PIPE-CONFIG.json'])writeFileSync(join(work,name),r.files[name]);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,pathlib,runpy,sys,types
root=pathlib.Path(__file__).parent;original=json.loads((root/'PIPE-CONFIG.json').read_text());sessions=0
def session(**kwargs):
    global sessions
    sessions+=1
    raise AssertionError('SDK session must not be created')
boto3=types.ModuleType('boto3');boto3.Session=session;sys.modules['boto3']=boto3
botocore=types.ModuleType('botocore');botocore.__path__=[];sys.modules['botocore']=botocore
config_module=types.ModuleType('botocore.config');config_module.Config=object;sys.modules['botocore.config']=config_module
# Execute definitions preceding argument parsing to verify valid config loads too.
source=(root/'INSPECT.py').read_text();definitions=source.split('parser=argparse.ArgumentParser',1)[0];scope={'__file__':str(root/'INSPECT.py')};exec(definitions,scope)
assert scope['load_configuration']()==original
fixtures=[]
for key in original:
    missing=dict(original);del missing[key];fixtures.append(json.dumps(missing))
    invalid_values=[None,[],{},0,1,'true','false'] if type(original[key]) is bool else [None,[],{},True,False,'1',0.5,-1,301] if type(original[key]) is int else [None,[],{},True,False,0,1]
    for value in invalid_values:
        changed=dict(original);changed[key]=value
        fixtures.append(json.dumps(changed))
fixtures += [json.dumps(original)[:-1]+',"account":"234567890123"}',json.dumps(original)[:-1]+',"unknown":1}',json.dumps(original).replace('"batch": 1','"batch": NaN'),json.dumps(original).replace('"batch": 1','"batch": 1e309'),' '*65537,'[]','null']
for raw in fixtures:
    (root/'PIPE-CONFIG.json').write_text(raw);failure=None;sys.argv=['INSPECT.py']
    with contextlib.redirect_stdout(io.StringIO()):
        try:runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
        except Exception as error:failure=error
    assert failure is not None and sessions==0,(raw,failure,sessions)
print(str(len(fixtures))+' malformed exported configurations rejected before SDK session; valid exact config load passed. No AWS operation.')
`);
const checked=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((checked.stdout||'')+(checked.stderr||''));if(checked.error)throw checked.error;if(checked.status!==0)throw Error('Inspect '+work);console.log(work);
