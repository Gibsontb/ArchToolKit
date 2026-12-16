/** Explicit lifecycle evidence. Pricing/API-directory presence is not availability evidence. */
export interface ServiceAvailability {
  readonly status: 'existing-customers-only' | 'retired';
  /** Exact effective date only when the primary source establishes it. */
  readonly effective?: string;
  /** Announced future retirement, distinct from a prior new-customer closure. */
  readonly retirement?: string;
  readonly checked: string;
  readonly message: string;
  readonly reference: string;
  /** Some maintained products permit existing resources but prohibit every new association. */
  readonly newDeploymentsBlocked?: boolean;
}
// Exact retired products only. Partial feature retirements must not disable active successors.
// Exact additional shutdowns rechecked against AWS General Reference on 2026-11-24.
const shutdownReference = 'https://docs.aws.amazon.com/general/latest/gr/full_shutdown_services.html';
const mobileAnalytics:ServiceAvailability={status:'retired',effective:'2018-04-30',checked:'2026-11-29',message:'Amazon Mobile Analytics was discontinued April30,2018 and cannot be selected for a new deployment. Its historical documentation points to Pinpoint, but Pinpoint engagement and analytics also ended October30,2026. Design a separately reviewed current analytics ingestion/storage/reporting solution with explicit consent, identity, retention and application migration; do not provision either retired analytics service. AWS End User Messaging delivery APIs are separate from retired Pinpoint engagement analytics.',reference:'https://docs.aws.amazon.com/mobileanalytics/'};
const lexV1:ServiceAvailability={status:'retired',effective:'2025-09-15',checked:'2026-11-25',message:'Amazon Lex V1 ended support September15,2025 and its resources/console are no longer accessible. New Lex V1 bots/intents/aliases cannot be deployed. Design a reviewed migration to Lex V2; existing V1 schemas and SDK listings do not establish availability.',reference:'https://docs.aws.amazon.com/lex/latest/dg/lex-dg.pdf'};
const edgeManager:ServiceAvailability={status:'retired',effective:'2024-04-26',checked:'2026-11-25',message:'SageMaker Edge Manager ended April26,2024; edge packaging, devices and device fleets cannot be managed through the retired APIs. Related S3/IoT/IAM resources may still exist and incur charges; no automatic deletion is authorized. Other SageMaker features are separate.',reference:'https://docs.aws.amazon.com/sagemaker/latest/dg/edge-eol.html'};
const sagemakerRestricted:ServiceAvailability={status:'existing-customers-only',effective:'2026-07-30',checked:'2026-11-25',message:'This SageMaker AI feature is closed to new customers as of July30,2026. Verify prior account access to the specific feature, not merely an existing SageMaker account. The notice covers Ground Truth, Augmented AI, Studio Lab, Model Monitor, Clarify, Debugger, Role Manager, Geospatial and Profiler. Other SageMaker features remain available. Human-review data additionally requires approved workforce access and data handling; eligibility is not authorization to disclose records.',reference:'https://aws.amazon.com/sagemaker/ai/features/'};
const kinesisSql:ServiceAvailability={status:'retired',effective:'2026-01-27',checked:'2026-11-25',message:'Kinesis Data Analytics for SQL applications ended January27,2026; AWS began deleting those applications and they cannot be started or operated. SQL-1_0 is unavailable even if an old SDK/schema still lists it. Managed Service for Apache Flink and Flink Studio are separate capabilities; translating SQL, connectors, state and processing semantics requires a reviewed migration.',reference:'https://docs.aws.amazon.com/kinesisanalytics/latest/dev/'};
const pstnAudio:ServiceAvailability={status:'existing-customers-only',effective:'2026-10-29',checked:'2026-11-25',message:'Chime SDK PSTN Audio is closed to new customers as of October29,2026 (September29 was the maintenance announcement). Verify established PSTN Audio access or an explicitly approved AWS Support exception for the documented Meetings/PSTN-testing use cases. Ordinary Chime SDK account access is insufficient. Review Connect as a separate telephony migration; Voice Connectors, Meetings and other SDK capabilities are not disabled by this feature restriction.',reference:'https://docs.aws.amazon.com/chime-sdk/latest/ag/sip-applications-maintenance-mode.html'};
const glacierVault:ServiceAvailability={status:'existing-customers-only',checked:'2026-11-29',message:'The original Amazon Glacier vault service and 2012 REST API are closed to new customers; the exact closure date has not been established here. Verify existing vault-service account eligibility, not ordinary S3 access. Existing vault data remains accessible and AWS does not require migration. S3 Glacier Instant Retrieval, Flexible Retrieval and Deep Archive storage classes are separate active S3 capabilities. A vault/archive migration requires explicit inventory, retrieval, transfer, integrity, retention and cost planning; selecting a storage class does not move existing vault archives.',reference:'https://docs.aws.amazon.com/amazonglacier/latest/dev/introduction.html'};
const lake:ServiceAvailability={status:'existing-customers-only',effective:'2026-05-31',checked:'2026-11-29',message:'CloudTrail Lake is closed to new customers. Verify actual account/organization Lake eligibility before configuring an event data store, integration channel, Lake dashboard or resource policy. Existing organization event data stores can cover new member accounts and additional regions; account-only event data stores do not extend ingestion to new member accounts. Owner confirmation must establish the applicable supported scope. CloudTrail trails, Insights and Aggregated Events remain available; eligibility is not workload authorization.',reference:'https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-lake-service-availability-change.html'};
const hsm1:ServiceAvailability={status:'retired',effective:'2026-03-31',checked:'2026-11-29',message:'New hsm1.medium clusters have been unavailable since April2025; hsm1.medium reached end of support March31,2026. Select the supported hsm2m.medium hardware for a new cluster and verify the actual cluster mode, module/version evidence and applicable authorization separately. The cloudhsmv2 API name does not establish hardware type or FIPS approval. Existing-cluster migration and Client SDK upgrades require their own owner-approved procedure; this generator performs no migration.',reference:'https://docs.aws.amazon.com/cloudhsm/latest/userguide/compliance-dep-notif.html'};
const managedBlockchain:ServiceAvailability={status:'existing-customers-only',effective:'2026-10-29',checked:'2026-11-30',message:'Amazon Managed Blockchain closed to new customers October29,2026. Existing eligible customers can continue until the detailed end-of-support notice September29,2027; verify actual account access and the transition deadline with AWS before planning changes. This covers AMB Access (Ethereum, Bitcoin, Polygon and Hyperledger Fabric) and AMB Query. Query is a separate public-chain data API, not network/node provisioning or a Fabric ledger migration. Plan application/API/data migration and validation before service shutdown; ordinary AWS account access does not establish AMB eligibility.',reference:'https://docs.aws.amazon.com/managed-blockchain/latest/hyperledger-fabric-dev/managed-blockchain-end-of-support.html'};
const shutdowns: readonly [string, string][] = [
  ['amazon-lumberyard', '2021-05-01'],
  ['taxonomy:rdsonvmware', '2022-05-01'],
  ['amazon-workspaces-application-manager', '2023-09-01'],
  ['amazon-connect-voice-id', '2026-05-20'],
  ['amazon-voice-id', '2026-05-20'],
  ['aws-app-mesh', '2026-09-30'],
  ['cloudwatch-evidently', '2025-10-17'],
  ['taxonomy:codestar', '2024-07-25'],
  ['taxonomy:deepcomposer', '2025-09-17'],
  ['taxonomy:deeplens', '2024-01-31'],
  ['amazon-elastic-transcoder', '2025-11-13'],
  ['aws-elemental-mediastore', '2025-11-12'],
  ['aws-elemental-mediastore-data-plane', '2025-11-12'],
  ['amazon-finspace', '2026-10-07'],
  ['finspace-public-api', '2026-10-07'],
  ['inspector-classic', '2026-05-20'],
  ['aws-iot-1-click', '2025-01-29'],
  ['aws-iot-analytics', '2025-12-15'],
  ['aws-iot-events', '2026-05-20'],
  ['taxonomy:iotroborunner', '2024-03-14'],
  ['aws-iot-things-graph', '2022-11-09'],
  ['amazon-lookout-for-equipment', '2026-10-07'],
  ['amazon-lookout-for-metrics', '2025-10-10'],
  ['amazon-lookout-for-vision', '2025-10-31'],
  ['amazon-mechanical-turk', '2026-09-29'],
  ['amazon-nimble-studio', '2024-06-30'],
  ['aws-opsworks', '2024-05-01'],
  ['aws-panorama', '2026-05-20'],
  ['aws-private-5g', '2025-05-20'],
  ['aws-proton', '2026-10-07'],
  ['amazon-quantum-ledger-database', '2025-07-31'],
  ['aws-robomaker', '2025-09-10'],
  ['taxonomy:servermigrationservice', '2023-04-01'],
  ['aws-simspace-weaver', '2026-03-31'],
  ['aws-snowball-edge', '2025-11-12'],
  ['taxonomy:snowmobile', '2024-03-14'],
  ['amazon-sumerian', '2023-03-01'],
  ['waf-classic', '2026-10-07'],
  ['waf-classic-regional', '2026-10-07'],
  ['amazon-workdocs', '2025-04-25'],
  ['amazon-worklink', '2021-11-30'],
];
export const AWS_SERVICE_AVAILABILITY: Readonly<Record<string, ServiceAvailability>> = {
  'aws-glue-elastic-views':{status:'retired',checked:'2026-12-15',message:'AWS states that Glue Elastic Views is no longer available as of April 2022; the exact retirement date has not been established beyond that month. The original preview cannot be a new deployment destination. Inventory any application dependencies, source/target stores and materialized-view semantics; design and validate a separately supported replication or query workflow. Ordinary AWS Glue remains separate. No migration, deletion or replacement is performed here.',reference:'https://aws.amazon.com/about-aws/whats-new/2020/12/announcing-aws-glue-elastic-view-preview/'},
  'aws-application-cost-profiler':{status:'retired',effective:'2024-09-30',checked:'2026-12-15',message:'AWS Application Cost Profiler ended service September 30, 2024. The current AWS Japanese and French product notices establish discontinuation, even though historical CLI/SDK operations remain documented. Preserve existing tenant-usage exports, allocation rules and cost reports according to the owner retention policy, and design a separately supported allocation/reporting workflow. This toolkit does not import usage into the retired service or treat ordinary billing reports as equivalent tenant metering.',reference:'https://aws.amazon.com/jp/aws-cost-management/aws-application-cost-profiler/'},
  'aws-blockchain-templates':{status:'retired',effective:'2019-04-30',checked:'2026-12-15',message:'AWS Blockchain Templates was discontinued April 30, 2019; AWS makes no further template or documentation updates. Preserve and assess existing chain data, identities, applications and dependent EC2/ECS/VPC resources before a separately reviewed migration; no resource deletion or automatic ledger conversion occurs here. The historical recommendation of Amazon Managed Blockchain is not new-customer eligibility: AMB closed to new customers October 29, 2026 and existing access ends September 29, 2027.',reference:'https://docs.aws.amazon.com/blockchain-templates/latest/developerguide/what-are-blockchain-templates.html'},
  'amazon-machine-learning':{status:'existing-customers-only',checked:'2026-11-30',message:'The legacy Amazon Machine Learning service no longer accepts new users and is no longer updated. Verify existing legacy account access; the exact closure date has not been established here. Amazon SageMaker AI is separate, and migration requires approved data/schema, retraining or model-conversion feasibility and application validation. SageMaker account access does not establish legacy Amazon ML eligibility.',reference:'https://docs.aws.amazon.com/machine-learning/latest/dg/what-is-amazon-machine-learning.html'},
  'amazon-managed-blockchain':managedBlockchain,
  'amazon-managed-blockchain-query':managedBlockchain,
  'amazon-chime-business-calling-a-service-sold-by-amcs-llc':{status:'retired',effective:'2026-02-20',checked:'2026-11-30',message:'The Amazon Chime Business Calling application feature ended support February20,2026. This historical AMCS LLC product label is not a new calling-service deployment. Review phone-number porting, carrier ownership, retained records and application/collaboration replacement with the authorized owner. The active Chime SDK Voice Connector and other SDK capabilities are separate; this application retirement does not disable them or migrate numbers automatically.',reference:'https://docs.aws.amazon.com/chime/latest/ag/amazon-chime-transition-features.html'},
  'amazon-chime':{status:'retired',effective:'2026-02-20',checked:'2026-11-29',message:'Amazon Chime application support ended February20,2026, including hosting meetings, user administration and Business Calling. Exceptional extended access also ended September29,2026. Use a separately reviewed collaboration migration. The active Amazon Chime SDK is a separate service; its Identity, Messaging, Meetings, Media Pipelines and Voice capabilities are not retired by this application notice.',reference:'https://docs.aws.amazon.com/chime/latest/ag/amazon-chime-transition-features.html'},
  'amazon-mobile-analytics':mobileAnalytics,
  'amazon-glacier':glacierVault,
  's3-glacier':glacierVault,
  'aws-cloudtrail-data-service':lake,
  ...Object.fromEntries(['amazon-a2i','amazon-augmented-ai','amazon-augmented-ai-runtime','taxonomy:sagemakergroundtruth','amazon-sagemaker-geospatial-capabilities'].map(id=>[id,sagemakerRestricted])),
  'amazon-lex-model-building-service':lexV1,
  'lex-model-building':lexV1,
  'amazon-lex-runtime-service':lexV1,
  'amazon-sagemaker-edge-manager':edgeManager,
  'amazon-codeguru-security':{
    status:'retired',effective:'2025-11-20',checked:'2026-11-25',
    message:'CodeGuru Security ended November20,2025; its resources/console are no longer accessible. It cannot be a new scanning destination. CodeGuru Reviewer and Profiler are separate products with their own availability.',
    reference:'https://docs.aws.amazon.com/cli/latest/reference/codeguru-security/',
  },
  'aws-route53-recovery-readiness': {
    status:'existing-customers-only',checked:'2026-11-25',
    message:'ARC readiness checks are closed to new customers; the exact closure date has not been established here. Verify existing readiness access. ARC Region switch, routing controls and zonal shift/autoshift remain separate active capabilities.',
    reference:'https://docs.aws.amazon.com/r53recovery/latest/dg/arc-readiness-availability-change.html',
  },
  'aws-service-catalog-app-registry': {
    status:'existing-customers-only',effective:'2026-07-30',checked:'2026-11-25',
    message:'AppRegistry is closed to new customers. Verify established-account access; evaluate tags, Resource Groups, Resource Explorer or Application Signals for the actual use case. Existing awsApplication tags persist and do not need automatic removal.',
    reference:'https://docs.aws.amazon.com/servicecatalog/latest/arguide/app-registry-availability-change.html',
  },
  'aws-iot-fleetwise': {
    status:'existing-customers-only',checked:'2026-11-25',
    message:'IoT FleetWise is closed to new customers; the exact closure date has not been established here. Verify an active eligible account. Evaluate AWS connected-mobility guidance for new solutions.',
    reference:'https://docs.aws.amazon.com/iot-fleetwise/latest/developerguide/iotfleetwise-availability-change.html',
  },
  'aws-mainframe-modernization': {
    status:'existing-customers-only',checked:'2026-11-25',
    message:'Both Mainframe Modernization managed and self-managed experiences are closed to new customers; the exact closure date has not been established here. Verify eligibility for the specific existing experience. Evaluate vendor-direct offerings/AWS Transform; the old managed-to-self-managed recommendation does not establish new self-managed eligibility.',
    reference:'https://docs.aws.amazon.com/m2/latest/userguide/mainframe-modernization-availability-change.html',
  },
  'qbusiness': {
    status:'existing-customers-only',checked:'2026-11-25',
    message:'Q Business is closed to new customers; the exact closure date has not been established here. Verify existing access. Evaluate Amazon Quick with explicit connector, index ACL, identity and feature-gap migration review. Q Developer is a separate product.',
    reference:'https://docs.aws.amazon.com/amazonq/latest/qbusiness-ug/qbusiness-availability-change.html',
  },
  'amazon-monitron': {
    status:'existing-customers-only',effective:'2024-10-31',checked:'2026-11-25',
    message:'Monitron is closed to new customers. Existing-customer qualification depended on a commissioned sensor in the preceding30days; verify the actual eligible account and device/service support. Do not infer current hardware sales from the historical catalog.',
    reference:'https://aws.amazon.com/blogs/machine-learning/maintain-access-and-consider-alternatives-for-amazon-monitron/',
  },
  'aws-application-discovery-service': {
    status:'existing-customers-only',effective:'2025-11-07',retirement:'2027-03-31',checked:'2026-12-16',
    message:'Application Discovery Service is closed to new customers and retires March 31, 2027, together with Migration Hub. Existing customers must plan retention/export and transition before retirement. Evaluate AWS Transform separately; eligibility does not authorize collecting or transferring inventory. This notice does not disable MGN, DMS or Transform.',
    reference:'https://docs.aws.amazon.com/migrationhub/latest/ug/getting-started.md',
  },
  'aws-audit-manager': {
    status:'existing-customers-only',effective:'2026-04-30',checked:'2026-11-25',
    message:'Audit Manager cannot be set up in new accounts or additional regions. Verify this exact account/region was already enabled. Existing organization deployments have distinct member-account rules; an existing single-account setup cannot expand into an organization. Config conformance packs are an alternative, not a complete audit-evidence replacement.',
    reference:'https://docs.aws.amazon.com/audit-manager/latest/userguide/audit-manager-availability-change.html',
  },
  'amazon-cloud-directory': {
    status:'existing-customers-only',effective:'2025-11-07',checked:'2026-11-28',
    message:'Cloud Directory is closed to new customers and reaches end of support on July 24, 2027. Existing customers with stored data can continue using directories before that deadline. Plan migration to an approved alternative such as Neptune or DynamoDB; data transfer and application API/query changes are required.',
    reference:'https://docs.aws.amazon.com/clouddirectory/latest/developerguide/',
  },
  'amazon-codeguru-reviewer': {
    status:'existing-customers-only',effective:'2025-11-07',checked:'2026-11-25',newDeploymentsBlocked:true,
    message:'CodeGuru Reviewer no longer permits NEW repository associations, even for existing customers. Existing associations may continue. This generator cannot create a new association; evaluate Q Developer or Inspector Code Security for new code analysis.',
    reference:'https://docs.aws.amazon.com/codeguru/latest/reviewer-ug/codeguru-reviewer-availability-change.html',
  },
  'amazon-cognito-sync': {
    status:'existing-customers-only',checked:'2026-11-25',
    message:'Cognito Sync is closed to new customers; the exact closure date has not been established here. Existing eligible accounts may continue. Evaluate AppSync or DynamoDB for new synchronization; Cognito User Pools and Federated Identities are separate products.',
    reference:'https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-sync-availability-change.html',
  },
  'amazon-fraud-detector': {
    status:'existing-customers-only',effective:'2025-11-07',checked:'2026-11-25',
    message:'Fraud Detector is closed to new customers. Verify existing account access before planning additional resources; evaluate the documented SageMaker/AutoGluon or WAF use-case alternatives and migration of retained event data.',
    reference:'https://docs.aws.amazon.com/frauddetector/latest/ug/frauddetector-availability-change.html',
  },
  'amazon-kendra': {
    status:'existing-customers-only',effective:'2026-07-30',checked:'2026-11-25',
    message:'Kendra closed to new customers July30,2026 after entering maintenance June30. Verify existing service access. Evaluate Bedrock Managed Knowledge Base for new search; permissions, connectors and feature gaps need explicit migration design.',
    reference:'https://docs.aws.amazon.com/kendra/latest/dg/kendra-availability-change.html',
  },
  'aws-migration-hub': {
    status:'existing-customers-only',effective:'2025-11-07',retirement:'2027-03-31',checked:'2026-12-16',
    message:'Migration Hub is closed to new customers and retires March 31, 2027, together with Application Discovery Service. Existing customers must plan retention/export and transition before retirement. Evaluate AWS Transform separately. Catalog/API presence grants no access; this notice does not disable MGN, DMS or Transform.',
    reference:'https://docs.aws.amazon.com/migrationhub/latest/ug/getting-started.md',
  },
  'aws-migration-hub-config': {
    status:'existing-customers-only',effective:'2025-11-07',retirement:'2027-03-31',checked:'2026-12-16',
    message:'Migration Hub home-region configuration belongs to the existing-customer Migration Hub service, retiring March 31, 2027. The finite reader only verifies an existing home region; it does not create configuration or establish service access. Plan underlying record retention/export separately.',
    reference:'https://docs.aws.amazon.com/migrationhub/latest/ug/getting-started.md',
  },
  'aws-migration-hub-refactor-spaces': {
    status:'existing-customers-only',effective:'2025-11-07',checked:'2026-12-04',
    message:'Refactor Spaces closed to new customers November 7, 2025. Verify existing account access and the ongoing migration project before configuring resources. Existing customers can complete ongoing projects; evaluate AWS Transform for new projects.',
    reference:'https://docs.aws.amazon.com/migrationhub-refactor-spaces/latest/userguide/migrationhub-availability-change.html',
  },
  'aws-migration-hub-orchestrator': {
    status:'existing-customers-only',effective:'2025-11-07',checked:'2026-11-25',
    message:'Migration Hub, including Orchestrator, is closed to new customers. Verify the existing account project and service access; evaluate AWS Transform for new migration orchestration.',
    reference:'https://docs.aws.amazon.com/migrationhub/latest/ug/migrationhub-availability-change.html',
  },
  'migration-hub-strategy-recommendations': {
    status:'existing-customers-only',effective:'2025-11-07',checked:'2026-11-25',
    message:'Migration Hub, including Strategy Recommendations, is closed to new customers. Existing eligible customers may finish projects; evaluate AWS Transform for new assessment work.',
    reference:'https://docs.aws.amazon.com/migrationhub/latest/ug/migrationhub-availability-change.html',
  },
  'amazon-workspaces-secure-browser': {
    status:'existing-customers-only',effective:'2026-10-29',checked:'2026-11-25',
    message:'WorkSpaces Secure Browser closed to new customers October29,2026. Existing customers can continue. Evaluate WorkSpaces Applications with an approved managed Chrome image and separately designed SSO, policies and audit logging for new deployments.',
    reference:'https://docs.aws.amazon.com/workspaces-web/latest/adminguide/workspaces-secure-browser-maintenance-mode.html',
  },
  'amazon-devops-guru': {
    status:'existing-customers-only',effective:'2026-10-29',checked:'2026-11-25',
    message:'DevOps Guru closed to new customers on October29,2026 and ends support September30,2027. Verify preexisting account access. Plan export of required insights and transition to CloudWatch/DevOps Agent before shutdown; do not select it as a new migration destination.',
    reference:'https://docs.aws.amazon.com/devops-guru/latest/userguide/devops-guru-end-of-support.html',
  },
  'alexa-for-business': {
    status:'retired',checked:'2026-11-24',
    message:'AWS states that Alexa for Business has retired and is no longer supported. This historical entry cannot generate a new deployment; an exact retirement date has not been established here.',
    reference:'https://docs.aws.amazon.com/sdk-for-sap-abap/v1/api/latest/afb/index.html',
  },
  'amazon-elastic-inference': {
    status:'retired',checked:'2026-11-24',
    message:'AWS marks Elastic Inference unavailable and its accelerator API deprecated. This historical entry cannot generate a new deployment; an exact retirement date has not been established here.',
    reference:'https://docs.aws.amazon.com/AWSEC2/latest/APIReference/API_ElasticInferenceAccelerator.html',
  },
  'aws-cloud9': { status: 'existing-customers-only', effective: '2024-07-25', checked: '2026-11-23', message: 'AWS Cloud9 is closed to new customers. Verify that this account already has service access before planning more Cloud9 resources.', reference: 'https://docs.aws.amazon.com/cloud9/latest/user-guide/history.html' },
  'amazon-cloudsearch': { status: 'existing-customers-only', effective: '2024-07-25', checked: '2026-11-23', message: 'Amazon CloudSearch is closed to new customers. Existing customers can continue; review account eligibility and the OpenSearch migration path.', reference: 'https://aws.amazon.com/blogs/big-data/transition-from-amazon-cloudsearch-to-amazon-opensearch-service/' },
  'amazon-cloudsearch-domain': { status: 'existing-customers-only', effective: '2024-07-25', checked: '2026-11-23', message: 'CloudSearch runtime access requires an existing eligible CloudSearch account. This API entry does not provide new-customer onboarding.', reference: 'https://aws.amazon.com/blogs/big-data/transition-from-amazon-cloudsearch-to-amazon-opensearch-service/' },
  'amazon-forecast': { status: 'existing-customers-only', effective: '2024-07-29', checked: '2026-11-23', message: 'Amazon Forecast is closed to new customers. Verify existing account eligibility; evaluate the documented transition for a new implementation.', reference: 'https://aws.amazon.com/blogs/machine-learning/transition-your-amazon-forecast-usage-to-amazon-sagemaker-canvas/' },
  'amazon-forecast-query-service': { status: 'existing-customers-only', effective: '2024-07-29', checked: '2026-11-23', message: 'Forecast query APIs require an existing eligible Forecast account and prepared predictor/forecast resources.', reference: 'https://aws.amazon.com/blogs/machine-learning/transition-your-amazon-forecast-usage-to-amazon-sagemaker-canvas/' },
  'amazon-codecatalyst': { status: 'existing-customers-only', effective: '2025-11-07', checked: '2026-11-23', message: 'CodeCatalyst is closed to new customers. Existing customers can use existing spaces; creating new spaces is no longer available.', reference: 'https://docs.aws.amazon.com/codecatalyst/latest/userguide/migration.html' },
  'aws-systems-manager-incident-manager': { status: 'existing-customers-only', effective: '2025-11-07', checked: '2026-11-23', message: 'Incident Manager accepts existing customers only, in accounts where it was already enabled. Check account access before building additional resources.', reference: 'https://docs.aws.amazon.com/incident-manager/latest/userguide/incident-manager-availability-change.html' },
  'aws-systems-manager-incident-manager-contacts': { status: 'existing-customers-only', effective: '2025-11-07', checked: '2026-11-23', message: 'Incident Manager contacts require an existing eligible Incident Manager account; this resource API does not reopen new-customer access.', reference: 'https://docs.aws.amazon.com/incident-manager/latest/userguide/incident-manager-availability-change.html' },
  'ssm-incident-manager-incidents': { status: 'existing-customers-only', effective: '2025-11-07', checked: '2026-11-23', message: 'Incident Manager incident resources require an existing account where the service was already enabled.', reference: 'https://docs.aws.amazon.com/incident-manager/latest/userguide/incident-manager-availability-change.html' },
  ...Object.fromEntries(shutdowns.map(([id, effective]) => [id, {
    status: 'retired' as const, effective, checked: '2026-11-24',
    message: 'AWS lists this product in full shutdown as of ' + effective + '. This historical entry cannot generate a new deployment.',
    reference: shutdownReference,
  }])),
  'amazon-honeycode': {
    status: 'retired', effective: '2024-02-29', checked: '2026-11-23',
    message: 'Amazon Honeycode ended on February 29, 2024. This historical catalog entry cannot be used for a new deployment.',
    reference: 'https://aws.amazon.com/blogs/aws/introducing-amazon-honeycode-build-web-mobile-apps-without-writing-code/',
  },
  'aws-app-runner': {
    status: 'existing-customers-only', effective: '2026-04-30', checked: '2026-11-20',
    message: 'Existing App Runner customers only. AWS closed the service to new customers on April 30, 2026; existing customers can continue creating resources.',
    reference: 'https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html',
  },
};

