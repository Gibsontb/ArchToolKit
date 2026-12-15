export const refactorSpacesValues={aws_region:'us-east-1',account:'123456789012',refactor_environment_owner:'123456789012',refactor_dependencies_review:'TEST-ONLY existing parent/VPC review',refactor_setup_reviewed:'true',service_existing_customer:true,EnvironmentIdentifier:'env-0123456789'};
export const refactorSpacesFixtures=[
 {type:'AWS::RefactorSpaces::Application',values:{...refactorSpacesValues,Name:'Synthetic-Application',ProxyType:'API_GATEWAY',VpcId:'vpc-0123456789abcdef0',ApiGatewayProxy:JSON.stringify({EndpointType:'REGIONAL',StageName:'test'})}},
 {type:'AWS::RefactorSpaces::Service',values:{...refactorSpacesValues,ApplicationIdentifier:'app-0123456789',Name:'Synthetic-Service',EndpointType:'URL',VpcId:'vpc-0123456789abcdef0',UrlEndpoint:JSON.stringify({Url:'https://synthetic.example.com/api',HealthUrl:'https://synthetic.example.com/health'})}},
 {type:'AWS::RefactorSpaces::Route',values:{...refactorSpacesValues,ApplicationIdentifier:'app-0123456789',ServiceIdentifier:'svc-0123456789',RouteType:'URI_PATH',UriPathRoute:JSON.stringify({ActivationState:'INACTIVE',SourcePath:'/api/{id}',Methods:['GET'],AppendSourcePath:false,IncludeChildPaths:false})}},
] as const;
