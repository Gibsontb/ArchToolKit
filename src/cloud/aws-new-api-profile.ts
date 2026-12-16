/** Paired default Lambda/REGIONAL REST IR. No rendered-HCL patching or public-auth inference. */
import type{Blueprint,BlueprintInput,BlueprintValues}from'../kit/blueprint.ts';
import{error,type Finding}from'../core/findings.ts';
import{awsServerless}from'../terraform/blueprints/patterns/serverless.ts';
import{appOf,patternMainTf,tagsExpr}from'../terraform/blueprints/patterns/common.ts';
import{lzRef}from'../terraform/blueprints/migration/common.ts';
import{managedCommercialBlocks,withManagedEnvironment,type ManagedEnvironment}from'../terraform/blueprints/patterns/managed-environment-context.ts';
import{withEventArtifactContext}from'./aws-new-event-driven-profile.ts';
import{apiRestBlocks}from'./aws-new-api-rest-blocks.ts';
export const API_PROFILE_ID='aws_new_default_api_pair',API_PROFILE='atk_new_default_api',API_ENV='atk_api_environment',API_GATEWAY_COMPONENT='atk_api_gateway_component',API_FATAL='aws.new-api.profile';
const environments:readonly ManagedEnvironment[]=['dev','test','preprod','prod'];
const inputs:readonly BlueprintInput[]=[{id:API_PROFILE,label:'Default API owner-artifact profile',control:'select',options:[{value:'true',label:'Owner S3 ZIP + explicit IAM route authorization'}],blankLabel:'Required profile'},{id:API_ENV,label:'Deployment environment',control:'select',options:environments.map(value=>({value,label:value})),blankLabel:'Required environment'},{id:API_GATEWAY_COMPONENT,label:'Bound API gateway component',control:'text',hint:'Exact distinct gateway component identity from the current application.'}];
export function apiProfileValues(values:BlueprintValues,environment:ManagedEnvironment,network:string,gatewayComponent:string):BlueprintValues{return{...values,[API_PROFILE]:'true',[API_ENV]:environment,[API_GATEWAY_COMPONENT]:gatewayComponent,network};}
export function resolveDefaultApiProfile(id:string,lookup:(id:string)=>Blueprint|undefined):Blueprint|undefined{
 if(id!==API_PROFILE_ID)return;const base=lookup('aws_app_serverless');if(!base)return;
 return{...base,id,label:'Default API — owner Lambda artifact and IAM REST route',get inputs(){return[...base.inputs.map(i=>['network','artifact'].includes(i.id)?{...i,default:'',hint:i.id==='artifact'?'Required existing S3 bucket/key/object-version Terraform inputs; no sample package.':'Exact reviewed Foundation app network.'}:i),...inputs];},build(values){
 const environment=values[API_ENV],network=values.network,gateway=values[API_GATEWAY_COMPONENT],fail=(message:string)=>({files:{},findings:[error(API_FATAL,message)]});
 if(![true,'true'].includes(values[API_PROFILE]as boolean|string)||typeof environment!=='string'||!environments.includes(environment as ManagedEnvironment)||typeof network!=='string'||!network.trim()||network!==network.trim()||/[\x00-\x20\x7f]/.test(network)||typeof gateway!=='string'||!gateway.trim()||gateway!==gateway.trim()||/[\x00-\x1f\x7f]/.test(gateway)||gateway===values.component)return fail('Preserve the explicit paired API profile, environment, Foundation app network and distinct gateway component identity.');
 if(values.package&&values.package!=='s3'||values.artifact||values.runtime&&values.runtime!=='python3.12'||values.handler&&values.handler!=='app.handler')return fail('This finite default API uses the existing owner-approved Python3.12 arm64 S3 ZIP and app.handler. Other explicit packages/runtimes are retained for review, never replaced by a sample.');
 const findings:Finding[]=[];
 return withManagedEnvironment(values,environment as ManagedEnvironment,copy=>withEventArtifactContext(copy,()=>{const app=appOf(copy),lambda=awsServerless(copy,findings),rest=managedCommercialBlocks(copy,apiRestBlocks(app.id,environment,lzRef(copy),tagsExpr({...app,component:gateway},'aws'))).filter(b=>!(b.type==='data'&&b.labels?.[0]==='aws_partition'&&b.labels?.[1]==='atk_managed_current'));if(findings.some(f=>f.severity==='error'))return{files:{},findings};return{files:{'main.tf':patternMainTf([...lambda,...rest],'New owner-artifact Lambda and IAM-authenticated regional REST API; logging prerequisite must be verified before apply.')},findings};}));
 }};
}
