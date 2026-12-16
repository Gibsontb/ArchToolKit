"""Generate disposable local TLS test certificates; never used as deployment trust."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from ipaddress import ip_address
import json
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID, ExtendedKeyUsageOID

def fixtures(directory):
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=True)
    now=datetime.now(timezone.utc)
    def key():return rsa.generate_private_key(public_exponent=65537,key_size=2048)
    def name(value):return x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,value)])
    ca_key=key();ca_name=name('Disposable local test CA')
    ca=(x509.CertificateBuilder().subject_name(ca_name).issuer_name(ca_name).public_key(ca_key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now-timedelta(days=1)).not_valid_after(now+timedelta(days=2)).add_extension(x509.BasicConstraints(ca=True,path_length=0),critical=True).sign(ca_key,hashes.SHA256()))
    ca_file=directory/'ca.pem';ca_file.write_bytes(ca.public_bytes(serialization.Encoding.PEM))
    records={}
    for label,ip,start,end in [('valid','127.0.0.1',-1,1),('wrong-san','127.0.0.2',-1,1),('expired','127.0.0.1',-3,-2),('future','127.0.0.1',1,2)]:
        server_key=key()
        cert=(x509.CertificateBuilder().subject_name(name('Disposable test listener')).issuer_name(ca_name).public_key(server_key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now+timedelta(days=start)).not_valid_after(now+timedelta(days=end)).add_extension(x509.SubjectAlternativeName([x509.IPAddress(ip_address(ip))]),critical=False).add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]),critical=False).sign(ca_key,hashes.SHA256()))
        cert_file=directory/(label+'.pem');key_file=directory/(label+'.key')
        cert_file.write_bytes(cert.public_bytes(serialization.Encoding.PEM));key_file.write_bytes(server_key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
        records[label]={'cert':str(cert_file),'key':str(key_file)}
    clients={}
    for label,start,end,purpose in [('valid',-1,1,ExtendedKeyUsageOID.CLIENT_AUTH),('expired',-3,-2,ExtendedKeyUsageOID.CLIENT_AUTH),('future',1,2,ExtendedKeyUsageOID.CLIENT_AUTH),('wrong-purpose',-1,1,ExtendedKeyUsageOID.SERVER_AUTH),*[(name,-1,1,ExtendedKeyUsageOID.CLIENT_AUTH)for name in['missing-upn','empty-upn','duplicate-upn','wrong-upn-type']]]:
        client_key=key();upn=b'local-test@localhost'
        builder=(x509.CertificateBuilder().subject_name(name('local-test@localhost')).issuer_name(ca_name).public_key(client_key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now+timedelta(days=start)).not_valid_after(now+timedelta(days=end)).add_extension(x509.ExtendedKeyUsage([purpose]),critical=False))
        if label!='missing-upn':
            value=b'\x0c\x00'if label=='empty-upn'else bytes([22 if label=='wrong-upn-type'else 12,len(upn)])+upn
            names=[x509.OtherName(x509.ObjectIdentifier('1.3.6.1.4.1.311.20.2.3'),value)]*(2 if label=='duplicate-upn'else 1)
            builder=builder.add_extension(x509.SubjectAlternativeName(names),critical=False)
        cert=builder.sign(ca_key,hashes.SHA256())
        cert_file=directory/('client-'+label+'.pem');key_file=directory/('client-'+label+'.key')
        cert_file.write_bytes(cert.public_bytes(serialization.Encoding.PEM));key_file.write_bytes(client_key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
        clients[label]={'cert':str(cert_file),'key':str(key_file)}
    return {'ca':str(ca_file),'certificates':records,'clients':clients,'purpose':'DISPOSABLE_LOCAL_TEST_ONLY_NOT_DEPLOYMENT_TRUST'}

if __name__=='__main__':
    import sys
    result=fixtures(sys.argv[1]);Path(sys.argv[1],'certificates.json').write_text(json.dumps(result,indent=2));print('Generated disposable local TLS certificate fixtures.')
