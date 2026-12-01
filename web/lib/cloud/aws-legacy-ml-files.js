export const legacyMlGuide=`# Existing Amazon ML model metadata inventory

1. This is the legacy Amazon Machine Learning service, not the general AWS machine-learning portfolio or SageMaker AI. AWS no longer accepts new users or updates the service/documentation. Verify established account access; no exact closure date is asserted here. This package lists existing model metadata only and creates, trains, evaluates, predicts, deletes or deploys nothing.
2. Select the actual existing account and Virginia or Ireland legacy service endpoint. Both are documented in General Reference and the SDK endpoint model. Confirm source-region and retention authorization, classification/privacy, State DT/5FAM/12FAM and applicable agency/RMF/ATO data boundaries before reading. The API transiently returns names, creator identities, training data locations/parameters, messages and endpoint URLs; these are omitted from saved reports. No training records, S3 objects, model artifact downloads, recipes or predictions are requested. A standard HTTPS endpoint is not a FIPS/GovCloud/classified authorization or product/APL certification.
3. Terraform checks caller identity only. Review/install requirements.txt in an approved environment and use authorized credentials for sts:GetCallerIdentity and machinelearning:DescribeMLModels. Run python INVENTORY.py --approve-metadata-retention --output fresh-ml-report. STS and machinelearning clients pin matching standard regional endpoints, signing region, non-FIPS and one-attempt reads. No endpoint environment override can redirect them. The output directory must not exist; metadata errors or conflicting duplicate projected model records yield no partial inventory report.
4. The reader bounds pagination, counts model IDs once and retains only model ID, classification, lifecycle status, optional size and reported real-time endpoint status. Unknown sizes remain unknown. Empty results are a successful empty response in this one account/region, not proof that no training data, other-region resources, batch jobs, predictions, charges or applications exist. Pagination is a point-in-time observation, not an atomic snapshot; reconcile owner records before migration. Failed/denied/throttled reads are failures, not zero inventory or completed migration. Reported endpoint readiness does not prove application access, model quality or successful inference.
5. Inventory the actual application inputs/outputs, data sources/schema and transformations, problem type, trained behavior, scoring threshold, evaluation metrics, jobs/endpoints, consumers and training-data ownership separately using explicitly approved access. SageMaker AI is a separate recommended service, not an endpoint alias or automatic import of legacy model artifacts. Design/retrain/revalidate the target model and data pipeline against approved representative fixtures, evaluating prediction quality, bias/privacy, latency and capacity before approved traffic cutover. Keep a tested source rollback path while available; separately govern endpoint/job decommission, source data and retained reports. This package implements metadata discovery only, not retraining, artifact conversion or application migration.
6. Review actual source training/evaluation compute, real-time reserved capacity, prediction usage and cross-region transfer charges and the separately quoted target training/inference/storage/network costs. Model count or byte size alone does not establish instance count, price or TCO. No rates, pricing lookup or guaranteed savings are supplied.

Primary references checked November30,2026:
- https://docs.aws.amazon.com/machine-learning/latest/dg/what-is-amazon-machine-learning.html
- https://docs.aws.amazon.com/machine-learning/latest/APIReference/API_DescribeMLModels.html
- https://docs.aws.amazon.com/general/latest/gr/machinelearning.html
`;
export const legacyMlProgram=String.raw`import argparse,datetime,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def encoded(value):return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')
def load(raw):
    if len(raw)>1048576:raise ValueError('Oversized legacy ML config')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result:raise ValueError('Duplicate config key')
            result[key]=value
        return result
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))
def validate(c):
    if not isinstance(c,dict) or c.get('region') not in ('us-east-1','eu-west-1') or c.get('existingCustomer') is not True or c.get('approved') is not True or not isinstance(c.get('account'),str) or not re.fullmatch(r'[0-9]{12}',c['account']):raise ValueError('Approved existing legacy ML account and documented source region required')
def clients(c,session=None):
    session=session or boto3.Session(region_name=c['region']);cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {name:session.client(name,config=cfg,endpoint_url='https://'+name+'.'+c['region']+'.amazonaws.com') for name in ('sts','machinelearning')}
def project(item):
    if not isinstance(item,dict) or not isinstance(item.get('MLModelId'),str) or not re.fullmatch(r'[a-zA-Z0-9_.-]{1,64}',item['MLModelId']):raise ValueError('Invalid model identity')
    if item.get('Status') not in ('PENDING','INPROGRESS','FAILED','COMPLETED','DELETED') or item.get('MLModelType') not in ('BINARY','MULTICLASS','REGRESSION'):raise ValueError('Unknown model type or status')
    size=item.get('SizeInBytes')
    if size is not None and (type(size) is not int or size<0):raise ValueError('Invalid model byte size')
    endpoint=item.get('EndpointInfo')
    if endpoint is not None and not isinstance(endpoint,dict):raise ValueError('Invalid endpoint metadata')
    status=endpoint.get('EndpointStatus') if endpoint else None
    if status is not None and status not in ('NONE','READY','UPDATING','CREATING','DELETING','FAILED'):raise ValueError('Unknown endpoint status')
    return {'modelId':item['MLModelId'],'modelType':item['MLModelType'],'status':item['Status'],'sizeBytes':size,'reportedEndpointStatus':status}
def collect(c,approved,session=None,now=None):
    validate(c)
    if approved is not True:raise ValueError('Explicit metadata read/retention approval required before requests')
    observed=now or datetime.datetime.now(datetime.timezone.utc)
    if observed.tzinfo is None:raise ValueError('Observation time needs a timezone')
    api=clients(c,session)
    try:identity=api['sts'].get_caller_identity()
    except Exception:raise RuntimeError('Legacy ML caller identity read failed') from None
    if identity.get('Account')!=c['account'] or not isinstance(identity.get('Arn'),str) or not re.fullmatch(r'arn:aws:(?:iam|sts)::'+c['account']+r':[^\s]+',identity['Arn']):raise ValueError('Wrong querying account or partition')
    rows={};tokens=set();token=None;pages=0;returned=0
    while True:
        try:page=api['machinelearning'].describe_ml_models(Limit=100,**({'NextToken':token} if token else {}))
        except Exception:raise RuntimeError('Legacy model metadata read failed; no empty inventory or migration success inferred') from None
        if not isinstance(page,dict) or not isinstance(page.get('Results'),list):raise ValueError('Missing model result list')
        pages+=1
        for item in page['Results']:
            returned+=1
            if returned>10000:raise ValueError('Bounded model count reached')
            row=project(item);key=row['modelId']
            if key in rows and rows[key]!=row:raise ValueError('Conflicting model metadata across pages')
            rows[key]=row
        token=page.get('NextToken')
        if token is None:break
        if not isinstance(token,str) or not token or len(token)>4096 or token in tokens or pages>=1000:raise ValueError('Invalid repeated or excessive model pagination')
        tokens.add(token)
    models=[rows[key] for key in sorted(rows)]
    return {'scope':'LEGACY_AMAZON_ML_MODEL_METADATA_ONLY','observedAt':observed.isoformat(),'account':c['account'],'region':c['region'],'modelCount':len(models),'returnedRows':returned,'duplicateProjectedRows':returned-len(models),'pagesRead':pages,'models':models,'unknownModelSizeCount':sum(row['sizeBytes'] is None for row in models),'knownModelBytes':sum(row['sizeBytes'] for row in models if row['sizeBytes'] is not None),'modelNamesTrainingLocationsAndUrlsRetained':False,'trainingDataOrPredictionsRead':False,'trainingDeploymentOrDeletionRequested':False,'atomicSnapshotOrFullMigrationProven':False}
def write_report(path,report):
    directory=Path(path);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'MODELS.json').open('xb') as target:target.write(encoded(report)+b'\n')
    fence=chr(96)*3;literal=json.dumps(report,sort_keys=True,indent=2).replace(chr(96),'\\u0060')
    with (directory/'MODELS.md').open('x',encoding='utf-8') as target:target.write('# Legacy ML model metadata observation\n\n'+fence+'json\n'+literal+'\n'+fence+'\n')
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--approve-metadata-retention',action='store_true');parser.add_argument('--output',required=True);args=parser.parse_args()
    if Path(args.output).exists():raise ValueError('Use a fresh report directory; no overwrite')
    c=load((Path(__file__).resolve().parent/'ML-CONFIG.json').read_bytes());report=collect(c,args.approve_metadata_retention);write_report(args.output,report);print(json.dumps({'modelCount':report['modelCount'],'trainingDeploymentOrDeletionRequested':False}))
if __name__=='__main__':main()
`;
