/** Offline inspection of a fresh ansible-inventory --list snapshot. Never contacts hosts. */
export const INVENTORY_HOST_RESOLVER = String.raw`#!/usr/bin/env python3
import argparse, json, re, sys

def resolve(inv, manifest, selector):
    hosts = inv.get('_meta', {}).get('hostvars', {})
    def members(name, seen=None):
        seen = set() if seen is None else seen
        if name in seen: raise ValueError('cyclic inventory group')
        if name in hosts: return {name}
        if name not in inv: raise ValueError('inventory selector missing: ' + name)
        group = inv[name]
        result = set(group.get('hosts', []))
        for child in group.get('children', []): result |= members(child, seen | {name})
        return result
    selected = set()
    for name in selector.split(','):
        if not re.fullmatch(r'[A-Za-z0-9_.-]+', name): raise ValueError('unsupported inventory selector')
        selected |= members(name)
    if not selected: raise ValueError('inventory selection has zero hosts')
    items = {i['id']: i for i in manifest['items']}
    plan = re.sub(r'[^a-z0-9-]+', '-', manifest['planId'].strip().lower()).strip('-')[:63]
    identities = set()
    wanted = set()
    for name in selector.split(','):
        for item in items.values():
            if item.get('target', {}).get('platform') != 'aws': continue
            token = re.sub(r'[^a-z0-9_]', '_', item['resource'].lower())
            if name in ('src_' + token, 'aws_target_' + token, 'aws_test_' + token): wanted.add(item['id'])
        wave = re.fullmatch(r'wave_(\d+)(?:_(sources|test))?', name)
        if wave:
            wanted |= {i['id'] for i in items.values() if i.get('target', {}).get('platform') == 'aws' and i.get('kind') == 'workload' and i.get('wave') == int(wave[1])}
    for host in sorted(selected):
        v = hosts.get(host)
        if not isinstance(v, dict): raise ValueError('missing actual host metadata')
        iid = v.get('atk_item')
        item = items.get(iid)
        if item and item.get('target', {}).get('platform') == 'aws':
            if wanted and iid not in wanted: raise ValueError('host outside requested item/wave scope')
            source = v.get('atk_source') is True or v.get('atk_source') == 'true'
            phase = v.get('atk_phase', '')
            expected_source = any(n.endswith('_sources') or n.startswith('src_') for n in selector.split(','))
            expected_test = any(n.endswith('_test') or n.startswith('aws_test_') for n in selector.split(','))
            if v.get('atk_plan') != plan or source != expected_source: raise ValueError('host plan/source identity mismatch')
            if phase not in (('source',) if source else ('test',) if expected_test else ('', 'cutover')): raise ValueError('host phase mismatch')
            if source and (v.get('atk_source_address_missing') in (True, 'true') or not v.get('ansible_host')): raise ValueError('source connection address missing')
            if source and item.get('source', {}).get('sourceUid') and v.get('atk_source_uid') != item['source']['sourceUid']: raise ValueError('source UID mismatch')
            if not source and not re.fullmatch(r'i-[0-9a-f]+', host): raise ValueError('target is not an EC2 instance identity')
            if not source:
                raw = v.get('ec2_tags')
                if not isinstance(raw, dict) or raw.get('atk_item') != iid or raw.get('atk_plan') != plan or raw.get('atk_phase', '') != phase: raise ValueError('actual EC2 tags disagree with inventory identity')
                if str(raw.get('atk_wave', '')) != str(item.get('wave', '') if item.get('wave') is not None else ''): raise ValueError('actual EC2 wave tag mismatch')
            key = (iid, source, phase == 'test')
            if key in identities: raise ValueError('ambiguous inventory item identity')
            identities.add(key)
        elif host.startswith(('src_', 'i-')) or iid:
            raise ValueError('host is not a current manifest item')
    if wanted and wanted != {key[0] for key in identities}: raise ValueError('missing expected inventory item')
    return sorted(selected)

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--snapshot', required=True); p.add_argument('--manifest', required=True); p.add_argument('--selector', required=True)
    a = p.parse_args()
    try:
        with open(a.snapshot, encoding='utf-8') as f: inv = json.load(f)
        with open(a.manifest, encoding='utf-8') as f: manifest = json.load(f)
        print(','.join(resolve(inv, manifest, a.selector)))
    except (ValueError, KeyError, TypeError, OSError) as e:
        print('atk inventory preflight: ' + str(e), file=sys.stderr); return 3
    return 0
if __name__ == '__main__': sys.exit(main())
`;
