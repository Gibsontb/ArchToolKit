                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.js';
import {costAnomalyGuide,costAnomalyInspection} from './aws-cost-anomaly-files.js';

export const AWS_COST_ANOMALY_SERVICE={
  id:'aws_service_cost_anomaly_alert',label:'Add alerts to one existing Cost Anomaly monitor',
  description:'Existing commercial billing monitor; new protected alert subscription. Daily/weekly email or individual SNS alerts, with absolute/percentage AND/OR thresholds. No Cost Explorer enrollment, new monitor, topic-policy rewrite or spend remediation. Global us-east-1 standard HTTPS.',
  emits:['aws_ce_anomaly_subscription'],
  inputs:[awsServiceRegion,{id:'account',label:'Expected monitor-owner billing account ID',control:'text'},
    {id:'name',label:'New alert subscription name',control:'text'},
    {id:'monitor',label:'Existing owned anomaly monitor ARN',control:'text'},
    {id:'frequency',label:'Delivery frequency / channel',control:'select',default:'DAILY',options:[{value:'DAILY',label:'Daily email summary'},{value:'WEEKLY',label:'Weekly email summary'},{value:'IMMEDIATE',label:'Individual alerts to an existing SNS topic'}]},
    {id:'emails',label:'Approved email recipients (comma-separated;1–10)',control:'text',showWhen:{input:'frequency',equals:['DAILY','WEEKLY']}},
    {id:'topic',label:'Existing approved encrypted standard SNS topic ARN (us-east-1)',control:'text',showWhen:{input:'frequency',equals:['IMMEDIATE']}},
    {id:'mode',label:'Alert threshold logic',control:'select',default:'and',options:[{value:'absolute',label:'Absolute impact only'},{value:'percentage',label:'Percentage impact only'},{value:'and',label:'Both absolute AND percentage'},{value:'or',label:'Absolute OR percentage'}]},
    {id:'absolute',label:'Total impact threshold (USD)',control:'number',default:100,showWhen:{input:'mode',equals:['absolute','and','or']}},
    {id:'percentage',label:'Total impact percentage threshold (%)',control:'number',default:40,showWhen:{input:'mode',equals:['percentage','and','or']}},
    {id:'approved',label:'Billing/data owner approved monitor scope, recipients, threshold and notification delivery',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved billing alerts and receiving channel'}]},
  ],
  build(values)                                    {
    const text=(key       )=>String(values[key]??'').trim(),findings          =[],reject=(path       ,message       )=>findings.push(error('aws.costanomaly.'+path,message,{path}));
    const region=text('aws_region'),account=text('account'),name=text('name'),monitor=text('monitor'),frequency=text('frequency'),mode=text('mode'),topic=text('topic');
    const emails=Array.isArray(values.emails)?values.emails.map(String).map(s=>s.trim()).filter(Boolean):text('emails').split(/[,\n]/).map(s=>s.trim()).filter(Boolean);
    const emailIdentity=(email       )=>{const at=email.lastIndexOf('@');return email.slice(0,at)+'@'+email.slice(at+1).toLowerCase();};
    if(region!=='us-east-1')reject('aws_region','Cost Explorer uses the commercial global us-east-1 API. No GovCloud or FIPS endpoint is qualified by this workflow.');
    if(!/^\d{12}$/.test(account))reject('account','Enter the12-digit billing account owning the existing monitor.');
    if(!/^[A-Za-z0-9][A-Za-z0-9_-]{2,79}$/.test(name))reject('name','Use3–80 letters/digits/underscores/hyphens without sensitive billing descriptions.');
    if(!new RegExp('^arn:aws:ce::'+account+':anomalymonitor/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$').test(monitor))reject('monitor','Use one existing commercial monitor ARN belonging to this account.');
    if(!['DAILY','WEEKLY','IMMEDIATE'].includes(frequency))reject('frequency','Select daily/weekly email or individual SNS delivery.');
    if(frequency==='IMMEDIATE'){
      if(!new RegExp('^arn:aws:sns:us-east-1:'+account+':[A-Za-z0-9_-]{1,256}$').test(topic))reject('topic','Use one owned standard SNS topic in us-east-1 with reviewed policy, encryption and recipients. FIFO/cross-account topics are not qualified.');
    }else if(emails.length<1||emails.length>10||new Set(emails.map(emailIdentity)).size!==emails.length||emails.some(email=>email.length>254||email.indexOf('@')>64||email.startsWith('.')||email.includes('.@')||! /^[A-Za-z0-9.!#$%&'*+=?^_{}|~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(email)||email.includes('..')))reject('emails','Enter1–10 distinct approved plain email addresses, without display names, malformed local parts or duplicate recipients.');
    if(!['absolute','percentage','and','or'].includes(mode))reject('mode','Select absolute, percentage, AND or OR threshold logic.');
    const dimensions                                                                  ={};
    for(const key of ['absolute','percentage'])if(mode===key||mode==='and'||mode==='or'){
      const raw=text(key),value=Number(raw);
      if(!raw||!Number.isFinite(value)||value<0||value>10000000000)reject(key,'Use an explicit threshold from0 to10,000,000,000. Zero can produce many alerts; approve the volume.');
      dimensions[key]={Key:key==='absolute'?'ANOMALY_TOTAL_IMPACT_ABSOLUTE':'ANOMALY_TOTAL_IMPACT_PERCENTAGE',MatchOptions:['GREATER_THAN_OR_EQUAL'],Values:[String(value)]};
    }
    if(text('approved')!=='true')reject('approved','Record actual billing/data-owner and recipient/channel approval; applying may start sending notifications.');
    const thresholds=Object.values(dimensions).map(d=>blk('dimension',{key:d.Key,match_options:d.MatchOptions,values:d.Values}));
    const expression=mode==='and'||mode==='or'?{[mode==='and'?'And':'Or']:Object.values(dimensions).map(Dimensions=>({Dimensions}))}:{Dimensions:dimensions[mode]};
    const subscribers=frequency==='IMMEDIATE'?[{Type:'SNS',Address:topic}]:emails.map(Address=>({Type:'EMAIL',Address}));
    const result=awsServiceModule(region,[blk('provider',{alias:'billing',region:'us-east-1',use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{}),
      ...(frequency==='IMMEDIATE'?[dat('aws_sns_topic','existing',{name:topic.split(':').at(-1)??''})]:[]),
      res('aws_ce_anomaly_subscription','configured',{provider:x('aws.billing'),name,account_id:account,frequency,monitor_arn_list:[monitor],tags:x(hcl({Name:name}))},[
        ...subscribers.map(s=>blk('subscriber',{type:s.Type,address:s.Address})),
        blk('threshold_expression',{},mode==='and'||mode==='or'?thresholds.map(d=>blk(mode,{},[d])):thresholds),
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)+(frequency==='IMMEDIATE'?' && data.aws_sns_topic.existing.arn == '+JSON.stringify(topic):'')),error_message:'Wrong billing account or receiving SNS topic.'}),
          blk('postcondition',{condition:x('startswith(self.arn, '+JSON.stringify('arn:aws:ce::'+account+':anomalysubscription/')+')'),error_message:'Unexpected anomaly subscription ownership.'}),
        ]),
      ]),output('anomaly_subscription_arn','aws_ce_anomaly_subscription.configured.arn'),
    ],costAnomalyGuide,findings);
    result.files['ANOMALY-CONFIG.json']=JSON.stringify({region,account,name,monitor,frequency,subscribers,expression,...(frequency==='IMMEDIATE'?{topic}:{})},null,2)+'\n';
    result.files['INSPECT.py']=costAnomalyInspection;return result;
  },
}                            ;
