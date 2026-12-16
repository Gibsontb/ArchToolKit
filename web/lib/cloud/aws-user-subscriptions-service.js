                                                     
import { error,              } from '../core/findings.js';
import { userSubscriptionsGuide, userSubscriptionsProgram } from './aws-user-subscriptions-files.js';
export const USER_SUBSCRIPTION_REGIONS=['us-east-1','us-east-2','us-west-1','us-west-2']         ;
export const AWS_USER_SUBSCRIPTIONS_SERVICE={
  id:'aws_service_user_subscriptions_read',label:'Inspect an existing user-subscription instance (SDK)',
  description:'Prepare an exact instance listing request offline. An explicit future owner-run command reads existing subscription-instance metadata; no user records, purchases or directory changes.',emits:[],
  inputs:[
    {id:'aws_region',label:'Existing subscription region',control:'select',blankLabel:'Choose a commercial region',options:USER_SUBSCRIPTION_REGIONS.map(value=>({value,label:value}))},
    {id:'account',label:'Expected querying and instance-owner account',control:'text'},
    {id:'instance',label:'Exact existing subscription EC2 instance ID',control:'text'},
    {id:'directory',label:'Expected existing AWS Managed Microsoft AD directory ID',control:'text'},
    {id:'approved',label:'Exact metadata scope and local retention reviewed',control:'select',default:'false',options:[{value:'false',label:'Not reviewed'},{value:'true',label:'Reviewed account, instance, directory and retention'}]},
  ],
  build(values)                                                 {
    const findings          =[],text=(key       )=>typeof values[key]==='string'?values[key]          :'';
    const region=text('aws_region'),account=text('account'),instance=text('instance'),directory=text('directory');
    if(!USER_SUBSCRIPTION_REGIONS.some(v=>v===region))findings.push(error('aws.user-subscriptions.region','Choose one reviewed US commercial subscription region.'));
    if(!/^\d{12}$/.test(account))findings.push(error('aws.user-subscriptions.account','Use the exact expected 12-digit account.'));
    if(!/^i-(?:[0-9a-f]{8}|[0-9a-f]{17})$/.test(instance))findings.push(error('aws.user-subscriptions.instance','Use one exact existing EC2 instance ID.'));
    if(!/^d-[0-9a-f]{10}$/.test(directory))findings.push(error('aws.user-subscriptions.directory','Use the existing AWS Managed Microsoft AD directory ID. Self-managed directory verification is outside this reader.'));
    if(text('approved')!=='true')findings.push(error('aws.user-subscriptions.approval','Review the exact scope, metadata disclosure and retention before export.'));
    if(findings.length)return{files:{},findings};
    const config={region,account,instance,directory,ownerScopeReviewed:true,authorizationGranted:false,independentlyVerified:false};
    const request={Filters:[{Attribute:'InstanceId',Operation:'eq',Value:instance}],MaxResults:100};
    return{files:{'USER-SUBSCRIPTIONS-CONFIG.json':JSON.stringify(config,null,2)+'\n','LIST-INSTANCES-REQUEST.json':JSON.stringify(request,null,2)+'\n','READ-USER-SUBSCRIPTIONS.py':userSubscriptionsProgram,'SERVICE-SETUP.md':userSubscriptionsGuide,'requirements.txt':'boto3>=1.44.12,<2\n'},findings};
  },
}                             ;
