import type{Database}from'../multicloud/plan/types.ts';import{AWS_DB_INSTANCE_CLASS_GROUPS}from'../kit/sizes-data.ts';
export const NEW_MARIADB_DEFAULTS={edition:'community',version:'mariadb-11.4',licence:'community'}as const;
export const NEW_MARIADB_RDS_VERSION='11.4';
const known=new Set(Object.values(AWS_DB_INSTANCE_CLASS_GROUPS).flatMap(v=>v.split(',')));
export const newMariaDbClassAllowed=(value:string)=>known.has(value)&&/^db\.[mr]7i\./.test(value);
export const newMariaDbMaxStorage=(allocated:number):number|undefined=>allocated+Math.ceil(allocated*.1)<=65536?Math.min(65536,allocated*2):undefined;
/** Called only after exact owned-new/same-engine recognition by the normal Load path. */
export function newMariaDbRetainedChoices(fresh:Database,old:Database):Partial<Database>{if(fresh.engine!=='mariadb'||old.engine!=='mariadb')return{};const e=new Set(old.edited??[]);return{...(e.has('engine')||e.has('licence')?{licence:old.licence}:{}),...(e.has('features')?{features:old.features}:{}),...(e.has('dr')?{dr:old.dr}:{})};}
