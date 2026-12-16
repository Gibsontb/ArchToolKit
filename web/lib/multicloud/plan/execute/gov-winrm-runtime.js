/** Generated read-only TLS preflight, no WinRM authentication, installation or AWS calls. */
export function govWinrmRuntime()       {return String.raw`#!/usr/bin/env python3
"""Verify the reviewed CA bundle and exact discovered GovCloud Windows TLS endpoint."""
import argparse, hashlib, ipaddress, json, os, pathlib, re, socket, ssl, stat, sys

CERTIFICATE_PEM_MARKER = b'-----' + b'BEGIN CERTIFICATE' + b'-----'

class GuardError(Exception):
    def __init__(self, stage, message):
        self.stage, self.message = stage, message

def fail(stage, message):
    raise GuardError(stage, message)

def unique_pairs(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            fail('json', 'Duplicate JSON fields are not accepted')
        out[key] = value
    return out

def read_json(name):
    path = pathlib.Path(name)
    if path.stat().st_size > 128 * 1024 * 1024:
        fail('json', 'Input exceeds the bounded transport scope')
    return json.loads(path.read_text(encoding='utf-8'), object_pairs_hook=unique_pairs)

def text(value, maximum=512):
    return isinstance(value, str) and 0 < len(value) <= maximum and value == value.strip() and not any(ord(c) < 32 or ord(c) == 127 for c in value)

def exact(value, keys, stage):
    if not isinstance(value, dict) or set(value) != set(keys):
        fail(stage, 'Unexpected or missing transport fields')

def configuration(config, manifest):
    exact(config, ['kind','v','planId','account','region','reviewSnapshot','transport','items'], 'config')
    if config['kind'] != 'archtoolkit.gov-winrm' or config['v'] != 1 or not text(config['planId'],128) or not re.fullmatch(r'\d{12}',str(config['account'])) or config['region'] not in ('us-gov-east-1','us-gov-west-1') or not re.fullmatch(r'sha256:[a-f0-9]{64}',str(config['reviewSnapshot'])):
        fail('config', 'Use the exact reviewed GovCloud plan, account and region')
    t = config['transport']
    exact(t, ['v','mode','caBundleSha256','caBundleReference','targetCertificateReference','authenticationReference','authentication','clientCertificateSha256','clientCertificateReference','certificateMappingReference','prerequisitesReviewed'], 'config')
    if t['v'] != 1 or t['mode'] != 'EXISTING_WINRM_HTTPS_CA' or t['authentication'] != 'CERTIFICATE' or not re.fullmatch(r'[a-f0-9]{64}',str(t['clientCertificateSha256'])) or t['prerequisitesReviewed'] is not True or not re.fullmatch(r'[a-f0-9]{64}',str(t['caBundleSha256'])) or any(not text(t[k]) for k in ('caBundleReference','targetCertificateReference','authenticationReference','clientCertificateReference','certificateMappingReference')):
        fail('config', 'The CA-validated WinRM prerequisites are incomplete')
    b = manifest.get('awsMigrationBoundary', {})
    if manifest.get('planId') != config['planId'] or b.get('partition') != 'aws-us-gov' or b.get('account') != config['account'] or b.get('region') != config['region'] or b.get('classification') not in ('UNCLASSIFIED','CUI') or b.get('review',{}).get('snapshot') != config['reviewSnapshot'] or b.get('windowsTransport') != t:
        fail('binding', 'The transport does not match the reviewed migration manifest')
    if not isinstance(config['items'],list) or not config['items'] or len(config['items']) > 50000:
        fail('binding', 'The reviewed Windows scope is empty or too large')
    items = {}
    for item in manifest.get('items',[]):
        if item.get('id') in items:
            fail('binding', 'Manifest item identities are ambiguous')
        items[item.get('id')] = item
    sources, scope = set(), {}
    for row in config['items']:
        exact(row, ['id','sourceUid'], 'binding')
        item = items.get(row['id'], {})
        if not text(row['id'],1024) or not text(row['sourceUid'],2048) or row['id'] in scope or row['sourceUid'] in sources or item.get('os') != 'win-2022' or item.get('source',{}).get('sourceUid') != row['sourceUid'] or item.get('target',{}).get('platform') != 'aws' or item.get('target',{}).get('region') != config['region']:
            fail('binding', 'A Windows source/target identity is not the exact reviewed scope')
        sources.add(row['sourceUid']); scope[row['id']] = item
    if {i['id'] for i in manifest.get('items',[]) if str(i.get('os','')).startswith('win')} != set(scope):
        fail('binding', 'Every Windows item must belong to the reviewed transport scope')
    return scope, items

def ca_context(config):
    name = os.environ.get('ATK_GOV_WINRM_CA_BUNDLE','')
    if not name:
        fail('ca-file', 'Set ATK_GOV_WINRM_CA_BUNDLE to the reviewed controller CA PEM file')
    path = pathlib.Path(name)
    try:
        st = path.stat()
        if not stat.S_ISREG(st.st_mode) or not 0 < st.st_size <= 4 * 1024 * 1024:
            fail('ca-file', 'Use a bounded regular CA PEM file')
        data = path.read_bytes()
    except OSError:
        fail('ca-file', 'The reviewed controller CA bundle is not readable')
    if hashlib.sha256(data).hexdigest() != config['transport']['caBundleSha256']:
        fail('ca-digest', 'Controller CA bundle digest differs from the reviewed scope')
    if b'PRIVATE KEY' in data or CERTIFICATE_PEM_MARKER not in data:
        fail('ca-file', 'The CA bundle must contain public certificates, not private keys')
    try:
        context = ssl.create_default_context(cadata=data.decode('ascii'))
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        context.check_hostname = True
        context.verify_mode = ssl.CERT_REQUIRED
        return context
    except (ValueError,UnicodeError,ssl.SSLError):
        fail('ca-file', 'The reviewed CA PEM bundle could not be loaded')

def client_credentials(config, context):
    """Validate credential bytes locally; this does not issue WinRM requests."""
    from datetime import datetime, timezone
    try:
        from cryptography import x509
        from cryptography.hazmat.primitives import serialization
        from cryptography.x509.oid import ExtendedKeyUsageOID
    except ImportError:
        fail('client-credential', 'Install the reviewed cryptography package on the POSIX execution controller')
    paths = []
    for name in ('ATK_GOV_WINRM_CLIENT_CERT','ATK_GOV_WINRM_CLIENT_KEY'):
        value = os.environ.get(name,'')
        if not value:
            fail('client-credential', 'Set the reviewed public certificate and protected private-key environment paths')
        path = pathlib.Path(value)
        try:
            info = path.stat()
            if path.is_symlink() or not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= 1024 * 1024:
                fail('client-credential', 'Use bounded regular credential files, not symbolic links')
            paths.append((path,info,path.read_bytes()))
        except OSError:
            fail('client-credential', 'Controller certificate credentials are not readable')
    certpath, certstat, certbytes = paths[0]
    keypath, keystat, keybytes = paths[1]
    if hashlib.sha256(certbytes).hexdigest() != config['transport']['clientCertificateSha256']:
        fail('client-digest', 'Public client certificate digest differs from the reviewed scope')
    if b'PRIVATE KEY' in certbytes or certbytes.count(CERTIFICATE_PEM_MARKER) != 1:
        fail('client-credential', 'Use exactly one public client certificate without private material')
    try:
        cert = x509.load_pem_x509_certificate(certbytes)
        key = serialization.load_pem_private_key(keybytes,None)
        now = datetime.now(timezone.utc)
        if not cert.not_valid_before_utc <= now <= cert.not_valid_after_utc:
            fail('client-credential', 'The public client certificate is not currently valid')
        if ExtendedKeyUsageOID.CLIENT_AUTH not in cert.extensions.get_extension_for_class(x509.ExtendedKeyUsage).value:
            fail('client-credential', 'The client certificate must explicitly permit client authentication')
        upns = [name.value for name in cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value.get_values_for_type(x509.OtherName) if name.type_id.dotted_string == '1.3.6.1.4.1.311.20.2.3']
        if len(upns) != 1:
            fail('client-credential', 'Client certificate requires one explicit WinRM userPrincipalName SAN for the reviewed local-account mapping')
        encoded = upns[0]
        if len(encoded) < 3 or encoded[0] != 0x0c:
            fail('client-credential', 'WinRM userPrincipalName SAN must be a bounded UTF8 string')
        width = 0 if encoded[1] < 128 else encoded[1] & 0x7f
        if width > 2 or (encoded[1] >= 128 and width == 0):
            fail('client-credential', 'WinRM userPrincipalName SAN length is not supported')
        start = 2 + width
        size = encoded[1] if width == 0 else int.from_bytes(encoded[2:start],'big')
        if size != len(encoded) - start or not text(encoded[start:].decode('utf-8')):
            fail('client-credential', 'WinRM userPrincipalName SAN must match the reviewed local-account certificate mapping')
        fmt = (serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)
        if cert.public_key().public_bytes(*fmt) != key.public_key().public_bytes(*fmt):
            fail('client-credential', 'Client certificate and protected private key do not match')
        context.load_cert_chain(str(certpath),str(keypath))
    except GuardError:
        raise
    except Exception:
        fail('client-credential', 'Certificate authentication credentials could not be validated')
    return paths

def controller_permissions(paths):
    if os.name != 'posix':
        fail('controller', 'Use a supported POSIX Ansible execution controller; Windows desktop supports planning and export only')
    for index, (path, info, data) in enumerate(paths):
        absolute = path.absolute()
        direct = absolute.parent.stat()
        if direct.st_uid != os.geteuid() or direct.st_mode & 0o077:
            fail('client-permissions', 'Keep client credentials in a current-owner private 0700 directory')
        for parent in (absolute.parent, *absolute.parents[1:]):
            parent_info = parent.stat()
            if parent.is_symlink() or not stat.S_ISDIR(parent_info.st_mode) or (parent_info.st_mode & 0o022 and not (parent_info.st_uid == 0 and parent_info.st_mode & stat.S_ISVTX)) or parent_info.st_uid not in (0,os.geteuid()):
                fail('client-permissions', 'Credential parent directories must be trusted, nonsymlink and not group/world writable')
        current = path.stat()
        if path.is_symlink() or current.st_uid != os.geteuid() or current.st_mode & (0o077 if index == 1 else 0o022) or (current.st_ino,current.st_size,current.st_mtime_ns) != (info.st_ino,info.st_size,info.st_mtime_ns) or path.read_bytes() != data:
            fail('client-permissions', 'Credential files must remain owner-controlled; private-key permissions must be 0600 or stricter')

def selected_hosts(inventory, hosts, phase, config, scope, items):
    if phase not in ('source','test','cutover','target'):
        fail('inventory', 'Use the exact test or cutover target phase')
    values = inventory.get('_meta',{}).get('hostvars',{})
    selected = hosts.split(',')
    if not selected or len(set(selected)) != len(selected):
        fail('inventory', 'Select unambiguous current EC2 instance IDs')
    endpoints = []
    for host in selected:
        if phase == 'source':
            h = values.get(host,{})
            item_id = h.get('atk_item')
            item = items.get(item_id,{})
            if not host.startswith('src_') or h.get('atk_plan') != config['planId'] or str(h.get('atk_source','false')).lower() != 'true' or h.get('atk_phase') != 'source' or h.get('atk_source_uid') != item.get('source',{}).get('sourceUid') or item.get('target',{}).get('platform') != 'aws' or item.get('target',{}).get('region') != config['region']:
                fail('inventory', 'Source identity is outside the exact reviewed manifest scope')
            if item_id not in scope:
                continue
            address = h.get('ansible_host')
            if address not in item.get('source',{}).get('ips',[]):
                fail('endpoint', 'Source HTTPS endpoint is not an exact reviewed source inventory IP')
            try:
                ip = ipaddress.ip_address(address)
                if not isinstance(ip,ipaddress.IPv4Address) or not ip.is_private or ip.is_unspecified or ip.is_multicast or ip.is_link_local:
                    raise ValueError()
            except (ValueError,TypeError):
                fail('endpoint', 'Use the exact reviewed private source IPv4 endpoint')
            endpoints.append((host,str(ip)))
            continue
        if not re.fullmatch(r'i-(?:[a-f0-9]{8}|[a-f0-9]{17})',host) or host not in values:
            fail('inventory', 'A selected host is not a current EC2 instance identity')
        h = values[host]; tags = h.get('ec2_tags',{})
        item_id = tags.get('atk_item')
        if tags.get('atk_plan') != config['planId'] or h.get('instance_id') != host or tags.get('atk_phase') != ('test' if phase == 'test' else 'cutover') or str(h.get('atk_source','false')).lower() != 'false':
            fail('inventory', 'Discovered target identity or phase does not match the reviewed scope')
        if item_id not in items or items[item_id].get('target',{}).get('platform') != 'aws' or items[item_id].get('target',{}).get('region') != config['region']:
            fail('inventory', 'A selected host is outside the reviewed target manifest')
        if item_id not in scope:
            continue
        address = h.get('ansible_host')
        if h.get('private_ip_address') != address:
            fail('endpoint', 'WinRM address is not the current discovered private IP')
        try:
            ip = ipaddress.ip_address(address)
            if not isinstance(ip,ipaddress.IPv4Address) or not ip.is_private or ip.is_unspecified or ip.is_multicast or ip.is_link_local:
                raise ValueError()
        except (ValueError,TypeError):
            fail('endpoint', 'Use the exact discovered private IPv4 endpoint')
        endpoints.append((host,str(ip)))
    return endpoints

def ca_permissions(config):
    path = pathlib.Path(os.environ.get('ATK_GOV_WINRM_CA_BUNDLE','')).absolute()
    info = path.stat()
    for entry in (path, *path.parents):
        st = entry.stat()
        sticky_root_dir = stat.S_ISDIR(st.st_mode) and st.st_uid == 0 and st.st_mode & stat.S_ISVTX
        if entry.is_symlink() or st.st_uid not in (0,os.geteuid()) or (st.st_mode & 0o022 and not sticky_root_dir):
            fail('ca-file', 'CA path must remain trusted, nonsymlink and not replaceable by other users')
    if not stat.S_ISREG(info.st_mode) or hashlib.sha256(path.read_bytes()).hexdigest() != config['transport']['caBundleSha256']:
        fail('ca-digest', 'The reviewed public CA bytes changed before use')

def verify_endpoints(context,endpoints):
    verified = []
    for host,address in endpoints:
        try:
            with socket.create_connection((address,5986),timeout=10) as raw:
                with context.wrap_socket(raw,server_hostname=address) as peer:
                    cert = peer.getpeercert()
                    sans = [value for kind,value in cert.get('subjectAltName',[]) if kind == 'IP Address']
                    if not any(ipaddress.ip_address(value) == ipaddress.ip_address(address) for value in sans):
                        fail('tls', 'The target certificate must include the current private IP SAN')
                    verified.append({'host':host,'privateIp':address,'tls':peer.version(),'certificateSha256':hashlib.sha256(peer.getpeercert(binary_form=True)).hexdigest()})
        except (OSError,ssl.SSLError,ValueError) as cause:
            fail('tls', 'Target HTTPS certificate verification failed: '+type(cause).__name__)
    return {'ok':True,'stage':'tls','verified':verified,'certificateValidation':'validate','clientCertificateConfigured':True,'winrmAuthenticationPerformed':False,'applicationSessionEstablished':False,'liveAcceptanceVerified':False}


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--config',required=True); p.add_argument('--manifest',required=True)
    p.add_argument('--check-config',action='store_true'); p.add_argument('--inventory'); p.add_argument('--hosts'); p.add_argument('--phase')
    args = p.parse_args()
    config, manifest = read_json(args.config), read_json(args.manifest)
    scope, items = configuration(config,manifest)
    if args.check_config:
        context = ca_context(config)
        controller_permissions(client_credentials(config,context))
        ca_permissions(config)
        return {'ok':True,'stage':'config','certificateValidation':'validate','liveAcceptanceVerified':False}
    if not args.inventory or not args.hosts or not args.phase:
        fail('inventory', 'Inventory, explicit host IDs and target phase are required')
    endpoints = selected_hosts(read_json(args.inventory),args.hosts,args.phase,config,scope,items)
    if not endpoints:
        return {'ok':True,'stage':'not-selected','verified':[],'liveAcceptanceVerified':False}
    context = ca_context(config)
    controller_permissions(client_credentials(config,context))
    ca_permissions(config)
    return verify_endpoints(context,endpoints)

if __name__ == '__main__':
    try:
        print(json.dumps(main(),sort_keys=True))
    except GuardError as cause:
        print(json.dumps({'ok':False,'stage':cause.stage,'error':cause.message}),file=sys.stderr); sys.exit(3)
    except Exception:
        print(json.dumps({'ok':False,'stage':'input','error':'Transport prerequisites or input could not be read'}),file=sys.stderr); sys.exit(3)
`;
}
