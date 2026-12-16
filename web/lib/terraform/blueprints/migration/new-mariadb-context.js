                                                            
const contexts=new WeakSet        ();export const isNewMariaDbContext=(v                )=>contexts.has(v);
export function withNewMariaDbContext   (v                ,build      )  {const prior=contexts.has(v);contexts.add(v);try{return build();}finally{if(!prior)contexts.delete(v);}}
