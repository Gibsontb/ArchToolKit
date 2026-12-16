                                                            
import {raw,str,             } from '../../hcl.js';
                                                             
const contexts=new WeakMap                           ();
/** Ephemeral derivation only: copied public flags alone cannot alter a plain builder. */
export function managedEnvironmentOf(values                )                             {return contexts.get(values);}
export function withManagedEnvironment   (values                ,environment                   ,build                          )  {const copy={...values};contexts.set(copy,environment);try{return build(copy);}finally{contexts.delete(copy);}}
/** Every resource in this finite commercial profile checks partition before mutation. */
export function managedCommercialBlocks(values                ,blocks                    )           {
 if(!managedEnvironmentOf(values))return [...blocks];
 const condition         ={type:'precondition',attributes:[{name:'condition',value:raw('data.aws_partition.atk_managed_current.partition == "aws"')},{name:'error_message',value:str('This managed application profile is qualified only for the commercial AWS partition.')}]};
 return [{type:'data',labels:['aws_partition','atk_managed_current']},...blocks.map(b=>{if(b.type!=='resource')return b;const children=[...(b.blocks??[])],at=children.findIndex(c=>c.type==='lifecycle');if(at<0)children.push({type:'lifecycle',blocks:[condition]});else children[at]={...children[at] ,blocks:[...(children[at] .blocks??[]),condition]};return{...b,blocks:children};})];
}
