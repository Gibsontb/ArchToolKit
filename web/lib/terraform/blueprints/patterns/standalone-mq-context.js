/** Internal synchronous opt-in; public flags cannot modify parent messaging builders. */
                                                            
const contexts=new WeakSet        ();
export const isStandaloneMq=(values                )=>contexts.has(values);
export function withStandaloneMq   (values                ,build      )  {const previous=contexts.has(values);contexts.add(values);try{return build();}finally{if(!previous)contexts.delete(values);}}
