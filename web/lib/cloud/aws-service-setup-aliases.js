/** Verified catalog names for the same control-plane setup. Runtime APIs and billing items are not aliases. */
export const AWS_SERVICE_SETUP_ALIASES = {
  'aws-account':{canonical:'aws-account-management',reference:'https://docs.aws.amazon.com/boto3/latest/reference/services/account.html'},
  'agent-registry-control':{canonical:'aws-agent-registry',nativePrefixes:['AWS::AgentRegistry::'],reference:'https://docs.aws.amazon.com/agent-registry-control/latest/APIReference/Welcome.html'},
  // Published Bedrock product/service-code label; reuse setup, not a second model host or merged price data.
  'amazon-bedrock-service': {canonical:'amazon-bedrock',nativePrefixes:['AWS::Bedrock::'],reference:'https://docs.aws.amazon.com/PRM/latest/aws-prm-onboarding-guide/user-agent-included-services.html'},
  // Current public registry confirms AWS::CloudHSM::Cluster; there is no invented CloudHSMV2 namespace.
  'aws-cloudhsm-v2': {canonical:'aws-cloudhsm',nativePrefixes:['AWS::CloudHSM::'],reference:'https://docs.aws.amazon.com/cli/latest/reference/cloudhsmv2/'},
  // Original vault API only. S3 Glacier storage classes must not inherit vault eligibility.
  'amazon-glacier': { canonical:'s3-glacier', reference:'https://docs.aws.amazon.com/amazonglacier/latest/dev/introduction.html' },
  'amazon-gamelift-servers': { canonical:'amazon-gamelift', nativePrefixes:['AWS::GameLift::'], reference:'https://docs.aws.amazon.com/gameliftservers/latest/developerguide/release-notes.html' },
  'aws-route-53-application-recovery-controller': { canonical:'amazon-application-recovery-controller-arc', reference:'https://docs.aws.amazon.com/r53recovery/latest/dg/what-is-route53-recovery.html' },
  'amazon-bedrock-agentcore-control': { canonical:'amazon-bedrock-agentcore', reference:'https://docs.aws.amazon.com/bedrock-agentcore-control/latest/APIReference/Welcome.html' },
  'amazon-a2i': { canonical:'amazon-augmented-ai', reference:'https://docs.aws.amazon.com/augmented-ai/2019-11-07/APIReference/Welcome.html' },
  'inspector2': { canonical:'amazon-inspector', nativePrefixes:['AWS::InspectorV2::'], reference:'https://docs.aws.amazon.com/boto3/latest/reference/services/inspector2.html' },
  'schemas': { canonical:'eventbridge-schemas', reference:'https://docs.aws.amazon.com/boto3/latest/reference/services/schemas.html' },
  'timestream-influxdb': { canonical:'timestream-for-influxdb', reference:'https://docs.aws.amazon.com/boto3/latest/reference/services/timestream-influxdb.html' },
  'taxonomy:chatbot': { canonical: 'amazon-q-developer-in-chat-applications', reference: 'https://docs.aws.amazon.com/chatbot/latest/adminguide/service-rename.html' },
  'aws-codestar-connections': { canonical: 'aws-codeconnections', reference: 'https://docs.aws.amazon.com/dtconsole/latest/userguide/rename.html' },
  'aws-certificate-manager-private-certificate-authority': { canonical: 'aws-private-certificate-authority', reference: 'https://docs.aws.amazon.com/privateca/latest/userguide/PcaWelcome.html' },
  'amazon-cognito-identity-provider': { canonical: 'amazon-cognito', reference: 'https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/Welcome.html' },
  'amazon-kinesis': { canonical: 'taxonomy:kinesisdatastreams', reference: 'https://docs.aws.amazon.com/kinesis/latest/APIReference/Welcome.html' },
  'amazon-prometheus-service': { canonical: 'amazon-managed-service-for-prometheus', reference: 'https://docs.aws.amazon.com/prometheus/latest/APIReference/Welcome.html' },
  'aws-single-sign-on-admin': { canonical: 'aws-iam-identity-center', reference: 'https://docs.aws.amazon.com/singlesignon/latest/APIReference/API_CreatePermissionSet.html' },
  'opensearch-service-serverless': { canonical: 'taxonomy:opensearchserverless', reference: 'https://docs.aws.amazon.com/opensearch-service/latest/ServerlessAPIReference/Welcome.html' },
  'access-analyzer': { canonical: 'taxonomy:iamaccessanalyzer', reference: 'https://docs.aws.amazon.com/access-analyzer/latest/APIReference/API_GetAnalyzer.html' },
  'aws-identity-and-access-management-access-analyzer': { canonical: 'taxonomy:iamaccessanalyzer', reference: 'https://docs.aws.amazon.com/access-analyzer/latest/APIReference/API_GetAnalyzer.html' },
  // June 2026 product rename: same MGN APIs/replication engine, not the broader Transform agentic platform.
  'aws-transform-mgn': { canonical: 'aws-application-migration-service', reference: 'https://aws.amazon.com/about-aws/whats-new/2026/06/aws-transform-mgn-rebrand/' },
  // Historical SageMaker API/CloudFormation entry; not the newer Unified Studio/Lakehouse platform.
  'amazon-sagemaker': { canonical: 'amazon-sagemaker-ai', reference: 'https://docs.aws.amazon.com/sagemaker/latest/dg/whatis.html' },
  'amazon-simple-systems-manager-ssm': { canonical: 'aws-systems-manager', reference: 'https://docs.aws.amazon.com/systems-manager/latest/APIReference/Welcome.html' },
  'amazon-kinesis-firehose': { canonical: 'amazon-data-firehose', reference: 'https://docs.aws.amazon.com/firehose/latest/APIReference/' },
  'amazon-elastic-mapreduce': { canonical: 'amazon-emr', reference: 'https://docs.aws.amazon.com/emr/latest/ManagementGuide/emr-what-is-emr.html' },
  'amazon-managed-service-for-apache-flink': { canonical: 'taxonomy:kinesisdataanalytics', reference: 'https://docs.aws.amazon.com/managed-flink/latest/java/what-is.html' },
  'amazon-macie-2': { canonical: 'amazon-macie', reference: 'https://docs.aws.amazon.com/macie/latest/APIReference/Welcome.html' },
}         ;
