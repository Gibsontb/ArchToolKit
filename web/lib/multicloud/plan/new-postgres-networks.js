import{error,            }from'../../core/findings.js';
import{parseDbs}from'../../terraform/blueprints/migration/common.js';
                                                                                                        
/** Check the actual environment-transformed DB grid against the current Foundation keys. No inferred networks. */
export function newPostgresNetworkFindings(stacks                            ,design             ,allowSqlServer=false,allowMariaDb=false,allowOracle=false)          {
 const findings          =[],aws=design.platforms.filter(p=>p.platform==='aws');
 for(const stack of stacks.filter(s=>s.platform==='aws')){
  const rows=stack.items.filter(i=>(i.blueprintId==='aws_mig_databases'||allowOracle&&i.blueprintId==='aws_new_rds_oracle19_se2'||allowSqlServer&&i.blueprintId==='aws_new_rds_sqlserver_standard'||allowMariaDb&&i.blueprintId==='aws_new_rds_mariadb114')).flatMap(i=>parseDbs(String(i.values.databases??''),findings));
  if(!rows.length)findings.push(error('project.new-postgresql.network',`${stack.env}: no actual managed RDS target rows were generated; application deployment is withheld.`,{path:stack.folder}));
  for(const row of rows){const networks=aws.flatMap(p=>p.networks).filter(n=>n.name===row.network),network=networks[0],dbSubnets=network?.subnets.filter(s=>s.tier==='db'&&s.cidr&&s.zone)??[],zones=new Set(dbSubnets.map(s=>s.zone));
   if(row.service!=='aws-rds'||!['postgres','mysql',...(allowSqlServer?['sqlserver-se']:[]),...(allowMariaDb?['mariadb']:[]),...(allowOracle?['oracle-se2']:[])].includes(row.engine)||networks.length!==1||zones.size<2)findings.push(error('project.new-postgresql.network',`${stack.env} RDS target ${row.name} requires its exact Foundation network "${row.network}" and DB subnets in at least two distinct Availability Zones. Add or correct those network/subnet rows; application Terraform and deployment manifests are withheld instead of referencing missing Foundation keys.`,{path:'net:aws:'+row.network}));
  }
 }
 return findings;
}

