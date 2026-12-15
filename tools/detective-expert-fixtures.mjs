const graph='arn:aws:detective:us-east-1:123456789012:graph:'+'a'.repeat(32),review={detective_effects_reviewed:'true',detective_decision_reference:'SYNTHETIC-OWNER-SHARING-REFERENCE'};
export const detectiveRawCases=[
 {id:'detective-graph',type:'aws_detective_graph',values:{'p.region':'us-east-1','r.region':'us-east-1','r.tags':'{"Name":"reviewed-graph"}',...review}},
 {id:'detective-accept',type:'aws_detective_invitation_accepter',values:{'p.region':'us-east-1','r.region':'us-east-1','r.graph_arn':graph,...review}},
 {id:'detective-member',type:'aws_detective_member',values:{'p.region':'us-east-1','r.region':'us-east-1','r.account_id':'234567890123','r.email_address':'synthetic@example.invalid','r.graph_arn':graph,'r.disable_email_notification':'true',...review}},
 {id:'detective-admin',type:'aws_detective_organization_admin_account',values:{'p.region':'us-east-1','r.region':'us-east-1','r.account_id':'234567890123',...review}},
 {id:'detective-config',type:'aws_detective_organization_configuration',values:{'p.region':'us-east-1','r.region':'us-east-1','r.graph_arn':graph,'r.auto_enable':'false',...review}}
];
export const detectiveNativeCases=[
 {id:'native-detective-graph',type:'AWS::Detective::Graph',values:{AutoEnableMembers:'false',...review}},
 {id:'native-detective-member',type:'AWS::Detective::MemberInvitation',values:{GraphArn:graph,MemberId:'234567890123',MemberEmailAddress:'synthetic@example.invalid',DisableEmailNotification:'true',...review}},
 {id:'native-detective-admin',type:'AWS::Detective::OrganizationAdmin',values:{AccountId:'234567890123',...review}}
];
