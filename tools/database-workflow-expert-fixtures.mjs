import{resourceBlueprint}from'../src/terraform/schema-blueprints.ts';
const cluster='abcdefghijklmnopqrstuvwx12',machine='arn:aws:states:us-east-1:123456789012:stateMachine:Reviewed',version=machine+':1',role='arn:aws:iam::123456789012:role/ReviewedStates',definition=JSON.stringify({StartAt:'Reviewed',States:{Reviewed:{Type:'Pass',End:true}}});
export const databaseWorkflowRawCases=[
 {id:'keyspace',service:'amazon-keyspaces-for-apache-cassandra',type:'aws_keyspaces_keyspace',values:{'r.name':'reviewed_keyspace'}},
 {id:'keyspaces-table',service:'amazon-keyspaces-for-apache-cassandra',type:'aws_keyspaces_table',values:{'r.keyspace_name':'reviewed_keyspace','r.table_name':'reviewed_table','r.schema_definition.column.name':'id','r.schema_definition.column.type':'text','r.schema_definition.partition_key.name':'id','b.capacity_specification':true,'r.capacity_specification.throughput_mode':'PAY_PER_REQUEST'}},
 {id:'dsql-cluster',service:'amazon-aurora-dsql',type:'aws_dsql_cluster',values:{'r.deletion_protection_enabled':'true','r.force_destroy':'false'}},
 {id:'dsql-peering',service:'amazon-aurora-dsql',type:'aws_dsql_cluster_peering',values:{'r.identifier':cluster,'r.witness_region':'us-east-2','r.clusters':'arn:aws:dsql:us-west-2:123456789012:cluster/zyxwvutsrqponmlkjihgfedcba'}},
 {id:'dsql-policy',service:'amazon-aurora-dsql',type:'aws_dsql_cluster_policy',values:{'r.identifier':cluster,'r.policy':JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Principal:{AWS:'arn:aws:iam::123456789012:role/ReviewedDatabase'},Action:['dsql:DbConnect'],Resource:'arn:aws:dsql:us-east-1:123456789012:cluster/'+cluster}]}),'r.bypass_policy_lockout_safety_check':'false'}},
 {id:'activity',service:'aws-step-functions',type:'aws_sfn_activity',values:{'r.name':'ReviewedActivity','b.encryption_configuration':true,'r.encryption_configuration.type':'AWS_OWNED_KEY'}},
 {id:'alias',service:'aws-step-functions',type:'aws_sfn_alias',values:{'r.name':'ReviewedAlias','r.routing_configuration.state_machine_version_arn':version,'r.routing_configuration.weight':'100',workflow_routing_reviewed:'true'}},
 {id:'state-machine',service:'aws-step-functions',type:'aws_sfn_state_machine',values:{'r.name':'ReviewedStateMachine','r.type':'STANDARD','r.role_arn':role,'r.definition':definition,'b.encryption_configuration':true,'r.encryption_configuration.type':'AWS_OWNED_KEY'}},
];
export const databaseWorkflowNativeCases=[
 {id:'native-dsql',service:'amazon-aurora-dsql',type:'AWS::DSQL::Cluster',values:{DeletionProtectionEnabled:'true'}},
 {id:'native-activity',service:'aws-step-functions',type:'AWS::StepFunctions::Activity',values:{Name:'ReviewedActivity',EncryptionConfiguration:JSON.stringify({Type:'AWS_OWNED_KEY'})}},
 {id:'native-machine',service:'aws-step-functions',type:'AWS::StepFunctions::StateMachine',values:{StateMachineName:'ReviewedStateMachine',StateMachineType:'STANDARD',RoleArn:role,Definition:definition,EncryptionConfiguration:JSON.stringify({Type:'AWS_OWNED_KEY'})}},
 {id:'native-alias',service:'aws-step-functions',type:'AWS::StepFunctions::StateMachineAlias',values:{Name:'ReviewedAlias',RoutingConfiguration:JSON.stringify([{StateMachineVersionArn:version,Weight:100}]),workflow_routing_reviewed:'true'}},
 {id:'native-version',service:'aws-step-functions',type:'AWS::StepFunctions::StateMachineVersion',values:{StateMachineArn:machine,Description:'Reviewed immutable version'}},
];
for(const row of databaseWorkflowRawCases){row.values['p.region']='us-east-1';if(resourceBlueprint(row.type,'res').inputs.some(i=>i.id==='r.region'))row.values['r.region']='us-east-1';}
