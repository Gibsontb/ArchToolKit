import{resourceBlueprint}from'../src/terraform/schema-blueprints.ts';
const snapshot='snap-0123456789abcdef0',volume='vol-0123456789abcdef0';
export const ebsExpertRawCases=[
{id:'default-key',type:'aws_ebs_default_kms_key',values:{'r.key_arn':'arn:aws:kms:us-east-1:123456789012:key/12345678-1234-4234-8234-123456789012',ebs_account_effects_reviewed:'true'}},
{id:'default-encryption',type:'aws_ebs_encryption_by_default',values:{'r.enabled':'true',ebs_account_effects_reviewed:'true'}},
{id:'fast-restore',type:'aws_ebs_fast_snapshot_restore',values:{'r.availability_zone':'us-east-1a','r.snapshot_id':snapshot,ebs_fast_restore_cost_reviewed:'true'}},
{id:'snapshot',type:'aws_ebs_snapshot',values:{'r.volume_id':volume,'r.storage_tier':'standard'}},
{id:'block-public',type:'aws_ebs_snapshot_block_public_access',values:{'r.state':'block-all-sharing',ebs_account_effects_reviewed:'true'}},
{id:'snapshot-copy',type:'aws_ebs_snapshot_copy',values:{'r.source_region':'us-west-2','r.source_snapshot_id':snapshot,'r.encrypted':'true','r.storage_tier':'standard'}},
{id:'snapshot-import',type:'aws_ebs_snapshot_import',values:{'r.disk_container.format':'VMDK','r.disk_container.url':'s3://reviewed-synthetic-bucket/reviewed-image.vmdk'}},
{id:'volume',type:'aws_ebs_volume',values:{'r.availability_zone':'us-east-1a','r.size':'100','r.type':'gp3','r.encrypted':'true'}},
{id:'volume-copy',type:'aws_ebs_volume_copy',values:{'r.source_volume_id':volume,'r.size':'100','r.volume_type':'gp3'}},
{id:'snapshot-permission',type:'aws_snapshot_create_volume_permission',values:{'r.account_id':'210987654321','r.snapshot_id':snapshot,ebs_snapshot_sharing_reviewed:'true'}},
{id:'attachment',type:'aws_volume_attachment',values:{'r.device_name':'/dev/sdf','r.instance_id':'i-0123456789abcdef0','r.volume_id':volume,'r.force_detach':'false','r.stop_instance_before_detaching':'false',ebs_attachment_reviewed:'true'}}
].map(row=>({...row,service:'amazon-elastic-block-store'}));for(const row of ebsExpertRawCases){row.values['p.region']='us-east-1';if(resourceBlueprint(row.type,'res').inputs.some(i=>i.id==='r.region'))row.values['r.region']='us-east-1';}

ebsExpertRawCases.push({...ebsExpertRawCases.find(row=>row.id==='snapshot-import'),id:'snapshot-import-variable',values:{...ebsExpertRawCases.find(row=>row.id==='snapshot-import').values,'r.disk_container.url':'var.signed_image_url'}});
