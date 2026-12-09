/** Bounded JSON with duplicate-key rejection, including escaped spellings of a key. */
export function parseUniqueJson(source       ,limits                                         ={})        {
 const maxCharacters=limits.maxCharacters??16*1024*1024,maxNodes=limits.maxNodes??100000;
 if(!Number.isSafeInteger(maxCharacters)||maxCharacters<1||maxCharacters>128*1024*1024||!Number.isSafeInteger(maxNodes)||maxNodes<1||maxNodes>1000000)throw Error('Invalid bounded JSON limits.');
 if(source.length>maxCharacters)throw Error('JSON exceeds the supported character limit.');
 let at=0,nodes=0;
 const whitespace=()=>{while(at<source.length&&/[ \t\r\n]/.test(source[at] ))at++;};
 const fail=()      =>{throw Error('Invalid JSON.');};
 function string()       {
  const start=at++;
  while(at<source.length){const char=source[at++] ;if(char==='\\'){at++;continue;}if(char==='"'){try{return JSON.parse(source.slice(start,at))          ;}catch{return fail();}}}
  return fail();
 }
 function value(depth       )        {
  if(depth>64||++nodes>maxNodes)throw Error('JSON nesting or value count exceeds the supported limit.');
  whitespace();const char=source[at];
  if(char==='"')return string();
  if(char==='{'){
   at++;whitespace();const result=Object.create(null)                          ,seen=new Set        ();
   if(source[at]==='}'){at++;return result;}
   while(at<source.length){if(source[at]!=='"')return fail();const key=string();if(seen.has(key))throw Error('JSON contains duplicate object keys.');seen.add(key);whitespace();if(source[at++]!==':')return fail();result[key]=value(depth+1);whitespace();const next=source[at++];if(next==='}')return result;if(next!==',')return fail();whitespace();}
   return fail();
  }
  if(char==='['){
   at++;whitespace();const result          =[];if(source[at]===']'){at++;return result;}
   while(at<source.length){result.push(value(depth+1));whitespace();const next=source[at++];if(next===']')return result;if(next!==',')return fail();}
   return fail();
  }
  for(const [literal,result]of[['true',true],['false',false],['null',null]]         )if(source.startsWith(literal,at)){at+=literal.length;return result;}
  const number=/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(source.slice(at));
  if(number){at+=number[0].length;const result=Number(number[0]);if(!Number.isFinite(result))throw Error('JSON numbers must be finite.');return result;}
  return fail();
 }
 const result=value(0);whitespace();if(at!==source.length)return fail();return result;
}
