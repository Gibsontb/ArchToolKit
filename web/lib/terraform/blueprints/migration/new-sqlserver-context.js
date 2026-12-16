/** Private synchronous IR context; copied public settings cannot affect ordinary migrations. */
                                                            
const contexts=new WeakSet        ();export const isNewSqlServerContext=(v                )=>contexts.has(v);
export function withNewSqlServerContext   (v                ,build      )  {const prior=contexts.has(v);contexts.add(v);try{return build();}finally{if(!prior)contexts.delete(v);}}
