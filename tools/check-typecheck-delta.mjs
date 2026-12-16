// Compare all diagnostics, ignoring only changing source line/column positions.
// Counts remain significant: another instance of an old error is still new.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [baselinePath,currentPath,out]=process.argv.slice(2);
assert.ok(baselinePath&&currentPath,'Pass baseline.log current.log [report.json]');
function diagnostics(file){const found=new Map();for(const line of readFileSync(file,'utf8').split(/\r?\n/)){
 const match=/^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line);if(!match)continue;
 const [,name,row,column,code,message]=match,key=JSON.stringify([name.replaceAll('\\','/'),code,message]);
 const entry=found.get(key)??{path:name,code,message,locations:[]};entry.locations.push({line:Number(row),column:Number(column)});found.set(key,entry);
}return found;}
const baseline=diagnostics(baselinePath),current=diagnostics(currentPath),added=[],resolved=[];
for(const[key,value]of current){const count=value.locations.length-(baseline.get(key)?.locations.length??0);if(count>0)added.push({...value,additionalCount:count});}
for(const[key,value]of baseline){const count=value.locations.length-(current.get(key)?.locations.length??0);if(count>0)resolved.push({...value,resolvedCount:count});}
const report={status:added.length?'NEW_DIAGNOSTICS':'NO_NEW_DIAGNOSTICS',baseline:baselinePath,current:currentPath,globalTypecheckPassed:current.size===0,ignoredDifferences:'Source line and column only; path, code, message and occurrence counts must match.',added,resolved};
if(out)writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,baselineDiagnosticGroups:baseline.size,currentDiagnosticGroups:current.size,newGroups:added.length,resolvedGroups:resolved.length,newDiagnostics:added},null,2));
if(added.length)process.exitCode=1;
