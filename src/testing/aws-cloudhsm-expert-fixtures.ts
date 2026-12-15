import type{BlueprintValues}from'../kit/blueprint.ts';
export const CLOUDHSM_RAW_FIXTURES:Readonly<Record<string,BlueprintValues>>={
 aws_cloudhsm_v2_cluster:{'p.region':'us-east-1','p.allowed_account_ids':'123456789012','r.hsm_type':'hsm2m.medium','r.subnet_ids':'subnet-0123456789abcdef0, subnet-0123456789abcdef1','r.mode':'FIPS'},
 aws_cloudhsm_v2_hsm:{'p.region':'us-east-1','p.allowed_account_ids':'123456789012','r.cluster_id':'cluster-123456789ab','r.subnet_id':'subnet-0123456789abcdef0'}
};
export const CLOUDHSM_NATIVE_FIXTURE:BlueprintValues={HsmType:'hsm2m.medium',SubnetIds:'["subnet-0123456789abcdef0","subnet-0123456789abcdef1"]',Mode:'FIPS',NetworkType:'IPV4',BackupRetentionPolicy:'{"Type":"DAYS","Value":"90"}'};
