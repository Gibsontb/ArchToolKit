import type { Blueprint, BlueprintInput } from '../kit/blueprint.ts';
import { error, type Finding } from '../core/findings.ts';

export const STREAMS_US_PRIMARY_REGIONS = ['us-east-2', 'us-west-2'] as const;
export const STREAMS_RUNTIMES = ['UBUNTU:22_04_LTS', 'WINDOWS:2022', 'PROTON:20260204', 'PROTON:20250516', 'PROTON:20241007', 'PROTON:20230704'] as const;
export const STREAMS_CLASSES: Readonly<Record<string, number>> = {
  gen6n_pro_win2022:1, gen6n_pro:1, gen6n_ultra_win2022:1, gen6n_ultra:1,
  gen6n_high:2, gen6n_medium:4, gen6n_small:12, gen6n_medium_win2022:1, gen6n_small_win2022:1,
  gen6e_pro_win2022:1, gen6e_pro:1, gen5n_win2022:1, gen5n_high:2, gen5n_ultra:1,
  gen4n_win2022:1, gen4n_high:2, gen4n_ultra:1,
};

/** Specialize real regional registry forms; this does not run application or session APIs. */
export function withGameLiftStreamsSetup(source: Blueprint, type: string): Blueprint {
  const application = type === 'AWS::GameLiftStreams::Application';
  return {
    ...source,
    description: 'GameLift Streams ' + (application ? 'application from existing approved S3 content' : 'stream-group capacity') + '. Ohio/Oregon primary locations only in this workflow. GameLift Servers fleets and queues are separate.',
    get inputs() {
      if (!source.inputs.length) return source.inputs;
      const inputs: BlueprintInput[] = source.inputs.map(input => input.id === 'RuntimeEnvironment' ? {
        id:'streams_runtime',label:'Application runtime',control:'select',default:STREAMS_RUNTIMES[0],
        options:STREAMS_RUNTIMES.map(value=>({value,label:value.replace(':',' · ')})),
      } : input.id === 'StreamClass' ? {
        id:'StreamClass',label:'Stream class',control:'select',default:'gen6n_high',
        options:Object.entries(STREAMS_CLASSES).map(([value, tenancy])=>({value,label:value+' · '+tenancy+' concurrent stream'+(tenancy===1?'':'s')+' per GPU'})),
        hint:'Regional availability and GPU quota must be verified separately. A listed class does not reserve capacity.',
      } : input.id === 'LocationConfigurations' ? {...input,hint:'JSON array. Include the selected primary region once; enter MaximumCapacity explicitly. Capacity values are concurrent streams, not CPU cores; use multiples of the selected class tenancy.'} : input);
      return [...inputs, {id:'streams_approved',label:'Owner approved content processing, selected locations, data handling and budget',control:'select' as const,default:'false',options:[{value:'false',label:'Not recorded'},{value:'true',label:'Approved for this setup'}]}];
    },
    build(values, name) {
      const findings:Finding[] = [], reject = (path:string,message:string) => findings.push(error('aws.gameliftstreams.'+path,message,{path}));
      const region = String(values.aws_region ?? '');
      if (!(STREAMS_US_PRIMARY_REGIONS as readonly string[]).includes(region)) reject('aws_region','Select Ohio (us-east-2) or Oregon (us-west-2) as the primary region for this workflow. Northern Virginia is a remote location, not a primary location.');
      if (values.streams_approved !== 'true' && values.streams_approved !== true) reject('streams_approved','Record owner approval for actual content processing, locations, data handling and charges.');
      const description = String(values.Description ?? '');
      if (!/^[a-zA-Z0-9-_.!+@/][a-zA-Z0-9-_.!+@/ ]{0,79}$/.test(description)) reject('Description','Use 1–80 supported characters for the description.');
      const configured = {...values};
      if (String(values.Tags??'').trim()) {
        try {
          const tags=JSON.parse(String(values.Tags));
          if (!tags || typeof tags!=='object' || Array.isArray(tags) || Object.keys(tags).length>50 || Object.entries(tags).some(([key,value])=>!key || key.length>128 || key.toLowerCase().startsWith('aws:') || typeof value!=='string' || value.length>256)) throw Error('Use at most 50 string-valued tags with valid nonreserved keys.');
        } catch(cause) { reject('Tags',cause instanceof Error?cause.message:'Invalid tag map.'); }
      }
      if (application) {
        const runtime = String(values.streams_runtime ?? '');
        if (!(STREAMS_RUNTIMES as readonly string[]).includes(runtime)) reject('streams_runtime','Choose a supported runtime and exact version.');
        const [Type,Version] = runtime.split(':');
        configured.RuntimeEnvironment = JSON.stringify({Type,Version});
        if (!/^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](?:\/[^\r\n\0]*)?$/.test(String(values.ApplicationSourceUri ?? ''))) reject('ApplicationSourceUri','Use the existing approved S3 bucket/prefix URI in the same primary region; all content under it is copied by AWS during application creation.');
        const executable = String(values.ExecutablePath ?? ''), normalized = executable.replaceAll('\\','/');
        if (!normalized || normalized.length>1024 || /^[\/]|^[a-zA-Z]:/.test(normalized) || normalized.split('/').some(part=>part==='..') || /[\0\r\n]/.test(normalized)) reject('ExecutablePath','Use an executable path contained within the application root, without absolute paths or parent traversal.');
        if (Type !== 'UBUNTU' && !/\.(exe|cmd|bat)$/i.test(executable)) reject('ExecutablePath','Windows/Proton applications require a Windows executable or batch file (.exe, .cmd or .bat).');
        try {
          const paths = JSON.parse(String(values.ApplicationLogPaths || '[]'));
          if (!Array.isArray(paths) || paths.length>10 || paths.some(path=>typeof path!=='string'||!path||path.length>1024)) reject('ApplicationLogPaths','Use up to ten nonempty log paths, each at most 1,024 characters.');
          if (Array.isArray(paths) && paths.length && !String(values.ApplicationLogOutputUri??'').trim()) reject('ApplicationLogOutputUri','Specify an approved log destination when log paths are configured; AWS uploads session logs to it.');
        } catch { reject('ApplicationLogPaths','Enter a JSON array of log path strings.'); }
      } else {
        if (String(values.DefaultApplication??'').trim()) {
          try {
            const selected=JSON.parse(String(values.DefaultApplication));
            if (!selected || typeof selected!=='object' || Array.isArray(selected) || !selected.Id&&!selected.Arn) throw Error('Enter an application ID or ARN, or omit the default application.');
            if (selected.Id!==undefined && (typeof selected.Id!=='string'||!/^a-[A-Za-z0-9]+$/.test(selected.Id)||selected.Id.length>32)) throw Error('Use the exact returned application ID.');
            const parsedArn=typeof selected.Arn==='string'?/^arn:aws:gameliftstreams:([a-z]{2}-[a-z]+-[1-9]):[0-9]{12}:application\/a-[A-Za-z0-9]+$/.exec(selected.Arn):null;
            if (selected.Arn!==undefined && (!parsedArn||parsedArn[1]!==region)) throw Error('Use an application ARN in the selected primary region.');
            if (selected.Id && selected.Arn && selected.Arn.split('/').pop()!==selected.Id) throw Error('Application ID and ARN disagree.');
          } catch(cause) { reject('DefaultApplication',cause instanceof Error?cause.message:'Invalid default application.'); }
        }
        const tenancy = STREAMS_CLASSES[String(values.StreamClass??'')];
        if (!tenancy) reject('StreamClass','Choose a supported stream class; verify the actual regional offering and quota.');
        try {
          const locations = JSON.parse(String(values.LocationConfigurations??''));
          if (!Array.isArray(locations) || !locations.length || locations.length>100) throw Error('Use 1–100 location configurations.');
          const names = locations.map(item=>item?.LocationName);
          if (names.some(value=>typeof value!=='string'||!/^[a-z]{2}-[a-z]+-[1-9]$/.test(value)) || new Set(names).size!==names.length || !names.includes(region)) throw Error('Include the primary region exactly once and use unique explicit AWS location names.');
          for (const item of locations) {
            if (!Object.hasOwn(item,'MaximumCapacity')) throw Error('Enter MaximumCapacity explicitly for each location.');
            if (Object.hasOwn(item,'OnDemandCapacity')) throw Error('OnDemandCapacity is deprecated; use MaximumCapacity and TargetIdleCapacity.');
            for (const key of ['AlwaysOnCapacity','MaximumCapacity','TargetIdleCapacity']) if (item[key]!==undefined && (!Number.isSafeInteger(item[key]) || item[key]<0 || tenancy && item[key]%tenancy!==0)) throw Error('Capacity must be nonnegative whole concurrent-stream counts in multiples of the selected tenancy.');
            if ((item.AlwaysOnCapacity??0)>item.MaximumCapacity || (item.TargetIdleCapacity??0)>item.MaximumCapacity) throw Error('Always-on and target-idle capacity cannot exceed maximum capacity.');
          }
        } catch(cause) { reject('LocationConfigurations',cause instanceof Error?cause.message:'Invalid location configuration.'); }
      }
      if (findings.length) return {files:{},findings};
      const result=source.build(configured,name);
      if (result.findings?.some(f=>f.severity==='error')) return {...result,files:{}};
      return {...result,files:{...result.files,'SERVICE-SETUP.md':streamsGuide(region,application),'PLACEMENT.json':JSON.stringify({primaryRegion:region,service:'gameliftstreams',resourceType:type},null,2)+'\n'}};
    },
  };
}

