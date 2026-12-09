import{AWS_MGN_BOOTSTRAP_SERVICE}from'../cloud/aws-mgn-bootstrap-service.ts';
import{emptyInventory,type InventoryVm}from'../vmware/inventory.ts';
import{emptyPlan}from'../multicloud/plan/store.ts';
import{defaultExecution}from'../multicloud/plan/options.ts';
import type{Plan,Workload,PlanDecision,TargetDesign}from'../multicloud/plan/types.ts';
import{mgnBindingSha256,type MgnBindingContext,type MgnBindingInput}from'../vmware/aws-mgn-binding.ts';

export async function mgnBindingFixture(region:'us-east-1'|'us-west-2'='us-east-1'){
 const account='123456789012';
 const bios=['11111111-2222-3333-4444-555555555555','22222222-3333-4444-5555-666666666666'];
 const vms:InventoryVm[]=bios.map((smbiosUuid,i)=>({name:'same-name',vcenter:'vc-'+i,uuid:'instance-'+i,smbiosUuid,powerState:'poweredOn',vcpu:2,memoryGib:8,provisionedGib:10,rdmGib:0,guestOs:i?'Microsoft Windows Server 2022':'Ubuntu 22.04'}));
 const inventory={...emptyInventory(),vms};
 const workloads:Workload[]=vms.map((vm,i)=>({id:'workload-'+i,name:vm.name,app:'shop',env:'prod',role:'app',os:i?'win-2022':'rhel-9',vcpu:2,ramGib:8,disksGib:[10],criticality:'tier2',rpo:'4h',rto:'4h',licence:'li',dependsOn:[],source:'estate',sourceUid:'vc-'+i+'|uuid:instance-'+i,origin:'vsphere'}));
 const plan:Plan={...emptyPlan('MGN binding fixture','2026-12-05T00:00:00Z'),id:'binding-plan-0001',workloads,execution:{...defaultExecution(),mgn:{replication:'agent',serverType:'t3.small',bandwidthMbps:0,ip:'IPV4'}}};
 const chosen={platform:'aws' as const,score:10,hits:[]};
 const decision:PlanDecision={engineVersion:'fixture',platforms:['aws'],subsetScores:[],items:Object.fromEntries(workloads.map(w=>[w.id,{id:w.id,kind:'workload',disposition:'rehost',method:'replicate',options:[chosen],chosen,pinned:false,margin:5,findings:[]}])),findings:[]};
 const design:TargetDesign={platforms:[{platform:'aws',prefix:'mig',region,scope:account,networks:[],bastion:'none',logRetentionDays:90,compute:[],databases:[],connectivity:[],identity:{strategy:'none',dcNames:[]},backup:{tiers:[]},overrides:{}}],findings:[]};
 const context:MgnBindingContext={plan,decision,design,waves:[{n:1,apps:['shop'],items:workloads.map(w=>({id:w.id,name:w.name,kind:'workload'}))}]};
 const inputs:MgnBindingInput[]=[];
 for(let i=0;i<2;i++){
  const built=AWS_MGN_BOOTSTRAP_SERVICE.build({aws_region:region,account,os:i?'WINDOWS':'LINUX',disk_scope:'NONE_CONFIRMED',os_release:i?'Microsoft Windows Server 2022 Standard':'Ubuntu 22.04.5 LTS',bios_uuid:bios[i]!,hostname:'synthetic-vm',user_id:'reviewed-source-'+i,installer_sha512:'a'.repeat(128),disks:JSON.stringify([{deviceName:i?'disk0':'/dev/sda',bytes:10737418240,isBootDisk:true}]),staging:'subnet-0123456789abcdef0',groups:'["sg-0123456789abcdef0"]',kms:'arn:aws:kms:'+region+':'+account+':key/11111111-2222-3333-4444-555555555555',authorization:'Synthetic owner decision TEST-'+i,approved:'true'});
  if(built.findings.length)throw Error('Invalid binding fixture');const config=built.files['BOOTSTRAP-CONFIG.json']!,c=JSON.parse(config),sourceServerID='s-'+String(i+1).padStart(17,'0');
  const handoff=JSON.stringify({stage:'handoff',sourceServerID,sourceArn:'arn:aws:mgn:'+region+':'+account+':source-server/'+sourceServerID,biosUuid:c.biosUuid,userProvidedID:c.userId,configSha256:await mgnBindingSha256(config),region,account,observedBeforeActionReplicationState:'CONTINUOUS',readyForPilot:false,readOnly:true,ec2LaunchTemplateID:'lt-'+String(i+1).padStart(17,'0'),nextBuilder:'aws_service_mgn_pilot'},null,2)+'\n';
  inputs.push({config,handoff});
 }
 return{account,region,inventory,context,inputs};
}
