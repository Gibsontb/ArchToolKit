type Version=readonly[number,number,number];
const compare=(a:Version,b:Version)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2];
/** Retain every Terraform AND constraint; identify contradictions in numeric releases.
 * Prerelease/unknown syntax is preserved for Terraform to resolve, never guessed.
 */
export function mergeProviderConstraints(first:string,second:string):{constraint:string;compatible:boolean|null}{
 const parts=[...new Set([...first.split(','),...second.split(',')].map(s=>s.trim()).filter(Boolean))];
 let lower:Version=[0,0,0],upper:Version|null=null,lowerClosed=true,upperClosed=false,unknown=false;
 const excluded:Version[]=[];
 const bound=(value:Version,closed:boolean,minimum:boolean)=>{
  if(minimum){const c=compare(value,lower);if(c>0){lower=value;lowerClosed=closed;}else if(c===0)lowerClosed=lowerClosed&&closed;}
  else if(upper===null||compare(value,upper)<0){upper=value;upperClosed=closed;}else if(compare(value,upper)===0)upperClosed=upperClosed&&closed;
 };
 for(const part of parts){
  const match=/^(~>|>=|<=|!=|>|<|=)?\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(part);
  if(!match){unknown=true;continue;}
  const version:Version=[Number(match[2]),Number(match[3]??0),Number(match[4]??0)];
  if(!version.every(Number.isSafeInteger)){unknown=true;continue;}
  switch(match[1]??'='){
   case '~>':bound(version,true,true);bound(match[4]!==undefined?[version[0],version[1]+1,0]:[version[0]+1,0,0],false,false);break;
   case '>=':bound(version,true,true);break;case '>':bound(version,false,true);break;
   case '<=':bound(version,true,false);break;case '<':bound(version,false,false);break;
   case '!=':excluded.push(version);break;
   default:bound(version,true,true);bound(version,true,false);
  }
 }
 const c=upper===null?-1:compare(lower,upper);
 const impossible=c>0||c===0&&(!lowerClosed||!upperClosed||excluded.some(v=>compare(v,lower)===0));
 return{constraint:parts.join(', '),compatible:impossible?false:unknown?null:true};
}
