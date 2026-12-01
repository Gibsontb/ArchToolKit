/** Shared bounded local quote reads; no networking or writes. */
import{readFile,stat,realpath}from'node:fs/promises';import{resolve,isAbsolute,relative,sep}from'node:path';import{parseUniqueJson}from'../src/core/strict-json.ts';
export const QUOTE_INPUT_LIMIT=16*1024*1024;
export async function readLocalQuoteJson(path){
 const info=await stat(path);if(!info.isFile()||info.size>QUOTE_INPUT_LIMIT)throw Error('Use a regular JSON file of at most16MiB.');const raw=await readFile(path);if(raw.length>QUOTE_INPUT_LIMIT)throw Error('JSON exceeds16MiB.');return{raw,data:parseUniqueJson(raw.toString('utf8'))};
}
export async function readContainedQuoteJson(root,path){
 if(typeof path!=='string'||!path||path.length>512||isAbsolute(path))throw Error('Quote files must be relative to the mapping directory.');
 const quotePath=await realpath(resolve(root,path)),realRoot=await realpath(root),within=relative(realRoot,quotePath);
 if(isAbsolute(within)||within==='..'||within.startsWith('..'+sep))throw Error('Quote file resolves outside the mapping directory.');
 return readLocalQuoteJson(quotePath);
}
