import type {Blueprint} from '../kit/blueprint.ts';
import {error} from '../core/findings.ts';

/** Explicit published exclusions only; absence from this list is not offering proof. */
export const EKS_FARGATE_UNAVAILABLE_PREFIXES=['us-gov-'] as const;
export const EKS_FARGATE_REGION_REFERENCE='https://docs.aws.amazon.com/govcloud-us/latest/UserGuide/govcloud-eks.html';
export function withAwsRegionAvailability(blueprint:Blueprint):Blueprint{
 if(!blueprint.emits.some(type=>['aws_eks_fargate_profile','AWS::EKS::FargateProfile'].includes(type)))return blueprint;
 return {...blueprint,get inputs(){return blueprint.inputs;},...(blueprint.load?{load:()=>blueprint.load!()}:{}),build(values,name){
  const declared=['aws_region','p.region','r.region','region'].find(key=>blueprint.inputs.some(input=>input.id===key));
  const region=declared?values[declared]:values.aws_region??values['p.region']??values.region;
  if(typeof region==='string'&&EKS_FARGATE_UNAVAILABLE_PREFIXES.some(prefix=>region.startsWith(prefix)))return{files:{},findings:[error('aws.region.eks-fargate','EKS Fargate is unavailable in AWS GovCloud (US). Choose a supported EKS compute model or a separately qualified ECS Fargate workflow. '+EKS_FARGATE_REGION_REFERENCE,{path:declared??'aws_region'})]};
  return blueprint.build(values,name);
 }};
}
