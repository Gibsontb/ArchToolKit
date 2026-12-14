/** The original target design is the prod baseline; nonprod stacks are altered copies. */
export function awsProjectTerraformDirs(
  workloadIds                   ,
  stacks                                                                                      ,
  files                                  ,
)                                   {
  if (!workloadIds.length) return {};
  const candidates=stacks.filter(stack=>stack.platform==='aws'&&stack.env==='prod');
  if(candidates.length!==1)throw Error('AWS migration execution requires the canonical prod application stack. Nonprod stacks are scaled/suffixed copies and cannot receive the original migration. Include prod; execution files are withheld.');
  const dir=candidates[0] .dir;
  const compute=Object.entries(files).filter(([path])=>path.startsWith(dir+'/')&&path.endsWith('.tf')).map(([,text])=>text).filter(text=>text.includes('mig_vms'));
  if(!compute.length)throw Error('AWS migration execution requires its generated application compute module; execution files are withheld rather than routed to the landing zone.');
  for(const id of workloadIds)if(!compute.some(text=>text.includes('atk_item = '+JSON.stringify(id))))throw Error('AWS migration workload '+id+' is absent from the canonical application compute module; execution files are withheld.');
  return Object.fromEntries(workloadIds.map(id=>[id,dir]));
}
