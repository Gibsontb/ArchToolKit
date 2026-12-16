import type { BlueprintValues } from '../kit/blueprint.ts';

/** Public Method usage-policy Boolean, never an API key value or credential. */
export function restoreApiKeyPolicySettings(id:string|undefined,original:BlueprintValues,scrubbed:BlueprintValues):BlueprintValues{
 const key=id==='res_aws_api_gateway_method'?'r.api_key_required':id==='cfn:AWS::ApiGateway::Method'?'ApiKeyRequired':undefined;
 if(!key)return scrubbed;
 const value=original[key];
 return value==='true'||value==='false'?{...scrubbed,[key]:value}:scrubbed;
}
