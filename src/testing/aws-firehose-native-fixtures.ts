import type{BlueprintValues}from'../kit/blueprint.ts';
const role='arn:aws:iam::123456789012:role/ReviewedDelivery',s3={BucketARN:'arn:aws:s3:::reviewed-firehose-backup',RoleARN:role},secret={Enabled:true,SecretARN:'arn:aws:secretsmanager:us-east-1:123456789012:secret:ReviewedFirehose-Abc123'};
const destinations:Record<string,unknown>={
 S3DestinationConfiguration:s3,
 ExtendedS3DestinationConfiguration:{...s3,S3BackupMode:'Disabled',BufferingHints:{IntervalInSeconds:300,SizeInMBs:5}},
 RedshiftDestinationConfiguration:{RoleARN:role,ClusterJDBCURL:'jdbc:redshift://reviewed.example.us-east-1.redshift.amazonaws.com:5439/reviewed',CopyCommand:{DataTableName:'reviewed_events'},S3Configuration:s3,SecretsManagerConfiguration:secret},
 ElasticsearchDestinationConfiguration:{RoleARN:role,DomainARN:'arn:aws:es:us-east-1:123456789012:domain/reviewed',IndexName:'reviewed',S3Configuration:s3},
 AmazonopensearchserviceDestinationConfiguration:{RoleARN:role,DomainARN:'arn:aws:es:us-east-1:123456789012:domain/reviewed',IndexName:'reviewed',S3Configuration:s3},
 AmazonOpenSearchServerlessDestinationConfiguration:{RoleARN:role,CollectionEndpoint:'https://reviewed.us-east-1.aoss.amazonaws.com',IndexName:'reviewed',S3Configuration:s3},
 SplunkDestinationConfiguration:{HECEndpoint:'https://splunk.example.test:8088',HECEndpointType:'Raw',S3Configuration:s3,SecretsManagerConfiguration:{...secret,RoleARN:role}},
 HttpEndpointDestinationConfiguration:{RoleARN:role,EndpointConfiguration:{Url:'https://ingest.example.test/approved?dataset=reviewed'},S3Configuration:s3,SecretsManagerConfiguration:secret},
 SnowflakeDestinationConfiguration:{AccountUrl:'reviewed-account.snowflakecomputing.com',Database:'REVIEWED',Schema:'PUBLIC',Table:'EVENTS',RoleARN:role,S3Configuration:s3,SecretsManagerConfiguration:secret},
 IcebergDestinationConfiguration:{RoleARN:role,CatalogConfiguration:{CatalogArn:'arn:aws:glue:us-east-1:123456789012:catalog'},S3Configuration:s3,DestinationTableConfigurationList:[{DestinationDatabaseName:'reviewed',DestinationTableName:'events'}],s3BackupMode:'FailedDataOnly'},
};
export interface FirehoseNativeFixture{readonly id:string;readonly service:string;readonly type:string;readonly values:BlueprintValues;}
const base={aws_region:'us-east-1',DeliveryStreamType:'DirectPut',firehose_effects_reviewed:'true'};
export const FIREHOSE_NATIVE_FIXTURES:readonly FirehoseNativeFixture[]=[...Object.entries(destinations).map(([field,value],i)=>({id:'destination-'+String(i+1).padStart(2,'0'),service:'amazon-kinesis-firehose',type:'AWS::KinesisFirehose::DeliveryStream',values:{...base,DeliveryStreamName:'reviewed-native-'+i,[field]:JSON.stringify(value)}})),
 {id:'source-kinesis',service:'amazon-kinesis-firehose',type:'AWS::KinesisFirehose::DeliveryStream',values:{...base,DeliveryStreamType:'KinesisStreamAsSource',KinesisStreamSourceConfiguration:JSON.stringify({KinesisStreamARN:'arn:aws:kinesis:us-east-1:123456789012:stream/reviewed',RoleARN:role}),ExtendedS3DestinationConfiguration:JSON.stringify(s3)}},
 {id:'source-msk',service:'amazon-kinesis-firehose',type:'AWS::KinesisFirehose::DeliveryStream',values:{...base,DeliveryStreamType:'MSKAsSource',MSKSourceConfiguration:JSON.stringify({MSKClusterARN:'arn:aws:kafka:us-east-1:123456789012:cluster/reviewed/11111111-2222-4333-8444-555555555555-1',TopicName:'reviewed',AuthenticationConfiguration:{Connectivity:'PRIVATE',RoleARN:role}}),ExtendedS3DestinationConfiguration:JSON.stringify(s3)}},
];
export const FIREHOSE_REMOVED_DATABASE_FIXTURE:BlueprintValues={...base,DeliveryStreamType:'DatabaseAsSource',ExtendedS3DestinationConfiguration:JSON.stringify(s3)};
