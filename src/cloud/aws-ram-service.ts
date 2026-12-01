import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,res,output,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {ramGuide,ramInspection} from './aws-ram-files.ts';
export const AWS_RAM_SERVICE={
 id:'aws_service_ram_private_subnet',label:'Stage or share one owned private subnet within an existing organization',
 description:'New protected RAM share of one existing nondefault private subnet. Stage without a recipient or grant one approved account in the same organization. No organization onboarding, subnet creation or workload launches. Four US commercial regions, standard TLS.',
 emits:['aws_ram_resource_share','aws_ram_resource_association','aws_ram_principal_association'],
 inputs:[awsServiceRegion,{id:'name',label:'New resource share name',control:'text'},{id:'account',label:'Subnet-owner account ID',control:'text'},{id:'organization',label:'Existing AWS Organizations ID',control:'text'},
  {id:'vpc',label:'Existing owned nondefault VPC ID',control:'text'},{id:'subnet',label:'Existing owned private subnet ID',control:'text'},
  {id:'version',label:'Reviewed default subnet permission version',control:'number',default:'',hint:'Read AWSRAMDefaultPermissionSubnet in the receiving region; enter the actual reviewed default version.'},
  {id:'mode',label:'Share activation',control:'select',blankLabel:'Select activation',options:[{value:'staged',label:'Stage subnet share — no consumer account'},{value:'shared',label:'Share with one approved organization account'}]},
  {id:'recipient',label:'Recipient account ID (same organization)',control:'text',showWhen:{input:'mode',equals:['shared']}},
  {id:'approved',label:'Owner approved existing RAM organization onboarding, network and permission version',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved this subnet share scope'}]},
  {id:'grant_approved',label:'Owner approved recipient access to launch resources and create network interfaces',control:'select',default:'false',showWhen:{input:'mode',equals:['shared']},options:[{value:'false',label:'Access approval not recorded'},{value:'true',label:'Approved exact recipient and billable resource access'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.ram.'+key,message,{path:key}));
  const region=text('aws_region'),name=text('name'),account=text('account'),organization=text('organization'),vpc=text('vpc'),subnet=text('subnet'),version=Number(text('version')),mode=text('mode'),shared=mode==='shared',recipient=shared?text('recipient'):null;
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))reject('aws_region','Choose a qualified US commercial region. This complete RAM/EC2/Organizations workflow has no qualified FIPS/GovCloud path.');
  if(!/^[A-Za-z0-9][A-Za-z0-9_. -]{0,63}$/.test(name))reject('name','Enter a new share name of 1–64 simple characters.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the 12-digit subnet-owner account.');
  if(!/^o-[a-z0-9]{10,32}$/.test(organization))reject('organization','Enter the existing organization ID.');
  if(!/^vpc-(?:[a-f0-9]{8}|[a-f0-9]{17})$/.test(vpc))reject('vpc','Enter the owned nondefault VPC ID.');
  if(!/^subnet-(?:[a-f0-9]{8}|[a-f0-9]{17})$/.test(subnet))reject('subnet','Enter one existing owned private subnet ID.');
  if(!Number.isSafeInteger(version)||version<1||version>1000000)reject('version','Enter the actual reviewed default permission version.');
  if(!['staged','shared'].includes(mode))reject('mode','Choose staged or one approved recipient.');
  if(shared&&(!/^\d{12}$/.test(recipient!)||recipient===account))reject('recipient','Use a different 12-digit recipient account in the same organization.');
  if(text('approved')!=='true')reject('approved','Record existing organization/RAM onboarding and network-owner approval. This workflow does not enable sharing.');
  if(shared&&text('grant_approved')!=='true')reject('grant_approved','Approve actual recipient deployment/ENI access and the resulting billing responsibilities.');
  const arn='arn:aws:ec2:'+region+':'+account+':subnet/'+subnet,permission='arn:aws:ram::aws:permission/AWSRAMDefaultPermissionSubnet';
  const result=awsServiceModule(region,[blk('provider',{alias:'sharing',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.sharing')}),dat('aws_vpc','existing',{provider:x('aws.sharing'),id:vpc}),dat('aws_subnet','existing',{provider:x('aws.sharing'),id:subnet}),
   res('aws_ram_resource_share','configured',{provider:x('aws.sharing'),name,allow_external_principals:false,permission_arns:[permission],tags:x('{ Name = '+JSON.stringify(name)+' }')},[
    blk('lifecycle',{prevent_destroy:true},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)+' && data.aws_vpc.existing.owner_id == '+JSON.stringify(account)+' && !data.aws_vpc.existing.default && data.aws_subnet.existing.arn == '+JSON.stringify(arn)+' && data.aws_subnet.existing.vpc_id == '+JSON.stringify(vpc)+' && !data.aws_subnet.existing.default_for_az && !data.aws_subnet.existing.map_public_ip_on_launch'),error_message:'Wrong owner, VPC/subnet or public/default subnet. Inspect organization/RAM prerequisites before applying.'}),blk('postcondition',{condition:x('can(regex('+JSON.stringify('^arn:aws:ram:'+region+':'+account+':resource-share/[a-zA-Z0-9-]+$')+', self.arn))'),error_message:'Unexpected share owner or region.'})]),
   ]),res('aws_ram_resource_association','subnet',{provider:x('aws.sharing'),resource_arn:arn,resource_share_arn:x('aws_ram_resource_share.configured.arn')},[blk('lifecycle',{prevent_destroy:true})]),
   ...(shared?[res('aws_ram_principal_association','recipient',{provider:x('aws.sharing'),principal:recipient!,resource_share_arn:x('aws_ram_resource_share.configured.arn'),depends_on:x('[aws_ram_resource_association.subnet]')},[blk('lifecycle',{prevent_destroy:true})])]:[]),
   output('subnet_share_arn','aws_ram_resource_share.configured.arn'),output('shared_subnet_arn',JSON.stringify(arn)),
  ],ramGuide,findings);
  result.files['RAM-CONFIG.json']=JSON.stringify({region,name,account,organization,vpc,subnet,arn,permission,version,mode,recipient},null,2)+'\n';result.files['INSPECT.py']=ramInspection;return result;
 },
}as const satisfies Blueprint;
