/** Internal synchronous opt-in; public flags cannot modify parent messaging builders. */
import type{BlueprintValues}from'../../../kit/blueprint.ts';
const contexts=new WeakSet<object>();
export const isStandaloneMq=(values:BlueprintValues)=>contexts.has(values);
export function withStandaloneMq<T>(values:BlueprintValues,build:()=>T):T{const previous=contexts.has(values);contexts.add(values);try{return build();}finally{if(!previous)contexts.delete(values);}}