/** Feature-level restrictions must not disable active siblings in a combined service entry. */
const liveAnalytics:ServiceAvailability={status:'existing-customers-only',checked:'2026-11-25',message:'Timestream for LiveAnalytics is closed to new customers; the exact closure date has not been established here. Verify existing account access. Timestream for InfluxDB is a separate active offering, not a compatible drop-in API.',reference:'https://docs.aws.amazon.com/general/latest/gr/maintenance_services.html'};
const simpleAd:ServiceAvailability={status:'existing-customers-only',checked:'2026-11-25',message:'Simple AD is closed to new customers; the exact closure date has not been established here. Existing eligible customers can create additional Simple AD directories. Managed Microsoft AD and AD Connector are separate active alternatives.',reference:'https://docs.aws.amazon.com/directoryservice/latest/admin-guide/simple-ad-availability-change.html'};
const glueRay:ServiceAvailability={status:'existing-customers-only',effective:'2026-04-30',checked:'2026-11-25',message:'Glue for Ray is closed to new customers. Verify existing Ray access only when the command is glueray; Spark ETL and Python-shell jobs are separate capabilities. Evaluate Ray on EKS with explicitly designed runtime/dependency migration.',reference:'https://docs.aws.amazon.com/glue/latest/dg/awsglue-ray-jobs-availability-change.html'};
const classicAgents:ServiceAvailability={status:'existing-customers-only',effective:'2026-07-30',checked:'2026-11-25',message:'Creating Bedrock Agents Classic requires an account with eligible prior Agents activity. Verify the per-account allowlist; evaluate AgentCore for new agents. Bedrock models, Knowledge Bases, Guardrails and operations on existing agents remain separate active capabilities.',reference:'https://docs.aws.amazon.com/bedrock/latest/userguide/agents-classic-maintenance-mode.html'};
const defenderDetect:ServiceAvailability={status:'existing-customers-only',effective:'2026-08-31',checked:'2026-12-03',message:'IoT Device Defender Detect (rules detect and ML detect) is closed to new customers from August31,2026. Verify established Detect access in this account before configuring security profiles, their custom metrics or metric dimensions; ordinary IoT Core access is insufficient. Device Defender Audit remains fully available. Eligibility does not authorize telemetry collection, data transfer or automated mitigation.',reference:'https://docs.aws.amazon.com/iot-device-defender/latest/devguide/dd-detect-availability-change.html'};
const omicsAnalytics:ServiceAvailability={status:'existing-customers-only',effective:'2025-11-07',checked:'2026-11-25',message:'HealthOmics variant and annotation stores are closed to new customers. Verify existing analytics-store eligibility. Sequence/reference stores and workflows are separate capabilities; migration to reviewed S3 tables/ETL requires schema, clinical-data handling and integrity validation.',reference:'https://docs.aws.amazon.com/omics/latest/dev/variant-store-availability-change.html'};
const objectLambda:ServiceAvailability={status:'existing-customers-only',effective:'2025-11-07',checked:'2026-11-25',message:'S3 Object Lambda is restricted to existing users and eligible selected APN partner solutions. Verify actual account/partner access; an ordinary S3 or Lambda account is insufficient. S3 buckets, storage classes and ordinary Lambda invocation remain available.',reference:'https://docs.aws.amazon.com/AmazonS3/latest/userguide/amazons3-ol-change.html'};
const snsProtection:ServiceAvailability={status:'existing-customers-only',effective:'2026-04-30',checked:'2026-11-25',message:'SNS message data protection is closed to new customers. Verify existing configured-policy eligibility in this account before adding a data protection policy. Ordinary SNS topics/subscriptions remain available; any alternative content-inspection path needs explicit data-handling authorization.',reference:'https://docs.aws.amazon.com/sns/latest/dg/sns-message-data-protection-availability-change.html'};
const workspacesPools:ServiceAvailability={status:'existing-customers-only',effective:'2026-07-31',checked:'2026-12-16',message:'WorkSpaces Pools stopped accepting new customers July31,2026 and ends support December31,2027. Confirm actual existing Pools account eligibility and a reviewed POOLS directory/SAML setup. WorkSpaces Personal and WorkSpaces Applications are separate capabilities; no automatic replacement or migration is performed.',reference:'https://docs.aws.amazon.com/workspaces/latest/adminguide/wsp-pools-end-of-support.html'};
export const AWS_RESOURCE_AVAILABILITY:Readonly<Record<string,ServiceAvailability>>={
  aws_workspaces_pool:workspacesPools,
  'AWS::WorkSpaces::WorkspacesPool':workspacesPools,
  ...Object.fromEntries(['AWS::RefactorSpaces::Application','AWS::RefactorSpaces::Environment','AWS::RefactorSpaces::Route','AWS::RefactorSpaces::Service','aws_migrationhub_refactor_spaces_application','aws_migrationhub_refactor_spaces_environment','aws_migrationhub_refactor_spaces_route','aws_migrationhub_refactor_spaces_service'].map(type=>[type,AWS_SERVICE_AVAILABILITY['aws-migration-hub-refactor-spaces']!])),
  ...Object.fromEntries(['aws_chimesdkvoice_sip_media_application','aws_chimesdkvoice_sip_rule','AWS::Chime::SipMediaApplication'].map(type=>[type,pstnAudio])),
  ...Object.fromEntries(['aws_kinesis_analytics_application','AWS::KinesisAnalytics::Application','AWS::KinesisAnalytics::ApplicationOutput','AWS::KinesisAnalytics::ApplicationReferenceDataSource'].map(type=>[type,kinesisSql])),
  ...Object.fromEntries(['aws_sagemaker_flow_definition','aws_sagemaker_human_task_ui','aws_sagemaker_labeling_job','aws_sagemaker_workforce','aws_sagemaker_workteam','aws_sagemaker_data_quality_job_definition','aws_sagemaker_monitoring_schedule','AWS::SageMaker::HumanTaskUi','AWS::SageMaker::Workforce','AWS::SageMaker::Workteam','AWS::SageMaker::DataQualityJobDefinition','AWS::SageMaker::ModelQualityJobDefinition','AWS::SageMaker::ModelBiasJobDefinition','AWS::SageMaker::ModelExplainabilityJobDefinition','AWS::SageMaker::MonitoringSchedule'].map(type=>[type,sagemakerRestricted])),
  aws_codegurureviewer_repository_association:AWS_SERVICE_AVAILABILITY['amazon-codeguru-reviewer']!,
  aws_codecatalyst_space:{...AWS_SERVICE_AVAILABILITY['amazon-codecatalyst']!,newDeploymentsBlocked:true,message:'CodeCatalyst does not permit creating new spaces, including for existing customers. Existing eligible spaces can continue to be used; choose a supported resource within an established space instead.',reference:'https://docs.aws.amazon.com/codecatalyst/latest/userguide/migration.html'},
  'AWS::CodeCatalyst::Space':{...AWS_SERVICE_AVAILABILITY['amazon-codecatalyst']!,newDeploymentsBlocked:true,message:'CodeCatalyst does not permit creating new spaces, including for existing customers. Existing eligible spaces can continue to be used; choose a supported resource within an established space instead.',reference:'https://docs.aws.amazon.com/codecatalyst/latest/userguide/migration.html'},
  'community.aws.inspector_target':AWS_SERVICE_AVAILABILITY['inspector-classic']!,
  ...Object.fromEntries(['aws_kendra_index','aws_kendra_data_source','aws_kendra_experience','aws_kendra_faq','aws_kendra_query_suggestions_block_list','aws_kendra_thesaurus'].map(type=>[type,AWS_SERVICE_AVAILABILITY['amazon-kendra']!])),
  ...Object.fromEntries(['aws_lex_bot','aws_lex_bot_alias','aws_lex_intent','aws_lex_slot_type'].map(type=>[type,lexV1])),
  ...Object.fromEntries(['aws_sagemaker_device','aws_sagemaker_device_fleet','AWS::SageMaker::Device','AWS::SageMaker::DeviceFleet'].map(type=>[type,edgeManager])),
  ...Object.fromEntries(['aws_cloudtrail_event_data_store','AWS::CloudTrail::EventDataStore','AWS::CloudTrail::Channel','AWS::CloudTrail::Dashboard','AWS::CloudTrail::ResourcePolicy'].map(type=>[type,lake])),
  ...Object.fromEntries(['aws_timestreamwrite_database','aws_timestreamwrite_table','aws_timestreamquery_scheduled_query','AWS::Timestream::Database','AWS::Timestream::Table','AWS::Timestream::ScheduledQuery'].map(type=>[type,liveAnalytics])),
  'AWS::DirectoryService::SimpleAD':simpleAd,
  ...Object.fromEntries(['aws_bedrockagent_agent','AWS::Bedrock::Agent'].map(type=>[type,classicAgents])),
  ...Object.fromEntries(['aws_iot_security_profile','aws_iot_security_profile_attachment','AWS::IoT::SecurityProfile','AWS::IoT::CustomMetric','AWS::IoT::Dimension'].map(type=>[type,defenderDetect])),
  ...Object.fromEntries(['aws_omics_variant_store','aws_omics_annotation_store','AWS::Omics::VariantStore','AWS::Omics::AnnotationStore'].map(type=>[type,omicsAnalytics])),
  ...Object.fromEntries(['aws_s3control_object_lambda_access_point','aws_s3control_object_lambda_access_point_policy','AWS::S3ObjectLambda::AccessPoint','AWS::S3ObjectLambda::AccessPointPolicy'].map(type=>[type,objectLambda])),
  aws_sns_topic_data_protection_policy:snsProtection,
};