function streamsGuide(region:string, application:boolean):string {
  return `# GameLift Streams ${application?'application':'stream group'} setup

1. Review template.json, PLACEMENT.json and this procedure. This workflow selects ${region} as the primary region. GameLift Servers fleets/queues do not host a GameLift Streams application. No resource, content copy, GPU allocation or stream session is started by local generation.
2. Confirm the exact AWS account, IAM/CloudFormation role, service availability, quotas and required permissions. Verify the selected primary region and every remote location against current AWS documentation. Regional offerings and available capacity can differ. This workflow does not qualify GovCloud, FIPS or classified processing.
3. Record civilian, DoD and State data-owner authorization for the application content, identity/session metadata, source and destination copies, logs, backups, credentials, network/support access and retention. Confirm the receiving boundary, applicable agency approvals/APL evidence and actual authorization scope. A commercial-region dropdown or FIPS endpoint does not grant approval.
4. For an application, use an existing private, approved S3 bucket in the same primary region. Independently verify bucket ownership, prefix contents, version/hashes, permissions, encryption/key access and the complete executable/dependency tree. AWS copies everything under ApplicationSourceUri when creating the application. Do not upload a ZIP archive as the application. This package does not list/read/upload S3 content or grant bucket/key permissions. A later source change does not update an existing application; review replacement and retained resources.
5. Select the tested runtime/version for the actual executable. Validate Windows/Proton compatibility, anti-cheat, drivers, licensing and application behavior independently. Log paths cause session logs to be uploaded to the selected S3 output bucket; approve the contents, permissions and retention before enabling them. No log bodies or credentials should be placed in the template.
6. For a stream group, verify the chosen class/runtime compatibility, GPU offering/quota and each location. Include the primary location exactly once. Capacity counts concurrent streams, not vCPUs; class tenancy determines allocation increments. Always-on and target-idle capacity incur charges even when idle. Maximum capacity is a ceiling, not a reservation or guaranteed availability. Zero capacity does not provide a working streaming service. Obtain actual regional rates and account for application storage, allocated/idle GPU time, network transfer, logs, backend/client hosting and licensing in the separate TCO module.
7. A default application must already be READY and in the same primary region. Supply its exact returned ID/ARN; verify owner/runtime compatibility. Creating a stream group does not start a session. CloudFormation currently does not manage additional application associations; review those separately in the AWS console/CLI. Changes can replace resources. Retain policies deliberately preserve application/group resources and possible continuing charges after stack deletion; retain is not free decommissioning.
8. In an approved deployment environment, verify identity with aws sts get-caller-identity --region ${region}. Validate the template and create/review an AWS CloudFormation change set with an explicit --region ${region}. Check its exact owner, source, runtime, locations, capacity, replacement, retention and permissions before separately authorizing execution. Use the required capabilities only if the reviewed template actually needs them. No apply/deploy command runs here.
9. After owner deployment, inspect CloudFormation events and exact GetApplication/GetStreamGroup metadata in ${region}. Wait for READY; reconcile all configured locations and capacity, and investigate errors. API success or READY alone is not application acceptance, usable GPU capacity or authorization.
10. Implement and qualify the authenticated session broker, scoped StartStreamSession permissions, WebRTC/browser client, user isolation, networking, latency and end-to-end pilot separately. Session URLs/signals are sensitive. This package creates no public frontend, session, user or application migration. Preserve before/after acceptance evidence and rollback to the existing delivery path before cutover. Decommission separately under owner approval after retention, active sessions and continuing charges have been reconciled.

https://docs.aws.amazon.com/general/latest/gr/gameliftstreams.html
https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-gameliftstreams-${application?'application':'streamgroup'}.html
https://docs.aws.amazon.com/gameliftstreams/latest/apireference/API_CreateApplication.html
https://docs.aws.amazon.com/gameliftstreams/latest/developerguide/stream-groups.html
`;
}
