/** Initial finite managed Standard2022 contract; not a whole SQL Server catalog. */
export const NEW_SQLSERVER_VERSION='16.00.4185.3.v1';
export const NEW_SQLSERVER_CLASSES:readonly string[]=['db.m7i.xlarge','db.m7i.2xlarge','db.m7i.4xlarge','db.r7i.xlarge','db.r7i.2xlarge','db.r7i.4xlarge'];
/** Floor computed two-vCPU shapes only; explicit owner overrides are validated separately. */
export const newSqlServerComputedClass=(value:string):string|undefined=>NEW_SQLSERVER_CLASSES.includes(value)?value:['db.m7i.large','db.r7i.large'].includes(value)?value.replace('.large','.xlarge'):undefined;
/** RDS requires at least10% headroom to enable autoscaling; near the limit leave it disabled. */
export function newSqlServerMaxStorage(allocated:number):number|undefined{return allocated+Math.ceil(allocated*.1)<=16384?Math.min(16384,allocated*2):undefined;}
