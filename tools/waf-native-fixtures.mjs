const account='123456789012',id='11111111-2222-3333-4444-555555555555',global='arn:aws:wafv2:us-east-1:'+account+':global/webacl/ReviewedGlobal/'+id,regional='arn:aws:wafv2:us-west-2:'+account+':regional/webacl/ReviewedRegional/'+id,visibility=JSON.stringify({SampledRequestsEnabled:false,CloudWatchMetricsEnabled:false,MetricName:'ReviewedFixture'}),effects={waf_effects_reviewed:'true'},privacy={waf_privacy_reviewed:'true',waf_privacy_reference:'SYNTHETIC-REQUEST-DATA-DECISION'};
export const wafNativeCases=[
 {id:'waf-ipv4',type:'AWS::WAFv2::IPSet',region:'us-west-2',values:{Scope:'REGIONAL',IPAddressVersion:'IPV4',Addresses:'["192.0.2.0/24"]',Name:'ReviewedIPv4',...effects}},
 {id:'waf-regex',type:'AWS::WAFv2::RegexPatternSet',region:'us-east-1',values:{Scope:'CLOUDFRONT',RegularExpressionList:'["reviewed.*"]',Name:'ReviewedRegex',...effects}},
 {id:'waf-group',type:'AWS::WAFv2::RuleGroup',region:'us-west-2',values:{Scope:'REGIONAL',Name:'ReviewedGroup',Capacity:'10',VisibilityConfig:visibility,...effects}},
 {id:'waf-acl',type:'AWS::WAFv2::WebACL',region:'us-east-1',values:{Scope:'CLOUDFRONT',Name:'ReviewedACL',DefaultAction:'{"Allow":{}}',VisibilityConfig:visibility,...effects}},
 {id:'waf-logging',type:'AWS::WAFv2::LoggingConfiguration',region:'us-east-1',values:{ResourceArn:global,LogDestinationConfigs:'["arn:aws:logs:us-east-1:'+account+':log-group:aws-waf-logs-reviewed"]',RedactedFields:'[{"SingleHeader":{"Name":"authorization"}}]',...effects,...privacy}},
 {id:'waf-association',type:'AWS::WAFv2::WebACLAssociation',region:'us-west-2',values:{ResourceArn:'arn:aws:elasticloadbalancing:us-west-2:'+account+':loadbalancer/app/reviewed/1234567890123456',WebACLArn:regional,...effects,...privacy}}
];
