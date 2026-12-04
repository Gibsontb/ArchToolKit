/** Local-only instance-group calculation. Node24+, no dependencies, credentials or AWS requests. */
import{mkdir,writeFile}from'node:fs/promises';import{resolve,dirname}from'node:path';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';import{calculateAwsComputePortfolio,isEc2PortfolioScope}from'../src/vmware/aws-compute-portfolio.ts';import{readLocalQuoteJson,readContainedQuoteJson,QUOTE_INPUT_LIMIT as LIMIT}from'./local-quote-input.mjs';
export async function buildPortfolio(inputPath,outputPath){
 const input=resolve(inputPath),root=dirname(input),output=resolve(outputPath);
 const{raw,data:mapping}=await readLocalQuoteJson(input);let totalBytes=raw.length;
 if(!mapping||typeof mapping!=='object'||Array.isArray(mapping)||!Array.isArray(mapping.observations))throw Error('Use a reviewed regional EC2 instance-group mapping.');
 if(!isEc2PortfolioScope(mapping.scope)||mapping.mappingReviewed!==true||mapping.currency!=='USD'||!mapping.observations.length||mapping.observations.length>256||!Array.isArray(mapping.groups)||!mapping.groups.length||mapping.groups.length>1000)throw Error('Review the USD regional mapping and bounded group/observation lists before reading quotes.');
 const observations=[];
 for(const row of mapping.observations){
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Each observation needs an ID and report or quoteFile.');
  if(Object.hasOwn(row,'report')===Object.hasOwn(row,'quoteFile'))throw Error('Use exactly one embedded report or relative quoteFile per observation.');
  if(Object.hasOwn(row,'report')){observations.push(row);continue;}
  const{raw:bytes,data:report}=await readContainedQuoteJson(root,row.quoteFile);totalBytes+=bytes.length;if(totalBytes>LIMIT)throw Error('Combined quote input exceeds16MiB.');observations.push({id:row.id,report});
 }
 const normalized={...mapping,observations},result=calculateAwsComputePortfolio(normalized),portable=JSON.stringify(normalized,null,2)+'\n';if(Buffer.byteLength(portable)>16*1024*1024)throw Error('Combined portfolio exceeds the16MiB import limit.');
 await mkdir(output); // Exclusive new directory; no existing report is overwritten.
 await writeFile(resolve(output,'PORTFOLIO.json'),portable,{flag:'wx'});
 const summary={...result,inputSha256:createHash('sha256').update(raw).digest('hex'),currency:'USD',inventorySizingInferred:false,fullTcoCalculated:false,awsRequestsMade:false};
 await writeFile(resolve(output,'CALCULATION.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
 const literal=JSON.stringify(summary,null,2).replaceAll('`','\\u0060');
 await writeFile(resolve(output,'CALCULATION.md'),'# Reviewed regional EC2 compute groups\n\nMonthly compute USD '+result.monthlyComputeUsd+' for '+result.instanceCount+' explicitly mapped instances.\n\n```json\n'+literal+'\n```\n\nImport PORTFOLIO.json into the separate TCO calculator under AWS / Monthly compute quote / On-demand, matching the region. Storage and all other charges remain separate. Counts/hours and workload suitability require owner review; this does not infer instance sizing from RVTools, authenticate an invoice, prove capacity or complete migration.\n',{flag:'wx'});
 await writeFile(resolve(output,'OS-LICENSING.md'),'# Operating system and license mapping\n\nThe legacy REVIEWED_REGIONAL_EC2_LINUX_ONDEMAND_INSTANCE_GROUP_MAPPING scope remains Linux-only. For Linux and/or Windows Server license-included groups, use REVIEWED_REGIONAL_EC2_LINUX_WINDOWS_LI_ONDEMAND_INSTANCE_GROUP_MAPPING and explicitly set every group platform to LINUX or WINDOWS_LI. It must match the referenced quote. The same instance type can have separate Linux and Windows observations; each OS/type requires one unambiguous quote.\n\nReview each target OS and licensing basis rather than deriving a rate from RVTools guest labels. Missing, unknown, BYOL, SQL and unsupported platforms cannot be priced by this scope. Linux quotes do not include separately licensed distributions or software. Windows Server licensing is already in the Windows bundled rate; do not add it again. SQL Server, BYOL, custom CPU layouts, support and other software need separate qualified designs and prices.\n\nEach group contributes instances times its own billable hours times its OS-specific bundled instance rate. CALCULATION.json preserves per-group source provenance and platform subtotals. No vCPU/RAM charge or storage quantity is added by this command.\n',{flag:'wx'});
 return summary;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const[input,output,...extra]=process.argv.slice(2);if(!input||!output||extra.length)throw Error('Usage: node tools/build-aws-compute-portfolio.mjs mapping.json fresh-output-directory');
 const result=await buildPortfolio(input,output);console.log(JSON.stringify({region:result.region,instanceCount:result.instanceCount,monthlyComputeUsd:result.monthlyComputeUsd,awsRequestsMade:false}));
}
