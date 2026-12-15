import { EXIT_TARGETS, HOSTED_VMWARE_SERVICES, PROJECT_CLOUD_REGIONS } from '../lib/multicloud/plan/dcexit/vmware-exit.js';
import { SOURCE_PLATFORM_OPTIONS } from '../lib/multicloud/plan/options.js';
import { loadInventory } from '../lib/kit/estate-store.js';
import { LANDING_ZONE_TARGETS, orderPlatformOptions } from '../lib/ui/multicloud/landing-zone-flow.js';
import { placementRegionOptions, regionEnvironment } from '../lib/kit/placement-regions.js';

const wizard = document.querySelector('.app-shell');
for (const button of wizard?.querySelectorAll('button.primary, button.secondary') ?? []) {
  button.classList.add('btn');
  if (button.classList.contains('primary')) button.classList.add('btn-primary');
}

const initiative = document.getElementById('initiativeType');
const cloud = document.getElementById('cloudProvider');
if (initiative && cloud) mountFlow(initiative, cloud);

function mountFlow(initiative, cloud) {
  const providers = { azure: 'azure', aws: 'aws', gcp: 'google', google: 'google', oci: 'oci' };
  const scopes = { 'single-app': 'single', portfolio: 'migrate', 'dc-estate': 'dc-exit', 'db-only': 'database' };
  const activities = { 'new-service': 'new', 'existing-service': 'change', maintenance: 'maintenance',
    assess: 'assess', 'landing-zone': 'landing-zone', retire: 'retire' };
  const directInitiatives = new Set(['assess', 'landing-zone', 'retire']);
  const environments = {
    aws: { id: 'govcloud', name: 'AWS GovCloud (US)' },
    azure: { id: 'azure-government', name: 'Azure Government' },
  };
  const alternatives = EXIT_TARGETS.filter((target) => !Object.values(providers).includes(target.id)
    && target.id !== 'govcloud' && target.id !== 'azure-government');
  const byId = (id) => document.getElementById(id);
  const selectField = (id, title) => {
    const row = document.createElement('div');
    row.className = 'field';
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = title;
    const select = document.createElement('select');
    select.id = id;
    row.append(label, select);
    return { row, select };
  };
  const setOptions = (select, rows, empty) => {
    const previous = select.value;
    select.replaceChildren(new Option(empty, ''), ...rows.map(({ label, value }) => new Option(label, value)));
    if (rows.some(({ value }) => value === previous)) select.value = previous;
  };
  const initiativeLabel = wizard.querySelector('label[for=initiativeType]');
  if (initiativeLabel?.firstChild) initiativeLabel.firstChild.textContent = 'Initiative ';
  const activityLabels = {
    'new-service': 'Add a new service',
    'existing-service': 'Change an existing service',
    maintenance: 'Maintain or operate a service',
    migration: 'Migrate workloads or data',
  };
  for (const option of initiative.options) option.textContent = activityLabels[option.value] || 'Choose an activity';
  initiative.options[0].after(new Option('Assess or compare platforms', 'assess'), new Option('Build a landing zone', 'landing-zone'));
  initiative.add(new Option('Retire a service', 'retire'));
  const targetOptions = LANDING_ZONE_TARGETS.map(option=>({...option,value:option.value==='google'?'gcp':option.value}));
  setOptions(cloud, targetOptions, 'Choose a platform');
  cloud.prepend(new Option('N/A', 'na'));
  cloud.value = '';
  const previousCloudLabel = cloud.closest('label');
  const target = selectField('cloudProvider', 'Move to');
  target.select.replaceWith(cloud);
  previousCloudLabel.remove();
  const source = selectField('wizardSourcePlatform', 'Platform Type');
  const additionalSources = EXIT_TARGETS.filter(({ id }) => id !== 'govcloud' && id !== 'azure-government' && id !== 'olvm'
    && !SOURCE_PLATFORM_OPTIONS.some((option) => option.value === id));
  const sourceOptions = orderPlatformOptions([...SOURCE_PLATFORM_OPTIONS, ...additionalSources.map(({ id, name }) => ({ value: id, label: name }))]
    .filter((option) => option.value !== 'other')
    .map((option) => option.value === 'vsphere' ? { ...option, label: 'Broadcom VMware vSphere' } : option)
    );
  setOptions(source.select, sourceOptions, 'Choose a source platform');
  const hosted = selectField('wizardHostedVmware', 'Hosted VMware service');
  setOptions(hosted.select, HOSTED_VMWARE_SERVICES, 'Choose a service');
  const architecture = byId('architectureType').closest('.field');
  initiative.closest('.field').after(architecture, source.row, target.row, hosted.row);
  const field = (id) => byId(id).closest('.field');
  const serviceTypes = new Set(Array.from(byId('newServiceType').options, (option) => option.value).filter(Boolean));
  for (const option of Array.from(byId('existingChangeType').options)) {
    if (serviceTypes.has(option.value)) option.remove();
  }
  field('uptimeTarget').after(field('latencySensitivity'));
  field('opsMaturity').after(field('teamSkills'), field('iaCTools'));
  field('peakRps').after(field('trafficPattern'));
  const f5 = byId('f5UsageGroup').closest('.field');
  const perimeter = byId('perimeterPattern');
  const updatePerimeter = () => { f5.hidden = !['cloud-plus-f5', 'f5-centric'].includes(perimeter.value); };
  perimeter.addEventListener('change', updatePerimeter);
  updatePerimeter();
  const nonProdScale = field('nonProdScale');
  const nonProdEnvironments = Array.from(wizard.querySelectorAll('input[name=envScope]'))
    .filter(({ value }) => ['dev', 'test', 'stage'].includes(value));
  const updateNonProdScale = () => {
    nonProdScale.hidden = !nonProdEnvironments.some(({ checked }) => checked);
  };
  for (const input of nonProdEnvironments) input.addEventListener('change', updateNonProdScale);
  updateNonProdScale();

  const environment = selectField('wizardCloudEnvironment', 'Cloud environment');
  const region = selectField('wizardTargetRegion', 'Primary region');
  byId('regionCount').closest('.field').after(environment.row, region.row);
  const results = byId('generateBtn').closest('.card');
  const tagline = results.querySelector('.result-tagline');
  let projectAddress;
  const nextPage = '../app/multicloud.html#vmware-exit:';
  const effectivePlatform = () => window.recommendationPlatformSelect();
  const platformValue = () => effectivePlatform().value === 'na' ? '' : effectivePlatform().value;
  const publicProvider = () => providers[platformValue()];
  const providerId = () => publicProvider() || platformValue();
  const needsPlatform = () => initiative.value !== 'assess' && initiative.value !== 'retire';
  const direct = () => directInitiatives.has(initiative.value);
  let addingService = false;
  let moveSource = '';
  let moveTarget = '';
  let servicePlatform = '';
  let serviceTarget = '';
  let vmwareAvailable = false;
  let sourceEdited = false;
  const prefillSource = () => {
    if (vmwareAvailable && !sourceEdited && initiative.value === 'migration' && !source.select.value) {
      source.select.value = 'vsphere';
      updateLink();
    }
  };

  const updatePlatformFields = () => {
    const newService = initiative.value === 'new-service';
    if (newService === addingService) return;
    addingService = newService;
    if (newService) {
      moveSource = source.select.value;
      moveTarget = cloud.value;
      setOptions(source.select, targetOptions, 'Choose a platform');
      source.select.value = servicePlatform;
      cloud.value = serviceTarget;
    } else {
      servicePlatform = source.select.value;
      serviceTarget = cloud.value;
      setOptions(source.select, sourceOptions, 'Choose a source platform');
      source.select.value = moveSource;
      cloud.value = moveTarget;
    }
  };

  const updateLink = () => {
    const mode = activities[initiative.value] || (initiative.value === 'migration' ? scopes[byId('migrationScope').value] || 'migrate' : '');
    const query = new URLSearchParams({ mode });
    if (needsPlatform() && providerId()) query.set('provider', providerId());
    const choices = {
      source: initiative.value === 'migration' ? source.select.value : '',
      cutover: initiative.value === 'migration' ? byId('cutoverStrategy').value : '',
      environment: regionEnvironment(providerId(),region.select.value),
      region: direct() ? '' : region.select.value,
      hosted: initiative.value === 'migration' && platformValue() === 'vmware-cloud' ? hosted.select.value : '',
    };
    for (const [key, value] of Object.entries(choices)) if (value) query.set(key, value);
    const spec = platformValue() === 'vcf' && initiative.value === 'new-service';
    projectAddress = initiative.value==='landing-zone' ? '../app/landing-zone.html?'+query : spec ? '../app/vcf-spec.html' : nextPage + query;
  };
  const updateRegions = () => {
    const available = direct() ? [] : placementRegionOptions(providerId());
    setOptions(region.select, available, 'Choose a region / site');
    region.row.hidden = !available.length;
    updateLink();
  };
  const updateCloud = () => {
    queueMicrotask(() => {
      document.documentElement.style.removeProperty('--accent');
      document.documentElement.style.removeProperty('--accent-soft');
    });
    const government = needsPlatform() && environments[providerId()];
    hosted.row.hidden = initiative.value !== 'migration' || platformValue() !== 'vmware-cloud';
    const choices = government ? [{ value: 'commercial', label: 'Commercial' }, { value: government.id, label: government.name }] : [];
    setOptions(environment.select, choices, 'Decide later');
    environment.row.hidden = true;
    if (!publicProvider()) {
      byId('cloudSubtitle').textContent = providerId() ? effectivePlatform().selectedOptions[0].textContent : 'Choose an activity and platform to start.';
      byId('resultsContent').style.display = 'none';
      for (const id of ['fullViewBtn', 'printBtn', 'exportWordBtn']) byId(id).disabled = true;
    }
    results.hidden = direct() || Boolean(providerId() && !publicProvider());
    results.parentElement.classList.toggle('direct-initiative', direct());
    tagline.textContent = initiative.value === 'migration'
      ? 'Generate a recommendation, or use Finish to open migration project setup.'
      : 'Complete the wizard to generate a service recommendation.';
    updateRegions();
  };
  const updateInitiative = () => {
    if(initiative.value==='new-service'){
      location.href='../app/add-service.html';
      return;
    }
    updatePlatformFields();
    prefillSource();
    const isDirect = direct();
    for (const row of [architecture, field('workloadName'), field('description'), source.row]) row.hidden = isDirect;
    target.row.hidden = !needsPlatform();
    if (initiative.value === 'landing-zone') target.row.after(environment.row);
    else field('regionCount').after(environment.row, region.row);
    field('sourceEnv').hidden = initiative.value !== 'migration';
    field('migrationApproach').hidden = initiative.value !== 'migration';
    if (byId('step-1').classList.contains('active')) window.showStep(1);
    cloud.dispatchEvent(new Event('change', { bubbles: true }));
  };
  wizard.addEventListener('change', updateLink);
  cloud.addEventListener('change', updateCloud);
  initiative.addEventListener('change', updateInitiative);
  environment.select.addEventListener('change', updateRegions);
  source.select.addEventListener('change', () => {
    if (initiative.value === 'migration') sourceEdited = true;
    if (['new-service', 'existing-service', 'maintenance'].includes(initiative.value)) {
      cloud.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  const checkSetup = (event) => {
    const missing = !initiative.value ? [initiative, 'Choose an initiative.']
      : initiative.value === 'migration' && !source.select.value ? [source.select, 'Choose the source platform.']
      : needsPlatform() && !providerId() ? [effectivePlatform(), 'Choose a platform.'] : null;
    if (missing) {
      event.preventDefault();
      event.stopImmediatePropagation();
      window.showStep(1);
      byId('error-step-1').textContent = missing[1];
      missing[0].focus();
      return false;
    }
    return true;
  };
  let openingProject = false;
  const openProject = async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if(openingProject)return;
    const sourceIsVmware=['vsphere','vcf','vmware-cloud'].includes(source.select.value);
    const domainTarget=Boolean(publicProvider()||platformValue()==='vcf');
    if(initiative.value!=='migration'||!sourceIsVmware||!domainTarget){location.href=projectAddress;return;}
    openingProject=true;
    const beforeAddress=projectAddress;
    try{
      if(!region.select.value&&platformValue()!=='vcf')throw Error('Choose the exact target region before finishing. No default region will be substituted.');
      const bridge=await import('../lib/ui/multicloud/wizard-handoff.js');
      const rawAnswers=bridge.legacyWizardAnswers(document);
      const name=String(rawAnswers.workloadName||'').trim(),description=String(rawAnswers.description||'').trim();
      const answers={...rawAnswers,workloadName:name,description};
      const answersBefore=JSON.stringify(bridge.legacyWizardAnswers(document));
      const query=new URLSearchParams(beforeAddress.slice(nextPage.length));
      const id=await bridge.storeLegacyWizardHandoff({mode:query.get('mode')||'migrate',name,description,source:source.select.value,target:providerId(),offering:regionEnvironment(providerId(),region.select.value),region:region.select.value,answers});
      if(projectAddress!==beforeAddress||JSON.stringify(bridge.legacyWizardAnswers(document))!==answersBefore){bridge.consumeWizardHandoff(id);throw Error('Wizard choices changed while the local handoff was being created. Review them and Finish again.');}
      query.set('handoff',id);location.href=nextPage+query;
    }catch(error){
      window.showStep(4);
      const slot=byId('error-step-4')||byId('error-step-1');
      if(slot)slot.textContent=error instanceof Error?error.message:String(error);
    }finally{openingProject=false;}
  };
  byId('generateBtn').addEventListener('click', (event) => {
    if (checkSetup(event) && !publicProvider()) openProject(event);
  }, true);
  byId('nextBtn').addEventListener('click', (event) => {
    if (!checkSetup(event)) return;
    const finishing = byId('step-4').classList.contains('active');
    if (direct() || (finishing && (!publicProvider() || initiative.value === 'migration'))) openProject(event);
  }, true);
  const restorePending = async () => {
    const id=new URLSearchParams(location.search).get('resume-handoff');if(!id)return;
    try{
      const bridge=await import('../lib/ui/multicloud/wizard-handoff.js');
      const value=bridge.pendingWizardHandoff(id);
      initiative.value='migration';updateInitiative();
      sourceEdited=true;source.select.value=value.source;
      cloud.value=value.target==='google'?'gcp':value.target;updateCloud();
      for(const [key,answer]of Object.entries(value.answers)){
        const node=byId(key);
        if(node?.tagName==='SELECT'&&node.multiple){for(const option of node.options)option.selected=Array.isArray(answer)&&answer.includes(option.value);}
        else if(node&&'value'in node)node.value=Array.isArray(answer)?answer[0]||'':answer;
        else if(Array.isArray(answer))for(const box of document.querySelectorAll('input[type=checkbox][name="'+key+'"]'))box.checked=answer.includes(box.value);
      }
      region.select.value=value.region;updateLink();
      byId('error-step-1').textContent='Recovered the pending wizard answers. Review the current source and choices, then Finish to create a fresh handoff.';
    }catch(error){byId('error-step-1').textContent=error instanceof Error?error.message:String(error);}
  };
  const initialize = () => { updateInitiative(); updateCloud();void restorePending(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else initialize();
  void loadInventory().then((estate) => {
    vmwareAvailable = Boolean(estate?.inventory.vms.length);
    prefillSource();
  });
}
