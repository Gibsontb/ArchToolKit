/** Evaluate actual emitted AWS inventory Jinja locally; no live discovery or plugin execution is claimed. */
import {mkdtempSync,writeFileSync} from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';
import {WORK_TMP} from './work.mjs';import {mgnBindingFixture} from '../src/testing/mgn-binding-fixture.ts';import {inventoryModel,dynamicInventory,sourcesInventory,awsAnsibleIdentity} from '../src/multicloud/plan/generate/inventory.ts';import {readYaml} from '../src/core/yaml-read.ts';
const f=await mgnBindingFixture(),plan={...f.context.plan,workloads:f.context.plan.workloads.map((w,i)=>({...w,app:i?'beta':'alpha',facts:{...w.facts,ipAddresses:['192.0.2.'+(10+i)]}}))};
const design={...f.context.design,platforms:f.context.design.platforms.map(p=>({...p,compute:plan.workloads.map(w=>({workload:w.id,size:'m5.large',vcpu:2,ramGib:8,image:{kind:'replicated',note:'MGN'},disks:[{gib:10,type:'gp3'}],network:'app',tier:'app',zone:'us-east-1a',licenceHandling:'LI',backupTier:'bronze',method:'replicate'}))}))};
const waves={settings:plan.waveSettings,findings:[],waves:[{n:1,groups:['a']},{n:2,groups:['b']}],groups:plan.workloads.map((w,i)=>({id:i?'b':'a',items:[w.id],wave:i+1,why:'reviewed',method:'replicate'}))};
const model=inventoryModel(plan,f.context.decision,design,{waves}),config=readYaml(dynamicInventory(model,design.platforms[0]).text).documents[0],sources=readYaml(sourcesInventory(model)).documents[0];
const root=mkdtempSync(path.join(WORK_TMP,'aws-ansible-identity-'));writeFileSync(path.join(root,'input.json'),JSON.stringify({config,sources,plan:plan.id,items:plan.workloads.map((w,i)=>({id:w.id,app:w.app,wave:i+1,...awsAnsibleIdentity(plan.id,w.id)}))}));
writeFileSync(path.join(root,'check.py'),String.raw`import json,socket
from pathlib import Path
from jinja2 import Environment,StrictUndefined
def deny(*a,**k):raise AssertionError('No network permitted')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
root=Path(__file__).parent;d=json.loads((root/'input.json').read_text());cfg=d['config'];env=Environment(undefined=StrictUndefined)
assert cfg['hostnames']==['instance-id'] and cfg['cache'] is False and 'filters' not in cfg
instances=[]
for i,item in enumerate(d['items']):instances.append({'instance_id':'i-'+str(i+1).zfill(17),'private_ip_address':'192.0.2.'+str(20+i),'ec2_tags':{'Name':'same-name','atk_item':item['id'],'atk_plan':d['plan'],'atk_phase':'cutover','atk_app':'WRONG','atk_wave':'999'}})
instances.append({**instances[0],'instance_id':'i-'+str(3).zfill(17),'ec2_tags':{**instances[0]['ec2_tags'],'atk_phase':'test'}})
for value in ('','foreign'):
    instances.append({**instances[0],'instance_id':'i-'+str(len(instances)+1).zfill(17),'ec2_tags':{**instances[0]['ec2_tags'],'atk_item':value}})
def eligible(instance):
    def match(filters):return all((instance['ec2_tags'].get(k[4:],'') in v) if k.startswith('tag:') else k=='instance-state-name' and 'running' in v for k,v in filters.items())
    return any(match(f) for f in cfg['include_filters'])
instances=[i for i in instances if eligible(i)];assert len(instances)==3
assert len({i['instance_id'] for i in instances})==3
groups={name:[i['instance_id'] for i in instances if env.compile_expression(expression)(**i)] for name,expression in cfg['groups'].items()}
for index,item in enumerate(d['items']):
    target=instances[index]['instance_id'];assert groups[item['target']]==[target]
    assert groups['wave_'+str(item['wave'])]==[target]
    assert groups['app_'+item['app']]==([target,instances[2]['instance_id']] if index==0 else [target])
    assert groups[item['test']]==([instances[2]['instance_id']] if index==0 else [])
    source=d['sources']['all']['hosts'][item['source']];assert source['atk_item']==item['id'] and source['atk_source'] is True and source['atk_source_address_missing'] is False
for i in instances:
    vars={key:env.compile_expression(expression)(**i) for key,expression in cfg['compose'].items()}
    assert vars['atk_item']==i['ec2_tags']['atk_item'] and vars['atk_source'] is False and vars['ansible_host']==i['private_ip_address'] and vars['atk_display_name']=='same-name'
report={'actualEmittedJinjaEvaluated':True,'sameDisplayNameDistinctInstanceHostnames':True,'stableItemAppWaveAndPhaseSelection':True,'missingOrForeignItemExcluded':True,'sourceAliasesAndAddressesDistinct':True,'modelInstances':3,'network':False,'liveDiscovery':False,'realAwsCalls':0}
(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const r=spawnSync(process.env.PYTHON||'python',[path.join(root,'check.py')],{encoding:'utf8',timeout:30000,env:{...process.env,PYTHONPATH:path.resolve('.work/tmp/ansible-jinja-check')}});if(r.status!==0)throw Error(r.stdout+'\n'+r.stderr);console.log(r.stdout.trim());console.log(root);
