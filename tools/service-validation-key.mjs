import {createHash} from 'node:crypto';
import {topLevelBlocks} from '../src/terraform/stack.ts';
/** Reuse only identical, self-contained identity modules within one validation run.
 * SDK/guide assets can differ, but configurations that can reference those assets cannot reuse.
 * Resource/module/import/JSON configurations continue through individual provider validation.
 */
export function identityValidationKey(files){
 const terraform=Object.entries(files).filter(([name])=>name.endsWith('.tf')||name.endsWith('.tf.json')).sort(([a],[b])=>a.localeCompare(b));
 if(!terraform.length||terraform.some(([name])=>name.includes('/')||name.endsWith('.tf.json')))return null;
 let identity=false;
 for(const [,body]of terraform){
  if(/\b(?:file\w*|templatefile|pathexpand|abspath|dirname|basename)\s*\(|\bpath\s*\./i.test(body))return null;
  for(const block of topLevelBlocks(body)){
   if(!['terraform','provider','variable','output','locals','check','data'].includes(block.kind))return null;
   if(block.kind==='data'){
    if(!['aws_caller_identity','azurerm_client_config','google_client_config'].includes(block.labels[0]))return null;
    identity=true;
   }
  }
 }
 return identity?createHash('sha256').update(JSON.stringify(terraform)).digest('hex'):null;
}

/** Reuse only provider version selections, never validation results, across
 * self-contained identity modules with identical Terraform requirements.
 * Region/account/provider settings still receive their own init/validate.
 */
export function identityProviderLockKey(files){
 if(!identityValidationKey(files))return null;
 const blocks=Object.entries(files).filter(([name])=>name.endsWith('.tf')).sort(([a],[b])=>a.localeCompare(b)).flatMap(([,body])=>topLevelBlocks(body));
 const terraform=blocks.filter(block=>block.kind==='terraform').map(block=>block.text);
 if(!terraform.length)return null;
 const providers=[...new Set(blocks.filter(block=>block.kind==='provider').map(block=>block.labels[0]))].sort();
 const data=[...new Set(blocks.filter(block=>block.kind==='data').map(block=>block.labels[0]))].sort();
 return createHash('sha256').update(JSON.stringify({terraform,providers,data})).digest('hex');
}

/** Reuse dependency selections for self-contained resource roots, never their
 * validation results. Read-only init still checks every root against the lock.
 * Exclude modules, JSON, imports, external/file inputs and undeclared namespaces.
 */
export function selfContainedProviderLockKey(files){
 const terraform=Object.entries(files).filter(([name])=>name.endsWith('.tf')||name.endsWith('.tf.json')).sort(([a],[b])=>a.localeCompare(b));
 if(!terraform.length||terraform.some(([name,body])=>name.includes('/')||name.includes('\\')||name.endsWith('.tf.json')||/\b(?:file\w*|templatefile|pathexpand|abspath|dirname|basename)\s*\(|\bpath\s*\./i.test(body)))return null;
 const blocks=terraform.flatMap(([,body])=>topLevelBlocks(body));
 if(blocks.some(block=>!['terraform','provider','resource','data','variable','output','locals','check'].includes(block.kind)))return null;
 const requirements=blocks.filter(block=>block.kind==='terraform').map(block=>block.text),providers=[...new Set(blocks.filter(block=>block.kind==='provider').map(block=>block.labels[0]))].sort();
 if(!requirements.length||!providers.length||providers.some(name=>!name||!requirements.some(text=>new RegExp('\\b'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*=\\s*\\{').test(text))))return null;
 for(const block of blocks.filter(block=>block.kind==='resource'||block.kind==='data')){
  const type=block.labels[0];if(!type)return null;
  if(block.kind==='data'&&type==='external')return null;
  if(type==='terraform_data'&&block.kind==='resource')continue;
  if(!providers.includes(type.split('_')[0]))return null;
 }
 return createHash('sha256').update(JSON.stringify({requirements,providers})).digest('hex');
}
