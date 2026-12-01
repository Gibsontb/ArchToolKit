import { error,              } from '../core/findings.js';
import { AWS_GP3_REGIONAL as limits } from '../core/aws-gp3.js';
                                                     
import { quote } from '../terraform/hcl.js';
import { blk, dat, output, res, x } from '../terraform/blueprints/migration/common.js';
import { awsServiceModule, awsServicePartition, awsServiceRegion } from './aws-service-module.js';

export const AWS_EBS_SERVICE = {
  id: 'aws_service_ebs', label: 'Create or restore an encrypted gp3 EBS volume',
  description: 'Create an empty gp3 data volume or restore one owned regional snapshot, optionally attaching the new volume to an existing EC2 instance.',
  emits: ['aws_ebs_volume', 'aws_volume_attachment'],
  inputs: [
    awsServiceRegion,
    { id: 'name', label: 'Volume name', control: 'text' },
    { id: 'source', label: 'Volume source', control:'select',default:'EMPTY',options:[{value:'EMPTY',label:'New empty volume'},{value:'SNAPSHOT',label:'Restore an owned regional snapshot'}] },
    { id:'snapshot',label:'Existing owned snapshot ID',control:'text',showWhen:{input:'source',equals:['SNAPSHOT']},hint:'Completed Standard-tier snapshot in this account and region. Copy/restore archived or cross-region snapshots separately first.' },
    { id: 'subnet', label: 'Existing subnet ID for Availability Zone', control: 'text' },
    { id: 'size', label: 'Volume capacity (GiB)', control: 'number', min: limits.minGiB, max: limits.maxGiB, default: 100 },
    { id: 'iops', label: 'Provisioned IOPS', control: 'number', min: limits.minIops, max: limits.maxIops, default: 3000 },
    { id: 'throughput', label: 'Throughput (MiB/s)', control: 'number', min: limits.minMiBps, max: limits.maxMiBps, default: 125 },
    { id: 'kms', label: 'Existing KMS key ARN', control: 'text', hint: 'Optional. Leave blank for the account’s default EBS encryption key.' },
    { id: 'instance', label: 'Existing EC2 instance ID to attach', control: 'text', hint: 'Optional. Must be in the volume’s Availability Zone.' },
    { id: 'device', label: 'Requested device name', control: 'text', default: '/dev/sdf', hint: 'Nitro Linux guests expose EBS volumes as NVMe devices. Identify the actual device by volume ID.' },
  ],
  build(values)                                     {
    const findings            = [];
    const reject = (path        , message        ) => findings.push(error('aws.ebs.' + path, message, { path }));
    const location = String(values.aws_region ?? '');
    const name = String(values.name ?? '').trim();
    const subnet = String(values.subnet ?? '').trim();
    const instance = String(values.instance ?? '').trim();
    const device = String(values.device ?? '').trim();
    const kms = String(values.kms ?? '').trim();
    const source=String(values.source??'EMPTY'),restore=source==='SNAPSHOT',snapshot=String(values.snapshot??'').trim();
    if(!['EMPTY','SNAPSHOT'].includes(source))reject('source','Select a volume source.');
    if(restore&&!/^snap-(?:[0-9a-f]{8}|[0-9a-f]{17})$/.test(snapshot))reject('snapshot','Enter one owned snapshot ID in the selected region.');
    const size = Number(values.size), iops = Number(values.iops), throughput = Number(values.throughput);
    if (!awsServiceRegion.options .some(option=>option.value===location)) reject('aws_region','Select a supported region.');
    for(const key of ['size','iops','throughput'])if(typeof values[key]!=='number'&&typeof values[key]!=='string'||typeof values[key]==='string'&&!String(values[key]).trim())reject(key,'Enter a numeric value.');
    if (!name || name.length > 256) reject('name', 'Enter a volume name up to 256 characters.');
    if (!/^subnet-(?:[0-9a-f]{8}|[0-9a-f]{17})$/.test(subnet)) reject('subnet', 'Enter an existing subnet ID.');
    if (!Number.isInteger(size) || size < limits.minGiB || size > limits.maxGiB) reject('size', 'Enter 1–65536 GiB for regional gp3.');
    if (!Number.isInteger(iops) || iops < limits.minIops || iops > limits.maxIops || iops > Math.max(limits.minIops,size * limits.iopsPerGiB)) reject('iops', 'Use 3000–80000 IOPS, with at most 500 IOPS/GiB above the baseline.');
    if (!Number.isInteger(throughput) || throughput < limits.minMiBps || throughput > limits.maxMiBps || throughput > iops / 4) reject('throughput', 'Use 125–2000 MiB/s with at least 4 IOPS per MiB/s.');
    if (instance && !/^i-(?:[0-9a-f]{8}|[0-9a-f]{17})$/.test(instance)) reject('instance', 'Enter an existing EC2 instance ID.');
    if (instance && !/^\/dev\/(?:sd|xvd)[f-p]$/.test(device)) reject('device', 'Use an available data device name from /dev/sdf through /dev/sdp, or the xvd equivalents.');
    if (kms) {
      const parsed = /^arn:([^:]+):kms:([^:]+):\d{12}:key\/[A-Za-z0-9-]+$/.exec(kms);
      if (parsed?.[1] !== awsServicePartition(location) || parsed?.[2] !== location) reject('kms', 'Use a key ARN in the selected region and partition.');
    }
    if(findings.length)return{files:{},findings};
    const result=awsServiceModule(location, [
      dat('aws_subnet', 'location', { id: subnet }),
      ...(restore?[dat('aws_caller_identity','current',{}),dat('aws_ebs_snapshot','source',{snapshot_ids:[snapshot],owners:['self'],most_recent:false})]:[]),
      ...(instance ? [dat('aws_instance', 'client', { instance_id: instance })] : []),
      res('aws_ebs_volume', 'configured', {
        availability_zone: x('data.aws_subnet.location.availability_zone'), type: 'gp3', size, iops, throughput,
        encrypted: true, ...(restore?{snapshot_id:x('data.aws_ebs_snapshot.source.id')}:{}),...(kms ? { kms_key_id: kms } : {}), tags: x('{ Name = ' + quote(name) + ' }'),
      }, [
        blk('lifecycle', { prevent_destroy: true }, [blk('precondition',{condition:x('data.aws_subnet.location.outpost_arn == null || data.aws_subnet.location.outpost_arn == ""'),error_message:'This configuration uses regional gp3 limits; select a regional subnet, not an Outposts subnet.'}),...(restore?[blk('precondition',{condition:x('data.aws_ebs_snapshot.source.id == '+quote(snapshot)+' && data.aws_ebs_snapshot.source.owner_id == data.aws_caller_identity.current.account_id && data.aws_ebs_snapshot.source.state == "completed" && data.aws_ebs_snapshot.source.storage_tier == "standard" && (data.aws_ebs_snapshot.source.outpost_arn == null || data.aws_ebs_snapshot.source.outpost_arn == "") && data.aws_ebs_snapshot.source.volume_size <= '+size),error_message:'Use the exact completed, owned Standard-tier regional snapshot and capacity at least its original volume size.'})]:[]),...(instance ? [blk('precondition', {
          condition: x('data.aws_instance.client.availability_zone == data.aws_subnet.location.availability_zone'),
          error_message: 'The instance and EBS volume must be in the same Availability Zone.',
        })] : [])]),
      ]),
      ...(instance ? [res('aws_volume_attachment', 'configured', {
        device_name: device, volume_id: x('aws_ebs_volume.configured.id'), instance_id: instance,
        force_detach: false, stop_instance_before_detaching: false,
      })] : []),
      output('volume_id', 'aws_ebs_volume.configured.id'),
    ], `# gp3 EBS data volume

## Prepare
Confirm available regional gp3 capacity and performance quotas. This regional configuration supports 1–65536 GiB, 3000–80000 IOPS and 125–2000 MiB/s within size/performance ratios. Outposts has lower limits and is blocked by the subnet guard. Select the target subnet's Availability Zone and an available EC2 data-device name. Verify KMS permissions and instance EBS throughput limits; provisioned volume performance does not establish the attached instance's achievable performance. This form creates a new empty volume or restores an owned snapshot into a separate volume, and can attach that new volume to an existing instance. Confirm guest OS support before selecting a device. gp3 does not support Multi-Attach; shared source RDM/LUN semantics need a separate target storage design. Record data-owner and applicable civilian/DoD/State classification, privacy, residency, records and destination/key/log/backup authorization evidence; region and encryption settings do not establish approval.

## Implement
This standalone EBS root requires AWS provider >=6.20.0,<7.0.0 for the current 2000 MiB/s gp3 range. Other toolkit roots retain their own provider requirements. Review provider constraints before combining independently generated roots.

Volume source defaults to a new empty volume. Snapshot mode creates a separate new volume from exactly one completed, owned Standard-tier snapshot in the selected region; it does not replace, modify or delete the snapshot or source volume. Capacity must be at least the snapshot's original volume size. Independently verify snapshot age, application-consistent capture, data-owner approval, key access and recovery point. Cross-account sharing, cross-region copy, archived snapshot retrieval and Outposts snapshots are separate workflows. Snapshot metadata does not establish a consistent or usable application backup. Restored volumes can require initialization before full performance; account for initialization and snapshot costs. Keep original disks and backups until recovery acceptance.

Run terraform init, terraform validate and terraform plan -out=service.tfplan. Review the AWS account, region, Availability Zone, encryption, capacity and performance charges. Apply the saved plan. The volume is protected by prevent_destroy while its configuration remains present.

## Verify
Check describe-volumes and volume-status checks. On the client, identify the device by its EBS volume ID; NVMe names can differ from the requested name. Check for existing filesystem signatures before formatting. Never format a restored snapshot volume. For restored data, first use an approved isolated read-only recovery procedure and handle duplicate filesystem/LVM identifiers before mounting beside its source. Create a filesystem only on the intended new empty device, mount it, and verify permissions, I/O and application behavior. Guest filesystem expansion after increasing capacity is a separate reviewed step. Configure the appropriate backup/snapshot policy separately and test restore.

## Recovery
Stop application I/O and unmount the filesystem before any planned detach. Review the attachment change plan. Restore data from a verified snapshot into a separate volume when needed, then verify before switching the application. Do not force-detach a mounted volume. A restored Terraform state does not restore disk data.

https://docs.aws.amazon.com/ebs/latest/userguide/ebs-volume-types.html
https://docs.aws.amazon.com/ebs/latest/userguide/ebs-using-volumes.html
https://docs.aws.amazon.com/ebs/latest/userguide/general-purpose.html
https://docs.aws.amazon.com/ebs/latest/userguide/ebs-restoring-volume.html
`, findings);
    return {...result,files:{...result.files,'versions.tf':result.files['versions.tf'] .replace('~> 5.0','>= 6.20.0, < 7.0.0')}};
  },
}                    ;
