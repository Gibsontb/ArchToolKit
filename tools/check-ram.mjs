/** Real boto3 models + Stubber only. No AWS calls, grants, launches or organization changes. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_RAM_SERVICE as b} from '../src/cloud/aws-ram-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'ram-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const mode of ['staged','shared']){
 const result=b.build({...defaultValues(b),aws_region,mode,name:'pilot-subnet',account:'123456789012',organization:'o-abcdefghij',vpc:'vpc-0123456789abcdef0',subnet:'subnet-0123456789abcdef0',version:'1',recipient:'210987654321',approved:'true',grant_approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);variants.push(JSON.parse(result.files['RAM-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect'];regional={};count=0
def run(c,scenario):
 global count
 c=copy.deepcopy(c);region=c['region'];created=scenario not in ('preflight','name-collision','paged','repeat-token','denied') and not scenario.startswith('bad-config')
 arn='arn:aws:ram:'+region+':'+c['account']+':resource-share/12345678-1234-1234-1234-123456789abc'
 if region not in regional:
  session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region)
  regional[region]={name:session.client(name,config=Config(region_name='us-east-1' if name=='organizations' else region,use_fips_endpoint=False)) for name in ('sts','organizations','ec2','ram')}
 clients=regional[region]
 for name in ('sts','ec2','ram'):assert clients[name].meta.endpoint_url=='https://'+name+'.'+region+'.amazonaws.com'
 assert clients['organizations'].meta.endpoint_url=='https://organizations.us-east-1.amazonaws.com'
 stubs={name:Stubber(client) for name,client in clients.items()}
 class Session:
  def client(self,name,config):
   assert config.region_name==('us-east-1' if name=='organizations' else region) and config.use_fips_endpoint is False
   return clients[name]
 if scenario=='bad-config-region':c['region']='us-gov-west-1'
 elif scenario=='bad-config-recipient':c['mode']='shared';c['recipient']=c['account']
 else:
  stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Inspector/session','UserId':'MODELTEST'},{})
  if scenario!='owner':
   stubs['organizations'].add_response('describe_organization',{'Organization':{'Id':'o-0000000000' if scenario=='organization' else c['organization'],'FeatureSet':'CONSOLIDATED_BILLING' if scenario=='features' else 'ALL'}},{})
   if scenario not in ('organization','features'):
    vpc={'VpcId':c['vpc'],'OwnerId':c['account'],'IsDefault':scenario=='default-vpc'}
    subnet={'SubnetId':c['subnet'],'SubnetArn':c['arn'],'VpcId':c['vpc'],'OwnerId':c['account'],'State':'available','DefaultForAz':False,'MapPublicIpOnLaunch':scenario=='public-subnet'}
    if scenario=='foreign-subnet':subnet['OwnerId']='000000000000'
    stubs['ec2'].add_response('describe_vpcs',{'Vpcs':[vpc]},{'VpcIds':[c['vpc']]});stubs['ec2'].add_response('describe_subnets',{'Subnets':[subnet]},{'SubnetIds':[c['subnet']]})
    if scenario not in ('default-vpc','public-subnet','foreign-subnet'):
     permission={'arn':c['permission'],'name':'AWSRAMDefaultPermissionSubnet','resourceType':'ec2:Subnet','version':'1','defaultVersion':scenario!='permission-default','permissionType':'AWS_MANAGED','status':'UNATTACHABLE' if scenario=='permission-status' else 'ATTACHABLE','permission':json.dumps({'Version':'2012-10-17','Statement':[]})}
     if scenario=='permission-version':permission['version']='2'
     args={'permissionArn':c['permission'],'permissionVersion':c['version']}
     if scenario=='denied':stubs['ram'].add_client_error('get_permission',service_error_code='AccessDeniedException',expected_params=args)
     else:
      stubs['ram'].add_response('get_permission',{'permission':permission},args)
      if scenario not in ('permission-default','permission-version','permission-status'):
       share={'resourceShareArn':arn,'name':c['name'],'owningAccountId':c['account'],'allowExternalPrincipals':scenario=='external-share','status':'ACTIVE','featureSet':'STANDARD','tags':[{'key':'Name','value':c['name']}]}
       if scenario=='share-owner':share['owningAccountId']='000000000000'
       args={'resourceOwner':'SELF','maxResults':100,**({'resourceShareArns':[arn]} if created else {'name':c['name']})}
       if scenario in ('paged','repeat-token'):
        stubs['ram'].add_response('get_resource_shares',{'resourceShares':[],'nextToken':'second'},args)
        stubs['ram'].add_response('get_resource_shares',{'resourceShares':[],**({'nextToken':'second'} if scenario=='repeat-token' else {})},{**args,'nextToken':'second'})
       else:
        stubs['ram'].add_response('get_resource_shares',{'resourceShares':[share] if created or scenario=='name-collision' else []},args)
        if created and scenario not in ('external-share','share-owner'):
         p={'arn':c['permission'],'version':'2' if scenario=='share-version' else '1'}
         stubs['ram'].add_response('list_resource_share_permissions',{'permissions':[p]},{'resourceShareArn':arn,'maxResults':100})
         if scenario!='share-version':
          for kind,entities in [('RESOURCE',[c['arn']]),('PRINCIPAL',[c['recipient']] if c['mode']=='shared' else [])]:
           associations=[{'resourceShareArn':arn,'associatedEntity':entity,'associationType':kind,'status':'ASSOCIATING' if scenario=='pending-'+kind else 'ASSOCIATED','external':scenario=='external-principal'} for entity in entities]
           if scenario=='extra-'+kind:associations.append({'resourceShareArn':arn,'associatedEntity':'extra','associationType':kind,'status':'ASSOCIATED','external':False})
           stubs['ram'].add_response('get_resource_share_associations',{'resourceShareAssociations':associations},{'associationType':kind,'resourceShareArns':[arn],'maxResults':100})
           if scenario in ('pending-'+kind,'extra-'+kind) or kind=='PRINCIPAL' and scenario=='external-principal':break
 for stub in stubs.values():stub.activate()
 passing=scenario in ('preflight','post','paged')
 try:
  answer=inspect(c,arn if created else None,Session());assert passing,scenario+' unexpectedly passed';assert answer['runtimeAccessProven'] is False
  if not created:assert answer['recipientMembershipAndRamOrganizationOnboardingProven'] is False
 except (ValueError,botocore.exceptions.ClientError):assert not passing,scenario+' unexpectedly failed'
 finally:
  for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
 count+=1
scenarios=['preflight','post','paged','repeat-token','name-collision','denied','owner','organization','features','default-vpc','public-subnet','foreign-subnet','permission-default','permission-version','permission-status','external-share','share-owner','share-version','pending-RESOURCE','pending-PRINCIPAL','extra-RESOURCE','extra-PRINCIPAL','external-principal','bad-config-region','bad-config-recipient']
for scenario in scenarios:run(variants[1],scenario)
for c in variants:
 for scenario in ('preflight','post'):run(c,scenario)
print(str(count)+' real SDK scope/model/endpoint checks passed across '+str(len(variants))+' actual generated configurations; no AWS calls')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('RAM SDK '+work);console.log(work);
