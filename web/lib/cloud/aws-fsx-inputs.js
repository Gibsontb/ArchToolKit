                                                         
import {awsServiceRegion} from './aws-service-module.js';
import {dat,blk,x} from '../terraform/blueprints/migration/common.js';
/** Shared parsing for FSx forms; hidden follow-ups are read only by their active branch. */
export function fsxInputs(values                ,reject                                     ){
 const text=(key       )=>{const value=values[key];if(value!==undefined&&typeof value!=='string')reject(key,'Use a text value, not a saved array, object or flag.');return typeof value==='string'?value.trim():'';};
 const number=(key       )=>{const value=values[key];return typeof value==='number'||typeof value==='string'&&value.trim()!==''?Number(value):NaN;};
 const list=(key       )=>[...new Set(text(key).split(',').map(value=>value.trim()).filter(Boolean))];
 const region=text('aws_region');if(!awsServiceRegion.options .some(option=>option.value===region))reject('aws_region','Select a supported region.');
 return {text,number,list,region};
}
export function fsxRegionalKey(value       ,partition       ,region       ){
 return new RegExp('^arn:'+partition+':kms:'+region+':[0-9]{12}:key/(?:[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[ab89][a-f0-9]{3}-[a-f0-9]{12}|mrk-[a-f0-9]{32})$').test(value);
}
export const fsxKeyLookup=(key       )=>key?[dat('aws_kms_key','storage',{key_id:key},[blk('lifecycle',{},[blk('postcondition',{condition:x('self.arn == '+JSON.stringify(key)+' && self.enabled && self.key_state == "Enabled" && self.key_manager == "CUSTOMER" && self.key_spec == "SYMMETRIC_DEFAULT" && self.key_usage == "ENCRYPT_DECRYPT"'),error_message:'Use the exact enabled symmetric customer storage key.'})])])]:[];
export const fsxKeyCondition=(key       )=>key?' && data.aws_kms_key.storage.arn == '+JSON.stringify(key)+' && data.aws_kms_key.storage.enabled && data.aws_kms_key.storage.key_state == "Enabled" && data.aws_kms_key.storage.key_manager == "CUSTOMER" && data.aws_kms_key.storage.key_spec == "SYMMETRIC_DEFAULT" && data.aws_kms_key.storage.key_usage == "ENCRYPT_DECRYPT"':'';
