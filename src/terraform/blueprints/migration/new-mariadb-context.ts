import type{BlueprintValues}from'../../../kit/blueprint.ts';
const contexts=new WeakSet<object>();export const isNewMariaDbContext=(v:BlueprintValues)=>contexts.has(v);
export function withNewMariaDbContext<T>(v:BlueprintValues,build:()=>T):T{const prior=contexts.has(v);contexts.add(v);try{return build();}finally{if(!prior)contexts.delete(v);}}
