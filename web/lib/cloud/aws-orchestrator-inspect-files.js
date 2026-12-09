export function orchestratorInspectFiles(config                                                                                         )                      {return {
 'ORCHESTRATOR-CONFIG.json':JSON.stringify({version:1,...config,existingCustomerApproved:true},null,2)+'\n','INSPECT.py':ORCHESTRATOR_INSPECT_PROGRAM,'requirements.txt':'boto3>=1.44.12,<2\n',
 'SERVICE-SETUP.md':`# Existing workflow and template review

This SDK-only package reads one existing Migration Hub Orchestrator workflow and its expected template. No Terraform module or migration executor is generated. Account ${config.account}, existing home region ${config.region}, workflow ${config.workflowArn}, expected template ${config.templateId}. Owner decision ${config.authorization}.

1. Migration Hub, including Orchestrator, closed to new customers on November 7, 2025. Verify prior access and the existing project; AWS Transform is the recommended path for new projects. Attestations do not enable access. Review workflow/template/step names and identifiers for sensitive information and obtain classification, privacy, residency, retention and applicable civilian/DoD/State architecture/product/receiving-boundary approvals before reading/exporting them. Commercial endpoint selection does not establish FIPS, ATO or classified-data authorization.
2. Review ORCHESTRATOR-CONFIG.json and use approved Python/boto3 with temporary read-only credentials. Scope sts:GetCallerIdentity, mgh:GetHomeRegion and migrationhub-orchestrator:GetWorkflow/GetTemplate/ListWorkflowStepGroups/ListWorkflowSteps/ListTemplateStepGroups/ListTemplateSteps to the intended resources where IAM supports resource scope. Verify effective IAM/SCP boundaries separately. This tool creates no role or plugin and never reads Secrets Manager, S3 scripts or artifact contents.
3. Run python INSPECT.py from the export directory. It checks STS owner, existing Migration Hub home region (exact match, never changed), exact workflow ID/ARN/template, and template identity. Then it enumerates workflow/template group and step summaries using at most 40 total SDK reads (including STS/home/identity/recheck), 10 pages per list and 200 total group+step nodes across both views. Each page is limited to 50 results. Any missing/repeating pagination, duplicate scoped IDs, malformed data, changed workflow/template identity or exhausted budget fails without printing a partial report. Smaller scopes require a separate owner-reviewed inspection; do not silently truncate.
4. Output is a JSON review record with allowlisted names, IDs, status, owner/action types, declared previous/next dependencies and available safe counts. It omits input values, status messages, descriptions, script locations/commands, tool URLs, bucket names, tags and ADS application metadata. Names may still contain sensitive material; retain only under approved policy. Dependencies are shown as service-declared references, not a synthesized cross-group execution schedule. Group dependencies are checked within the corresponding group set; step dependencies are preserved but not resolved across group namespaces. No device/server instructions are executed. Concurrent changes are possible; the final identity/status/modification check is drift detection, not a consistent snapshot or lock.
5. Match the exact template and its current official prerequisites to the existing migration plan. Rehost applications on EC2 uses AWS Application Migration Service: independently verify source OS, initialized MGN replication, connectivity, scoped credentials/roles, replication health, test launch, application/dependency validation, cutover approvals and tested rollback before any owner-controlled execution. The separate MGN replication and cutover forms remain separate; this reader does not initialize, replicate, test or cut over servers. SQL Server, SAP/HANA, VM-image import and ECS replatform templates have different source/target, backup, plugin, role, artifact, licensing and validation requirements. A template name alone is not a complete migration plan.
6. Review the reported manual versus automated steps with application/network/security/operations owners. Attach application-specific acceptance evidence, change windows, RPO/RTO, dependency sequence, replication/data integrity checks, DNS/network changes, rollback decision points and post-cutover monitoring/decommission approvals to your project plan. Completion status or a completed-step count does not prove application acceptance, data integrity or business success. Custom workflows can diverge from their original template; inspect the approved console/procedure separately before execution.
7. No StartWorkflow/StopWorkflow/RetryWorkflowStep/Create/Update/Delete call is made or generated. Do not treat stopping or retrying orchestration as data rollback; already performed infrastructure/data actions need their own recovery procedures. Read errors require no resource rollback. Do not create a new home region, start a plugin or modify a workflow to make inspection pass. Retain provenance and revoke temporary read credentials after review. Actual plugin/underlying AWS service/network/storage/support charges belong in separate TCO inputs; no cost or savings assumption is embedded.

Primary references:
https://docs.aws.amazon.com/migrationhub-orchestrator/latest/userguide/migrationhub-availability-change.html
https://docs.aws.amazon.com/migrationhub-orchestrator/latest/APIReference/API_GetWorkflow.html
https://docs.aws.amazon.com/migrationhub-orchestrator/latest/APIReference/API_GetTemplate.html
https://docs.aws.amazon.com/migrationhub-orchestrator/latest/userguide/templates.html
https://docs.aws.amazon.com/migrationhub-orchestrator/latest/userguide/rehost-on-ec2.html
https://docs.aws.amazon.com/migrationhub-orchestrator/latest/userguide/migration-workflows.html
`};}
export const ORCHESTRATOR_INSPECT_PROGRAM=String.raw`"""Bounded existing migration workflow/template metadata inspection. Read-only."""
import json,math,re,sys
from datetime import datetime,timezone
from pathlib import Path
def require(ok,message):
    if not ok:raise ValueError(message)
def text(value,limit=256):return type(value) is str and 0<len(value)<=limit and not any(ord(c)<32 or 127<=ord(c)<=159 for c in value)
def unique(pairs):
    result={}
    for k,v in pairs:require(k not in result,'Duplicate JSON key');result[k]=v
    return result
def finite(v,depth=0):
    require(depth<=32,'JSON nesting limit')
    if type(v) is float:require(math.isfinite(v),'Nonfinite JSON number')
    elif type(v) is dict:
        for child in v.values():finite(child,depth+1)
    elif type(v) is list:
        for child in v:finite(child,depth+1)
def reject_constant(value):raise ValueError('Nonfinite JSON constant')
def read_config(path):
    with path.open('rb') as stream:data=stream.read(4097)
    require(len(data)<=4096,'Config size bound');c=json.loads(data.decode('utf-8'),object_pairs_hook=unique,parse_constant=reject_constant);finite(c);return c
def validate(c):
    finite(c);require(type(c) is dict and set(c)=={'version','account','region','workflowArn','templateId','authorization','existingCustomerApproved'},'Unexpected config shape')
    require(type(c['version']) is int and c['version']==1 and c['existingCustomerApproved'] is True,'Existing customer approval required')
    require(c['region'] in ('us-east-1','us-west-2') and type(c['account']) is str and re.fullmatch(r'[0-9]{12}',c['account']),'Invalid account/region')
    require(type(c['workflowArn']) is str and re.fullmatch(r'arn:aws:migrationhub-orchestrator:'+c['region']+':'+c['account']+r':workflow/[a-zA-Z0-9-]{1,100}',c['workflowArn']),'Workflow boundary mismatch')
    require(type(c['templateId']) is str and re.fullmatch(r'[-a-zA-Z0-9_.+]{1,100}',c['templateId']),'Invalid expected template')
    require(text(c['authorization']) and c['authorization']==c['authorization'].strip(),'Invalid owner reference');return c
def clean(item,idkey):
    require(type(item) is dict and text(item.get(idkey),100),'Missing scoped ID');out={idkey:item[idkey]}
    for key in ('name','status','owner','stepActionType','targetType'):
        if key in item:require(text(item[key],500),'Malformed metadata');out[key]=item[key]
    for key in ('previous','next'):
        if key in item:
            refs=item[key];require(type(refs) is list and len(refs)<=200 and all(text(r,100) for r in refs) and len(set(refs))==len(refs),'Malformed dependencies');out[key]=refs
    for key in ('noOfSrvCompleted','noOfSrvFailed','totalNoOfSrv'):
        if key in item:require(type(item[key]) is int and 0<=item[key]<=9007199254740991,'Invalid count');out[key]=item[key]
    return out
def group_graph(groups):
    ids={g['id'] for g in groups};edges={g['id']:set(g.get('next',[])) for g in groups}
    for g in groups:
        for ref in g.get('previous',[]):require(ref in ids,'Missing group dependency');edges[ref].add(g['id'])
        require(all(ref in ids for ref in edges[g['id']]),'Missing group dependency')
    seen=set();active=set()
    def visit(node):
        require(node not in active,'Cyclic group dependencies')
        if node in seen:return
        active.add(node)
        for nxt in edges[node]:visit(nxt)
        active.remove(node);seen.add(node)
    for node in ids:visit(node)
def inspect(config,session=None):
    c=validate(config)
    import boto3
    from botocore.config import Config
    session=session or boto3.Session(region_name=c['region']);options={'region_name':c['region'],'config':Config(signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=5,read_timeout=10,retries={'total_max_attempts':1})}
    budget={'reads':0,'nodes':0}
    def call(client,method,**args):
        require(budget['reads']<40,'Total read budget exceeded');budget['reads']+=1;return getattr(client,method)(**args)
    def client(name,prefix=None):return session.client(name,endpoint_url='https://'+(prefix or name)+'.'+c['region']+'.amazonaws.com',**options)
    require(call(client('sts'),'get_caller_identity').get('Account')==c['account'],'Caller account mismatch')
    require(call(client('migrationhub-config'),'get_home_region').get('HomeRegion')==c['region'],'Existing home region missing/different')
    api=client('migrationhuborchestrator','migrationhub-orchestrator');workflowId=c['workflowArn'].split(':workflow/',1)[1]
    def workflow():
        w=call(api,'get_workflow',id=workflowId);require(w.get('id')==workflowId and w.get('arn')==c['workflowArn'] and w.get('templateId')==c['templateId'],'Workflow identity/template mismatch');return w
    initial=workflow();template=call(api,'get_template',id=c['templateId']);require(template.get('id')==c['templateId'],'Template identity mismatch')
    def pages(method,key,idkey,**args):
        result=[];ids=set();seen=set();token=None
        for _ in range(10):
            request=dict(args,maxResults=50)
            if token:request['nextToken']=token
            page=call(api,method,**request);items=page.get(key);require(type(items) is list and len(items)<=50,'Malformed list page')
            for raw in items:
                item=clean(raw,idkey);require(item[idkey] not in ids,'Duplicate scoped ID');ids.add(item[idkey]);budget['nodes']+=1;require(budget['nodes']<=200,'Total node budget exceeded');result.append(item)
            token=page.get('nextToken')
            if token is None or token=='':return result
            require(text(token,2048) and token not in seen,'Repeating/invalid pagination token');seen.add(token)
        raise ValueError('Incomplete bounded pagination')
    views={}
    for kind in ('workflow','template'):
        isWorkflow=kind=='workflow';args={'workflowId':workflowId} if isWorkflow else {'templateId':c['templateId']}
        groups=pages('list_workflow_step_groups' if isWorkflow else 'list_template_step_groups','workflowStepGroupsSummary' if isWorkflow else 'templateStepGroupSummary','id',**args);group_graph(groups)
        for group in groups:group['steps']=pages('list_workflow_steps' if isWorkflow else 'list_template_steps','workflowStepsSummary' if isWorkflow else 'templateStepSummaryList','stepId' if isWorkflow else 'id',stepGroupId=group['id'],**args)
        views[kind]=groups
    final=workflow();require(all(initial.get(k)==final.get(k) for k in ('id','arn','templateId','status','lastModifiedTime','totalSteps','completedSteps')),'Workflow changed during inspection')
    require(type(final.get('status')) is str and text(final['status'],100),'Missing workflow status')
    report={'workflowId':workflowId,'workflowArn':c['workflowArn'],'templateId':c['templateId'],'status':final['status'],'views':views,'reads':budget['reads'],'nodes':budget['nodes'],'readOnly':True,'consistentSnapshot':False,'observedAt':datetime.now(timezone.utc).isoformat()}
    for key in ('totalSteps','completedSteps'):
        if key in final:require(type(final[key]) is int and 0<=final[key]<=9007199254740991,'Invalid workflow count');report[key]=final[key]
    return report
if __name__=='__main__':
    try:
        require(len(sys.argv)==1,'Usage: python INSPECT.py');print(json.dumps(inspect(read_config(Path(__file__).with_name('ORCHESTRATOR-CONFIG.json'))),sort_keys=True))
    except Exception as e:print('Inspection failed: '+type(e).__name__+'; review approved exact project scope and read permissions. No partial report.',file=sys.stderr);sys.exit(1)
`;
