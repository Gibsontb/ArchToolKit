import type {Blueprint,BlueprintInput} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServicePartition,awsServiceRegion} from './aws-service-module.ts';
import {licenseInspection,licenseGuide} from './aws-licensemanager-files.ts';

const types=['vCPU','Instance','Core','Socket']as const;
const bounds=[['cores','Cores',['Core','Instance']],['sockets','Sockets',['Socket','Instance']],['vcpus','Vcpus',['vCPU','Instance']]]as const;
const boundInputs:BlueprintInput[]=bounds.flatMap(([key,label,applicable])=>[
  {id:'min_'+key,label:'Minimum '+label.toLowerCase()+' per resource (optional)',control:'number',default:'',showWhen:{input:'type',equals:applicable}},
  {id:'max_'+key,label:'Maximum '+label.toLowerCase()+' per resource (optional)',control:'number',default:'',showWhen:{input:'type',equals:applicable}},
]);
export const AWS_LICENSEMANAGER_SERVICE={
  id:'aws_service_licensemanager_manual',label:'Prepare a manual self-managed license configuration',
  description:'Owner-entered entitlements, counting units, tenancy and rules. Existing License Manager core role required. No discovery, workload association, grants, organization changes, conversion, procurement or price inference.',
  emits:['aws_licensemanager_license_configuration'],
  inputs:[awsServiceRegion,{id:'account',label:'Expected owner account ID',control:'text'},
    {id:'name',label:'New license configuration name',control:'text'},
    {id:'type',label:'Contract license counting unit',control:'select',default:'vCPU',options:types.map(value=>({value,label:value}))},
    {id:'count',label:'Purchased / allocated entitlement units',control:'number',hint:'Enter verified contract entitlement; RVTools allocated vCPU/core/socket counts are not purchased licenses.'},
    {id:'limit',label:'Configured consumption limit',control:'select',default:'soft',options:[{value:'soft',label:'Soft — track overage; no launch block'},{value:'hard',label:'Hard — may block later associated launches'}]},
    {id:'tenancy',label:'Contract-permitted EC2 tenancy',control:'select',default:'EC2-DedicatedHost',options:[{value:'EC2-DedicatedHost',label:'Dedicated Host (required for Core/Socket)'},{value:'EC2-DedicatedInstance',label:'Dedicated Instance (vCPU/Instance)'},{value:'EC2-Default',label:'Shared tenancy (vCPU/Instance)'}]},
    ...boundInputs,
    {id:'affinity',label:'Host affinity days (optional;1–180)',control:'number',default:'',showWhen:{input:'type',equals:['Core','Socket']}},
    {id:'optimized',label:'Count customized vCPUs when CPU optimization is used',control:'select',default:'false',options:[{value:'false',label:'No — default instance vCPUs'},{value:'true',label:'Yes — contract allows customized count'}],showWhen:{input:'type',equals:['vCPU']}},
    {id:'stopped',label:'Stopped instances continue consuming licenses',control:'select',default:'true',options:[{value:'true',label:'Yes — keep counted while stopped'},{value:'false',label:'No — release on stop if contract permits'}]},
    {id:'approved',label:'License owner verified entitlement/rules, existing core role and authorized boundary',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved manual configuration only'}]},
  ],
  build(values):ReturnType<typeof awsServiceModule>{
    const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(path:string,message:string)=>findings.push(error('aws.licensemanager.'+path,message,{path}));
    const region=text('aws_region'),partition=awsServicePartition(region),account=text('account'),name=text('name'),type=text('type'),count=Number(text('count')),limit=text('limit'),tenancy=text('tenancy'),stopped=text('stopped'),optimized=text('optimized');
    if(!['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].includes(region))reject('aws_region','Select a qualified US commercial or GovCloud FIPS region.');
    if(!/^\d{12}$/.test(account))reject('account','Enter the12-digit owner account.');
    if(!/^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/.test(name))reject('name','Use3–80 letters/digits/underscores/hyphens without contract secrets.');
    if(!(types as readonly string[]).includes(type))reject('type','Choose vCPU, Instance, Core or Socket from actual contract terms.');
    if(!Number.isSafeInteger(count)||count<1||count>1000000000)reject('count','Enter1–1,000,000,000 verified whole entitlement units.');
    if(!['soft','hard'].includes(limit))reject('limit','Select soft tracking or hard launch limit.');
    if(!['EC2-DedicatedHost','EC2-DedicatedInstance','EC2-Default'].includes(tenancy)||(['Core','Socket'].includes(type)&&tenancy!=='EC2-DedicatedHost'))reject('tenancy','Core/Socket requires Dedicated Host; vCPU/Instance permits the reviewed tenancy.');
    if(!['true','false'].includes(stopped))reject('stopped','Record whether stopped instances must continue consuming licenses.');
    if(type==='vCPU'&&!['true','false'].includes(optimized))reject('optimized','Select default or customized vCPU counting under the contract.');
    const rules=['#allowedTenancy='+tenancy,'#includedStoppedInstances='+(stopped==='true'?'True':'False')];
    for(const [key,label,applicable]of bounds){
      if(!(applicable as readonly string[]).includes(type))continue;
      const min=text('min_'+key),max=text('max_'+key);
      for(const [prefix,value]of [['minimum',min],['maximum',max]])if(value){
        if(!/^\d+$/.test(value!)||!Number.isSafeInteger(Number(value))||Number(value)<1||Number(value)>1000000)reject((prefix==='minimum'?'min_':'max_')+key,'Use1–1,000,000 whole units for each explicit resource bound.');
        rules.push('#'+prefix+label+'='+value);
      }
      if(min&&max&&Number(min)>Number(max))reject('max_'+key,'Maximum must be at least the minimum for this resource dimension.');
    }
    if(['Core','Socket'].includes(type)&&text('affinity')){
      const affinity=Number(text('affinity'));if(!Number.isInteger(affinity)||affinity<1||affinity>180)reject('affinity','Host affinity must be1–180 whole days.');
      rules.push('#licenseAffinityToHost='+String(affinity));
    }
    if(type==='vCPU')rules.push('#honorVcpuOptimization='+(optimized==='true'?'True':'False'));
    if(text('approved')!=='true')reject('approved','Record actual entitlement/rule and existing service-linked-role approval before creating the configuration.');
    const roleArn='arn:'+partition+':iam::'+account+':role/aws-service-role/license-manager.amazonaws.com/AWSServiceRoleForAWSLicenseManagerRole',prefix='arn:'+partition+':license-manager:'+region+':'+account+':license-configuration:lic-';
    const result=awsServiceModule(region,[blk('provider',{alias:'licensing',region,use_fips_endpoint:true,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{}),dat('aws_iam_role','license_manager',{name:'AWSServiceRoleForAWSLicenseManagerRole'}),
      res('aws_licensemanager_license_configuration','configured',{provider:x('aws.licensing'),name,description:'Owner-reviewed manual entitlement configuration',license_counting_type:type,license_count:count,license_count_hard_limit:limit==='hard',license_rules:rules,tags:x(hcl({Name:name}))},[
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)+' && data.aws_iam_role.license_manager.arn == '+JSON.stringify(roleArn)),error_message:'Wrong account or missing/unexpected established License Manager core service role.'}),
          blk('postcondition',{condition:x('self.owner_account_id == '+JSON.stringify(account)+' && startswith(self.arn, '+JSON.stringify(prefix)+')'),error_message:'Unexpected license configuration owner/region.'}),
        ]),
      ]),output('license_configuration_arn','aws_licensemanager_license_configuration.configured.arn'),
    ],licenseGuide,findings);
    result.files['LICENSE-CONFIG.json']=JSON.stringify({region,partition,account,name,type,count,hard:limit==='hard',rules,roleArn,prefix},null,2)+'\n';
    result.files['INSPECT.py']=licenseInspection;return result;
  },
}as const satisfies Blueprint;
