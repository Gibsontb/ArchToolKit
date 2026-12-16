import type{BlueprintInput,BlueprintValues}from'../kit/blueprint.ts';
import{error,type Finding}from'../core/findings.ts';
const secretRef=(value:unknown)=>typeof value==='string'&&/^var\.[A-Za-z_][\w-]*$/.test(value);
export function acmRawInputs(type:string,inputs:BlueprintInput[]):BlueprintInput[]{
 if(type!=='aws_acm_certificate')return inputs;
 return inputs.map(input=>input.id==='r.private_key_wo'?{...input,control:'text',preserveControl:true,placeholder:'var.reviewed_private_key',hint:'optional · sensitive: use a var. reference; write-only requires Terraform 1.11+ and an explicit rotation version'}:input);
}
export function acmPrivateKeySettings(values:BlueprintValues):BlueprintValues{
 const next={...values};for(const key of['r.private_key','r.private_key_wo'])if(next[key]!==undefined&&next[key]!==''&&!secretRef(next[key]))delete next[key];return next;
}
export function acmRawFindings(type:string,values:BlueprintValues):Finding[]{
 if(type!=='aws_acm_certificate')return[];const out:Finding[]=[];
 const has=(key:string)=>values[key]!==undefined&&values[key]!=='';
 const fail=(path:string,message:string)=>out.push(error('aws.acm.private-key',message,{path}));
 for(const key of['r.private_key','r.private_key_wo'])if(has(key)&&!secretRef(values[key]))fail(key,'Supply only a protected var. reference for private key material. Never paste a key into the authoring form.');
 if(has('r.private_key')&&has('r.private_key_wo'))fail('r.private_key_wo','Select one private key argument.');
 if(has('r.private_key_wo')&&!has('r.private_key_wo_version'))fail('r.private_key_wo_version','Set an explicit write-only private key rotation version.');
 return out;
}
