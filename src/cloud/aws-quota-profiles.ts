/** Reviewed 2026-11-25 against each console link in the EC2 documentation table.
 * https://docs.aws.amazon.com/ec2/latest/instancetypes/ec2-instance-quotas.html
 * These are regional vCPU quotas, not Dedicated Host counts or capacity reservations.
 */
export const EC2_QUOTA_PROFILES={
  ondemand:{code:'L-1216C47A',label:'On-Demand — Standard (A/C/D/H/I/M/R/T/Z) vCPUs'},
  'ondemand-dl':{code:'L-6E869C2A',label:'On-Demand — DL vCPUs'},
  'ondemand-f':{code:'L-74FC7D96',label:'On-Demand — F vCPUs'},
  'ondemand-gvt':{code:'L-DB2E81BA',label:'On-Demand — G and VT vCPUs'},
  'ondemand-hpc':{code:'L-F7808C92',label:'On-Demand — HPC vCPUs'},
  'ondemand-high-memory':{code:'L-43DA4232',label:'On-Demand — High Memory vCPUs'},
  'ondemand-inf':{code:'L-1945791B',label:'On-Demand — Inf vCPUs'},
  'ondemand-p':{code:'L-417A185B',label:'On-Demand — P vCPUs'},
  'ondemand-trn':{code:'L-2C3B7624',label:'On-Demand — Trn vCPUs'},
  'ondemand-x':{code:'L-7295265B',label:'On-Demand — X vCPUs'},
  spot:{code:'L-34B43A08',label:'Spot — Standard (A/C/D/H/I/M/R/T/Z) vCPUs'},
  'spot-dl':{code:'L-85EED4F7',label:'Spot — DL vCPUs'},
  'spot-f':{code:'L-88CF9481',label:'Spot — F vCPUs'},
  'spot-gvt':{code:'L-3819A6DF',label:'Spot — G and VT vCPUs'},
  'spot-inf':{code:'L-B5D1601B',label:'Spot — Inf vCPUs'},
  'spot-p':{code:'L-7212CCBC',label:'Spot — P vCPUs'},
  'spot-trn':{code:'L-6B0D517C',label:'Spot — Trn vCPUs'},
  'spot-x':{code:'L-E3A00192',label:'Spot — X vCPUs'},
}as const;
