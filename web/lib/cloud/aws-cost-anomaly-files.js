export const costAnomalyGuide=`# Cost Anomaly alerts for an existing billing monitor

Creates ONE new protected alert subscription attached to ONE existing owned monitor. It does not enable Cost Explorer, create/replace a monitor, expand its billing scope, publish a test message, change SNS/KMS policies or subscribe/confirm endpoints. Applying can cause AWS to send confirmation/alert notifications to the specifically approved recipients. It never stops resources or remediates spend.

## Billing boundary and approvals
Use the account that actually owns the monitor; management/member accounts have different billing visibility and monitor capabilities. Review the exact existing monitor specification and which linked accounts/tags/categories/services it covers. Do not infer scope from its name. Existing overlapping subscriptions can duplicate alerts: review them before adding another. Reusing a service monitor avoids attempting a second service monitor in an account.

This initial workflow uses the commercial global Cost Explorer API in us-east-1 with standard HTTPS. It makes no FIPS or GovCloud claim. Record actual civilian/DoD/State billing-metadata classification, permitted account/region, ATO/SSP boundary, internal architecture/APL decisions, applicable DoDIN/CDM and cryptographic requirements. Account names, service usage and cost/root-cause information can be sensitive. Approve every mailbox, distribution list and downstream SNS endpoint and its records/retention rules before apply. Protect exported configuration/state because it contains recipient addresses and billing identifiers.

## Delivery and thresholds
DAILY/WEEKLY use1–10 distinct email recipients. IMMEDIATE uses one existing owned standard SNS topic in us-east-1; this workflow requires an enabled customer KMS key, the scoped Cost Anomaly service publish/key permissions and confirmed downstream subscriptions. The inspector checks those prerequisite metadata shapes without overwriting policies or sending messages. An allow-statement match is not a complete IAM/SCP/deny evaluation or proof of delivery. The topic/key owner must review effective access, encryption requirements, delivery logs and all recipient boundaries separately.

Absolute impact is a USD billing-impact threshold; percentage is the increase over expected spend. They are not an invoice-currency converter or a budget cap. AND requires both thresholds; OR requires either. Zero can cause high alert volume. Use modern ThresholdExpression with GREATER_THAN_OR_EQUAL, not the deprecated Threshold field. Matching a threshold controls alerts, not the model's anomaly detection or resource spending.

## Inspect and deploy
Use approved Python3/current boto3 credentials. Run python INSPECT.py before apply. It verifies owner/monitor metadata, paged subscription-name collision checks and SNS/KMS prerequisites for the SNS variant. No GetAnomalies or GetCostAndUsage call reads actual costs. Run terraform init/validate/plan and review exactly one new subscription with the correct existing monitor, recipients, frequency and threshold expression. Owner-apply, then run python INSPECT.py --subscription-arn <exact-new-arn>. It checks exact identity, monitor list, threshold semantics, recipients/statuses and Name tag; unconfirmed/declined recipients fail. Owners complete confirmations themselves in the approved channel. No confirmation is resent automatically.

## Verify the operational result
Metadata success is not an end-to-end alert test. Use a separately approved notification-validation procedure and check receipt/delivery evidence without creating artificial cloud spend or disclosing real billing details to unapproved endpoints. Qualify SNS topic/KMS policy denies, service permissions, endpoint confirmations, filters, network delivery, mailbox rules and operational ownership. The package never publishes, resends confirmation or forwards billing data.

Cost Explorer data can lag up to24hours. Anomaly analysis runs roughly three times daily; IMMEDIATE means individual notification after detection, not real-time spend protection. New monitors may take24hours; a newly used service needs about10days of usage history. Plan migration dual-run budgets and alarms independently. Cost Anomaly Detection uses net unblended costs and generally excludes third-party Marketplace products except third-party Bedrock foundation models; it does not replace full TCO, license/support quotes, commitment planning or invoice reconciliation.

Record alert owners/escalation and compare actual post-migration costs using consistent periods, allocation and inventory identifiers. Do not treat an anomaly estimate as a guaranteed saving. Rollback of this new subscription requires a separately approved alerting change; preserve necessary billing/records evidence and verify remaining notification coverage. Do not weaken prevent_destroy or remove state to bypass the change process. Existing monitors, SNS topics, keys and subscriptions remain separately owned.

https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_AnomalySubscription.html
https://docs.aws.amazon.com/cost-management/latest/userguide/ad-SNS.html
https://docs.aws.amazon.com/cost-management/latest/userguide/manage-ad.html
https://docs.aws.amazon.com/general/latest/gr/billing.html
`;

