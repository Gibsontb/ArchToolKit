/** Verified data-plane entries. These are not aliases for creating new infrastructure. */
export const AWS_RUNTIME_APIS = {
  'amazonapigatewaymanagementapi':{
    setupService:'amazonapigatewayv2',setupEngine:'cloudformation',setupBlueprint:'cfn:AWS::ApiGatewayV2::Api',
    message:'API Gateway Management API operates on existing WebSocket connections: GetConnection reads metadata, PostToConnection sends data, and DeleteConnection disconnects a client. Open API Gateway V2 setup only as a related prerequisite; explicitly choose WEBSOCKET, not HTTP or a REST API. Reuse the existing API and deployed stage unless a separate approved change requires new infrastructure. The callback endpoint is HTTPS for the actual API/stage, with custom-domain mappings handled explicitly; it is not the client wss URL or a generic regional management endpoint. Sign requests with SigV4 and scope execute-api:ManageConnections to the approved API, stage and connection operations. Qualify authenticated connection ownership, connection registry expiry, payload limits, GoneException cleanup, throttling/backpressure, delivery/idempotency behavior and sensitive payload handling. Connection existence does not prove end-user authorization. This setup link sends no data, disconnects nobody, creates no connections and does not implement a callback client or migration.',
    reference:'https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-how-to-call-websocket-api-connections.html',
  },
  'amazon-cognito-sync':{
    setupService:'amazon-cognito-identity',setupEngine:'terraform',setupBlueprint:'res_aws_cognito_identity_pool',
    message:'Cognito Sync synchronizes per-identity application datasets for eligible existing customers. Verify prior Sync access and the existing identity-pool ID, identity IDs, regional endpoints and scoped dataset permissions before using its data APIs. The separate identity-pool setup link is only a related prerequisite form; reuse the existing pool unless a separately approved change requires a new one. Creating a user pool or identity pool does not establish Sync eligibility, migrate datasets or implement synchronization. Qualify client sync-session tokens, record sync counts, conflict resolution, pagination, deletion/tombstones, offline caches, privacy and per-user authorization. For a new application, design AppSync or DynamoDB with explicit schema/data transfer and client API changes. No identities, datasets, user records, sync sessions, notifications or migrations are created/read/written here.',
    reference:'https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-sync.html',
  },
  'aws-cloudtrail-data-service':{
    setupService:'aws-cloudtrail',setupEngine:'cloudformation',setupBlueprint:'cfn:AWS::CloudTrail::Channel',
    message:'CloudTrail Data PutAuditEvents ingests application audit records into CloudTrail Lake through a channel. Open eligible existing-customer Lake channel setup, not an ordinary trail. Review exact channel/event-data-store owners and regions, Custom or partner source, scoped cloudtrail-data:PutAuditEvents permissions, resource policy and any required external ID, event schema/checksum/unique IDs, sensitive audit-data handling, retention and ingestion/query charges. Channel setup does not submit records or implement an ingestion client; that client must handle successful and failed entries independently. Account/organization Lake eligibility and actual workload authorization require separate verification. No audit events or external IDs are submitted here.',
    reference:'https://docs.aws.amazon.com/awscloudtraildata/latest/APIReference/API_PutAuditEvents.html',
  },
  'route53-recovery-cluster': {
    setupService:'aws-route53-recovery-control-config',setupEngine:'terraform',setupBlueprint:'aws_service_arc_routing_foundation',
    message:'ARC Recovery Cluster is the routing-control data plane. Open the two-cell foundation and exported resource-verification/maintenance pair-switch clients. Switching requires an existing bootstrapped pair, both exactly-one safeguards, approved unchanged baseline/source states and explicit account/target/readiness confirmation. It uses an actual returned Oregon endpoint with matching signing region, one batch and no safety overrides/retries. This lane needs live control-plane metadata; it is not cached/offline incident recovery. Configuration uses us-west-2. Independently verify target capacity, replication, DNS, application acceptance, authorization and actual cluster/control costs. This navigation executes no state change and does not enable ARC Readiness or Region switch.',
    reference:'https://docs.aws.amazon.com/routing-control/latest/APIReference/Welcome.html',
  },
  'amazon-keyspaces-streams': {
    setupService:'amazon-keyspaces-for-apache-cassandra',setupEngine:'terraform',setupBlueprint:'aws_service_keyspaces_cdc',
    message:'Keyspaces Streams consumes CDC changes from an existing table. Open the first-stream preparation workflow to capture an approved table baseline and explicitly enable only CDC. Consumer deployment, shard processing, checkpointing, replay and initial-table extraction remain separate; this setup neither reads rows nor proves completed replication. Review immutable view type, sensitive keys/images, 24-hour retention, regional endpoints, permissions and actual capture/read/consumer charges.',
    reference:'https://docs.aws.amazon.com/keyspaces/latest/devguide/cdc_how-to-use.html',
  },
  'payment-cryptography-data-plane': {
    setupService:'aws-payment-cryptography',setupEngine:'terraform',setupBlueprint:'res_aws_paymentcryptography_key',
    message:'Payment Cryptography Data Plane uses existing payment keys for encryption, decryption, PIN/MAC/card-data generation, verification and translation. Open Payment Cryptography key setup separately; these are payment-service keys, not ordinary KMS keys. Validate actual key usage/modes/algorithm, issuer/acquirer permissions, PAN/PIN and cryptogram handling, request costs and the exact cryptographic module/endpoint and PCI/federal boundary evidence before any data operation. Key creation alone does not implement a payment transaction client or prove compliance. No key material or payment data is submitted here.',
    reference:'https://docs.aws.amazon.com/payment-cryptography/latest/DataAPIReference/Welcome.html',
  },
  'amazon-augmented-ai-runtime': {
    setupService:'amazon-augmented-ai',setupEngine:'terraform',setupBlueprint:'aws_service_a2i_private_loop',
    message:'A2I Runtime manages human review loops for an existing workflow. Open the private custom-task client for reviewed baseline capture, one explicitly confirmed start and status; the same A2I dropdown retains flow definition, task template and workforce/workteam setup. Existing access to the specific A2I feature is required. Payloads can be disclosed to human workers and outputs stored in S3: verify actual recipients, data boundary, encryption, retention and cost. The client excludes public/vendor workers, built-in task activation and stop/delete actions. No task or record is sent by this navigation.',
    reference:'https://docs.aws.amazon.com/sagemaker/latest/dg/a2i-api-references.html',
  },
  'amazon-location-service-maps-v2': {
    setupService:'amazon-location-service',setupEngine:'cloudformation',setupBlueprint:'cfn:AWS::Location::APIKey',
    message:'Maps V2 calls GetTile, GetStyleDescriptor, GetStaticMap, GetSprites and GetGlyphs directly; it does not require a V1 Map resource. Authorize with scoped SigV4 credentials or an API key. Optional API-key setup opens separately: restrict actual V2 actions/resources, expiry and application origins; protect bearer keys and qualify quotas, attribution, licensing, regional availability and request charges. This entry does not create a V1 map, make map requests or implement a rendering client.',
    reference:'https://docs.aws.amazon.com/location/latest/APIReference/API_geomaps_GetTile.html',
  },
  'amazon-location-service-places-v2': {
    setupService:'amazon-location-service',setupEngine:'cloudformation',setupBlueprint:'cfn:AWS::Location::APIKey',
    message:'Places V2 geocodes, searches and resolves places through geo-places; a V1 PlaceIndex is not the V2 prerequisite. Use scoped SigV4 credentials or an API key; the setup link is optional key management. Qualify exact V2 actions, key restrictions/expiry, region coverage and address/location-data authorization. Geocode responses persisted in customer infrastructure require IntendedUse Storage with the applicable terms and higher request rate; SingleUse is not a storage entitlement. No addresses or queries are sent here.',
    reference:'https://docs.aws.amazon.com/location/latest/APIReference/API_geoplaces_Geocode.html',
  },
  'amazon-location-service-routes-v2': {
    setupService:'amazon-location-service',setupEngine:'cloudformation',setupBlueprint:'cfn:AWS::Location::APIKey',
    message:'Routes V2 calculates routes, matrices and isolines, optimizes waypoints and snaps traces through geo-routes. A V1 RouteCalculator is not the V2 prerequisite. Use scoped SigV4 credentials or an API key; the setup link is optional key management. Review exact actions, expiry/origin restrictions, region/mode coverage, routing-data handling, quotas and billable request dimensions. Application routing, safety validation and permitted result storage require separate qualification; no coordinates or requests are submitted here.',
    reference:'https://docs.aws.amazon.com/location/latest/APIReference/API_Operations.html',
  },
  'agents-for-amazon-bedrock-runtime': {
    setupService:'bedrock-agents',
    message:'Bedrock Agents Runtime invokes existing agents/flows and retrieves knowledge-base data; it also manages sessions and can execute agent actions. Choose the actual agent, flow or knowledge-base setup separately. Creating Agents Classic or invoking inline agents requires eligible prior account usage; knowledge-base retrieval is a separate capability. Runtime calls, model costs, tool effects, prompt/document handling and access enforcement need explicit application qualification, not another infrastructure form.',
    reference:'https://docs.aws.amazon.com/bedrock/latest/APIReference/API_Operations_Agents_for_Amazon_Bedrock_Runtime.html',
  },
  'amazon-sagemaker-feature-store-runtime': {
    setupService:'amazon-sagemaker-ai',setupEngine:'terraform',setupBlueprint:'res_aws_sagemaker_feature_group',
    message:'Feature Store Runtime reads, writes and deletes records in an existing feature group. Open feature-group setup for online/offline storage, identifiers and access configuration. Record mutations, event-time ordering, consistency, TTL/deletion behavior and sensitive feature handling need a separately authorized data client. This navigation does not provision another model endpoint or claim complete data ingestion.',
    reference:'https://docs.aws.amazon.com/sagemaker/latest/APIReference/API_Operations_Amazon_SageMaker_Feature_Store_Runtime.html',
  },
  'amazon-personalize-events': {
    setupService:'amazon-personalize',setupEngine:'cloudformation',setupBlueprint:'cfn:AWS::Personalize::EventTracker',
    message:'Personalize Events ingests interaction, user, item and action data into existing Personalize resources. Open event-tracker setup separately from runtime ingestion. Qualify consent/privacy, dataset/schema ownership, tracking identifiers, timestamps, duplicate handling and scoped write permissions before sending events; no events or user records are sent by this entry.',
    reference:'https://docs.aws.amazon.com/personalize/latest/dg/API_Operations_Amazon_Personalize_Events.html',
  },
  'amazon-personalize-runtime': {
    setupService:'amazon-personalize',
    message:'Personalize Runtime requests recommendations or personalized rankings from existing prepared resources. Dataset/solution preparation belongs to Personalize setup; campaign/recommender creation and a production inference client still require their own qualified workflows. User identifiers, context, recommendation output and inference charges need explicit data-handling and access approval. Runtime access does not create another dataset group.',
    reference:'https://docs.aws.amazon.com/personalize/latest/dg/API_Operations_Amazon_Personalize_Runtime.html',
  },
  'amazon-lex-runtime-v2': {
    setupService:'amazon-lex',setupEngine:'cloudformation',setupBlueprint:'cfn:AWS::Lex::BotAlias',
    message:'Lex V2 Runtime recognizes text/audio against an existing bot alias, locale and session. Open V2 bot-alias setup, then qualify the bot version, locale, session identity, conversation/audio logging, retention and scoped invoke permissions. Fulfillment hooks can run application actions. No conversations, audio or fulfillment calls run here; retired Lex V1 is not a compatible runtime alias.',
    reference:'https://docs.aws.amazon.com/lexv2/latest/APIReference/API_runtime_RecognizeText.html',
  },
  'aws-appconfig-data': {
    setupService:'aws-appconfig',
    message:'Use the existing-configuration reader below for one approved hosted/freeform payload with an exact deployment, version label and owner-approved content hash. The initial receiver supports a protected POSIX controller in us-east-1 or us-west-2; it uses one session token once and does not poll or apply configuration. Open separate AppConfig setup only for an authorized resource or rollout change. Production Agent integration, caching, refresh and application behavior require separate qualification.',
    reference:'https://docs.aws.amazon.com/appconfig/latest/userguide/about-data-plane.html',
  },
  'aws-iot-data-plane': {
    setupService:'aws-iot-core',
    message:'IoT Data publishes MQTT messages and operates on existing device shadows/retained data. Open IoT Core setup for the existing service resources and policies. Runtime messaging, endpoint/device identity, topic/shadow permissions and data handling need a separate authorized application flow; publishing can have device side effects and an empty retained payload can delete retained data.',
    reference:'https://docs.aws.amazon.com/iot/latest/apireference/API_iotdata_Publish.html',
  },
  'aws-signer-data-plane': {
    setupService:'aws-signer',
    message:'Signer Data Plane retrieves revocation status for existing signed artifacts. Open Signer setup for signing profiles and related resources. Revocation checks are separate from creating a profile, signing an artifact and validating its full signature/trust chain; the existing resource builders do not constitute a complete artifact verification client.',
    reference:'https://docs.aws.amazon.com/service-authorization/latest/reference/list_signer.html',
  },
  'amazon-kinesis-video-webrtc-storage': {
    setupService: 'amazon-kinesis-video-streams',
    message: 'WebRTC Storage joins cloud storage sessions for an existing configured channel. Open Kinesis Video Streams setup and select retained-media ingestion preparation for the scoped participant policies and separately confirmed association operation. Joining a session is a distinct application/media action; GovCloud ingestion/storage is unavailable.',
    reference: 'https://docs.aws.amazon.com/kinesisvideostreams/latest/APIReference/API_Operations.html',
  },
  'amazon-kinesis-video-signaling-channels': {
    setupService: 'amazon-kinesis-video-streams',
    message: 'The Signaling Channels API obtains ICE configuration for existing WebRTC channels. Open Kinesis Video Streams setup and select the single-master WebRTC signaling workflow, separately from MKV stream setup. ICE responses contain temporary relay credentials; SDK peers, media handling and effective access need separate application qualification.',
    reference: 'https://docs.aws.amazon.com/kinesisvideostreams/latest/APIReference/API_Operations.html',
  },
  'amazon-kinesis-video-streams-media': {
    setupService: 'amazon-kinesis-video-streams',
    message: 'Kinesis Video Media reads or publishes media against an existing stream through GetMedia/PutMedia and its discovered data endpoint. Open Kinesis Video Streams setup for the stream and access configuration. Producer credentials, retention, media handling and explicit data operations require separate application review.',
    reference: 'https://docs.aws.amazon.com/kinesisvideostreams/latest/APIReference/API_Operations.html',
  },
  'amazon-kinesis-video-streams-archived-media': {
    setupService: 'amazon-kinesis-video-streams',
    message: 'Archived Media reads retained stream fragments, clips/images and playback sessions. Open Kinesis Video Streams setup separately. Playback URLs contain access tokens; protect them as credentials and verify the selected stream retention and data authorization before reading media.',
    reference: 'https://docs.aws.amazon.com/kinesisvideostreams/latest/APIReference/API_Operations.html',
  },
  'amazon-connect-participant-service': {
    setupService: 'amazon-connect-customer',
    message: 'Connect Participant manages connections, messages, attachments and transcripts for an existing contact. Open Connect Customer setup for the contact-center resources. Participant/connection tokens and chat data require a separately authorized application flow; these APIs do not provision a new contact center.',
    reference: 'https://docs.aws.amazon.com/connect/latest/APIReference/API_connect-participant_CreateParticipantConnection.html',
  },
  'amazon-eks-auth': {
    setupService: 'amazon-elastic-kubernetes-service',setupEngine:'terraform',setupBlueprint:'aws_service_eks_pod_identity_s3',
    message: 'EKS Auth supplies temporary workload credentials to the EKS Pod Identity Agent. Open EKS setup for the existing-cluster Pod Identity association workflow. Applications use the SDK container credential provider; they do not call this agent API directly.',
    reference: 'https://docs.aws.amazon.com/eks/latest/APIReference/API_auth_AssumeRoleForPodIdentity.html',
  },
  'amazon-sagemaker-runtime': {
    setupService: 'amazon-sagemaker-ai',setupEngine:'terraform',setupBlueprint:'aws_service_sagemaker_endpoint',
    message: 'SageMaker Runtime invokes existing hosted endpoints. Open SageMaker AI setup to create the supported single-model CPU endpoint and private synchronous client access; asynchronous and streaming deployments require separate workflows.',
    reference: 'https://docs.aws.amazon.com/sagemaker/latest/APIReference/API_Operations_Amazon_SageMaker_Runtime.html',
  },
  'amazon-cloudsearch-domain': {
    setupService: 'amazon-cloudsearch',
    message: 'CloudSearch Domain searches, suggests and uploads document batches against an existing domain. Configure the domain and endpoint access separately; uploads can add, update or delete indexed documents. Existing-customer eligibility still applies.',
    reference: 'https://docs.aws.amazon.com/cloudsearch/latest/developerguide/configuring-access.html',
  },
  'amazon-forecast-query-service': {
    setupService: 'amazon-forecast',
    message: 'Forecast Query retrieves existing forecasts and what-if forecasts. Dataset import, training and forecast creation belong to Forecast setup. Existing-customer eligibility still applies.',
    reference: 'https://docs.aws.amazon.com/forecast/latest/dg/API_Operations_Amazon_Forecast_Query_Service.html',
  },
  'amazon-neptunedata': {
    setupService: 'amazon-neptune',
    message: 'NeptuneData runs graph/status operations against an existing Neptune database. Open Neptune setup separately to create a target and configure query roles.',
    reference: 'https://docs.aws.amazon.com/neptune/latest/data-api/API_Operations.html',
  },
  'amazon-bedrock-runtime': {
    setupService: 'amazon-bedrock',setupEngine:'terraform',setupBlueprint:'aws_service_bedrock_inference',
    message: 'Bedrock Runtime invokes existing models. Open the bounded regional Converse/ConverseStream text-inference integration for an existing application role/model and optional existing guardrail. The related setup can add model-scoped IAM policy; export creates no model and invokes nothing. Other runtime operations and cross-region inference need separate qualified workflows.',
    reference: 'https://docs.aws.amazon.com/bedrock/latest/APIReference/API_Operations_Amazon_Bedrock_Runtime.html',
  },
  'amazon-dynamodb-streams': {
    setupService: 'amazon-dynamodb',
    message: 'DynamoDB Streams reads changes from an existing table stream. Stream configuration belongs to the table setup; a stream consumer needs separate permissions and processing.',
    reference: 'https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_Operations_Amazon_DynamoDB_Streams.html',
  },
}         ;
