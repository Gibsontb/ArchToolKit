export const openSearchRawCases=[
 ['access_policy',{'r.name':'synthetic-data-policy','r.type':'data','r.policy':JSON.stringify([{Rules:[{ResourceType:'index',Resource:['index/synthetic-collection/*'],Permission:['aoss:ReadDocument']}],Principal:['arn:aws:iam::123456789012:role/SyntheticReader']}])}],
 ['collection',{'r.name':'synthetic-collection','r.type':'SEARCH','r.standby_replicas':'DISABLED','r.encryption_config':JSON.stringify([{aws_owned_key:true,kms_key_arn:null}])}],
 ['collection_group',{'r.name':'synthetic-group','r.generation':'CLASSIC','r.standby_replicas':'ENABLED'}],
 ['lifecycle_policy',{'r.name':'synthetic-retention-policy','r.type':'retention','r.policy':JSON.stringify({Rules:[{Resource:['index/synthetic-collection/*'],ResourceType:'index',MinIndexRetention:'2d'}]})}],
 ['security_config',{'r.name':'synthetic-federation','r.type':'iamfederation','b.iam_federation_options':'true','r.iam_federation_options.group_attribute':'groups','r.iam_federation_options.user_attribute':'sub'}],
 ['security_policy',{'r.name':'synthetic-network-policy','r.type':'network','r.policy':JSON.stringify([{Rules:[{ResourceType:'collection',Resource:['collection/synthetic-collection']}],AllowFromPublic:false,SourceVPCEs:['vpce-0123456789abcdef0']}])}],
 ['vpc_endpoint',{'r.name':'synthetic-endpoint','r.vpc_id':'vpc-0123456789abcdef0','r.subnet_ids':'subnet-0123456789abcdef0','r.security_group_ids':'sg-0123456789abcdef0'}],
].map(([suffix,v])=>({id:'opensearch-raw-'+suffix,type:'aws_opensearchserverless_'+suffix,values:{opensearch_raw_effects_reviewed:'true',...v}}));