export const costAnomalyInspection=String.raw`import argparse,json,re
from decimal import Decimal,InvalidOperation
from pathlib import Path
import boto3
from botocore.config import Config

def inspect(config,subscription_arn=None,session=None):
    region,account,name,monitor,frequency,subscribers,expression=(config[k] for k in ('region','account','name','monitor','frequency','subscribers','expression'))
    uuid=r'[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}'
    if region!='us-east-1' or not re.fullmatch(r'\d{12}',account) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{2,79}',name):raise ValueError('Invalid billing scope')
    if not re.fullmatch(r'arn:aws:ce::'+account+':anomalymonitor/'+uuid,monitor):raise ValueError('Invalid owned monitor ARN')
    if subscription_arn and not re.fullmatch(r'arn:aws:ce::'+account+':anomalysubscription/'+uuid,subscription_arn):raise ValueError('Invalid owned subscription ARN')
    if frequency not in ('DAILY','WEEKLY','IMMEDIATE'):raise ValueError('Invalid frequency')
    expected_type='SNS' if frequency=='IMMEDIATE' else 'EMAIL'
    if not subscribers or len(subscribers)>(1 if frequency=='IMMEDIATE' else 10) or len({s['Address'] for s in subscribers})!=len(subscribers) or any(s['Type']!=expected_type for s in subscribers):raise ValueError('Invalid channel/recipients')
    def canonical(value):
        if set(value)=={'Dimensions'}:
            d=value['Dimensions']
            if set(d)!={'Key','MatchOptions','Values'} or d['Key'] not in ('ANOMALY_TOTAL_IMPACT_ABSOLUTE','ANOMALY_TOTAL_IMPACT_PERCENTAGE') or d['MatchOptions']!=['GREATER_THAN_OR_EQUAL'] or len(d['Values'])!=1:raise ValueError('Unsupported threshold dimension')
            try:number=Decimal(d['Values'][0])
            except (InvalidOperation,TypeError):raise ValueError('Invalid threshold number')
            if not number.is_finite() or not 0<=number<=10000000000:raise ValueError('Threshold out of range')
            return ('dimension',d['Key'],number)
        for operator in ('And','Or'):
            if set(value)=={operator} and len(value[operator])==2:return (operator,tuple(sorted(canonical(child) for child in value[operator])))
        raise ValueError('Unsupported threshold shape')
    expected_expression=canonical(expression)
    session=session or boto3.Session();sdk=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=sdk).get_caller_identity()
    if identity.get('Account')!=account or not identity.get('Arn','').startswith('arn:aws:'):raise ValueError('Wrong billing caller')
    ce=session.client('ce',config=sdk)
    def pages(client,operation,key,token_key='NextPageToken',max_results=True,**arguments):
        token=None;seen=set();items=[]
        while True:
            response=getattr(client,operation)(**arguments,**({'MaxResults':100} if max_results else {}),**({token_key:token} if token else {}))
            items.extend(response.get(key,[]));token=response.get(token_key)
            if not token:return items
            if token in seen:raise ValueError('Repeated pagination token')
            seen.add(token)
    monitors=pages(ce,'get_anomaly_monitors','AnomalyMonitors',MonitorArnList=[monitor])
    if len(monitors)!=1 or monitors[0].get('MonitorArn')!=monitor:raise ValueError('Existing monitor not uniquely visible')
    subscriptions=pages(ce,'get_anomaly_subscriptions','AnomalySubscriptions')
    matches=[s for s in subscriptions if s.get('SubscriptionName')==name]
    if not subscription_arn and matches:raise ValueError('Subscription name already exists; no implicit adoption')
    if frequency=='IMMEDIATE':
        topic=config.get('topic','')
        if not re.fullmatch(r'arn:aws:sns:us-east-1:'+account+r':[A-Za-z0-9_-]{1,256}',topic) or subscribers!=[{'Type':'SNS','Address':topic}]:raise ValueError('Invalid SNS scope')
        sns=session.client('sns',config=sdk);attributes=sns.get_topic_attributes(TopicArn=topic).get('Attributes',{})
        if attributes.get('TopicArn')!=topic or attributes.get('Owner')!=account or attributes.get('FifoTopic','false')!='false':raise ValueError('Wrong standard topic owner')
        def statements(policy):
            data=json.loads(policy) if isinstance(policy,str) else policy
            value=data.get('Statement',[]);return value if isinstance(value,list) else [value]
        def values(value):return value if isinstance(value,list) else [value]
        def scoped_allow(statement,actions,resources):
            return statement.get('Effect')=='Allow' and statement.get('Principal')=={'Service':'costalerts.amazonaws.com'} and {str(action).lower() for action in values(statement.get('Action'))} =={action.lower() for action in actions} and values(statement.get('Resource'))==resources and values(statement.get('Condition',{}).get('StringEquals',{}).get('aws:SourceAccount'))==[account]
        if not any(scoped_allow(s,['SNS:Publish'],[topic]) for s in statements(attributes.get('Policy','{}'))):raise ValueError('Required account-scoped Cost Anomaly SNS publish statement missing')
        key_id=attributes.get('KmsMasterKeyId')
        if not key_id:raise ValueError('Encrypted SNS variant requires an approved customer KMS key')
        kms=session.client('kms',config=sdk);key=kms.describe_key(KeyId=key_id).get('KeyMetadata',{})
        if not key.get('Arn','').startswith('arn:aws:kms:us-east-1:'+account+':key/') or key.get('KeyManager')!='CUSTOMER' or key.get('KeyState')!='Enabled' or key.get('KeyUsage')!='ENCRYPT_DECRYPT' or key.get('KeySpec')!='SYMMETRIC_DEFAULT':raise ValueError('Wrong/inactive symmetric customer key')
        key_policy=kms.get_key_policy(KeyId=key['Arn'],PolicyName='default').get('Policy','{}')
        if not any(scoped_allow(s,['kms:GenerateDataKey*','kms:Decrypt'],['*']) for s in statements(key_policy)):raise ValueError('Required account-scoped Cost Anomaly KMS statement missing')
        endpoints=pages(sns,'list_subscriptions_by_topic','Subscriptions',token_key='NextToken',max_results=False,TopicArn=topic)
        if not endpoints or any(s.get('Owner')!=account or not s.get('SubscriptionArn','').startswith('arn:aws:sns:us-east-1:'+account+':') for s in endpoints):raise ValueError('Downstream SNS subscriptions missing/unconfirmed/foreign; owner review required')
    if not subscription_arn:return {'status':'existing-monitor-and-channel-metadata-checked','existingSubscriptionCount':len(subscriptions),'effectiveAccessOrDeliveryProven':False}
    if len(matches)!=1 or matches[0].get('SubscriptionArn')!=subscription_arn:raise ValueError('New subscription not uniquely inventoried')
    item=matches[0]
    for key,expected in {'AccountId':account,'Frequency':frequency,'MonitorArnList':[monitor]}.items():
        if item.get(key)!=expected:raise ValueError('Subscription mismatch: '+key)
    actual=item.get('Subscribers',[])
    if len(actual)!=len(subscribers) or sorted((s.get('Type',''),s.get('Address','')) for s in actual)!=sorted((s['Type'],s['Address']) for s in subscribers):raise ValueError('Recipient mismatch')
    if any(s.get('Status')!='CONFIRMED' for s in actual):raise ValueError('Recipients not confirmed; owner must complete confirmation')
    if canonical(item.get('ThresholdExpression',{}))!=expected_expression:raise ValueError('Threshold mismatch')
    tags=ce.list_tags_for_resource(ResourceArn=subscription_arn).get('ResourceTags',[])
    if sum(t.get('Key')=='Name' and t.get('Value')==name for t in tags)!=1:raise ValueError('Missing/duplicate Name tag')
    return {'status':'alert-subscription-metadata-verified','arn':subscription_arn,'effectiveAccessOrDeliveryProven':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Metadata only; no cost metrics, publish, confirmations or writes')
    parser.add_argument('--subscription-arn');args=parser.parse_args()
    print(json.dumps(inspect(json.loads(Path(__file__).with_name('ANOMALY-CONFIG.json').read_text()),args.subscription_arn),indent=2))
`;
