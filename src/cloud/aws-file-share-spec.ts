import type { BlueprintValues } from '../kit/blueprint.ts';
export interface FileShareSpecification {readonly capacityGiB:number;readonly throughputMBps:128;readonly deploymentType:'SINGLE_AZ_2'|'MULTI_AZ_1';readonly multiAz:boolean;}
/** Explicit new-service storage declarations; never a VM/nonproduction ratio. */
export function fileShareSpecification(values:BlueprintValues,criticality:unknown=values.criticality):FileShareSpecification|undefined{
 const tier=criticality===undefined||criticality===''?'tier2':criticality;
 if(!['tier0','tier1','tier2','tier3'].includes(String(tier)))return;
 const raw=values.capacity_gib,capacity=raw===undefined||raw===''?2048:typeof raw==='number'?raw:typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw):NaN;
 if(!Number.isInteger(capacity)||capacity<32||capacity>65536)return;
 const multiAz=tier==='tier0'||tier==='tier1',deploymentType=multiAz?'MULTI_AZ_1':'SINGLE_AZ_2';
 if(values.storage_type!==undefined&&values.storage_type!==''&&values.storage_type!=='SSD'||values.throughput_capacity!==undefined&&values.throughput_capacity!==''&&String(values.throughput_capacity)!=='128'||values.deployment_type!==undefined&&values.deployment_type!==''&&values.deployment_type!==deploymentType||values.preferred_subnet_id!==undefined&&values.preferred_subnet_id!=='')return;
 return{capacityGiB:capacity,throughputMBps:128,deploymentType,multiAz};
}
