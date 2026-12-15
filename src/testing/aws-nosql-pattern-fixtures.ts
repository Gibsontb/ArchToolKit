import type{BlueprintValues}from'../kit/blueprint.ts';
export const AWS_NOSQL_PATTERN_FIXTURES:Readonly<Record<'mongodb'|'cassandra',BlueprintValues>>={
 mongodb:{app:'reviewed-nosql',component:'database',criticality:'tier1',owner:'ApplicationOwner',cost_centre:'Synthetic',network:'prod',engine:'mongodb',keyspaces:'shop ledger',instance_class:'db.r7g.large',landing_zone_source:'variables'},
 cassandra:{app:'reviewed-nosql',component:'database',criticality:'tier1',owner:'ApplicationOwner',cost_centre:'Synthetic',network:'prod',engine:'cassandra',keyspaces:'shop ledger',instance_class:'db.r7g.large',landing_zone_source:'variables'}
};