/** Reviewed product namespaces only; a feature retirement must never disable an active sibling. */
const RESOURCE_FAMILIES:readonly (readonly [string,string])[]=[
  ['aws_managedblockchain_','amazon-managed-blockchain'],['AWS::ManagedBlockchain::','amazon-managed-blockchain'],
  ['aws_glacier_','s3-glacier'],
  ['aws_cloud9_','aws-cloud9'],['AWS::Cloud9::','aws-cloud9'],
  ['aws_cloudsearch_','amazon-cloudsearch'],['AWS::CloudSearch::','amazon-cloudsearch'],
  ['aws_forecast_','amazon-forecast'],['AWS::Forecast::','amazon-forecast'],
  ['aws_codecatalyst_','amazon-codecatalyst'],['AWS::CodeCatalyst::','amazon-codecatalyst'],
  ['aws_apprunner_','aws-app-runner'],['AWS::AppRunner::','aws-app-runner'],
  ['aws_ssmcontacts_','aws-systems-manager-incident-manager-contacts'],['AWS::SSMContacts::','aws-systems-manager-incident-manager-contacts'],
  ['aws_ssmincidents_','aws-systems-manager-incident-manager'],['AWS::SSMIncidents::','aws-systems-manager-incident-manager'],
  ['aws_auditmanager_','aws-audit-manager'],['AWS::AuditManager::','aws-audit-manager'],
  ['aws_devopsguru_','amazon-devops-guru'],['AWS::DevOpsGuru::','amazon-devops-guru'],
  ['AWS::Kendra::','amazon-kendra'],
  ['aws_m2_','aws-mainframe-modernization'],['AWS::M2::','aws-mainframe-modernization'],
  ['aws_qbusiness_','qbusiness'],['AWS::QBusiness::','qbusiness'],
  ['aws_workspacesweb_','amazon-workspaces-secure-browser'],['AWS::WorkSpacesWeb::','amazon-workspaces-secure-browser'],
  ['aws_iotfleetwise_','aws-iot-fleetwise'],['AWS::IoTFleetWise::','aws-iot-fleetwise'],
  ['aws_servicecatalogappregistry_','aws-service-catalog-app-registry'],['AWS::ServiceCatalogAppRegistry::','aws-service-catalog-app-registry'],
  ['aws_route53recoveryreadiness_','aws-route53-recovery-readiness'],['AWS::Route53RecoveryReadiness::','aws-route53-recovery-readiness'],
  ['aws_appmesh_','aws-app-mesh'],['AWS::AppMesh::','aws-app-mesh'],
  ['aws_evidently_','cloudwatch-evidently'],['AWS::Evidently::','cloudwatch-evidently'],
  ['aws_elastictranscoder_','amazon-elastic-transcoder'],['AWS::ElasticTranscoder::','amazon-elastic-transcoder'],
  ['aws_iotanalytics_','aws-iot-analytics'],['AWS::IoTAnalytics::','aws-iot-analytics'],
  ['aws_iotevents_','aws-iot-events'],['AWS::IoTEvents::','aws-iot-events'],
  ['aws_opsworks_','aws-opsworks'],['AWS::OpsWorks::','aws-opsworks'],
  ['aws_qldb_','amazon-quantum-ledger-database'],['AWS::QLDB::','amazon-quantum-ledger-database'],
  ['aws_finspace_','amazon-finspace'],['AWS::FinSpace::','amazon-finspace'],
  ['aws_waf_','waf-classic'],['AWS::WAF::','waf-classic'],['community.aws.waf_','waf-classic'],
  ['aws_wafregional_','waf-classic-regional'],['AWS::WAFRegional::','waf-classic-regional'],
  ['aws_codestar_project','taxonomy:codestar'],['AWS::CodeStar::','taxonomy:codestar'],
];
export function awsAvailabilityForResource(type:string):ServiceAvailability|undefined{
  const exact=AWS_RESOURCE_AVAILABILITY[type];if(exact)return exact;
  const family=RESOURCE_FAMILIES.find(([prefix])=>type.startsWith(prefix));return family?AWS_SERVICE_AVAILABILITY[family[1]]:undefined;
}

