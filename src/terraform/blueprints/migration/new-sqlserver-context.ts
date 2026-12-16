/** Private synchronous IR context; copied public settings cannot affect ordinary migrations. */
import type{BlueprintValues}from'../../../kit/blueprint.ts';
const contexts=new WeakSet<object>();export const isNewSqlServerContext=(v:BlueprintValues)=>contexts.has(v);
export function withNewSqlServerContext<T>(v:BlueprintValues,build:()=>T):T{const prior=contexts.has(v);contexts.add(v);try{return build();}finally{if(!prior)contexts.delete(v);}}
