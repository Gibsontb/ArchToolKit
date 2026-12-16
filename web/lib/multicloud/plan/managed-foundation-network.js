/** Shared managed-component binding to the actual environment-transformed relational DB grid. */
                                                             
                                                              
import{parseGrid,DB_COLUMN_NAMES}from'../../terraform/blueprints/migration/common.js';
                                                            
                                                                                                                                     
export function managedFoundationNetwork(databasePlan     ,root                 ,design             ,minimumZones                                                        )                           {
 if(root.platform!=='aws'||root.env==='dr'||!databasePlan.databases.length)throw Error('Managed components require a non-DR AWS environment and actual relational database scope.');
 const pd=design.platforms.find(p=>p.platform==='aws');if(!pd||design.platforms.length!==1||pd.region!==databasePlan.requirements.regions.aws?.primary)throw Error('Managed components require their current AWS Foundation region.');
 const rows=root.items.filter(i=>i.blueprintId==='aws_mig_databases').flatMap(i=>parseGrid(String(i.values.databases??''),DB_COLUMN_NAMES)),names=[...new Set(rows.map(r=>r.Network))];
 if(rows.length!==databasePlan.databases.length||names.length!==1||!names[0])throw Error('Managed components require one exact network from their actual environment-transformed relational DB rows.');
 const tiers=Object.keys(minimumZones)                          ,eligible=pd.networks.filter(n=>(!n.region||n.region===pd.region)&&n.envs.includes(root.env)&&tiers.every(t=>n.subnets.some(s=>s.tier===t))),selected=eligible.filter(n=>n.name===names[0]);
 if(selected.length!==1)throw Error('The actual relational database network does not identify one matching Foundation network for '+root.env+'.');
 const foundation=selected[0] ;for(const tier of tiers){const count=new Set(foundation.subnets.filter(s=>s.tier===tier&&s.zone&&s.cidr).map(s=>s.zone)).size;if(count<(minimumZones[tier]??1))throw Error('Foundation '+foundation.name+' requires '+minimumZones[tier]+' actual '+tier+' Availability Zones for '+root.env+'.');}
 return{network:names[0],eligibleCount:eligible.length,foundation};
}
export function managedComponentNetwork(selection                           ,override        )       {const value=typeof override==='string'?override.trim():'';if(value&&value!==selection.network||!value&&selection.eligibleCount!==1)throw Error('The component network contradicts its actual relational database, or the environment Foundation choice is ambiguous. Select one exact matching network.');return selection.network;}
