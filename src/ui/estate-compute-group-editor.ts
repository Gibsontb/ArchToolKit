import{el,downloadFile}from'./dom.ts';
import{field,select}from'./components.ts';
import{button}from'./application-migration/kit.ts';
import{fill,note,rowsTable}from'./multicloud/pane-kit.ts';
import{parseUniqueJson}from'../core/strict-json.ts';
import{captureComputeRateText,parseAwsComputeRateInput,type ComputeRateObservation}from'../vmware/aws-compute-rate-input.ts';
import{calculateAwsComputePortfolio,EC2_MIXED_OS_PORTFOLIO_SCOPE,type Ec2ComputePortfolio}from'../vmware/aws-compute-portfolio.ts';

/** Manual target groups only: inventory identities and source OS never imply a billing platform. */
export function estateComputeGroupEditor(apply:(mapping:unknown,result:Ec2ComputePortfolio)=>void){
 type Quote={id:string;report:unknown;quote:ComputeRateObservation;bytes:number};
 type Group={id:string;platform:string;observationId:string;instances:string;hours:string};
 let quotes:Quote[]=[],groups:Group[]=[],nextGroup=1,nextQuote=1,revision=0;
 const status=el('div',{attrs:{id:'tco-group-status',role:'status'}}),quoteList=el('div'),groupList=el('div'),preview=el('div');
 const approved=el('input',{attrs:{type:'checkbox',id:'tco-group-reviewed'}});
 const importFile=el('input',{attrs:{type:'file',accept:'.json,application/json',multiple:true,id:'tco-group-quotes'}});
 const changed=()=>{approved.checked=false;fill(preview);revision++;};
 const platformOf=(q:ComputeRateObservation)=>q.operatingSystem==='Windows'?'WINDOWS_LI':'LINUX';
 const mapping=()=>({scope:EC2_MIXED_OS_PORTFOLIO_SCOPE,currency:'USD',mappingReviewed:approved.checked,observations:quotes.filter(q=>groups.some(g=>g.observationId===q.id)).map(({id,report})=>({id,report})),groups:groups.map(g=>({id:g.id,platform:g.platform,observationId:g.observationId,instances:g.instances.trim()===''?null:Number(g.instances),hours:g.hours}))});
 const checked=()=>{const value=mapping();return{value,result:calculateAwsComputePortfolio(value)};};
 const show=(result:Ec2ComputePortfolio)=>fill(preview,note(result.instanceCount+' manually mapped instances · USD '+result.monthlyComputeUsd+' compute / month · '+result.region),rowsTable(['OS / license','Instances','Monthly USD'],result.platformTotals.map(p=>[p.platform==='WINDOWS_LI'?'Windows Server license included':'Linux',String(p.instances),p.monthlyComputeUsd])),note('CPU and RAM are bundled. Windows Server licensing is included once. Storage and other charges stay separate.'));
 function draw(){
  fill(quoteList,quotes.length?rowsTable(['Imported rate','Region','Type','OS / license','USD / instance-hour'],quotes.map(q=>[q.id,q.quote.region,q.quote.instanceType,q.quote.operatingSystem==='Windows'?'Windows Server license included':'Linux',q.quote.usdPerInstanceHour])):note('Import the exact Linux or Windows Server license-included quote files first.'));
  quoteList.append(...quotes.map(q=>button('Remove '+q.id,()=>{quotes=quotes.filter(row=>row!==q);for(const group of groups)if(group.observationId===q.id)group.observationId='';changed();draw();status.textContent='Removed '+q.id+'. Referencing groups need a new explicit quote selection; current TCO values were preserved.';})));
  fill(groupList,...groups.map(g=>{
   const platform=select([{value:'',label:'Select OS / license'},{value:'LINUX',label:'Linux'},{value:'WINDOWS_LI',label:'Windows Server license included'}],g.platform);platform.setAttribute('data-group-platform',g.id);
   const quote=select([{value:'',label:'Select matching instance quote'},...quotes.filter(q=>platformOf(q.quote)===g.platform).map(q=>({value:q.id,label:q.quote.instanceType+' · '+q.quote.region+' · USD '+q.quote.usdPerInstanceHour+'/hour'}))],g.observationId);quote.setAttribute('data-group-quote',g.id);
   const instances=el('input',{attrs:{type:'number',min:1,max:1000000,step:1,'data-group-instances':g.id}});instances.value=g.instances;
   const hours=el('input',{attrs:{type:'number',min:0,max:744,step:'any','data-group-hours':g.id}});hours.value=g.hours;
   platform.addEventListener('change',()=>{g.platform=platform.value;g.observationId='';changed();draw();});quote.addEventListener('change',()=>{g.observationId=quote.value;changed();});
   instances.addEventListener('input',()=>{g.instances=instances.value;changed();});hours.addEventListener('input',()=>{g.hours=hours.value;changed();});
   return el('div',{class:'stack',attrs:{'data-compute-group':g.id}},el('strong',{text:g.id}),el('div',{class:'field-grid'},field('OS / license',platform),field('Instance quote',quote),field('Instances',instances),field('Billable hours / month',hours)),button('Remove '+g.id,()=>{groups=groups.filter(row=>row!==g);changed();draw();}));
  }));
 }
 importFile.addEventListener('change',async()=>{
  const files=Array.from(importFile.files??[]);if(!files.length)return;const start=revision;
  try{
   if(quotes.length+files.length>256)throw Error('Use at most256 imported quotes.');
   if(quotes.reduce((n,q)=>n+q.bytes,0)+files.reduce((n,f)=>n+f.size,0)>16*1024*1024)throw Error('Combined quote files exceed16MiB.');
   const added:Quote[]=[];
   for(const file of files){const report=captureComputeRateText(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer())),quote=parseAwsComputeRateInput(report);if([...quotes,...added].some(q=>q.quote.region===quote.region&&q.quote.instanceType===quote.instanceType&&q.quote.operatingSystem===quote.operatingSystem))throw Error('One unambiguous quote per region, instance type and OS; remove conflicting files before importing.');added.push({id:'rate-'+(nextQuote+added.length),report,quote,bytes:file.size});}
   if(revision!==start)throw Error('Groups changed during import. Import again.');quotes=[...quotes,...added];nextQuote+=added.length;changed();draw();status.textContent='Imported '+added.length+' strict bundled instance quotes. No TCO values changed.';
  }catch(error){status.textContent='Not imported: '+(error instanceof Error?error.message:String(error));}finally{importFile.value='';}
 });
 approved.addEventListener('change',()=>{fill(preview);revision++;});
 const action=(kind:'preview'|'apply'|'export')=>{try{const{value,result}=checked();show(result);if(kind==='apply'){apply(value,result);status.textContent='Applied '+result.instanceCount+' reviewed instances. Inventory and storage preserved.';}else if(kind==='export'){downloadFile('reviewed-ec2-portfolio.json',JSON.stringify(value,null,2)+'\n','application/json');status.textContent='Exported reviewed portable portfolio.';}else status.textContent='Reviewed mapping is valid. Preview only; no TCO values changed.';}catch(error){fill(preview);status.textContent='Not '+(kind==='apply'?'applied':kind==='export'?'exported':'previewed')+': '+(error instanceof Error?error.message:String(error));}};
 draw();
 return el('details',{attrs:{id:'tco-compute-group-editor'}},el('summary',{text:'Build reviewed EC2 compute groups'}),el('div',{class:'stack'},note('Manual target mapping; this does not assign RVTools VMs or prove inventory coverage. Select OS and licensing explicitly. Unknown OS, paid Linux distributions, SQL and BYOL require separate qualified pricing.'),field('Import bundled EC2 quote files',importFile),quoteList,groupList,button('Add compute group',()=>{if(groups.length>=1000){status.textContent='Use at most1000 groups.';return;}groups.push({id:'group-'+nextGroup++,platform:'',observationId:'',instances:'',hours:''});changed();draw();}),field('I reviewed target OS, licensing, instance counts and billable hours',approved),el('div',{class:'button-row'},button('Preview group costs',()=>action('preview')),button('Apply reviewed groups to TCO',()=>action('apply')),button('Export reviewed portfolio',()=>action('export')),button('Clear group editor',()=>{quotes=[];groups=[];nextGroup=1;nextQuote=1;changed();draw();status.textContent='Editor cleared. Existing TCO values were preserved.';})),preview,status));
}
