export const computeOptimizerInspection=String.raw`#!/usr/bin/env python3
"""Read-only enrollment, instance and preference metadata. No enrollment/resize/recommendation calls."""
import argparse,json
from pathlib import Path
import boto3
from botocore.config import Config

def require(ok,message):
    if not ok:raise ValueError(message)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--deployed',action='store_true');args=parser.parse_args()
    c=json.loads(Path(__file__).with_name('ANALYSIS-CONFIG.json').read_text());session=boto3.Session(region_name=c['region']);cfg=Config(use_fips_endpoint=False,retries={'mode':'standard','max_attempts':3})
    require(session.client('sts',config=cfg).get_caller_identity()['Account']==c['account'],'Wrong analysis owner account')
    optimizer=session.client('compute-optimizer',config=cfg)
    require(optimizer.get_enrollment_status().get('status')=='Active','Account not actively enrolled; no implicit enrollment is authorized')
    reservations=session.client('ec2',config=cfg).describe_instances(InstanceIds=[c['instance']]).get('Reservations',[])
    require(len(reservations)==1 and reservations[0].get('OwnerId')==c['account'],'Unexpected instance reservation owner/count')
    instances=reservations[0].get('Instances',[]);require(len(instances)==1 and instances[0].get('InstanceId')==c['instance'],'Unexpected instance inventory')
    instance=instances[0];require(instance.get('State',{}).get('Name') in ['running','stopped'],'Instance no longer usable')
    require(not any(t.get('Key')=='aws:autoscaling:groupName' for t in instance.get('Tags',[])),'Instance belongs to Auto Scaling; use group preferences')
    autoscaling=session.client('autoscaling',config=cfg);token=None;seen=set()
    for _ in range(1000):
        page=autoscaling.describe_auto_scaling_instances(InstanceIds=[c['instance']],MaxRecords=50,**({'NextToken':token} if token else {}))
        require(not page.get('AutoScalingInstances'),'Instance has Auto Scaling membership');token=page.get('NextToken')
        if not token:break
        require(token not in seen,'Repeated Auto Scaling metadata token');seen.add(token)
    else:raise ValueError('Auto Scaling metadata pagination limit exceeded')
    scope={'name':'ResourceArn','value':c['arn']};preferences=[];token=None;seen=set()
    for _ in range(1000):
        page=optimizer.get_recommendation_preferences(resourceType='Ec2Instance',scope=scope,maxResults=100,**({'nextToken':token} if token else {}));preferences.extend(page.get('recommendationPreferencesDetails',[]));token=page.get('nextToken')
        if not token:break
        require(token not in seen,'Repeated recommendation preference token');seen.add(token)
    else:raise ValueError('Preference pagination limit exceeded')
    require(all(p.get('scope')==scope and p.get('resourceType')=='Ec2Instance' for p in preferences),'Unexpected preference scope/type')
    if not args.deployed:
        require(not preferences,'Exact-scope preferences already exist; reconcile/import reviewed state instead of replacing')
        print(json.dumps({'preflightMetadataVerified':True,'existingEnrollmentActive':True,'resourcePreferenceAbsent':True,'enhancedFeatureBillableIfActive':True,'workloadReadinessProven':False}));return
    require(len(preferences)==1,'Missing or duplicate exact-scope preference')
    p=preferences[0]
    require(p.get('enhancedInfrastructureMetrics')==c['enhanced'] and p.get('lookBackPeriod')==c['lookback'],'Stored analysis preference changed')
    effective=optimizer.get_effective_recommendation_preferences(resourceArn=c['arn'])
    require(effective.get('enhancedInfrastructureMetrics')==c['enhanced'] and effective.get('lookBackPeriod')==c['lookback'],'Effective preference not yet refreshed or differs; no recommendation acceptance')
    print(json.dumps({'preferenceMetadataVerified':True,'latestRecommendationHistoryProven':False,'enhancedMetricsActive':c['enhanced']=='Active','workloadResizeAuthorized':False,'cloudSavingsProven':False}))

if __name__=='__main__':main()
`;
