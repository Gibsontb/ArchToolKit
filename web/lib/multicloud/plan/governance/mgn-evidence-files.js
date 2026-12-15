import{MGN_BINDING_BYTE_LIMIT}from'../../../vmware/aws-mgn-binding.js';
                                                                                                                                          
/** Metadata-only evidence-pack paths; runtime placement exists only in the validated project archive. */
export function reportMgnEvidenceFiles(value                            ,existing                  )                      {
 if(value===undefined)return{};
 const paths={sourceBindings:'reviewed-mgn/source-bindings.json',csv:'reviewed-mgn/source-bindings.csv',markdown:'reviewed-mgn/SOURCE-LINKAGE.md',pilotHints:'reviewed-mgn/pilot-input-hints.json'}         ;
 if(!value||typeof value!=='object'||Array.isArray(value)||JSON.stringify(Object.keys(value).sort())!==JSON.stringify(Object.keys(paths).sort()))throw Error('MGN evidence requires four fixed metadata fields; extra fields and filenames are not accepted.');
 let total=0;const files                      ={},encoder=new TextEncoder();
 for(const key of Object.keys(paths)                        ){const text=value[key],path=paths[key];if(typeof text!=='string'||encoder.encode(text).length>MGN_BINDING_BYTE_LIMIT||(total+=encoder.encode(text).length)>MGN_BINDING_BYTE_LIMIT*4)throw Error('MGN evidence exceeds its bounded metadata allowance.');if(existing.includes(path))throw Error('MGN evidence cannot overwrite an existing archive file.');files[path]=text;}
 return files;
}
