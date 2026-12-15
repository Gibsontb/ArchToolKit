import{resourceBlueprint}from'../src/terraform/schema-blueprints.ts';
/** Synthetic expert resource fixtures; no live owner, credentials or actions. */
const role='arn:aws:iam::123456789012:role/ReviewedTarget';
const lb='arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/reviewed/1234567890123456';
const subnet='arn:aws:ec2:us-east-1:123456789012:subnet/subnet-12345678';
const pool='us-east-1:12345678-1234-4234-8234-123456789012';
const common={'p.region':'us-east-1'};
export const coreExpertRawCases=[
 {id:'account-alternate',service:'aws-account-management',type:'aws_account_alternate_contact',values:{...common,'r.alternate_contact_type':'SECURITY','r.email_address':'reviewed@example.invalid','r.name':'Reviewed Contact','r.phone_number':'+12025550100','r.title':'Security owner'}},
 {id:'account-primary',service:'aws-account-management',type:'aws_account_primary_contact',values:{...common,'r.full_name':'Reviewed Owner','r.address_line_1':'1 Synthetic Street','r.city':'Synthetic','r.postal_code':'20001','r.country_code':'US','r.phone_number':'+12025550100','r.state_or_region':'DC'}},
 {id:'account-region',service:'aws-account-management',type:'aws_account_region',values:{...common,'r.region_name':'af-south-1','r.enabled':'true',expert_effects_reviewed:'true'}},
 {id:'identity-pool',service:'amazon-cognito-identity',type:'aws_cognito_identity_pool',values:{...common,'r.identity_pool_name':'ReviewedPool','r.allow_unauthenticated_identities':'false','r.allow_classic_flow':'false'}},
 {id:'identity-tags',service:'amazon-cognito-identity',type:'aws_cognito_identity_pool_provider_principal_tag',values:{...common,'r.identity_pool_id':pool,'r.identity_provider_name':'cognito-idp.us-east-1.amazonaws.com/us-east-1_Reviewed','r.use_defaults':'false','r.principal_tags':'department = custom:department'}},
 {id:'identity-roles',service:'amazon-cognito-identity',type:'aws_cognito_identity_pool_roles_attachment',values:{...common,'r.identity_pool_id':pool,'r.roles':'authenticated = '+role}},
 {id:'monitor',service:'amazon-cloudwatch-network-monitor',type:'aws_networkmonitor_monitor',values:{...common,'r.monitor_name':'ReviewedMonitor','r.aggregation_period':'60'}},
 {id:'probe',service:'amazon-cloudwatch-network-monitor',type:'aws_networkmonitor_probe',values:{...common,'r.monitor_name':'ReviewedMonitor','r.source_arn':subnet,'r.destination':'10.20.30.40','r.protocol':'ICMP','r.packet_size':'56',expert_effects_reviewed:'true'}},
 {id:'schedule',service:'amazon-eventbridge-scheduler',type:'aws_scheduler_schedule',values:{...common,'r.name':'ReviewedSchedule','r.schedule_expression':'rate(5 minutes)','r.state':'DISABLED','r.flexible_time_window.mode':'OFF','r.target.arn':'arn:aws:lambda:us-east-1:123456789012:function:Reviewed:1','r.target.role_arn':role}},
 {id:'schedule-group',service:'amazon-eventbridge-scheduler',type:'aws_scheduler_schedule_group',values:{...common,'r.name':'ReviewedGroup'}},
 {id:'observer',service:'aws-arc-zonal-shift',type:'aws_arczonalshift_autoshift_observer_notification_status',values:{...common,'r.status':'DISABLED'}},
 {id:'autoshift',service:'aws-arc-zonal-shift',type:'aws_arczonalshift_zonal_autoshift_configuration',values:{...common,'r.resource_arn':lb,'r.zonal_autoshift_status':'DISABLED',expert_effects_reviewed:'true','b.outcome_alarms':true,'r.outcome_alarms.alarm_identifier':'arn:aws:cloudwatch:us-east-1:123456789012:alarm:Reviewed','r.outcome_alarms.type':'CLOUDWATCH'}},
];
export const coreExpertNativeCases=[
 {id:'native-monitor',service:'amazon-cloudwatch-network-monitor',type:'AWS::NetworkMonitor::Monitor',values:{MonitorName:'ReviewedNativeMonitor',AggregationPeriod:'60'}},
 {id:'native-schedule',service:'amazon-eventbridge-scheduler',type:'AWS::Scheduler::Schedule',values:{Name:'ReviewedNativeSchedule',ScheduleExpression:'rate(5 minutes)',State:'DISABLED',FlexibleTimeWindow:JSON.stringify({Mode:'OFF'}),Target:JSON.stringify({Arn:'arn:aws:lambda:us-east-1:123456789012:function:Reviewed:1',RoleArn:role})}},
 {id:'native-group',service:'amazon-eventbridge-scheduler',type:'AWS::Scheduler::ScheduleGroup',values:{Name:'ReviewedNativeGroup'}},
 {id:'native-observer',service:'aws-arc-zonal-shift',type:'AWS::ARCZonalShift::AutoshiftObserverNotificationStatus',values:{Status:'ENABLED'}},
 {id:'native-autoshift',service:'aws-arc-zonal-shift',type:'AWS::ARCZonalShift::ZonalAutoshiftConfiguration',values:{ResourceIdentifier:lb,ZonalAutoshiftStatus:'ENABLED',expert_effects_reviewed:'true',PracticeRunConfiguration:JSON.stringify({OutcomeAlarms:[{AlarmIdentifier:'arn:aws:cloudwatch:us-east-1:123456789012:alarm:Reviewed',Type:'CLOUDWATCH'}]})}},
];


for(const row of coreExpertRawCases)if(resourceBlueprint(row.type,'res').inputs.some(i=>i.id==='r.region'))row.values['r.region']='us-east-1';


