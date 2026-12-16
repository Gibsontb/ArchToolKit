import {parseUniqueJson} from '../core/strict-json.js';
                                                        

                                                                                                                                                                         
                                           
const object = (value         )                       => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value         , keys                   )                       => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key));
const text = (value         )                  => typeof value === 'string' && value.length >= 1 && value.length <= 512 && value === value.trim() && !/[\x00-\x1f\x7f]/.test(value);
function fail()        { throw Error('Record the actual metadata boundary, owner/transfer/retention decisions and authority-reviewed applicability; required crypto/product/architecture decisions need evidence. Endpoint selection is not approval.'); }

/** Declarations supplied by the responsible authority; no approval/certificate is verified here. */
export function validateMetadataAuthorization(value         , service                , account        , region        )              {
  if (!exact(value,['v','service','account','region','boundary','classification','authorityRef','dataOwner','transfer','retention','clientCrypto','approvedProduct','architecture']) || value.v !== 1 || value.service !== service || value.account !== account || value.region !== region || !['boundary','classification','authorityRef'].every(key => text(value[key]))) fail();
  if (!['UNCLASSIFIED','CUI'].includes(String(value.classification))) fail();
  for (const key of ['dataOwner','transfer','retention']) {
    const decision = value[key];
    const fields = key === 'transfer' ? ['decision','reference','sourceBoundary','destinationBoundary'] : key === 'retention' ? ['decision','reference','schedule','disposal'] : ['decision','reference'];
    if (!exact(decision,fields) || decision.decision !== 'APPROVED' || fields.filter(field => field !== 'decision').some(field => !text(decision[field]))) fail();
  }
  if ((value.transfer               ).destinationBoundary !== value.boundary) fail();
  for (const key of ['clientCrypto','approvedProduct','architecture']) {
    const decision = value[key];
    if (!object(decision) || !['REQUIRED','NOT_APPLICABLE'].includes(String(decision.applicability))) fail();
    const fields = ['applicability','authorityRef','reason',...(decision.applicability === 'REQUIRED' ? key === 'clientCrypto' ? ['module','version','mode','validationRef'] : ['approvalRef'] : [])];
    if (!exact(decision,fields) || fields.filter(field => field !== 'applicability').some(field => !text(decision[field]))) fail();
  }
  return value;
}

export function readMetadataAuthorization(source         , service                , account        , region        )              {
  if (typeof source !== 'string') fail();
  return validateMetadataAuthorization(parseUniqueJson(source,{maxCharacters:16384,maxNodes:200}),service,account,region);
}

export function authorizationTemplate(service                )              {
  return {v:1,service,account:'',region:'',boundary:'',classification:'',authorityRef:'',dataOwner:{decision:'APPROVED',reference:''},transfer:{decision:'APPROVED',reference:'',sourceBoundary:'',destinationBoundary:''},retention:{decision:'APPROVED',reference:'',schedule:'',disposal:''},clientCrypto:{applicability:'REQUIRED',authorityRef:'',reason:'',module:'',version:'',mode:'',validationRef:''},approvedProduct:{applicability:'REQUIRED',authorityRef:'',reason:'',approvalRef:''},architecture:{applicability:'REQUIRED',authorityRef:'',reason:'',approvalRef:''}};
}

export function metadataAuthorizationInput(service                )                 {
  return {id:'authorization_record',label:'Metadata boundary decision record (JSON)',control:'textarea',default:JSON.stringify(authorizationTemplate(service)),hint:'UNCLASSIFIED or CUI declared metadata scope only. Use non-secret references; destinationBoundary must match boundary. Authority determines applicability with reason/reference. No classified workflow or approval is implied.'};
}

export const metadataAuthorizationGuide = `Metadata decision record: authorization is a scope-bound declaration, not a verified certificate or ATO. Only UNCLASSIFIED or CUI declared metadata scope is represented; classified, unknown or other labels are blocked. Those labels and GovCloud do not establish authorization or suitability. The responsible authority determines the actual agency-specific handling. Complete the JSON field using non-secret references for this reader/account/region and receiving boundary; transfer.destinationBoundary must equal boundary. Owner, transfer and retention decisions must be APPROVED with references and handling details. For clientCrypto, approvedProduct and architecture, the authority declares REQUIRED or NOT_APPLICABLE with reference and reason. REQUIRED crypto needs module, version, mode and validationRef; REQUIRED product/architecture needs approvalRef. NOT_APPLICABLE omits those extra fields. Endpoints, offering names and framework mappings do not establish applicability or approval. Readers reject missing/malformed records before credentials, retain the declaration and never independently verify it. Keep sensitive documents in the approved evidence system.`;

export const metadataAuthorizationPython = String.raw`
def validate_authorization(value,service,account,region):
    def fail():raise ValueError('Missing or invalid authority-reviewed metadata decisions; endpoint selection is not approval')
    def exact(item,keys):return isinstance(item,dict) and set(item)==set(keys)
    def text(item):return isinstance(item,str) and 1<=len(item)<=512 and item==item.strip() and re.search(r'[\x00-\x1f\x7f]',item) is None
    keys=('v','service','account','region','boundary','classification','authorityRef','dataOwner','transfer','retention','clientCrypto','approvedProduct','architecture')
    if not exact(value,keys) or type(value['v']) is not int or value['v']!=1 or value['service']!=service or value['account']!=account or value['region']!=region or any(not text(value[k]) for k in ('boundary','classification','authorityRef')):fail()
    if value['classification'] not in ('UNCLASSIFIED','CUI'):fail()
    for key in ('dataOwner','transfer','retention'):
        fields=('decision','reference','sourceBoundary','destinationBoundary') if key=='transfer' else ('decision','reference','schedule','disposal') if key=='retention' else ('decision','reference')
        item=value[key]
        if not exact(item,fields) or item['decision']!='APPROVED' or any(not text(item[k]) for k in fields if k!='decision'):fail()
    if value['transfer']['destinationBoundary']!=value['boundary']:fail()
    for key in ('clientCrypto','approvedProduct','architecture'):
        item=value[key]
        if not isinstance(item,dict) or item.get('applicability') not in ('REQUIRED','NOT_APPLICABLE'):fail()
        fields=['applicability','authorityRef','reason']
        if item['applicability']=='REQUIRED':fields+=['module','version','mode','validationRef'] if key=='clientCrypto' else ['approvalRef']
        if not exact(item,fields) or any(not text(item[k]) for k in fields if k!='applicability'):fail()
    return value

def authorization_evidence(c):
    return {'record':c['authorization'],'recordSha256':hashlib.sha256(encoded(c['authorization'])).hexdigest(),'status':'DECLARED_BOUNDARY_DECISIONS_ONLY','independentlyVerified':False,'endpointIsApproval':False,'authorizationGranted':False}
`;
