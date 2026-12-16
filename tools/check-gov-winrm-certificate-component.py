"""Independent crypto/TLS component checks. Never bypasses a production CLI guard.
Calls generated component functions directly; this is not an Ansible/POSIX journey.
"""
import argparse,copy,hashlib,importlib.util,json,os,runpy,socket,ssl,threading
from pathlib import Path

def main():
    p=argparse.ArgumentParser();p.add_argument('--helper',required=True);p.add_argument('--out',required=True);args=p.parse_args()
    out=Path(args.out).resolve();out.mkdir(parents=True,exist_ok=True)
    spec=importlib.util.spec_from_file_location('tls_fixtures',Path(__file__).parent/'fixtures'/'gov-winrm-tls-certificates.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    certs=module.fixtures(out/'certificates');h=runpy.run_path(str(Path(args.helper).resolve()),run_name='transport_component_only')
    digest=lambda path:hashlib.sha256(Path(path).read_bytes()).hexdigest()
    client=certs['clients']['valid'];instance='i-0123456789abcdef0';plan='synthetic-gov-certificate-component'
    transport={'v':1,'mode':'EXISTING_WINRM_HTTPS_CA','authentication':'CERTIFICATE','caBundleSha256':digest(certs['ca']),'caBundleReference':'SYNTHETIC CA approval','targetCertificateReference':'SYNTHETIC exact private IP certificate','authenticationReference':'SYNTHETIC certificate-only auth review','prerequisitesReviewed':True,'clientCertificateSha256':digest(client['cert']),'clientCertificateReference':'SYNTHETIC client public certificate review','certificateMappingReference':'SYNTHETIC local account certificate mapping review'}
    config={'kind':'archtoolkit.gov-winrm','v':1,'planId':plan,'account':'123456789012','region':'us-gov-west-1','reviewSnapshot':'sha256:'+'a'*64,'transport':transport,'items':[{'id':'w:win','sourceUid':'vc|uuid:win'}]}
    manifest={'kind':'archtoolkit.migration-manifest','v':1,'planId':plan,'awsMigrationBoundary':{'partition':'aws-us-gov','classification':'CUI','account':config['account'],'region':config['region'],'review':{'snapshot':config['reviewSnapshot']},'windowsTransport':transport},'items':[{'id':'w:win','os':'win-2022','source':{'sourceUid':'vc|uuid:win','ips':['127.0.0.1']},'target':{'platform':'aws','region':config['region']}}]}
    inventory={'_meta':{'hostvars':{instance:{'instance_id':instance,'ansible_host':'127.0.0.1','private_ip_address':'127.0.0.1','ec2_tags':{'atk_plan':plan,'atk_item':'w:win','atk_phase':'test','atk_source':'false'}}}}}
    names=['ATK_GOV_WINRM_CA_BUNDLE','ATK_GOV_WINRM_CLIENT_CERT','ATK_GOV_WINRM_CLIENT_KEY'];prior={name:os.environ.get(name)for name in names};results=[]
    def env(ca=None,cert=None,key=None):
        os.environ[names[0]]=str(ca or certs['ca']);os.environ[names[1]]=str(cert or client['cert']);os.environ[names[2]]=str(key or client['key'])
    def check(label,operation,stage=None):
        try:operation()
        except h['GuardError']as exc:
            assert stage==exc.stage,(label,stage,exc.stage);results.append({'case':label,'passed':True,'rejectedAt':exc.stage});return
        assert stage is None,(label,'unexpectedly accepted');results.append({'case':label,'passed':True,'accepted':True})
    def credential_paths(cfg=config):return h['client_credentials'](cfg,h['ca_context'](cfg))
    try:
        env();scope,items=h['configuration'](config,manifest);check('valid-client-certificate-key',credential_paths)
        if os.name!='posix':check('production-controller-rejects-windows',lambda:h['controller_permissions'](credential_paths()),'controller')
        bad=copy.deepcopy(config);bad['transport']['clientCertificateSha256']='0'*64;check('changed-client-digest',lambda:credential_paths(bad),'client-digest')
        env(key=certs['clients']['expired']['key']);check('mismatched-private-key',credential_paths,'client-credential')
        for label in ['expired','future','wrong-purpose','missing-upn','empty-upn','duplicate-upn','wrong-upn-type']:
            pair=certs['clients'][label];env(cert=pair['cert'],key=pair['key']);bad=copy.deepcopy(config);bad['transport']['clientCertificateSha256']=digest(pair['cert']);check('client-'+label,lambda:credential_paths(bad),'client-credential')
        env(key=out/'absent-private-key');check('missing-private-key',credential_paths,'client-credential')
        combined=out/'public-file-with-private-key.pem';combined.write_bytes(Path(client['cert']).read_bytes()+Path(client['key']).read_bytes());env(cert=combined);bad=copy.deepcopy(config);bad['transport']['clientCertificateSha256']=digest(combined);check('private-key-in-public-file',lambda:credential_paths(bad),'client-credential')
        env();bad=copy.deepcopy(config);bad['transport']['authentication']='NTLM';check('no-ntlm-fallback',lambda:h['configuration'](bad,manifest),'config')
        bad_manifest=copy.deepcopy(manifest);bad_manifest['awsMigrationBoundary']['review']['snapshot']='sha256:'+'b'*64;check('stale-review',lambda:h['configuration'](config,bad_manifest),'binding')
        bad_inventory=copy.deepcopy(inventory);bad_inventory['_meta']['hostvars'][instance]['private_ip_address']='127.0.0.2';check('discovered-ip-mismatch',lambda:h['selected_hosts'](bad_inventory,instance,'test',config,scope,items),'endpoint')
        source_host='src_component';source_inventory={'_meta':{'hostvars':{source_host:{'ansible_host':'127.0.0.1','atk_item':'w:win','atk_plan':plan,'atk_source':True,'atk_phase':'source','atk_source_uid':'vc|uuid:win'}}}}
        check('reviewed-source-endpoint',lambda:h['selected_hosts'](source_inventory,source_host,'source',config,scope,items))
        bad_source=copy.deepcopy(source_inventory);bad_source['_meta']['hostvars'][source_host]['atk_source_uid']='vc|uuid:wrong';check('wrong-source-uid',lambda:h['selected_hosts'](bad_source,source_host,'source',config,scope,items),'inventory')
        bad_source=copy.deepcopy(source_inventory);bad_source['_meta']['hostvars'][source_host]['ansible_host']='127.0.0.2';check('source-ip-not-reviewed',lambda:h['selected_hosts'](bad_source,source_host,'source',config,scope,items),'endpoint')
        bad_source=copy.deepcopy(source_inventory);bad_source['_meta']['hostvars'][source_host]['atk_phase']='test';check('source-phase-mismatch',lambda:h['selected_hosts'](bad_source,source_host,'source',config,scope,items),'inventory')
        def handshake(label,source=False):
            ready=threading.Event();errors=[]
            def server():
                try:
                    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);ctx.minimum_version=ssl.TLSVersion.TLSv1_2;ctx.load_verify_locations(cafile=certs['ca']);ctx.verify_mode=ssl.CERT_REQUIRED
                    pair=certs['certificates'][label];ctx.load_cert_chain(pair['cert'],pair['key'])
                    with socket.socket()as listener:
                        listener.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);listener.bind(('127.0.0.1',5986));listener.listen(1);listener.settimeout(10);ready.set();raw,_=listener.accept()
                        try:
                            with ctx.wrap_socket(raw,server_side=True)as peer:assert peer.getpeercert(),'Client certificate required'
                        except(ssl.SSLError,ConnectionError):pass
                except Exception as exc:errors.append(type(exc).__name__);ready.set()
            thread=threading.Thread(target=server,daemon=True);thread.start();assert ready.wait(5);assert not errors,errors
            ctx=h['ca_context'](config);h['client_credentials'](config,ctx);endpoints=h['selected_hosts'](source_inventory if source else inventory,source_host if source else instance,'source'if source else'test',config,scope,items)
            check('actual-mtls-'+('source-'if source else'')+label,lambda:h['verify_endpoints'](ctx,endpoints),None if label=='valid'else'tls');thread.join(12);assert not thread.is_alive();assert not errors,errors
        for label in ['valid','wrong-san','expired','future']:handshake(label)
        handshake('valid',source=True)
        result={'status':'PASS','scope':'GENERATED_COMPONENTS_ONLY_NOT_POSIX_OR_WINRM_JOURNEY','helperSha256':digest(args.helper),'cases':results,'actualLocalMutualTlsAttempts':5,'successfulLocalClientCertificateChecks':2,'productionPermissionGuardBypassed':False,'componentFunctionsCalledDirectly':True,'liveAwsCalls':0,'winrmMappingProven':False,'ansibleExecuted':False,'posixFilesystemProven':False,'cmvpOrAuthorizationProven':False}
        (out/'report.json').write_text(json.dumps(result,indent=2));print(out/'report.json')
    finally:
        for name,value in prior.items():
            if value is None:os.environ.pop(name,None)
            else:os.environ[name]=value
if __name__=='__main__':main()
