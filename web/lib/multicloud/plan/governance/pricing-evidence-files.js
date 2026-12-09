import{INVENTORY_PRICING_PACK_MAX_BYTES}from'../../../vmware/aws-assignment-json.js';
                                                                                                                                                      
/** Fixed names only: an uploaded filename never becomes an archive path. */
export function reportPricingEvidenceFiles(value                                ,existing                  )                      {
 if(value===undefined)return{};
 const paths={originalAssignment:'pricing/original-assignment.json',reconciliation:'pricing/reconciliation.json',markdown:'pricing/wave-pricing.md',csv:'pricing/wave-pricing.csv'}         ;
 if(!value||typeof value!=='object'||Array.isArray(value)||JSON.stringify(Object.keys(value).sort())!==JSON.stringify(Object.keys(paths).sort()))throw Error('Pricing evidence requires the four fixed report fields; filenames and extra paths are not accepted.');
 let total=0;const files                      ={},encoder=new TextEncoder();for(const key of Object.keys(paths)                          ){const text=value[key],path=paths[key];if(typeof text!=='string'||(total+=encoder.encode(text).byteLength)>INVENTORY_PRICING_PACK_MAX_BYTES)throw Error('Pricing evidence exceeds the bounded256MiB allowance.');if(existing.includes(path))throw Error('Pricing evidence cannot overwrite an existing archive file.');files[path]=text;}return files;
}
