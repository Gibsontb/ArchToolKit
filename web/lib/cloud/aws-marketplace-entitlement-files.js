import{metadataJsonPython,metadataIdentityPython}from'./aws-metadata-reader-python.js';import{metadataAuthorizationGuide,metadataAuthorizationPython}from'./aws-metadata-authorization.js';
export const MARKETPLACE_ENTITLEMENT_PROGRAM=String.raw`"""Exact existing seller/product/customer read. Default CLI mode is offline preparation."""
import argparse,datetime,hashlib,json,logging,math,os,re,sys
${metadataJsonPython}
${metadataIdentityPython}
${metadataAuthorizationPython}
def require(ok):
    if not ok:raise ValueError('Entitlement scope, source binding or metadata validation failed; payload details are not logged')
def validate(c):
    keys={'v','region','account','customerAccount','productCode','sellerRegistered','sellerRegistrationReference','productOwnershipReference','fipsRequired','authorization','independentlyVerified','authorizationGranted','bindingSha256'}
    require(isinstance(c,dict) and set(c)==keys and type(c['v']) is int and c['v']==1 and c['region']=='us-east-1')
    require(all(isinstance(c[k],str) and re.fullmatch(r'[0-9]{12}',c[k]) for k in ('account','customerAccount')))
    require(isinstance(c['productCode'],str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,254}',c['productCode']))
    require(c['sellerRegistered'] is True and c['fipsRequired'] is False and c['independentlyVerified'] is False and c['authorizationGranted'] is False)
    for key in ('sellerRegistrationReference','productOwnershipReference'):
        v=c[key];require(isinstance(v,str) and 0<len(v)<=512 and v==v.strip() and not re.search(r'[\x00-\x1f\x7f]',v))
    validate_authorization(c['authorization'],'marketplace-entitlement',c['account'],c['region']);require(c['authorization']['classification']=='UNCLASSIFIED')
    core={k:v for k,v in c.items() if k!='bindingSha256'}
    require(isinstance(c['bindingSha256'],str) and hashlib.sha256(encoded(core)).hexdigest()==c['bindingSha256'])
    return {'ProductCode':c['productCode'],'Filter':{'CUSTOMER_AWS_ACCOUNT_ID':[c['customerAccount']]},'MaxResults':25}
def validate_row(c,row):
    require(isinstance(row,dict) and row.get('ProductCode')==c['productCode'] and row.get('CustomerAWSAccountId')==c['customerAccount'])
    require(isinstance(row.get('Dimension'),str) and 0<len(row['Dimension'])<=512)
    value=row.get('Value');require(isinstance(value,dict) and 0<len(value)<=4 and set(value)<={'BooleanValue','DoubleValue','IntegerValue','StringValue'})
    for key,v in value.items():
        require((key=='BooleanValue' and type(v) is bool) or (key=='IntegerValue' and type(v) is int) or (key=='DoubleValue' and type(v) in (int,float) and math.isfinite(v)) or (key=='StringValue' and isinstance(v,str) and len(v)<=4096))
    if 'ExpirationDate' in row:require(isinstance(row['ExpirationDate'],datetime.datetime))
    # Opaque legacy CustomerIdentifier is not retained or used as a substitute account binding.
    return {k:row[k] for k in ('ProductCode','CustomerAWSAccountId','Dimension','ExpirationDate','Value','LicenseArn') if k in row}
def read_reviewed(c,*,owner_execute=False,session_factory=None):
    request=validate(c);require(owner_execute is True)
    # A host policy requiring FIPS must not be silently overridden by an explicit standard endpoint.
    require(os.environ.get('AWS_USE_FIPS_ENDPOINT','').strip().lower() in ('','false','0'))
    try:
        from botocore.config import Config
        if session_factory is None:
            import boto3
            session_factory=boto3.Session
        for name in ('boto3','botocore'):logging.getLogger(name).setLevel(logging.WARNING)
        session=session_factory(region_name='us-east-1');cfg=Config(region_name='us-east-1',signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':1})
        sts=session.client('sts',region_name='us-east-1',endpoint_url='https://sts.us-east-1.amazonaws.com',config=cfg);identity(sts,c['account'])
        api=session.client('marketplace-entitlement',region_name='us-east-1',endpoint_url='https://entitlement.marketplace.us-east-1.amazonaws.com',config=cfg)
        rows=[];token=None;seen=set();pages=0;size=0
        while True:
            require(pages<1000);args=dict(request)
            if token is not None:args['NextToken']=token
            response=api.get_entitlements(**args);pages+=1;batch=response.get('Entitlements',[]);require(isinstance(batch,list) and len(batch)<=25)
            for row in batch:
                kept=validate_row(c,row);size+=len(encoded(kept));require(size<=16777216);rows.append(kept)
            token=response.get('NextToken')
            if token is None or token=='':break
            require(isinstance(token,str) and 0<len(token)<=4096 and not re.search(r'\s',token) and token not in seen);seen.add(token)
        return {'complete':True,'bindingSha256':c['bindingSha256'],'pages':pages,'entitlements':rows,'authorization':authorization_evidence(c),'sellerRegistrationIndependentlyVerified':False,'legalRightsVerified':False,'pricesInferred':False,'snapshotAtomic':False}
    except Exception:raise ValueError('Entitlement read failed or is incomplete; no partial set or raw payload/error is output') from None
def main():
    p=argparse.ArgumentParser();p.add_argument('--config',default='ENTITLEMENT-CONTEXT.json');p.add_argument('--execute-reviewed',action='store_true');a=p.parse_args()
    try:
        with open(a.config,'rb') as f:raw=f.read(32769)
        require(len(raw)<=32768);c=json.loads(raw.decode('utf-8'),object_pairs_hook=unique);validate(c)
        if a.execute_reviewed:
            result=read_reviewed(c,owner_execute=True);del result
        print(json.dumps({'prepared':True,'executionRequested':a.execute_reviewed,'bindingSha256':c['bindingSha256'],'entitlementsPrintedOrPersisted':False,'authorizationGranted':False}))
        return 0
    except Exception:
        print('Entitlement preparation/read failed or is incomplete. No entitlement values, customer identifiers, continuation tokens or raw errors are logged.',file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
`;
export const MARKETPLACE_ENTITLEMENT_GUIDE=`# Read existing seller product/customer entitlements

This finite SDK workflow queries one already registered Marketplace seller account, one actual existing product code issued for its listing, and one exact customer AWS account. Seller registration and product/query authority must be established independently using the recorded references. A successful ordinary AWS GetCallerIdentity check does not establish seller registration, listing ownership, customer consent, legal rights, licensing/BYOL rights or prices. No registration, purchase, metering, subscription change or resource deployment is performed.

Use only the published commercial us-east-1 standard Entitlement endpoint entitlement.marketplace.us-east-1.amazonaws.com. Product availability regions are determined by the vendor; this control endpoint is not a product residency guarantee. The published primary endpoint reference does not list a FIPS hostname; a hostname constructible by an SDK model is not proof of published availability. GovCloud, CUI/classified/unknown metadata, or FIPS-required host/data policy are outside this finite qualified reader. Do not relabel data or mark a required cryptography/product/architecture decision NOT_APPLICABLE merely to fit. Future execution rejects AWS_USE_FIPS_ENDPOINT=true before creating credentials/clients instead of overriding host policy with a standard endpoint.

${metadataAuthorizationGuide}

The context includes a descriptive SHA256 binding over the exact seller/product/customer and metadata decisions. Reopening and rebuilding through the form recomputes it. Editing part of the context without matching binding fails before credentials; the digest is not a signature or independent approval and does not resist an operator rewriting the code/record. Preserve source and receiving evidence in the actual approved system. Only nonpersonal entitlement metadata is intended; no user directory, ResolveCustomer, contact/name/email, secret-value or credential APIs are called. GetEntitlements can return opaque CustomerIdentifier; this client neither retains it nor falls back to it when the exact customer AWS account is missing.

Run python READ-ENTITLEMENTS.py first without --execute-reviewed. Default preparation checks the context and returns only a metadata preparation receipt, with no boto3 import, SDK session or network call. Install approved dependencies using requirements.txt before independently authorized future execution. The client uses existing role/session credentials through the approved SDK provider chain; never paste keys/tokens into the form/config. Source/account/partition mismatch, missing registration declaration, unsupported scope, malformed metadata or binding changes fail closed.

Only an authorized owner should pass --execute-reviewed. The client pins published regional STS/Entitlement hosts, SigV4, standard endpoints, no dualstack/configured URL overrides and one total attempt per request. It first checks the exact expected querying account/partition. Read permission and seller/product eligibility are enforced by the actual API; no registration API proof is fabricated. Service Authorization currently has no per-resource ARN for aws-marketplace:GetEntitlements: permission review may require Resource:* scoped to the exact read action, not an invented product ARN or blanket Marketplace full access. Effective principal, session, organization and product/customer restrictions remain owner checks.

The fixed request uses ProductCode plus CUSTOMER_AWS_ACCOUNT_ID, never legacy CUSTOMER_IDENTIFIER. It requests every matching dimension and follows continuation tokens until terminal, including empty pages carrying a token. Repeated tokens, mismatched product/customer rows, malformed types or the explicit1000page/16MiB bound withhold the whole result as incomplete; no successful partial collection is returned. Legitimate repeated dimensions and different expiration dates remain separate ordered rows. Boolean false and numeric zero are retained with their actual typed Value fields; no truthiness fallback, deduplication, dimension-keyed map or capacity/price summation is applied. ExpirationDate can be a renewal date and is not an independent legal-rights conclusion. The read is not an atomic snapshot when entitlements change between pages.

Library read_reviewed returns the ordered metadata set with original typed values/datetimes; it does not persist it. The CLI deliberately discards rows and prints/persists no entitlement values, customer identifiers or tokens. An owner application must provide independently approved receiving, access, retention and disposal handling; no credentials/result receiver or app authorization integration is created here. Do not enable SDK debug logs that record data. Actual live eligibility, end-user rights, service response and application acceptance remain unverified; no price/savings or full Marketplace product completion is claimed.

References:
- https://docs.aws.amazon.com/marketplace/latest/APIReference/API_marketplace-entitlements_GetEntitlements.html
- https://docs.aws.amazon.com/marketplace/latest/userguide/checking-entitlements.html
- https://docs.aws.amazon.com/marketplace/latest/developerguide/entitlement-regions.html
- https://docs.aws.amazon.com/general/latest/gr/aws-marketplace.html
- https://docs.aws.amazon.com/marketplace/latest/userguide/seller-account-registering.html
- https://docs.aws.amazon.com/service-authorization/latest/reference/list_marketplace-entitlement.html
`;
export function marketplaceEntitlementFiles(config                                 )                      {return{'ENTITLEMENT-CONTEXT.json':JSON.stringify(config,null,2)+'\n','READ-ENTITLEMENTS.py':MARKETPLACE_ENTITLEMENT_PROGRAM,'SERVICE-SETUP.md':MARKETPLACE_ENTITLEMENT_GUIDE,'requirements.txt':'boto3>=1.44.12,<2\n'};}
