import type { Blueprint } from '../kit/blueprint.ts';
import { error, type Finding } from '../core/findings.ts';
import { migrationHubHomeGuide, migrationHubHomeProgram } from './aws-migrationhub-home-files.ts';
export const MIGRATION_HUB_HOME_REGIONS=['us-east-1','us-west-2'] as const;
export const AWS_MIGRATION_HUB_HOME_SERVICE={
  id:'aws_service_migrationhub_home_read',label:'Verify an existing Migration Hub home region (SDK)',
  description:'Offline request preparation and explicit owner-run GetHomeRegion only, for eligible existing customers before retirement March 31, 2027. No home-region creation or discovery collection.',emits:[],
  inputs:[
    {id:'service_existing_customer',label:'Owner declares this account already has Migration Hub access',control:'toggle',default:false,hint:'Declaration only; does not enable access or grant authorization. New customers have been closed since November 7, 2025.'},
    {id:'aws_region',label:'Expected existing home region and request endpoint',control:'select',blankLabel:'Choose the existing region',options:MIGRATION_HUB_HOME_REGIONS.map(value=>({value,label:value}))},
    {id:'account',label:'Expected querying account',control:'text'},
    {id:'reviewed',label:'Metadata scope, retirement and retention reviewed',control:'select',default:'false',options:[{value:'false',label:'Not reviewed'},{value:'true',label:'Owner declaration recorded'}]},
  ],
  build(values):{files:Record<string,string>;findings:Finding[]}{
    const region=values.aws_region,account=values.account,findings:Finding[]=[];
    if(values.service_existing_customer!==true&&values.service_existing_customer!=='true')findings.push(error('aws.migrationhub-home.existing','Declare and independently verify preexisting Migration Hub access before export.'));
    if(typeof region!=='string'||!MIGRATION_HUB_HOME_REGIONS.some(v=>v===region))findings.push(error('aws.migrationhub-home.region','Choose the exact existing home region in the finite commercial scope.'));
    if(typeof account!=='string'||!/^\d{12}$/.test(account))findings.push(error('aws.migrationhub-home.account','Use the exact expected 12-digit querying account.'));
    if(values.reviewed!=='true')findings.push(error('aws.migrationhub-home.review','Review metadata handling, existing access and service retirement.'));
    if(findings.length)return{files:{},findings};
    return{files:{'HOME-REGION-CONFIG.json':JSON.stringify({region,expectedHomeRegion:region,account,existingCustomerDeclared:true,ownerScopeReviewed:true,authorizationGranted:false,independentlyVerified:false,executeBefore:'2027-03-31'},null,2)+'\n','GET-HOME-REGION-REQUEST.json':'{}\n','READ-HOME-REGION.py':migrationHubHomeProgram,'SERVICE-SETUP.md':migrationHubHomeGuide,'requirements.txt':'boto3>=1.44.12,<2\n'},findings};
  },
} as const satisfies Blueprint;
