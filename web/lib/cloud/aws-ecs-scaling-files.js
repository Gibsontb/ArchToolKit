export const ecsScalingInspection=String.raw`#!/usr/bin/env python3
"""Read-only target/policy/service metadata. Never registers, resizes, deploys or resumes scaling."""
import argparse,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def require(ok,message):
    if not ok:raise ValueError(message)

def pages(method,key,limit,**request):
    token=None;seen=set()
    for _ in range(1000):
        r=method(MaxResults=limit,**request,**({'NextToken':token} if token else {}));yield r.get(key,[]);token=r.get('NextToken')
        if not token:return
        require(token not in seen,'Repeated scaling metadata token');seen.add(token)
    raise ValueError('Scaling metadata pagination limit exceeded')

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--deployed',action='store_true');args=parser.parse_args()
    c=json.loads(Path(__file__).with_name('SCALING-CONFIG.json').read_text());session=boto3.Session(region_name=c['region']);meta=Config(use_fips_endpoint=True,retries={'mode':'standard','max_attempts':3});scaling=Config(use_fips_endpoint=False,retries={'mode':'standard','max_attempts':3})
    require(session.client('sts',config=meta).get_caller_identity()['Account']==c['account'],'Wrong workload owner account')
    response=session.client('ecs',config=meta).describe_services(cluster=c['clusterArn'],services=[c['serviceArn']])
    require(not response.get('failures'),'ECS service lookup failed');services=response.get('services',[]);require(len(services)==1,'Unexpected ECS service count');s=services[0]
    require(s.get('serviceArn')==c['serviceArn'] and s.get('clusterArn')==c['clusterArn'] and s.get('serviceName')==c['service'],'Unexpected service identity')
    require(s.get('status')=='ACTIVE' and s.get('launchType')=='FARGATE' and s.get('schedulingStrategy')=='REPLICA' and s.get('deploymentController',{}).get('type')=='ECS' and not s.get('capacityProviderStrategy'),'Initial workflow requires active classic-launch Fargate replica service with ECS controller')
    require(type(s.get('desiredCount')) is int and c['minimum']<=s['desiredCount']<=c['maximum'],'Desired count outside bounds; registration can resize even while suspended')
    client=session.client('application-autoscaling',config=scaling,endpoint_url=c['endpoint']);common={'ServiceNamespace':'ecs','ScalableDimension':'ecs:service:DesiredCount'}
    targets=[t for page in pages(client.describe_scalable_targets,'ScalableTargets',50,**common,ResourceIds=[c['resourceId']]) for t in page]
    if not args.deployed:
        require(not targets,'Scalable target already exists; reconcile reviewed ownership/state instead of taking it over')
        print(json.dumps({'preflightMetadataVerified':True,'currentDesiredInsideBounds':True,'targetAbsent':True,'registrationMayResizeIfCapacityChanges':True,'workloadReadinessProven':False}));return
    require(len(targets)==1,'Missing or duplicate scalable target');t=targets[0]
    require(t.get('ResourceId')==c['resourceId'] and t.get('ServiceNamespace')=='ecs' and t.get('ScalableDimension')==common['ScalableDimension'],'Target identity changed')
    require(re.fullmatch(re.escape(c['targetPrefix'])+r'[A-Za-z0-9-]+',t.get('ScalableTargetARN','')),'Unexpected scalable target ARN')
    role='arn:'+c['partition']+':iam::'+c['account']+':role/aws-service-role/ecs.application-autoscaling.amazonaws.com/AWSServiceRoleForApplicationAutoScaling_ECSService'
    require(t.get('RoleARN')==role,'Unexpected scaling service-linked role')
    require(t.get('MinCapacity')==c['minimum'] and t.get('MaxCapacity')==c['maximum'] and t.get('SuspendedState')==c['suspended'],'Bounds or suspension changed')
    tags=client.list_tags_for_resource(ResourceARN=t['ScalableTargetARN']).get('Tags',{});require(tags.get('Name')==c['name'],'Target management tag mismatch')
    policies=[p for page in pages(client.describe_scaling_policies,'ScalingPolicies',10,**common,ResourceId=c['resourceId']) for p in page]
    require(len(policies)==1,'Missing or competing scaling policies');p=policies[0]
    require(p.get('PolicyName')==c['name'] and p.get('PolicyType')=='TargetTrackingScaling' and p.get('ResourceId')==c['resourceId'] and p.get('ServiceNamespace')=='ecs' and p.get('ScalableDimension')==common['ScalableDimension'],'Unexpected scaling policy identity/type')
    require(p.get('PolicyARN','').startswith(c['policyPrefix']) and p['PolicyARN'].endswith(':resource/ecs/'+c['resourceId']+':policyName/'+c['name']),'Unexpected scaling policy owner/region/resource ARN')
    q=p.get('TargetTrackingScalingPolicyConfiguration',{});require(q.get('TargetValue')==c['cpu'] and q.get('ScaleInCooldown')==c['scaleIn'] and q.get('ScaleOutCooldown')==c['scaleOut'] and q.get('DisableScaleIn')==c['disableScaleIn'],'CPU target/cooldowns/direction changed')
    require(q.get('PredefinedMetricSpecification')=={'PredefinedMetricType':'ECSServiceAverageCPUUtilization'} and not q.get('CustomizedMetricSpecification'),'Unexpected target metric')
    alarms=p.get('Alarms',[]);alarm_prefix='arn:'+c['partition']+':cloudwatch:'+c['region']+':'+c['account']+':alarm:'
    require(bool(alarms) and len({a['AlarmARN'] for a in alarms})==len(alarms) and all(a.get('AlarmARN','').startswith(alarm_prefix) and a.get('AlarmName') for a in alarms),'Missing/duplicate/foreign alarm metadata')
    require(not any(page for page in pages(client.describe_scheduled_actions,'ScheduledActions',50,**common,ResourceId=c['resourceId'])),'Unexpected scheduled scaling actions')
    print(json.dumps({'scalingMetadataVerified':True,'activation':c['activation'],'direction':c['direction'],'applicationHealthProven':False,'metricFreshnessProven':False,'costSavingsProven':False}))

if __name__=='__main__':main()
`;
