import type {BlueprintInput,BlueprintValues} from '../kit/blueprint.ts';

export const fargateCapacityInputs:readonly BlueprintInput[]=[
 {id:'capacity_mode',label:'Fargate capacity',control:'select',default:'on-demand',options:[{value:'on-demand',label:'On-demand Fargate'},{value:'spot',label:'Fargate Spot — interruption tolerant'},{value:'mixed',label:'Mixed on-demand and Spot'}],hint:'Spot tasks can be interrupted with two minutes notice; capacity and savings are not guaranteed.'},
 {id:'capacity_base',label:'On-demand baseline tasks',control:'number',default:1,min:0,max:100000,showWhen:{input:'capacity_mode',equals:['mixed']}},
 {id:'capacity_on_demand_weight',label:'On-demand weight after baseline',control:'number',default:1,min:0,max:1000,showWhen:{input:'capacity_mode',equals:['mixed']}},
 {id:'capacity_spot_weight',label:'Spot weight after baseline',control:'number',default:1,min:0,max:1000,showWhen:{input:'capacity_mode',equals:['mixed']}},
];
export interface FargateCapacity {readonly mode:'on-demand'|'spot'|'mixed';readonly strategy:readonly {capacity_provider:string;weight:number;base:number}[]}
export function readFargateCapacity(values:BlueprintValues,reject:(path:string,message:string)=>void):FargateCapacity{
 const mode=values.capacity_mode??'on-demand';
 if(mode==='on-demand')return{mode,strategy:[]};
 if(mode==='spot')return{mode,strategy:[{capacity_provider:'FARGATE_SPOT',weight:1,base:0}]};
 if(mode!=='mixed'){reject('capacity_mode','Choose on-demand, Spot or mixed Fargate capacity.');return{mode:'on-demand',strategy:[]};}
 const number=(key:string)=>typeof values[key]==='number'||typeof values[key]==='string'&&String(values[key]).trim()!==''?Number(values[key]):NaN;
 const base=number('capacity_base'),onDemand=number('capacity_on_demand_weight'),spot=number('capacity_spot_weight');
 if(!Number.isSafeInteger(base)||base<0||base>100000)reject('capacity_base','Enter a whole on-demand baseline from 0 through 100000. Verify actual task quotas separately.');
 for(const[key,value]of [['capacity_on_demand_weight',onDemand],['capacity_spot_weight',spot]]as const)if(!Number.isSafeInteger(value)||value<0||value>1000)reject(key,'Enter a whole weight from 0 through 1000.');
 if(onDemand===0&&spot===0)reject('capacity_spot_weight','At least one capacity provider must have a positive weight.');
 return{mode,strategy:[{capacity_provider:'FARGATE',weight:onDemand,base},{capacity_provider:'FARGATE_SPOT',weight:spot,base:0}]};
}
export function fargateCapacityGuide(capacity:FargateCapacity,newCluster:boolean):string{
 if(!capacity.strategy.length)return 'Capacity: on-demand Fargate launch type. No Spot strategy or cluster capacity-provider association is created by this selection.';
 return `## Capacity provider strategy

Selected ${capacity.mode} capacity. Run CAPACITY-CHECK.ps1 before planning/applying. It checks the expected CLI account and managed provider availability${newCluster?'':', plus the exact existing cluster association'}. It does not reserve capacity or prove application health. ${newCluster?'This package associates FARGATE and FARGATE_SPOT only with its newly created cluster; the service uses its explicit strategy. No cluster-wide default strategy is installed.':'The existing cluster must already have the selected providers associated through its owner-managed configuration. This package does not change or take over that cluster association. The Terraform 5.100 cluster data source does not expose capacityProviders; the exported read-only check is required.'}

Only Linux tasks are supported by the Spot/mixed recipe, using Fargate platform 1.4.0. AWS sends a two-minute interruption warning and SIGTERM. Test graceful shutdown, durable checkpoints, task draining, redundancy and replacement before production. New application containers use stopTimeout 120; existing pinned task definitions need their own reviewed shutdown configuration. Spot may be unavailable and does not automatically fall back to on-demand. A mixed strategy satisfies the on-demand baseline first, then uses weights; it does not reserve capacity or guarantee an exact instantaneous cost ratio. Never use Spot-only for a workload that cannot tolerate interruption.

These templates create a service. Switching an already-managed service between launch type and strategy can restart or replace it; inspect the saved Terraform plan and coordinate cutover/recovery. Strategy mode requests a new deployment. Confirm actual regional platform availability, permissions, capacity and service-linked-role behavior. Price the actual on-demand/Spot duration, architecture, CPU/RAM, storage, logs, networking and interruptions separately; no TCO rate or promised saving is injected.

https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-capacity-providers.html
https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_CapacityProviderStrategyItem.html`;
}
export function fargateCapacityPreflight(region:string,account:string,capacity:FargateCapacity,cluster?:string):string{
 const names=capacity.strategy.map(item=>item.capacity_provider),args=names.map(name=>"'"+name+"'").join(',');
 return `$ErrorActionPreference='Stop'
function Read-Metadata([string[]]$Arguments){
 $prior=$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS;$attempts=$env:AWS_MAX_ATTEMPTS
 try{$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true';$env:AWS_MAX_ATTEMPTS='3';$raw=aws @Arguments --region '${region}' --output json --no-cli-pager --cli-connect-timeout 10 --cli-read-timeout 30;if($LASTEXITCODE -ne 0){throw 'Read-only capacity metadata request failed.'};return ([string]::Join([Environment]::NewLine,@($raw))|ConvertFrom-Json)}finally{$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=$prior;$env:AWS_MAX_ATTEMPTS=$attempts}
}
$caller=Read-Metadata @('sts','get-caller-identity')
if($caller.Account -isnot [string] -or $caller.Account -cne '${account}'){throw 'Unexpected operator account.'}
$expected=@(${args})
$metadata=Read-Metadata @('ecs','describe-capacity-providers','--capacity-providers',${args})
if($metadata.failures){throw 'A requested managed capacity provider was not found.'}
foreach($name in $expected){$providerMatches=@($metadata.capacityProviders|Where-Object {$_.name -ceq $name});if($providerMatches.Count -ne 1 -or $providerMatches[0].status -cne 'ACTIVE'){throw ('Expected one ACTIVE managed provider: '+$name)}}
${cluster?`$metadata=Read-Metadata @('ecs','describe-clusters','--clusters','${cluster}')
if($metadata.failures -or @($metadata.clusters).Count -ne 1 -or $metadata.clusters[0].clusterArn -cne '${cluster}' -or $metadata.clusters[0].status -cne 'ACTIVE'){throw 'Expected the exact ACTIVE existing cluster.'}
foreach($name in $expected){if(@($metadata.clusters[0].capacityProviders) -cnotcontains $name){throw ('Existing cluster is not associated with '+$name)}}
`:''}Write-Host 'Expected account and managed capacity metadata checked. No settings changed; capacity is not reserved.'
`;
}
