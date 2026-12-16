const review={opensearch_effects_reviewed:'true'};
export const openSearchNativeCases=[
 ['AccessPolicy',{Name:'synthetic-data-policy',Type:'data',Policy:JSON.stringify([{Rules:[{ResourceType:'index',Resource:['index/synthetic-collection/*'],Permission:['aoss:ReadDocument']}],Principal:['arn:aws:iam::123456789012:role/SyntheticReader']}])}],
 ['Collection',{Name:'synthetic-collection',Type:'SEARCH',StandbyReplicas:'DISABLED',DeletionProtection:'ENABLED',EncryptionConfig:JSON.stringify({AWSOwnedKey:true})}],
 ['CollectionGroup',{Name:'synthetic-group',Generation:'CLASSIC',StandbyReplicas:'ENABLED'}],
 ['CollectionIndex',{Id:'syntheticcollection123',IndexName:'synthetic-index'}],
 ['Index',{CollectionEndpoint:'https://syntheticcollection123.us-east-1.aoss.amazonaws.com',IndexName:'synthetic-index'}],
 ['LifecyclePolicy',{Name:'synthetic-retention-policy',Type:'retention',Policy:JSON.stringify({Rules:[{Resource:['index/synthetic-collection/*'],ResourceType:'index',MinIndexRetention:'2d'}]})}],
 ['SecurityConfig',{Name:'synthetic-federation',Type:'iamfederation',IamFederationOptions:JSON.stringify({UserAttribute:'sub',GroupAttribute:'groups'})}],
 ['SecurityPolicy',{Name:'synthetic-network-policy',Type:'network',Policy:JSON.stringify([{Rules:[{ResourceType:'collection',Resource:['collection/synthetic-collection']}],AllowFromPublic:false,SourceVPCEs:['vpce-0123456789abcdef0']}])}],
 ['VpcEndpoint',{Name:'synthetic-endpoint',VpcId:'vpc-0123456789abcdef0',SubnetIds:JSON.stringify(['subnet-0123456789abcdef0']),SecurityGroupIds:JSON.stringify(['sg-0123456789abcdef0'])}],
].map(([suffix,v])=>({id:'opensearch-native-'+suffix.toLowerCase(),type:'AWS::OpenSearchServerless::'+suffix,values:{...review,...v}}));
