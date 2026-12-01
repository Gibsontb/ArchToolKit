export const recycleBinInspection=String.raw`#!/usr/bin/env python3
"""Read-only rule inventory and exact post-apply verification. No deletion/restore/unlock."""
import argparse,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def require(ok,message):
    if not ok:raise ValueError(message)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--rule');args=parser.parse_args()
    if args.rule:require(re.fullmatch(r'[0-9a-zA-Z]{11}',args.rule),'Use the exact11-character rule identifier')
    c=json.loads(Path(__file__).with_name('RETENTION-CONFIG.json').read_text());cfg=Config(use_fips_endpoint=True,retries={'mode':'standard','max_attempts':3});session=boto3.Session(region_name=c['region'])
    require(session.client('sts',config=cfg).get_caller_identity()['Account']==c['account'],'Wrong owner account');client=session.client('rbin',config=cfg)
    prefix='arn:'+c['partition']+':rbin:'+c['region']+':'+c['account']+':rule/'
    rules=[];token=None;seen=set()
    for _ in range(1000):
        page=client.list_rules(ResourceType=c['type'],MaxResults=100,**({'NextToken':token} if token else {}));rules.extend(page.get('Rules',[]));token=page.get('NextToken')
        if not token:break
        require(token not in seen,'Repeated rule inventory token');seen.add(token)
    else:raise ValueError('Rule inventory pagination limit exceeded')
    ids=[r['Identifier'] for r in rules];require(len(ids)==len(set(ids)),'Duplicate rule inventory')
    for r in rules:require(re.fullmatch(re.escape(prefix)+r'[0-9a-zA-Z]{11}',r.get('RuleArn','')) and r['RuleArn']==prefix+r['Identifier'],'Unexpected inventory rule owner/region/ID')
    if not args.rule:
        require(not any(r.get('Description')==c['name'] for r in rules),'Rule label exists; reconcile state rather than duplicate retention')
        print(json.dumps({'preflightMetadataVerified':True,'existingRulesOfSelectedType':len(rules),'overlapReviewRequired':True,'resourceRecoveryProven':False}));return
    require(args.rule in ids,'Expected rule missing from selected resource-type inventory')
    r=client.get_rule(Identifier=args.rule)
    require(r.get('Identifier')==args.rule and r.get('RuleArn')==prefix+args.rule,'Unexpected returned rule identity')
    require(r.get('Description')==c['name'] and r.get('ResourceType')==c['type'],'Rule label/type mismatch')
    require(r.get('Status')=='available','Rule not yet available; no deletion readiness claim')
    require(r.get('RetentionPeriod')=={'RetentionPeriodValue':c['days'],'RetentionPeriodUnit':'DAYS'},'Retention changed')
    require(not r.get('ExcludeResourceTags'),'Unexpected exclusion tags')
    if c['scope']=='tag':
        require(r.get('ResourceTags')==[{'ResourceTagKey':c['key'],'ResourceTagValue':c['value']}],'Resource selection changed')
        require(not r.get('LockConfiguration') and not r.get('LockState') and not r.get('LockEndTime'),'Unexpected tag-rule lock metadata')
    else:
        require(not r.get('ResourceTags'),'Regional scope changed')
        require(r.get('LockState')=='locked' and not r.get('LockEndTime'),'Rule unlocked or pending unlock')
        require(r.get('LockConfiguration')=={'UnlockDelay':{'UnlockDelayValue':c['unlockDays'],'UnlockDelayUnit':'DAYS'}},'Unlock delay changed')
    tags=client.list_tags_for_resource(ResourceArn=prefix+args.rule).get('Tags',[])
    require(len({t['Key'] for t in tags})==len(tags),'Duplicate rule management tags')
    require(any(t.get('Key')=='Name' and t.get('Value')==c['name'] for t in tags),'Rule management tag mismatch')
    print(json.dumps({'ruleMetadataVerified':True,'existingRulesOfSelectedType':len(rules),'overlapReviewRequired':True,'resourceRecoveryProven':False,'deletionAuthorized':False,'retainedStorageBillable':True}))

if __name__=='__main__':main()
`;
