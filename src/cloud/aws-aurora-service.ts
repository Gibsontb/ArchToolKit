import { error, type Finding } from '../core/findings.ts';
import type { Blueprint } from '../kit/blueprint.ts';
import { blk, dat, output, res, x } from '../terraform/blueprints/migration/common.ts';
import { awsServiceModule, awsServicePartition, awsServiceRegion } from './aws-service-module.ts';

export const AWS_AURORA_SERVICE = {
  id: 'aws_service_aurora', label: 'Set up a private Aurora database cluster',
  description: 'Create encrypted Aurora PostgreSQL or MySQL with managed credentials, backups and provisioned or Serverless v2 instances.',
  emits: ['aws_db_subnet_group', 'aws_rds_cluster', 'aws_rds_cluster_instance'],
  inputs: [
    awsServiceRegion,
    { id: 'name', label: 'Cluster identifier', control: 'text' },
    { id: 'engine', label: 'Database engine', control: 'select', default: 'aurora-postgresql', options: [{ value: 'aurora-postgresql', label: 'Aurora PostgreSQL' }, { value: 'aurora-mysql', label: 'Aurora MySQL' }] },
    { id: 'version', label: 'Engine version', control: 'text', hint: 'A version offered in this region for the selected engine, capacity mode and instance type.' },
    { id: 'capacity', label: 'Instance capacity', control: 'select', default: 'provisioned', options: [{ value: 'provisioned', label: 'Provisioned instances' }, { value: 'serverless', label: 'Serverless v2 instances' }] },
    { id: 'instance_class', label: 'DB instance class', control: 'combo', default: 'db.r6g.large', options: ['db.r6g.large', 'db.r6g.xlarge', 'db.r7g.large', 'db.r7g.xlarge', 'db.t4g.medium'].map(value => ({ value, label: value })), showWhen: { input: 'capacity', equals: ['provisioned'] } },
    { id: 'min_acu', label: 'Minimum capacity per instance (ACUs)', control: 'number', default: 0.5, min: 0, max: 256, showWhen: { input: 'capacity', equals: ['serverless'] },hint:'Zero enables auto-pause only on supported engine/platform versions. Confirm the exact regional range before deployment.' },
    { id: 'max_acu', label: 'Maximum capacity per instance (ACUs)', control: 'number', default: 16, min: 1, max: 256, showWhen: { input: 'capacity', equals: ['serverless'] },hint:'This Terraform recipe supports up to256ACUs. Engine/platform versions can impose a lower limit.' },
    { id: 'pause_seconds',label:'Auto-pause idle interval (seconds)',control:'number',default:300,min:300,max:86400,showWhen:{input:'capacity',equals:['serverless']},hint:'Applies only when minimum capacity is0; otherwise ignored. Client connections and incompatible features can prevent pausing.' },
    { id: 'instances', label: 'Total DB instances, including the writer', control: 'number', default: 2, min: 1, max: 16, hint: 'Two or more provide a reader for failover. Each Serverless v2 instance has its own capacity range.' },
    { id: 'subnets', label: 'Existing private DB subnet IDs', control: 'text', hint: 'Comma-separated IPv4-capable subnets in one VPC across at least two Availability Zones.' },
    { id: 'groups', label: 'Existing DB security group IDs', control: 'text', hint: 'Comma-separated groups in the subnet VPC. Allow the database port only from approved application and administrator sources.' },
    { id: 'username', label: 'Master username', control: 'text', default: 'dbadmin', hint: 'Up to63characters for PostgreSQL or16for MySQL in this alphanumeric recipe. RDS manages the password; applications need separate least-privilege users.' },
    { id: 'database', label: 'Initial database name', control: 'text', default: 'application' },
    { id: 'retention', label: 'Backup retention (days)', control: 'number', default: 7, min: 1, max: 35 },
    { id: 'storage', label: 'Aurora storage configuration', control: 'select', default: 'aurora', options: [{ value: 'aurora', label: 'Aurora Standard' }, { value: 'aurora-iopt1', label: 'Aurora I/O-Optimized' }] },
    { id: 'kms', label: 'Existing storage KMS key ARN', control: 'text', hint: 'Optional symmetric customer-managed key in the selected region. Blank uses RDS-managed encryption.' },
    { id: 'iam_auth', label: 'Enable IAM database authentication', control: 'toggle', default: false },
  ],
  build(values):ReturnType<typeof awsServiceModule> {
    const findings: Finding[] = [];
    const reject = (path: string, message: string) => findings.push(error('aws.aurora.' + path, message, { path }));
    const location = String(values.aws_region ?? ''), partition = awsServicePartition(location), name = String(values.name ?? ''), engine = String(values.engine ?? ''), version = String(values.version ?? ''), capacity = String(values.capacity ?? '');
    const instanceClass = String(values.instance_class ?? ''), username = String(values.username ?? ''), database = String(values.database ?? ''), storage = String(values.storage ?? ''), kms = String(values.kms ?? '').trim();
    for(const key of ['aws_region','name','engine','version','capacity','username','database','storage','kms','subnets','groups',...(capacity==='provisioned'?['instance_class']:[])])if(values[key]!==undefined&&typeof values[key]!=='string')reject(key,'Enter text or select listed values.');
    if(!awsServiceRegion.options!.some(option=>option.value===location))reject('aws_region','Select a listed region.');
    const iam=values.iam_auth===true||values.iam_auth==='true';
    if(![true,false,'true','false'].includes(values.iam_auth as boolean|string))reject('iam_auth','Select enabled or disabled.');
    const numeric=(key:string)=>['string','number'].includes(typeof values[key])&&String(values[key]).trim()!=='';
    if (!/^[a-z][a-z0-9-]{0,48}[a-z0-9]$/.test(name) || name.includes('--')) reject('name', 'Use 2–50 lowercase letters, numbers or single hyphens, with a letter first and an alphanumeric end.');
    if (!['aurora-postgresql', 'aurora-mysql'].includes(engine)) reject('engine', 'Select an Aurora engine.');
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(version)) reject('version', 'Enter a supported Aurora engine version identifier.');
    if (!['provisioned', 'serverless'].includes(capacity)) reject('capacity', 'Select a capacity mode.');
    if (capacity === 'provisioned' && !/^db\.[a-z][a-z0-9]*\.[a-z0-9]+$/.test(instanceClass)) reject('instance_class', 'Select a compatible regional DB instance class.');
    const minimum = Number(values.min_acu), maximum = Number(values.max_acu);
    if(capacity==='serverless'){
      if(!numeric('min_acu')||!Number.isFinite(minimum)||minimum<0||minimum>256||!Number.isInteger(minimum*2))reject('min_acu','Use minimum0–256ACUs in half steps and confirm engine/platform support.');
      if(!numeric('max_acu')||!Number.isFinite(maximum)||maximum<1||maximum>256||!Number.isInteger(maximum*2))reject('max_acu','Use maximum1–256ACUs in half steps for this provider path; confirm engine/platform support.');
      if(minimum>maximum)reject('min_acu','Minimum capacity cannot exceed maximum capacity.');
    }
    const pause=Number(values.pause_seconds??300);
    if(capacity==='serverless'&&minimum===0&&(values.pause_seconds!==undefined&&!numeric('pause_seconds')||!Number.isSafeInteger(pause)||pause<300||pause>86400))reject('pause_seconds','Use300–86400idle seconds when auto-pause is enabled.');
    const count = Number(values.instances), retention = Number(values.retention);
    if (!numeric('instances')||!Number.isSafeInteger(count) || count < 1 || count > 16) reject('instances', 'Enter 1–16 total DB instances.');
    if (!numeric('retention')||!Number.isSafeInteger(retention) || retention < 1 || retention > 35) reject('retention', 'Enter 1–35 days of backup retention.');
    const usernameMax=engine==='aurora-postgresql'?63:16;
    if (!new RegExp('^[A-Za-z][A-Za-z0-9]{0,'+(usernameMax-1)+'}$').test(username) || username.toLowerCase() === 'rdsadmin') reject('username', 'Use a nonreserved master username of1–'+usernameMax+'letters or numbers, starting with a letter.');
    if (!/^[A-Za-z][A-Za-z0-9]{0,62}$/.test(database)) reject('database', 'Use a database name of 1–63 letters or numbers, starting with a letter.');
    if (!['aurora', 'aurora-iopt1'].includes(storage)) reject('storage', 'Select Aurora Standard or I/O-Optimized storage.');
    const keyMatch=/^arn:([^:]+):kms:([^:]+):\d{12}:key\/(?:[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}|mrk-[a-f0-9]{32})$/.exec(kms);
    if (kms && (!keyMatch||keyMatch[1]!==partition||keyMatch[2]!==location)) reject('kms', 'Use a KMS key ARN in the selected region and partition.');
    const list = (key: string) => [...new Set(String(values[key] ?? '').split(',').map(value => value.trim()).filter(Boolean))];
    const subnets = list('subnets'), groups = list('groups');
    if (subnets.length < 2 || subnets.length > 32 || subnets.some(value => !/^subnet-(?:[a-f0-9]{8}|[a-f0-9]{17})$/.test(value))) reject('subnets', 'Enter 2–32 valid DB subnet IDs.');
    if (!groups.length || groups.length > 5 || groups.some(value => !/^sg-(?:[a-f0-9]{8}|[a-f0-9]{17})$/.test(value))) reject('groups', 'Enter 1–5 valid security group IDs.');
    if(findings.some(f=>f.severity==='error'))return{files:{},findings};
    const result=awsServiceModule(location, [
      dat('aws_subnet', 'selected', { for_each: x('toset(' + JSON.stringify(subnets) + ')'), id: x('each.value') }),
      dat('aws_security_group', 'selected', { for_each: x('toset(' + JSON.stringify(groups) + ')'), id: x('each.value') }),
      dat('aws_rds_orderable_db_instance','selected',{engine,engine_version:version,instance_class:capacity==='serverless'?'db.serverless':instanceClass,...(iam?{supports_iam_database_authentication:true}:{})},[blk('lifecycle',{},[blk('postcondition',{condition:x('alltrue([for subnet in data.aws_subnet.selected : contains(self.availability_zones, subnet.availability_zone)])'),error_message:'Choose subnets in zones offered for this exact regional engine/version/class. Capacity, storage and platform limits still require owner verification.'})])]),
      ...(kms?[dat('aws_kms_key','storage',{key_id:kms},[blk('lifecycle',{},[blk('postcondition',{condition:x('self.arn == '+JSON.stringify(kms)+' && self.enabled && self.key_manager == "CUSTOMER" && self.key_spec == "SYMMETRIC_DEFAULT" && self.key_usage == "ENCRYPT_DECRYPT"'),error_message:'Use the exact enabled customer symmetric encryption key and review its grants/policy.'})])])]:[]),
      res('aws_db_subnet_group', 'configured', { name, subnet_ids: subnets }),
      res('aws_rds_cluster', 'configured', {
        cluster_identifier: name, engine, engine_version: version, engine_mode: 'provisioned', database_name: database, master_username: username, manage_master_user_password: true,
        db_subnet_group_name: x('aws_db_subnet_group.configured.name'), vpc_security_group_ids: groups, storage_encrypted: true, storage_type: storage,
        ...(kms ? { kms_key_id: kms } : {}), backup_retention_period: retention, deletion_protection: true, skip_final_snapshot: false, final_snapshot_identifier: name + '-final', iam_database_authentication_enabled: iam, apply_immediately: false,
      }, [
        ...(capacity === 'serverless' ? [blk('serverlessv2_scaling_configuration', { min_capacity: minimum, max_capacity: maximum,...(minimum===0?{seconds_until_auto_pause:pause}:{}) })] : []),
        blk('lifecycle', { prevent_destroy: true }, [blk('precondition', { condition: x('length(toset(concat([for subnet in data.aws_subnet.selected : subnet.vpc_id], [for group in data.aws_security_group.selected : group.vpc_id]))) == 1 && length(toset([for subnet in data.aws_subnet.selected : subnet.availability_zone_id])) >= 2 && alltrue([for subnet in data.aws_subnet.selected : !subnet.ipv6_native && subnet.available_ip_address_count > 0])'), error_message: 'Use IPv4-capable DB subnets with free addresses across at least two AZs and security groups in one VPC. Reserve maintenance/failover capacity separately.' })]),
      ]),
      res('aws_rds_cluster_instance', 'configured', {
        count, identifier: x('"' + name + '-${count.index + 1}"'), cluster_identifier: x('aws_rds_cluster.configured.id'), engine, engine_version: x('aws_rds_cluster.configured.engine_version'),
        instance_class: capacity === 'serverless' ? 'db.serverless' : instanceClass, db_subnet_group_name: x('aws_db_subnet_group.configured.name'), publicly_accessible: false,
        availability_zone: x('element(distinct([for subnet in data.aws_subnet.selected : subnet.availability_zone]), count.index)'), promotion_tier: x('count.index'), auto_minor_version_upgrade: true, apply_immediately: false,
      }),
      output('writer_endpoint', 'aws_rds_cluster.configured.endpoint'), output('reader_endpoint', 'aws_rds_cluster.configured.reader_endpoint'), output('master_secret_arn', 'aws_rds_cluster.configured.master_user_secret[0].secret_arn'),
    ], `# Private Aurora PostgreSQL or MySQL

## Prepare
Confirm the exact engine version, instance class or Serverless v2 capacity range and storage mode are supported together in the selected region. Review extension/SQL compatibility and licensing before migration. Prepare private DB subnets, approved client connectivity, security rules and storage KMS permissions. RDS creates and manages the master credential in Secrets Manager; grant approved administrators access to its metadata and secret separately. No password is entered or exported.

## Implement
Run powershell -NoProfile -ExecutionPolicy Bypass -File CHECK-CAPACITY.ps1 through the approved operator environment first. It reads the exact regional engine version and checks reported ServerlessV2FeaturesSupport bounds when using Serverless v2; it makes no database changes. No metadata means no capacity approval. Terraform separately looks up the exact regional engine/version/class and optional IAM-authentication support, verifies selected zones and reads an optional customer key. The engine/platform's actual minimum/maximum and storage compatibility still require review; an orderable class alone is not proof of all features.

Run terraform init, terraform validate and terraform plan -out=service.tfplan. Review engine/version, the total writer-plus-reader count, private networking, encryption, backup retention and deletion protection. Serverless v2 uses provisioned engine mode with db.serverless instances and a capacity range per instance. Apply the saved plan. Two instances in distinct AZs provide a failover reader; one instance does not. Provision schema and least-privilege application users through the approved database deployment process.

This Terraform recipe permits minimum0–256 and maximum1–256ACUs in half steps; defaults remain0.5/16. Minimum0 enables auto-pause on supporting versions, with300–86400idle seconds. Nonzero minimum omits the pause interval. AWS documents higher capacities for some newer PostgreSQL engine/platform versions, but the locally qualified AWS5.100 and6.74 provider path caps this field at256; larger capacities require a separately qualified provider/API workflow. Do not treat256as a service-wide limit or assume every engine supports it. Review actual post-deployment platform/capacity metadata, connection pools, features that prevent pausing, resume latency and reader promotion tiers0/1 versus2–15. Paused compute does not eliminate storage, backup, secret or other charges.

## Verify
Wait for the cluster and all instances to become available. Retrieve the managed credential only through an authorized secure workflow. Connect over verified TLS from an approved client, test writes through writer_endpoint and suitable reads through reader_endpoint. Test application queries, failover, backup restoration and point-in-time recovery in an isolated environment. Enabling IAM authentication does not create database users or grant rds-db:connect permissions; configure those separately.

## Recovery
Keep the source database intact until application/data validation and cutover sign-off. Restore a snapshot or point in time into a separate compatible cluster, then validate before switching connections. Engine downgrades are not a rollback mechanism. Deletion protection and Terraform prevent_destroy require explicit reviewed changes before retirement. Before eventual deletion, choose an unused final snapshot identifier; the generated initial value is the cluster name followed by -final. Global databases, existing snapshots, replicas across regions and Serverless v1 use their corresponding existing builders.

## Cost and data authorization
Model each writer/reader's provisioned hours or actual ACU usage, Standard versus I/O-Optimized storage/I/O, backup excess, KMS, managed credentials, monitoring and network transfer in the separate TCO module. Instance count and maximumACUs do not imply average usage or guaranteed savings. Storage encryption does not select the managed secret's key. Reserve subnet addresses for every instance and maintenance/failover, and verify routes, security rules, effective key grants and TLS separately from metadata checks.

For civilian, DoD and State databases, record classification, approved source/cluster/client/backup/secret/key/log boundaries, operators and exact regional offering authorization. Verify applicable agency product approvals/exceptions, CDM, STIG/SRG, validated cryptographic modules/modes and DoDIN evidence. Private addresses, encryption or local validation do not establish an ATO or classified-hosting approval. This generator reads no actual schema, rows, passwords, backup content or AWS metadata and starts no migration or database operations.

https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.create.html
https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.requirements.html
https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2-auto-pause.html
`, findings);
    const check=[
      "$ErrorActionPreference = 'Stop'",
      "$raw = aws rds describe-db-engine-versions --engine '"+engine+"' --engine-version '"+version+"' --region '"+location+"' --output json --no-cli-pager",
      "if ($LASTEXITCODE -ne 0) { throw 'Regional engine metadata request failed; no database action performed.' }",
      '$response = ($raw -join [Environment]::NewLine) | ConvertFrom-Json; $versions = @($response.DBEngineVersions)',
      "if ($versions.Count -ne 1 -or $versions[0].Engine -ne '"+engine+"' -or $versions[0].EngineVersion -ne '"+version+"' -or $versions[0].Status -ne 'available') { throw 'Require the exact available regional engine version.' }",
      ...(capacity==='serverless'?[
        '$range = $versions[0].ServerlessV2FeaturesSupport',
        "if ($null -eq $range -or $null -eq $range.MinCapacity -or $null -eq $range.MaxCapacity) { throw 'No supported capacity range returned; do not assume feature compatibility.' }",
        '$serviceMin = 0.0; $serviceMax = 0.0',
        "if (-not [double]::TryParse([string]$range.MinCapacity,[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$serviceMin) -or -not [double]::TryParse([string]$range.MaxCapacity,[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$serviceMax) -or [double]::IsNaN($serviceMin) -or [double]::IsNaN($serviceMax) -or [double]::IsInfinity($serviceMin) -or [double]::IsInfinity($serviceMax) -or $serviceMin -lt 0 -or $serviceMax -lt $serviceMin) { throw 'Invalid engine capacity metadata; do not assume feature compatibility.' }",
        'if ($serviceMin -gt '+minimum+' -or $serviceMax -lt '+maximum+") { throw 'Requested capacity is outside the engine-supported range.' }",
      ]:[]),
      "Write-Host 'Exact regional engine metadata checked; verify actual platform, storage/class, quotas, network, permissions and restore plan separately. No database action performed.'",
    ].join('\n')+'\n';
    return{...result,files:{...result.files,'CHECK-CAPACITY.ps1':check}};
  },
} satisfies Blueprint;
