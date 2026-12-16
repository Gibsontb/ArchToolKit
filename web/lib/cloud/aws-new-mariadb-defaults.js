                                                       import{AWS_DB_INSTANCE_CLASS_GROUPS}from'../kit/sizes-data.js';
export const NEW_MARIADB_DEFAULTS={edition:'community',version:'mariadb-11.4',licence:'community'}        ;
export const NEW_MARIADB_RDS_VERSION='11.4';
const known=new Set(Object.values(AWS_DB_INSTANCE_CLASS_GROUPS).flatMap(v=>v.split(',')));
export const newMariaDbClassAllowed=(value       )=>known.has(value)&&/^db\.[mr]7i\./.test(value);
export const newMariaDbMaxStorage=(allocated       )                 =>allocated+Math.ceil(allocated*.1)<=65536?Math.min(65536,allocated*2):undefined;
/** Called only after exact owned-new/same-engine recognition by the normal Load path. */
export function newMariaDbRetainedChoices(fresh         ,old         )                  {if(fresh.engine!=='mariadb'||old.engine!=='mariadb')return{};const e=new Set(old.edited??[]);return{...(e.has('engine')||e.has('licence')?{licence:old.licence}:{}),...(e.has('features')?{features:old.features}:{}),...(e.has('dr')?{dr:old.dr}:{})};}
