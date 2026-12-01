import type{Blueprint}from'../kit/blueprint.ts';import{error,type Finding}from'../core/findings.ts';import{blk,dat,x}from'../terraform/blueprints/migration/common.ts';import{awsServiceModule,awsServiceRegion}from'./aws-service-module.ts';import{blockchainQueryGuide,blockchainQueryProgram}from'./aws-blockchain-query-files.ts';
import{blockchainParityProgram,blockchainTargetExample}from'./aws-blockchain-query-parity.ts';
export const AWS_BLOCKCHAIN_QUERY_SERVICE={
 id:'aws_service_blockchain_query_balance',label:'Observe native ETH balance for source migration fixtures (SDK)',description:'Existing AMB Query customers only. Read one Ethereum Mainnet native balance at current or explicit historical time; preserve raw integer/timestamp provenance. No blockchain transactions, fund transfers, node deployment or complete migration.',emits:[],
 inputs:[awsServiceRegion,
  {id:'service_existing_customer',label:'This account already has AMB Query access',control:'toggle',default:false},
  {id:'account',label:'Expected querying account ID',control:'text'},
  {id:'address',label:'Ethereum Mainnet owner address',control:'text',hint:'0x plus40hex characters; never enter private keys, seed phrases or wallet credentials.'},
  {id:'time_mode',label:'Balance observation time',control:'select',default:'current',options:[{value:'current',label:'Current indexed balance'},{value:'historical',label:'Explicit historical UTC instant'}]},
  {id:'at',label:'Historical instant (YYYY-MM-DDTHH:MM:SSZ)',control:'text',showWhen:{input:'time_mode',equals:['historical']}},
  {id:'approved',label:'Owner approved public-address query and retained balance report through US-East1',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved query metadata and retained report'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),region=text('aws_region'),account=text('account'),address=text('address'),mode=text('time_mode'),at=text('at'),findings:Finding[]=[];
  const reject=(key:string,message:string)=>findings.push(error('aws.blockchain-query.'+key,message,{path:key}));
  if(region!=='us-east-1')reject('aws_region','AMB Query uses its documented US-East1 endpoint; this is not AMB Access region selection.');
  if(values.service_existing_customer!==true&&values.service_existing_customer!=='true')reject('service_existing_customer','Verify actual existing AMB Query account access; new customers closed October29,2026.');
  if(!/^\d{12}$/.test(account))reject('account','Use the exact12-digit querying account.');
  if(!/^0x[0-9a-fA-F]{40}$/.test(address))reject('address','Use one Ethereum owner address, not a private key or wallet secret.');
  if(!['current','historical'].includes(mode))reject('time_mode','Select current or explicit historical observation.');
  if(mode==='historical'){
    const time=Date.parse(at);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(at)||!Number.isFinite(time)||time<0||new Date(time).toISOString().replace('.000Z','Z')!==at)reject('at','Use a real UTC whole-second historical instant at or after1970; future times are rejected by the reader.');
  }
  if(values.approved!=='true')reject('approved','Record approval for address/query metadata and retained report.');
  if(findings.length)return{files:{},findings};
  const result=awsServiceModule(region,[blk('provider',{alias:'query',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.query')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong blockchain query account.'})],['verified_query_account'])],blockchainQueryGuide,findings);
  result.files['QUERY-CONFIG.json']=JSON.stringify({region,account,address,network:'ETHEREUM_MAINNET',tokenId:'eth',timeMode:mode,at:mode==='historical'?at:null,existingCustomer:true,approved:true},null,2)+'\n';result.files['BALANCE.py']=blockchainQueryProgram;result.files['COMPARE.py']=blockchainParityProgram;result.files['TARGET-BALANCE.example.json']=blockchainTargetExample;result.files['requirements.txt']='boto3>=1.44.12,<2\n';return result;
 },
}as const satisfies Blueprint;
