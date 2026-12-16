export const RDS_DATA_PROGRAM=String.raw`"""Finite Aurora Data API owner client. Default CLI mode is offline preparation only."""
import argparse,hashlib,json,logging,math,re,sys
from pathlib import Path
class RequestError(Exception): pass
def require(ok):
    if not ok: raise RequestError('Request, owner scope or prerequisite validation failed; no payload details are logged.')
def unique(pairs):
    out={}
    for k,v in pairs:
        require(k not in out);out[k]=v
    return out
def parse(raw):
    require(len(raw)<=1048576)
    obj=json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in ()).throw(RequestError('Invalid JSON.')))
    nodes=[0]
    def walk(v,depth=0):
        nodes[0]+=1;require(depth<=64 and nodes[0]<=10000)
        if isinstance(v,dict):
            for item in v.values():walk(item,depth+1)
        elif isinstance(v,list):
            for item in v:walk(item,depth+1)
        elif isinstance(v,float):require(math.isfinite(v))
    walk(obj);return obj
def config(value):
    require(isinstance(value,dict) and set(value)=={'v','region','account','clusterArn','secretArn','engine','engineVersion','requestSha256','classification','receivingBoundary','decisionReference','cryptoReference','independentlyVerified','authorizationGranted'})
    require(type(value['v']) is int and value['v']==1 and value['independentlyVerified'] is False and value['authorizationGranted'] is False)
    require(value['region'] in ('us-east-1','us-west-2') and isinstance(value['account'],str) and re.fullmatch(r'[0-9]{12}',value['account']))
    for key,service,tail in (('clusterArn','rds',r'cluster:[A-Za-z][A-Za-z0-9-]{0,62}'),('secretArn','secretsmanager',r'secret:[A-Za-z0-9/_+=.@!-]{1,512}-[A-Za-z0-9]{6}')):
        require(isinstance(value[key],str) and len(value[key])<=570 and re.fullmatch('arn:aws:'+service+':'+value['region']+':'+value['account']+':'+tail,value[key]))
    require(value['engine'] in ('aurora-postgresql','aurora-mysql') and isinstance(value['engineVersion'],str) and re.fullmatch(r'[0-9][A-Za-z0-9._-]{0,63}',value['engineVersion']))
    require(isinstance(value['requestSha256'],str) and re.fullmatch('[a-f0-9]{64}',value['requestSha256']) and value['classification'] in ('UNCLASSIFIED','CUI'))
    for key in ('receivingBoundary','decisionReference','cryptoReference'):
        x=value[key];require(isinstance(x,str) and 0<len(x)<=512 and x==x.strip() and not re.search(r'[\x00-\x1f\x7f]',x))
    return value
def prepare(c,request_file):
    c=config(c)
    with open(request_file,'rb') as f:raw=f.read(1048577)
    require(len(raw)<=1048576 and hashlib.sha256(raw).hexdigest()==c['requestSha256'])
    p=parse(raw);require(isinstance(p,dict) and set(p)=={'database','sql','parameters','continueAfterTimeout'})
    require(isinstance(p['database'],str) and 0<len(p['database'])<=64 and '\x00' not in p['database'])
    require(isinstance(p['sql'],str) and 0<len(p['sql'].strip())<=65536 and '\x00' not in p['sql'])
    require(isinstance(p['continueAfterTimeout'],bool) and isinstance(p['parameters'],list) and len(p['parameters'])<=64)
    names=set()
    for parameter in p['parameters']:
        require(isinstance(parameter,dict) and {'name','value'}<=set(parameter)<= {'name','value','typeHint'})
        name=parameter['name'];require(isinstance(name,str) and re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,63}',name) and name not in names);names.add(name)
        require('typeHint' not in parameter or parameter['typeHint'] in ('DATE','DECIMAL','JSON','TIME','TIMESTAMP','UUID'))
        v=parameter['value'];require(isinstance(v,dict) and len(v)==1)
        k=next(iter(v));x=v[k];require(k in ('stringValue','longValue','doubleValue','booleanValue','isNull'))
        require((k=='stringValue' and isinstance(x,str) and len(x)<=65536) or (k=='longValue' and type(x) is int and -(2**63)<=x<2**63) or (k=='doubleValue' and type(x) in (int,float) and math.isfinite(x)) or (k=='booleanValue' and type(x) is bool) or (k=='isNull' and x is True))
    return {'resourceArn':c['clusterArn'],'secretArn':c['secretArn'],'database':p['database'],'sql':p['sql'],'parameters':p['parameters'],'continueAfterTimeout':p['continueAfterTimeout'],'includeResultMetadata':False,'formatRecordsAs':'NONE'}
def execute_reviewed(c,request_file,*,owner_execute=False,session_factory=None):
    require(owner_execute is True);request=prepare(c,request_file)
    # Nothing above creates credentials, SDK sessions or network requests.
    try:
        from botocore.config import Config
        if session_factory is None:
            import boto3
            session_factory=boto3.Session
        for name in ('boto3','botocore'):logging.getLogger(name).setLevel(logging.WARNING)
        session=session_factory(region_name=c['region'])
        def client(service):
            host={'sts':'sts','rds':'rds','secretsmanager':'secretsmanager','rds-data':'rds-data'}[service]+'-fips.'+c['region']+'.amazonaws.com'
            return session.client(service,region_name=c['region'],endpoint_url='https://'+host,config=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':1}))
        require(client('sts').get_caller_identity()['Account']==c['account'])
        clusters=client('rds').describe_db_clusters(DBClusterIdentifier=c['clusterArn'])['DBClusters'];require(len(clusters)==1)
        cluster=clusters[0];require(cluster.get('DBClusterArn')==c['clusterArn'] and cluster.get('Engine')==c['engine'] and cluster.get('EngineVersion')==c['engineVersion'] and cluster.get('HttpEndpointEnabled') is True and cluster.get('Status')=='available')
        secret=client('secretsmanager').describe_secret(SecretId=c['secretArn']);require(secret.get('ARN')==c['secretArn'] and not secret.get('DeletedDate'))
        # One nontransactional call may auto-commit writes. Never retry uncertain outcomes blindly.
        return client('rds-data').execute_statement(**request)
    except Exception:raise RequestError('Owner execution/preflight failed or has an uncertain outcome; inspect through the approved operator process, do not blindly retry.') from None
def main():
    p=argparse.ArgumentParser();p.add_argument('--config',default='DATA-API-CONTEXT.json');p.add_argument('--request',required=True);p.add_argument('--execute-reviewed',action='store_true');a=p.parse_args()
    try:
        with open(a.config,'rb') as f:c=config(parse(f.read(1048577)))
        prepare(c,a.request)
        if a.execute_reviewed:
            result=execute_reviewed(c,a.request,owner_execute=True)
            # Library callers receive the unmodified SDK response. CLI intentionally prints no rows or payloads.
            del result
        print(json.dumps({'prepared':True,'executionRequested':a.execute_reviewed,'requestSha256':c['requestSha256'],'authorizationGranted':False,'resultsPrintedOrPersisted':False}))
        return 0
    except Exception:
        print('Data API request preparation/execution failed. No SQL, parameters, secret values or raw service errors are logged.',file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
`;
export const RDS_DATA_GUIDE=`# Existing Aurora Data API statement workflow

This package is SDK request/client code, not Terraform or a database deployment. Use only an existing owner-selected Aurora PostgreSQL or Aurora MySQL cluster whose exact version and commercial region currently support Data API, with Data API already enabled. Ordinary RDS DB instances are not supported. No cluster/secret is created, no endpoint is enabled, no compatible version is guessed, and exporting executes no API/SQL.

Obtain owner review for the exact statement effects, database user permissions, SQL/parameter source, request/result receiving boundary, retention and client/service cryptography applicability. UNCLASSIFIED/CUI labels and references are declarations; independentlyVerified=false and authorizationGranted=false remain explicit. SECRET/IL6/unknown classifications, GovCloud and cross-account/cross-region resources are outside this finite workflow. No ATO/APL/FIPS/validated-client claim follows from SDK TLS or a reference string. Use the separate Aurora setup workflow if infrastructure is missing; do not substitute an ordinary RDS PostgreSQL instance.

Prepare the REAL external UTF-8 JSON file, with exactly database (actual name), sql (actual reviewed statement), parameters (array, explicitly [] if none), and continueAfterTimeout (explicit boolean). No sample/default SQL, credentials, payload or result is included here. Each named parameter has name/value and optional typeHint; supported finite scalar values are stringValue/longValue/doubleValue/booleanValue/isNull:true. Named parameters are unique. Array/blob parameters, schema, transactions, begin/commit/rollback, batch operations and formatted JSON results are not implemented by this client. Bind variables instead of interpolating values. Review named parameter/type compatibility; the tool does not parse SQL to determine safety or grant permissions.

Compute SHA-256 of the exact reviewed file bytes independently, then use that value in the toolkit. Keep the file in the approved local source/request boundary; it is not embedded in the exported package. Changes require renewed owner review and context digest. DataAPI nontransactional writes auto-commit. DDL may require continueAfterTimeout=true according to AWS guidance to avoid interruptions/corruption; the external request must make this decision explicitly. This is not a SQL transaction safety checker. Review timeouts and consequences before execution; never blindly retry an uncertain statement outcome. No schedule or automatic retries are supplied.

Install approved Python/boto3 via requirements.txt. First run python DATA-API.py --request OWNER-REQUEST.json. This default preparation mode validates exact digest/shape locally, imports no boto3, creates no credentials/session and calls no API. It emits only a preparation receipt, not the SQL/parameters. Preserve context and the reviewed file under the stated boundary.

Only an independently authorized operator should run --execute-reviewed. Use a least-privilege existing temporary role session through the normal SDK provider chain, never pasted credentials. The client pins the exact commercial regional STS/RDS/SecretsManager/rds-data FIPS endpoints, SigV4, no dualstack/configured-endpoint override, and one total attempt. Before any ExecuteStatement it verifies current caller account, exact cluster ARN/engine/version/available status/HttpEndpointEnabled and exact nondeleted secret metadata. It never calls GetSecretValue. These metadata checks do not prove effective IAM/database authorization, private endpoint policy, secret contents/user compatibility, TLS cryptographic validation or receiving authorization. Data API handles database credentials server-side. Apply independently approved permissions for STS identity reads, RDS/SecretsManager metadata and exact DataAPI/secret/KMS access, rather than blanket full access.

The library execute_reviewed function returns the UNMODIFIED SDK response: records remain ordered rows and typed values, not a map keyed by a potentially duplicated column name. The CLI deliberately discards the result and prints/persists no rows, SQL, parameters, secret values or raw SDK errors. An owner application importing the library must provide its own independently approved protected result handling; this package creates no receiver, result store or application integration. Do not enable SDK debug logs that record payloads. Actual query results, limits, IAM/database permission and application acceptance remain unverified here. API response limit is1MiB for binary responses; request/row/type and service limits still apply.

References:
- https://docs.aws.amazon.com/rdsdataservice/latest/APIReference/API_ExecuteStatement.html
- https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/data-api.html
- https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/data-api.enabling.html
- https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/data-api.regions.html
`;
export function rdsDataFiles(config:Readonly<Record<string,string|number|boolean>>):Record<string,string>{return{'DATA-API-CONTEXT.json':JSON.stringify(config,null,2)+'\n','DATA-API.py':RDS_DATA_PROGRAM,'SERVICE-SETUP.md':RDS_DATA_GUIDE,'requirements.txt':'boto3>=1.44.12,<2\n'};}
