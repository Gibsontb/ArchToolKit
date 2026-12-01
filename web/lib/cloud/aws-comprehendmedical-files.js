export const medicalGuide=`# Synchronous clinical-text client implementation

## Approve the data path
1. Select an operation: DetectEntitiesV2 for medical entities, DetectPHI for possible PHI entities, or one of InferICD10CM/InferRxNorm/InferSNOMEDCT for ontology candidates. English text only. This tool does not diagnose, make clinical decisions, certify coding accuracy or remove PHI. A zero-entity result is not proof text is de-identified or safe to disclose. Qualified clinical/privacy reviewers must independently validate results before use.
2. Declare synthetic testing or approved health data. The selection is an operator declaration, not an input inspection. Never label real records synthetic to bypass approvals. For actual health data, the responsible privacy/security/contracts owner must verify applicable agreements (including a BAA when applicable), encryption and logging controls, access, retention and receiving boundary. Neither this form nor a vendor eligibility label proves an agreement is executed or a workload is authorized. No agreements or organizational data-use settings are changed.
3. Record the applicable civilian/DoD/State data owner, classification/handling, source/destination region/boundary/SSP/ATO, internal DT product approval/exception, CDM/DoDIN applicability and approved cryptographic path. This initial east1/east2/west2 standard HTTPS lane does not qualify FIPS or GovCloud. If the approved boundary requires those, do not execute this lane. Review service-specific AI data handling and the deployment's actual contracts/control evidence before sending records. No input text is collected in the toolkit or exported configuration.

## Install, check and execute
4. Review EXISTING-ROLE-PERMISSIONS.json with the identity owner and apply its exact selected operation to an existing scoped execution principal through the approved access process. The Resource wildcard is the API's account-level authorization, not permission for every operation. No IAM role/policy is deployed here. Use approved Python3/current boto3 and an approved credential chain. Run python ANALYZE.py --check: it verifies only the exact STS caller/partition and configuration; it does not send clinical text or prove analysis access, contract eligibility or production readiness. Terraform likewise checks identity only.
5. Place one approved plain UTF-8 English text file in the approved execution environment. DetectEntitiesV2/DetectPHI use fewer than20000UTF8bytes (this client caps19999); the three inference operations allow up to10000characters/40000UTF8bytes. NUL and whitespace-only input fail. This client neither translates, chunks, rewrites nor strips identifiers. Validate the original source/offset semantics and actual model limitations with the owner.
6. Run python ANALYZE.py --analyze --text-file approved.txt --confirm-account YOUR_12_DIGIT_ACCOUNT --output new-analysis-output. This explicitly sends the file to the selected billable operation. Account confirmation, data/owner approvals, local validation and a fresh directory are required. One call, no analysis retries: lost responses or another command may incur another charge. Do not automatically rerun after an ambiguous failure. Inspect execution/billing state and obtain the appropriate owner decision.
7. RESULTS.json retains the selected operation response (including sensitive entity text, attributes, scores, concepts and unmapped attributes where returned), model version, account/region/time, declared data category and input lengths. It does not copy the entire source file, but output can still reveal health/PHI content and needs the same handling. SUMMARY.md includes metadata/counts only, not entity strings. Missing model/results, nonfinite values, invalid confidence scores or a truncation token cause failure without a successful report. The current SDK exposes Text only for these synchronous requests even though some response documentation mentions PaginationToken; this client does not invent an unsupported request parameter or treat a truncated result as complete. A smaller separately reviewed input/chunk strategy requires explicit offset/reconciliation design.

## Validate and integrate
8. Use approved synthetic fixtures first. Compare entity spans, attributes, ontology/model versions and confidence behavior against an independently reviewed dataset; do not auto-accept code candidates or treat confidence as clinical accuracy. Preserve repeated mentions as separate entities; this client does not deduplicate by text and accidentally lose context. In an application migration, implement the request/response adapter, version/offset mapping, timeout/charge handling and access controls; rehearse functional, privacy and workload tests before switching callers. Keep the prior client/provider and routing rollback through acceptance.
9. Use actual regional operation-specific character/record rates, minimum billing units, repeated requests and planned volume in TCO. These operations are not interchangeable cost units. No costs/savings or RVTools CPU/RAM/storage quantities are inferred from entity counts. No S3/asynchronous jobs, medical resources, clinical record stores, identities or subscriptions are created. Retain/dispose sources and results under the approved records schedule. A write failure may leave partial local output; inspect under policy and use a fresh path. Deleting local files does not retract a completed API request.

https://docs.aws.amazon.com/comprehend-medical/latest/api/API_DetectEntitiesV2.html
https://docs.aws.amazon.com/comprehend-medical/latest/api/API_DetectPHI.html
https://docs.aws.amazon.com/comprehend-medical/latest/api/API_InferICD10CM.html
https://docs.aws.amazon.com/comprehend-medical/latest/api/API_InferRxNorm.html
https://docs.aws.amazon.com/comprehend-medical/latest/api/API_InferSNOMEDCT.html
https://docs.aws.amazon.com/comprehend-medical/latest/dev/data-protection.html
https://docs.aws.amazon.com/general/latest/gr/comprehend-med_region.html
`;
export const medicalProgram=String.raw`import argparse,datetime,html,json,math,re
from pathlib import Path
import boto3
from botocore.config import Config
OPERATIONS={'entities':('detect_entities_v2',19999,19999),'phi':('detect_phi',19999,19999),'icd10cm':('infer_icd10_cm',10000,40000),'rxnorm':('infer_rx_norm',10000,40000),'snomedct':('infer_snomedct',10000,40000)}

def require(condition,message):
    if not condition:raise ValueError(message)

def validate(c):
    require(c.get('region') in ('us-east-1','us-east-2','us-west-2') and isinstance(c.get('account'),str) and re.fullmatch(r'\d{12}',c['account']) and c.get('approved') is True,'Invalid account/region/owner approval')
    require(c.get('operation') in OPERATIONS and c.get('data') in ('synthetic','health'),'Invalid operation/data declaration')
    require(c['data']!='health' or c.get('healthApproved') is True,'Health-data agreements/controls/boundary approval required')

def check(c,session=None):
    validate(c);session=session or boto3.Session();cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=cfg,endpoint_url='https://sts.'+c['region']+'.amazonaws.com').get_caller_identity();require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong execution account/partition')
    return {'account':c['account'],'region':c['region'],'operation':c['operation'],'analysisPerformed':False,'analysisAccessOrAuthorizationProven':False}

def validate_response(value):
    if isinstance(value,dict):
        for key,item in value.items():
            if key.endswith('Score'):
                require(isinstance(item,(int,float)) and not isinstance(item,bool) and math.isfinite(item) and 0<=item<=1,'Invalid returned confidence score')
            validate_response(item)
    elif isinstance(value,list):
        for item in value:validate_response(item)
    elif isinstance(value,float):require(math.isfinite(value),'Nonfinite result number')

def analyze(c,text,confirmation,directory,session=None):
    validate(c);method,characters,bytes_limit=OPERATIONS[c['operation']]
    require(isinstance(text,str) and 1<=len(text)<=characters and text.strip() and '\x00' not in text and len(text.encode('utf8'))<=bytes_limit,'Invalid English UTF8 input size/blank/NUL text')
    require(confirmation==c['account'],'Explicit execution account confirmation required')
    directory=Path(directory);require(not directory.exists(),'Use a fresh approved output directory');session=session or boto3.Session();check(c,session);directory.mkdir(parents=True,exist_ok=False)
    client=session.client('comprehendmedical',config=Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'}),endpoint_url='https://comprehendmedical.'+c['region']+'.amazonaws.com')
    try:response=getattr(client,method)(Text=text)
    except Exception:raise RuntimeError('Analysis request failed or response is unknown. Service error details suppressed to protect health data; do not automatically retry a possibly billable request.') from None
    require(not response.get('PaginationToken'),'Truncated response: current request model has no pagination input; use a reviewed smaller-input strategy')
    require(isinstance(response.get('Entities'),list) and all(isinstance(entity,dict) for entity in response['Entities']) and isinstance(response.get('ModelVersion'),str) and response['ModelVersion'].strip(),'Missing result entities/model version')
    payload={key:value for key,value in response.items() if key!='ResponseMetadata'};validate_response(payload)
    metadata={'account':c['account'],'region':c['region'],'operation':c['operation'],'declaredData':c['data'],'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'inputCharacters':len(text),'inputUtf8Bytes':len(text.encode('utf8')),'modelVersion':response['ModelVersion'],'entityCount':len(response['Entities']),'analysisPerformed':True,'clinicalAccuracyOrDeidentificationProven':False,'authorizationOrPriceProven':False}
    report={'metadata':metadata,'response':payload};serialized=json.dumps(report,indent=2,ensure_ascii=False,allow_nan=False)
    (directory/'RESULTS.json').write_text(serialized,encoding='utf8')
    def escape(value):return html.escape(str(value)).replace('|',r'\|').replace('\n',' ').replace('\r',' ').replace(chr(96),'&#96;')
    lines=['# Clinical-text analysis execution summary','','| Field | Value |','| --- | --- |']+['| '+escape(key)+' | '+escape(value)+' |' for key,value in metadata.items()]+['','RESULTS.json may contain health/PHI entity text and concepts. Independent clinical/privacy validation is required. No diagnosis, de-identification, authorization, pricing or accuracy proof is supplied.']
    (directory/'SUMMARY.md').write_text('\n'.join(lines)+'\n',encoding='utf8');return metadata

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Explicitly billable synchronous English clinical-text analysis');mode=parser.add_mutually_exclusive_group();mode.add_argument('--check',action='store_true');mode.add_argument('--analyze',action='store_true');parser.add_argument('--text-file');parser.add_argument('--confirm-account');parser.add_argument('--output',default='medical-output');args=parser.parse_args()
    c=json.loads((Path(__file__).resolve().parent/'MEDICAL-CONFIG.json').read_text());validate(c)
    if args.analyze:
        require(args.text_file,'An approved English text file is required');limit=OPERATIONS[c['operation']][2]
        with Path(args.text_file).open('rb') as source:raw=source.read(limit+1)
        require(len(raw)<=limit,'Input exceeds selected operation UTF8 byte limit');result=analyze(c,raw.decode('utf8'),args.confirm_account,args.output)
    else:
        require(not args.text_file and not args.confirm_account,'Payload/confirmation require --analyze');result=check(c)
    print(json.dumps(result,indent=2))
`;
