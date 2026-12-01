export const securityirGuide=`# Accessible Security Incident Response membership summaries

1. Record the calling account/principal, owner approval for every accessible membership summary and local report boundary. Select an approved standard HTTPS control endpoint (us-east-1, us-east-2 or us-west-2). Membership managing account and home region are separate returned facts; this report does not replace them with caller identity or control region. It does not certify physical data location, regional case coverage or organization permissions. No FIPS/GovCloud path is qualified.
2. Use approved Python3/current boto3 and credentials with sts:GetCallerIdentity and security-ir:ListMemberships. Run python MEMBERSHIPS.py --output securityir-report. The exporter verifies caller account/partition, paginates even empty intermediate pages, checks returned membership ARN/account/home-region consistency and counts each ARN once. Conflicting repeated records fail. API denial or SecurityIncidentResponseNotActive is an error, never an empty successful report. Existing output paths cannot be overwritten.
3. Review JSON, CSV and Markdown summaries: membership ID/ARN, managing account, home region, returned status, caller/control region/time and query context. Different managing accounts are deliberately preserved because ListMemberships lists what the principal can access; that visibility is not proof of ownership, delegated authority or that any workload/account is covered. Active is a reported membership status only. An empty result is not proof no membership exists. Keep JSON lossless and import CSV account identifiers as text.
4. Separately verify account/OU coverage, contacts, opt-in monitoring, role/trusted-access setup, findings integrations, response processes, service eligibility and contract scope through the owner-approved onboarding procedure. GetMembership returns contacts and membership names; this exporter intentionally never calls it, ListCases, GetCase, comments, investigations, findings or attachment APIs. It reads no case payload and creates no incident. Region is chosen at registration and cannot simply be changed by this report.
5. New enrollment, service-linked roles, organization coverage changes, membership cancellation and case operations are separate unimplemented variants requiring their own reviewed code and owner decisions. This workflow performs none of them. Terraform is identity-only, not a membership deployment or cancellation plan. Do not assume an existing subscription is free or covers GuardDuty usage: validate actual contract/service charges and record them in TCO rather than inventing rates, savings or CPU/RAM/storage quantities.

Before metadata transfer, record the applicable civilian/DoD/State owner, classification/handling, region/boundary/SSP/ATO, internal DT/APL/exception evidence and CDM/DoDIN/crypto applicability. A commercial endpoint is not an authorization. Reports contain potentially sensitive security-service account metadata. No secrets or classified case data are requested. Retain/dispose under the approved records schedule; deleting local reports does not cancel memberships. A local output-write failure leaves an incomplete run to inspect, then use a fresh approved path.

https://docs.aws.amazon.com/security-ir/latest/APIReference/API_ListMemberships.html
https://docs.aws.amazon.com/security-ir/latest/APIReference/API_GetMembership.html
https://docs.aws.amazon.com/security-ir/latest/userguide/deploy-configure.html
https://docs.aws.amazon.com/general/latest/gr/securityir.html
`;
export const securityirProgram=String.raw`import argparse,csv,datetime,html,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def require(condition,message):
    if not condition:raise ValueError(message)

def collect(c,session=None):
    require(c.get('region') in ('us-east-1','us-east-2','us-west-2') and isinstance(c.get('account'),str) and re.fullmatch(r'\d{12}',c['account']) and c.get('approved') is True,'Invalid caller/control region/approval')
    cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'});session=session or boto3.Session()
    identity=session.client('sts',config=cfg).get_caller_identity();require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong calling account/partition')
    client=session.client('security-ir',config=cfg,endpoint_url='https://security-ir.'+c['region']+'.api.aws');query={'maxResults':25};token=None;seen=set();memberships={};duplicates=0
    while True:
        page=client.list_memberships(**query,**({'nextToken':token} if token else {}));require(isinstance(page.get('items'),list),'Missing membership summaries')
        for item in page['items']:
            owner=item.get('accountId');home=item.get('region');identifier=item.get('membershipId');status=item.get('membershipStatus');arn=item.get('membershipArn')
            require(isinstance(owner,str) and re.fullmatch(r'\d{12}',owner) and isinstance(home,str) and re.fullmatch(r'[a-z]{2,3}(?:-[a-z]+)+-\d+',home) and isinstance(identifier,str) and re.fullmatch(r'm-[a-z0-9]{10,32}',identifier),'Malformed membership identity')
            require(arn=='arn:aws:security-ir:'+home+':'+owner+':membership/'+identifier,'Membership ARN/account/home-region mismatch')
            require(status in ('Active','Cancelled','Terminated'),'Unknown membership status; qualify before reporting')
            row={'membershipId':identifier,'membershipArn':arn,'managingAccount':owner,'homeRegion':home,'status':status}
            if arn in memberships:require(memberships[arn]==row,'Conflicting repeated membership; rerun');duplicates+=1
            memberships[arn]=row
        token=page.get('nextToken')
        if token is None or token=='':break
        require(isinstance(token,str) and len(token)<=2000 and token not in seen,'Invalid/repeated membership pagination token');seen.add(token)
    return {'callingAccount':c['account'],'controlRegion':c['region'],'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'query':query,'membershipCount':len(memberships),'duplicateRowsIgnored':duplicates,'workloadCoverageOrResponseReadinessProven':False,'ownershipOrDelegationProven':False,'memberships':[memberships[arn] for arn in sorted(memberships)]}

def write_report(report,directory):
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=False)
    (directory/'MEMBERSHIPS.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
    context=['callingAccount','controlRegion','retrievedAt'];fields=['membershipId','membershipArn','managingAccount','homeRegion','status']
    with (directory/'MEMBERSHIPS.csv').open('x',encoding='utf8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=context+fields);writer.writeheader()
        for row in report['memberships']:writer.writerow({**{k:report[k] for k in context},**row})
    def escape(value):return html.escape(str(value)).replace('|',r'\|').replace('\n',' ').replace('\r',' ').replace(chr(96),'&#96;')
    lines=['# Accessible membership summaries','','Calling account: '+report['callingAccount'],'Control region: '+report['controlRegion'],'Retrieved: '+report['retrievedAt'],'Query: '+json.dumps(report['query'],sort_keys=True),'','Visibility and Active status do not prove ownership, delegation, account/workload coverage or response readiness. No cases or contacts were read.','','| Membership ID | ARN | Managing account | Home region | Status |','| --- | --- | --- | --- | --- |']
    lines.extend('| '+' | '.join(escape(row[k]) for k in fields)+' |' for row in report['memberships'])
    (directory/'MEMBERSHIPS.md').write_text('\n'.join(lines)+'\n',encoding='utf8')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Read-only accessible membership summaries; no cases or contacts');parser.add_argument('--output',default='securityir-report');args=parser.parse_args()
    c=json.loads((Path(__file__).resolve().parent/'SECURITYIR-CONFIG.json').read_text());require(not Path(args.output).exists(),'Use a fresh approved output directory')
    report=collect(c);write_report(report,args.output);print(json.dumps({'callingAccount':report['callingAccount'],'membershipCount':report['membershipCount'],'output':str(Path(args.output).resolve())}))
`;
