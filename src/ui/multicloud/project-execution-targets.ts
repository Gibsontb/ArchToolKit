import{newOracleClassAllowed}from'../../cloud/aws-new-oracle-defaults.ts';
import{newMariaDbClassAllowed}from'../../cloud/aws-new-mariadb-defaults.ts';
import{NEW_SQLSERVER_CLASSES,NEW_SQLSERVER_VERSION}from'../../cloud/aws-new-sqlserver-defaults.ts';
import{ident}from'../../terraform/blueprints/migration/common.ts';
import{topLevelBlocks}from'../../terraform/stack.ts';
import type{ManagedRdsEnvironmentTarget}from'../../multicloud/plan/new-service-infrastructure.ts';
/** Availability is read from the actual generated resource, never inferred from an HA label. */
export function awsNewManagedRdsEnvironmentTargets(databases:readonly{readonly id:string;readonly name:string;readonly ha:string}[],stacks:readonly{readonly platform:string;readonly env:string;readonly dir:string}[],files:Readonly<Record<string,string>>):readonly ManagedRdsEnvironmentTarget[]{
 const roots=stacks.filter(s=>s.platform==='aws');if(!roots.length||new Set(roots.map(s=>s.env)).size!==roots.length||new Set(roots.map(s=>s.dir)).size!==roots.length)throw Error('Managed RDS requires distinct actual environment roots.');
 const targets:ManagedRdsEnvironmentTarget[]=[];
 for(const root of roots){const byLabel=new Map<string,string[]>();for(const block of Object.entries(files).filter(([path])=>path.startsWith(root.dir+'/')&&path.endsWith('.tf')).flatMap(([,text])=>topLevelBlocks(text)))if(block.kind==='resource'&&block.labels[0]==='aws_db_instance'){const label=block.labels[1]!,matches=byLabel.get(label)??[];matches.push(block.text);byLabel.set(label,matches);}
  for(const db of databases){const label=ident(db.name+(root.env==='prod'?'':'-'+root.env)),matches=byLabel.get(label),resource=matches?.[0],flag=resource&&/^\s*multi_az\s*=\s*(true|false)\s*$/m.exec(resource)?.[1];if(matches?.length!==1||!flag||/^\s*replicate_source_db\s*=/m.test(resource!))throw Error('Managed RDS actual availability/resource binding is missing, ambiguous or not source-free.');const multiAz=flag==='true',literal=(key:string)=>new RegExp('^\\s*'+key+'\\s*=\\s*"([^"\\n]+)"','m').exec(resource!)?.[1],sql=literal('engine')==='sqlserver-se';if(sql&&(literal('engine_version')!==NEW_SQLSERVER_VERSION||literal('license_model')!=='license-included'||!NEW_SQLSERVER_CLASSES.includes(literal('instance_class')??'')||/^\s*(db_name|iam_database_authentication_enabled)\s*=/m.test(resource!)))throw Error('Actual SQL Server engine/version/class/licensing or engine-specific attributes differ from the finite creation contract.');const oracle=literal('engine')==='oracle-se2';if(oracle&&(literal('license_model')!=='license-included'||!newOracleClassAllowed(literal('instance_class')??'')||multiAz||literal('ca_cert_identifier')!=='rds-ca-rsa2048-g1'||!/^\s*option_group_name\s*=\s*aws_db_option_group[.]/m.test(resource!)))throw Error('Actual Oracle non-CDB SE2/licensing/TLS/class differs from the finite creation contract.');const maria=literal('engine')==='mariadb';if(maria&&(literal('engine_version')!=='11.4'||literal('license_model')!=='general-public-license'||!newMariaDbClassAllowed(literal('instance_class')??'')||/^\s*iam_database_authentication_enabled\s*=/m.test(resource!)))throw Error('Actual MariaDB attributes differ from finite11.4 GPL creation contract.');targets.push({id:db.id,env:root.env,terraformDir:root.dir,terraformResource:'aws_db_instance.'+label,requestedHa:db.ha,multiAz,managedAvailability:multiAz?'RDS_MULTI_AZ_STANDBY':'SINGLE_AZ',availabilityVerified:false,nativeGroupReplicationConfigured:false,readReplicaConfigured:false,...(oracle?{actualSpecification:{engine:'oracle-se2',version:'19c; exact regional RU required at deployment',instanceClass:literal('instance_class')!,licenseModel:'license-included',storageType:'gp3',allocatedStorageGiB:Number(/^\s*allocated_storage\s*=\s*(\d+)/m.exec(resource!)?.[1]),clientProtocol:'TCPS',clientPort:2484,managedMasterSecret:true}}:sql?{actualSpecification:{engine:'sqlserver-se',version:literal('engine_version')!,instanceClass:literal('instance_class')!,licenseModel:'license-included',storageType:'gp3',allocatedStorageGiB:Number(/^\s*allocated_storage\s*=\s*(\d+)/m.exec(resource!)?.[1]),storageAutoscalingEnabled:/^\s*max_allocated_storage\s*=/m.test(resource!),nativeAvailabilityGroupConfigured:false}}:maria?{actualSpecification:{engine:'mariadb',version:literal('engine_version')!,instanceClass:literal('instance_class')!,licenseModel:'general-public-license',storageType:'gp3',allocatedStorageGiB:Number(/^\s*allocated_storage\s*=\s*(\d+)/m.exec(resource!)?.[1]),iamDatabaseAuthentication:false}}:{})});}
 }return targets;
}
/** Source-free RDS targets: verify actual generated resources in every selected environment. */
export function awsNewPostgresTerraformDirs(databases:readonly{readonly id:string;readonly name:string}[],stacks:readonly{readonly platform:string;readonly env:string;readonly dir:string}[],files:Readonly<Record<string,string>>):Readonly<Record<string,string>>{
 const roots=stacks.filter(s=>s.platform==='aws');if(!roots.length||new Set(roots.map(s=>s.env)).size!==roots.length)throw Error('New managed RDS requires distinct generated AWS application environment roots.');
 for(const root of roots){const blocks=Object.entries(files).filter(([path])=>path.startsWith(root.dir+'/')&&path.endsWith('.tf')).flatMap(([,text])=>topLevelBlocks(text));for(const db of databases){const label=ident(db.name+(root.env==='prod'?'':'-'+root.env));if(!blocks.some(b=>b.kind==='resource'&&b.labels[0]==='aws_db_instance'&&b.labels[1]===label))throw Error('New managed RDS target '+db.id+' is absent from '+root.dir+'; deployment manifest withheld.');}}
 const primary=roots.find(r=>r.env==='prod')??roots[0]!;return Object.fromEntries(databases.map(d=>[d.id,primary.dir]));
}
/** The original target design is the prod baseline; nonprod stacks are altered copies. */
export function awsProjectTerraformDirs(
  workloadIds: readonly string[],
  stacks: readonly { readonly platform: string; readonly env: string; readonly dir: string }[],
  files: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> {
  if (!workloadIds.length) return {};
  const candidates=stacks.filter(stack=>stack.platform==='aws'&&stack.env==='prod');
  if(candidates.length!==1)throw Error('AWS migration execution requires the canonical prod application stack. Nonprod stacks are scaled/suffixed copies and cannot receive the original migration. Include prod; execution files are withheld.');
  const dir=candidates[0]!.dir;
  const compute=Object.entries(files).filter(([path])=>path.startsWith(dir+'/')&&path.endsWith('.tf')).map(([,text])=>text).filter(text=>text.includes('mig_vms'));
  if(!compute.length)throw Error('AWS migration execution requires its generated application compute module; execution files are withheld rather than routed to the landing zone.');
  for(const id of workloadIds)if(!compute.some(text=>text.includes('atk_item = '+JSON.stringify(id))))throw Error('AWS migration workload '+id+' is absent from the canonical application compute module; execution files are withheld.');
  return Object.fromEntries(workloadIds.map(id=>[id,dir]));
}


