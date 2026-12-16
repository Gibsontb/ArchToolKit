/** Finite new-service intent; exact regional release update remains an owner runtime input. */
export const NEW_ORACLE_DEFAULTS={edition:'oracle-se2',version:'oracle-19c',licence:'li'}as const;
export const NEW_ORACLE_CLASSES=['db.m7i.large','db.m7i.xlarge','db.m7i.2xlarge','db.m7i.4xlarge','db.r7i.large','db.r7i.xlarge','db.r7i.2xlarge','db.r7i.4xlarge']as const;
export const newOracleClassAllowed=(value:string)=>NEW_ORACLE_CLASSES.some(c=>c===value);
