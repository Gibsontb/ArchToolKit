import { bool } from '../kit/blueprint.ts';
import { error, type Finding } from '../core/findings.ts';
import { isIpv4Address, isIpv6 } from '../core/ip.ts';
import type { Blueprint } from '../kit/blueprint.ts';
import { blk, dat, output, res, x } from '../terraform/blueprints/migration/common.ts';
import { quote, type HclBlock } from '../terraform/hcl.ts';
import { awsServiceModule, awsServiceRegion } from './aws-service-module.ts';
import {placementRegionOptions} from '../kit/placement-regions.ts';

const recordTypes = ['A', 'AAAA', 'CNAME', 'MX', 'TXT'];
const zoneIdPattern = /^Z[A-Z0-9]{1,31}$/;
const domain = (name: string) => name.length <= 253 && name.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
const recordOwner = (name: string) =>
  name === '@' || (name.length <= 253 && name.split('.').every((label, index) => (
    index === 0 && label === '*' || /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/i.test(label)
  )));
const aliasTypes = ['A', 'AAAA'];

export const AWS_ROUTE53_SERVICE: Blueprint = {
  id: 'aws_service_route53',
  label: 'Set up a Route 53 hosted zone or record',
  description: 'Create a public or private hosted zone, or add one simple DNS record set to an existing hosted zone.',
  emits: ['aws_route53_zone', 'aws_route53_record'],
  inputs: [
    awsServiceRegion,
    { id: 'mode', label: 'DNS configuration', control: 'select', default: 'public', options: [
      { value: 'public', label: 'New public hosted zone' },
      { value: 'private', label: 'New private hosted zone' },
      { value: 'record', label: 'New standard record in an existing hosted zone' },
      { value: 'alias', label: 'New alias record in an existing hosted zone' },
    ] },
    { id: 'zone_name', label: 'Zone domain name', control: 'text', placeholder: 'example.com', showWhen: { input: 'mode', equals: ['public', 'private'] }, hint: 'Use ASCII or Punycode.' },
    { id: 'vpc_id', label: 'Existing VPC ID', control: 'text', showWhen: { input: 'mode', equals: ['private'] }, hint: 'Use a VPC in the selected region with DNS resolution and DNS hostnames enabled.' },
    { id: 'zone_id', label: 'Existing hosted zone ID', control: 'text', showWhen: { input: 'mode', equals: ['record', 'alias'] } },
    { id: 'owner', label: 'Record name relative to the zone', control: 'text', default: '@', showWhen: { input: 'mode', equals: ['record', 'alias'] }, hint: 'Use @ for the apex, www for www.example.com, or *.internal for a wildcard.' },
    { id: 'record_type', label: 'Record type', control: 'select', default: 'A', options: recordTypes.map(value => ({ value, label: value })), showWhen: { input: 'mode', equals: ['record'] } },
    { id: 'alias_type', label: 'Alias record type', control: 'select', default: 'A', options: aliasTypes.map(value => ({ value, label: value })), showWhen: { input: 'mode', equals: ['alias'] } },
    { id: 'ttl', label: 'TTL in seconds', control: 'number', default: 300, min: 0, max: 2147483647, showWhen: { input: 'mode', equals: ['record'] } },
    { id: 'records', label: 'Record values', control: 'textarea', showWhen: { input: 'mode', equals: ['record'] }, hint: 'One value per line. Use IPs for A/AAAA, a fully qualified hostname for CNAME, priority and fully qualified hostname for MX, or unquoted printable ASCII for TXT. Long TXT lines are split into DNS strings without changing the value.' },
    { id: 'alias_name', label: 'Alias target DNS name', control: 'text', showWhen: { input: 'mode', equals: ['alias'] } },
    { id: 'alias_zone', label: 'Alias target canonical hosted zone ID', control: 'text', showWhen: { input: 'mode', equals: ['alias'] }, hint: 'Use the eligible AWS target’s canonical zone ID or the same zone ID for another record in this hosted zone.' },
    { id: 'alias_health', label: 'Evaluate target health', control: 'toggle', default: false, showWhen: { input: 'mode', equals: ['alias'] }, hint: 'Leave disabled for targets that do not support health evaluation, including CloudFront.' },
  ],
  build(values) {
    const findings: Finding[] = [];
    const reject = (path: string, message: string) => findings.push(error('aws.route53.' + path, message, { path }));
    const location = String(values.aws_region ?? '');
    const mode = String(values.mode);
    const blocks: HclBlock[] = [];
    if(!placementRegionOptions('aws').some(region=>region.value===location))reject('aws_region','Select a supported region in the intended partition.');

    if (mode === 'public' || mode === 'private') {
      const name = String(values.zone_name ?? '').trim().replace(/\.$/, '');
      const vpcId = String(values.vpc_id ?? '').trim();
      if (!domain(name) || mode==='public'&&!name.includes('.')) reject('zone_name', 'Enter a domain such as example.com, using ASCII or Punycode. Private zones may use a single label.');
      if (mode === 'private' && !/^vpc-(?:[0-9a-f]{8}|[0-9a-f]{17})$/.test(vpcId)) reject('vpc_id', 'Enter an existing VPC ID.');
      if(mode==='private')blocks.push(dat('aws_caller_identity','current',{}),dat('aws_vpc','selected',{id:vpcId}));
      blocks.push(
        res('aws_route53_zone', 'configured', { name, force_destroy: false },
          mode === 'private' ? [blk('vpc', { vpc_id: vpcId, vpc_region: location }),blk('lifecycle',{},[blk('precondition',{condition:x('data.aws_vpc.selected.owner_id == data.aws_caller_identity.current.account_id && data.aws_vpc.selected.enable_dns_support && data.aws_vpc.selected.enable_dns_hostnames'),error_message:'A new private zone requires a VPC in the deployment account with DNS support and hostnames enabled.'})])] : []),
        output('hosted_zone_id', 'aws_route53_zone.configured.zone_id'),
      );
      if (mode === 'public') blocks.push(output('authoritative_name_servers', 'aws_route53_zone.configured.name_servers'));
    } else if (mode === 'record' || mode === 'alias') {
      const zoneId = String(values.zone_id ?? '').trim();
      const owner = String(values.owner ?? '').trim();
      const type = String(mode === 'alias' ? values.alias_type : values.record_type);
      if (!zoneIdPattern.test(zoneId)) reject('zone_id', 'Enter an existing Route 53 hosted zone ID.');
      if (!recordOwner(owner)) reject('owner', 'Enter @ or a name relative to the zone without a trailing dot.');
      if (!(mode === 'alias' ? aliasTypes : recordTypes).includes(type)) reject(mode === 'alias' ? 'alias_type' : 'record_type', 'Select a supported record type.');
      const zone = 'data.aws_route53_zone.selected';
      const name = x(owner === '@' ? zone + '.name' : 'join(".", [' + quote(owner) + ', ' + zone + '.name])');
      const attrs = { zone_id: x(zone + '.zone_id'), name, type, allow_overwrite: false };
      blocks.push(dat('aws_route53_zone', 'selected', { zone_id: zoneId }));
      const ownerLength = owner === '@' ? 0 : owner.length + 1;
      const recordChecks = [blk('lifecycle', {}, [blk('precondition', {
        condition: x('length(trimsuffix(' + zone + '.name, ".")) + ' + ownerLength + ' <= 253'),
        error_message: 'The combined record name and hosted zone exceed the DNS name length limit.',
      })])];
      if (mode === 'alias') {
        const target = String(values.alias_name ?? '').trim().replace(/\.$/, '');
        const targetZone = String(values.alias_zone ?? '').trim();
        if (!domain(target) || !target.includes('.')) reject('alias_name', 'Enter the full DNS name of an eligible alias target.');
        if (!zoneIdPattern.test(targetZone)) reject('alias_zone', 'Enter the alias target canonical hosted zone ID.');
        const evaluateHealth = bool(values, 'alias_health');
        if(![true,false,'true','false'].includes(values.alias_health as string|boolean))reject('alias_health','Select whether to evaluate target health.');
        if (evaluateHealth && /(?:^|\.)cloudfront\.net$/i.test(target)) reject('alias_health', 'CloudFront alias records cannot evaluate target health.');
        blocks.push(res('aws_route53_record', 'configured', attrs, [
          blk('alias', { name: target, zone_id: targetZone, evaluate_target_health: evaluateHealth }),
          ...recordChecks,
        ]));
      } else {
        const ttl = Number(values.ttl);
        if (typeof values.ttl!=='number'&&typeof values.ttl!=='string'||String(values.ttl ?? '').trim() === '' || !Number.isSafeInteger(ttl) || ttl < 0 || ttl > 2147483647) reject('ttl', 'Enter a whole number from 0 to 2147483647.');
        const records = [...new Set(String(values.records ?? '').split(/\r?\n/).map(value => type === 'TXT' ? value : value.trim()).filter(Boolean))];
        if (!records.length) reject('records', 'Enter at least one record value.');
        const fqdn = (value: string) => value.endsWith('.') && domain(value.slice(0, -1)) && value.slice(0, -1).includes('.');
        if (type === 'A' && records.some(value => !isIpv4Address(value))) reject('records', 'Enter IPv4 addresses for an A record.');
        if (type === 'AAAA' && records.some(value => !isIpv6(value))) reject('records', 'Enter IPv6 addresses for an AAAA record.');
        if (type === 'CNAME' && (owner === '@' || records.length !== 1 || !fqdn(records[0] ?? ''))) reject('records', 'A CNAME requires a subdomain and one fully qualified hostname ending in a dot.');
        if (type === 'MX' && records.some(value => {
          const match = /^(\d{1,5})\s+(\S+)$/.exec(value);
          return !match || Number(match[1]) > 65535 || !fqdn(match[2] ?? '');
        })) reject('records', 'Enter MX priority (0–65535) and a fully qualified hostname ending in a dot.');
        const txt=(value:string)=>value.match(/.{1,255}/g)?.join('" "')??'';
        if (type === 'TXT' && records.some(value => !/^[\x20-\x7e]{1,4000}$/.test(value) || /["\\]/.test(value)||txt(value).length+2>4000)) reject('records', 'Use unquoted printable ASCII per TXT line, excluding quotes/backslashes; the encoded DNS value must fit4000 characters.');
        blocks.push(res('aws_route53_record', 'configured', {
          ...attrs, ttl,
          records:type==='TXT'?records.map(txt):records,
        }, recordChecks));
      }
      blocks.push(output('record_fqdn', 'aws_route53_record.configured.fqdn'));
    } else reject('mode', 'Select a hosted zone or record configuration.');

    if(findings.some(f=>f.severity==='error'))return{files:{},findings};
    return awsServiceModule(location, blocks, `# Route 53 hosted zone and DNS records

Confirm the AWS account and partition. For a private zone, verify the selected VPC and its DNS attributes. For a record, verify the existing zone ID, inspect its record sets for collisions, and confirm an alias target supports the requested address family and health evaluation. Manage an existing record by importing it into state before applying changes.

Run terraform init, terraform validate, and terraform plan -out=service.tfplan. Confirm the zone or record, TTL, target and state before applying the saved plan. For a new public zone, populate required record sets and test the authoritative servers directly before delegating the domain at its registrar or parent zone. Export the old DNS records and record the current delegation before cutover.

Verify public answers against the new authoritative servers and then against ordinary recursive resolvers after the delegation or record propagates. Verify private answers from an associated VPC using its VPC resolver. If the change breaks resolution, restore the previous record or delegation and allow the old TTL to expire. Keep the previous zone active until rollback is no longer needed. Hosted zone destruction does not force deletion of pre-existing records.

https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/Welcome.html

This recipe creates one simple record set or one zone. New private zones read VPC metadata and require the initial VPC in the deployment account with DNS support/hostnames enabled. Additional and cross-account associations, Resolver forwarding/endpoints, DNS Firewall, DNSSEC and advanced routing policies require their own reviewed designs. A single-label private zone is supported. Private-zone overlap can shadow public records; verify required names and resolver behavior before application cutover.

TXT input is one unquoted printable ASCII logical value per line. The provider adds surrounding DNS quotes. Long values are split into255-character DNS strings inside the same record value and the encoded value is bounded to4000characters; clients concatenate these strings. Review the exact SPF/DKIM/verification value using DNS queries. Unicode, literal quotes and backslashes require a separate reviewed encoding. Never put private secrets in public DNS.

Alias syntax and canonical-zone IDs do not prove target eligibility, address-family support or ownership. CloudFront health evaluation is rejected here. Other target health behavior and private/public-zone restrictions require target-specific review. Existing record overwrites remain disabled; import under an approved change process before managing an existing record. Inspect collisions, including CNAME exclusivity, before apply.

Record applicable civilian/DoD/State domain ownership, classification/privacy, public disclosure, approved partition/VPC/resolver/logging boundaries and authorization evidence. Public records can disclose names, addresses and verification data globally; selecting a region does not confine public DNS answers to that region. This export does not update registrar/parent delegation or transfer traffic. Review TTL/cache behavior, propagation, authoritative and recursive answers and application acceptance, preserve prior delegation/records and use an approved rollback window. No hosted-zone/query/health-check invoice or savings is inferred from inventory counts.

https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/hosted-zone-private-creating.html
https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/ResourceRecordTypes.html
`, findings);
  },
};