/** Generic resources can represent both maintained and active variants. Never gate the entire type. */
export const AWS_BLUEPRINT_VARIANT_AVAILABILITY:Readonly<Record<string,{readonly availability:ServiceAvailability;readonly input:string;readonly jsonProperty?:string;readonly values?:readonly string[];readonly notValues?:readonly string[]}>>={
  res_aws_workspaces_directory:{availability:workspacesPools,input:'r.workspace_type',values:['POOLS']},
  res_aws_cloudhsm_v2_cluster:{availability:hsm1,input:'r.hsm_type',values:['hsm1.medium']},
  'cfn:AWS::CloudHSM::Cluster':{availability:hsm1,input:'HsmType',values:['hsm1.medium']},
  res_aws_kinesisanalyticsv2_application:{availability:kinesisSql,input:'r.runtime_environment',values:['SQL-1_0']},
  'cfn:AWS::KinesisAnalyticsV2::Application':{availability:kinesisSql,input:'RuntimeEnvironment',values:['SQL-1_0']},
  // The generic directory resource defaults to SimpleAD when type is omitted.
  res_aws_directory_service_directory:{availability:simpleAd,input:'r.type',values:['','SimpleAD']},
  res_aws_glue_job:{availability:glueRay,input:'r.command.name',values:['glueray']},
  'cfn:AWS::Glue::Job':{availability:glueRay,input:'Command',jsonProperty:'Name',values:['glueray']},
  'cfn:AWS::SNS::Topic':{availability:snsProtection,input:'DataProtectionPolicy',notValues:['']},
};
