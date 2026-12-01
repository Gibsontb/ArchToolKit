                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServicePartition,awsServiceRegion} from './aws-service-module.js';
import {serviceCatalogGuide,serviceCatalogInspection} from './aws-servicecatalog-files.js';

export const AWS_SERVICECATALOG_SERVICE={
  id:'aws_service_catalog_portfolio',label:'Publish an approved CloudFormation product in a protected portfolio',
  description:'New owned portfolio, one existing owned CloudFormation product and an existing launch role. Stage without consumer association, or explicitly grant one existing consumer role after the launch constraint. No product provision, IAM creation or account/organization sharing.',
  emits:['aws_servicecatalog_portfolio','aws_servicecatalog_product_portfolio_association','aws_servicecatalog_constraint','aws_servicecatalog_principal_portfolio_association'],
  inputs:[awsServiceRegion,{id:'account',label:'Expected catalog-owner account ID',control:'text'},
    {id:'name',label:'New portfolio name',control:'text'},
    {id:'provider',label:'Catalog owner / provider label',control:'text'},
    {id:'product',label:'Existing approved owned CloudFormation product ID',control:'text'},
    {id:'launch_role',label:'Existing dedicated product launch-role ARN',control:'text'},
    {id:'access',label:'Consumer access',control:'select',default:'staged',options:[{value:'staged',label:'Stage product and launch constraint; no consumer association'},{value:'consumer',label:'Grant one approved existing consumer role'}]},
    {id:'consumer_role',label:'Existing approved consumer-role ARN',control:'text',showWhen:{input:'access',equals:['consumer']}},
    {id:'grant_approved',label:'Owner approved consumer access to all active versions and future governed product releases',control:'select',default:'false',options:[{value:'false',label:'Access approval not recorded'},{value:'true',label:'Approved exact consumer role and product release scope'}],showWhen:{input:'access',equals:['consumer']}},
    {id:'approved',label:'Owner approved catalog boundary, existing product/artifacts, launch role and deployment authority',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved catalog publication setup'}]},
  ],
  build(values)                                    {
    const text=(key       )=>String(values[key]??'').trim(),findings          =[],reject=(path       ,message       )=>findings.push(error('aws.servicecatalog.'+path,message,{path}));
    const region=text('aws_region'),partition=awsServicePartition(region),account=text('account'),name=text('name'),provider=text('provider'),product=text('product'),launchRole=text('launch_role'),access=text('access'),consumerRole=text('consumer_role');
    if(!['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].includes(region))reject('aws_region','Choose a qualified US commercial or GovCloud Service Catalog FIPS region.');
    if(!/^\d{12}$/.test(account))reject('account','Enter the12-digit owner account.');
    if(!/^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/.test(name))reject('name','Use3–80 letters/digits/underscores/hyphens without sensitive descriptions.');
    if(!/^[A-Za-z0-9][A-Za-z0-9 _.\-]{2,79}$/.test(provider))reject('provider','Enter a3–80character owner/provider metadata label; it does not establish ownership.');
    if(!/^prod-[a-z0-9]{8,24}$/.test(product))reject('product','Use the exact existing owned prod- identifier. Shared, Terraform and external-engine products are not qualified here.');
    const rolePattern=new RegExp('^arn:'+partition+':iam::'+account+':role/(?:[A-Za-z0-9+=,.@_-]+/)*[A-Za-z0-9+=,.@_-]{1,64}$');
    if(!rolePattern.test(launchRole))reject('launch_role','Use an existing owned dedicated launch-role ARN with reviewed Service Catalog trust and product permissions.');
    if(!['staged','consumer'].includes(access))reject('access','Select staging or one approved consumer association.');
    if(access==='consumer'){
      if(!rolePattern.test(consumerRole)||consumerRole===launchRole)reject('consumer_role','Use a distinct existing owned consumer IAM role; no assumed-role, wildcard or foreign principal.');
      if(text('grant_approved')!=='true')reject('grant_approved','Record approval of actual consumer identity and all active/future governed product versions before granting access.');
    }
    if(text('approved')!=='true')reject('approved','Record catalog/data owner and deployment-authority approval of this publication setup.');
    const catalog=x('aws.catalog'),portfolio=x('aws_servicecatalog_portfolio.configured.id'),productArn='arn:'+partition+':catalog:'+region+':'+account+':product/'+product;
    const result=awsServiceModule(region,[blk('provider',{alias:'catalog',region,use_fips_endpoint:true,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:catalog}),dat('aws_servicecatalog_product','existing',{provider:catalog,id:product}),dat('aws_iam_role','launch',{provider:catalog,name:launchRole.split('/').at(-1)??''}),
      ...(access==='consumer'?[dat('aws_iam_role','consumer',{provider:catalog,name:consumerRole.split('/').at(-1)??''})]:[]),
      res('aws_servicecatalog_portfolio','configured',{provider:catalog,name,provider_name:provider,description:'Owner-reviewed product publication',tags:x(hcl({Name:name}))},[
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong catalog-owner account.'}),
          blk('precondition',{condition:x('data.aws_servicecatalog_product.existing.arn == '+JSON.stringify(productArn)+' && data.aws_servicecatalog_product.existing.type == "CLOUD_FORMATION_TEMPLATE" && data.aws_servicecatalog_product.existing.status == "AVAILABLE"'),error_message:'Require the exact owned available CloudFormation product, not a shared or external-engine product.'}),
          blk('precondition',{condition:x('data.aws_iam_role.launch.arn == '+JSON.stringify(launchRole)+(access==='consumer'?' && data.aws_iam_role.consumer.arn == '+JSON.stringify(consumerRole):'')),error_message:'Existing launch/consumer role identity differs from approval.'}),
          blk('postcondition',{condition:x('startswith(self.arn, '+JSON.stringify('arn:'+partition+':catalog:'+region+':'+account+':portfolio/')+')'),error_message:'Unexpected portfolio owner/region.'}),
        ]),
      ]),
      res('aws_servicecatalog_product_portfolio_association','configured',{provider:catalog,portfolio_id:portfolio,product_id:product},[blk('lifecycle',{prevent_destroy:true})]),
      res('aws_servicecatalog_constraint','configured',{provider:catalog,portfolio_id:portfolio,product_id:product,type:'LAUNCH',description:'Use the approved existing launch role',parameters:JSON.stringify({RoleArn:launchRole}),depends_on:x('[aws_servicecatalog_product_portfolio_association.configured]')},[blk('lifecycle',{prevent_destroy:true})]),
      ...(access==='consumer'?[res('aws_servicecatalog_principal_portfolio_association','configured',{provider:catalog,portfolio_id:portfolio,principal_arn:consumerRole,principal_type:'IAM',depends_on:x('[aws_servicecatalog_constraint.configured]')},[blk('lifecycle',{prevent_destroy:true})])]:[]),
      output('portfolio_id','aws_servicecatalog_portfolio.configured.id'),output('portfolio_arn','aws_servicecatalog_portfolio.configured.arn'),output('launch_constraint_id','aws_servicecatalog_constraint.configured.id'),
    ],serviceCatalogGuide,findings);
    result.files['CATALOG-CONFIG.json']=JSON.stringify({region,partition,account,name,provider,product,productArn,launchRole,access,...(access==='consumer'?{consumerRole}:{})},null,2)+'\n';
    result.files['INSPECT.py']=serviceCatalogInspection;return result;
  },
}                            ;
