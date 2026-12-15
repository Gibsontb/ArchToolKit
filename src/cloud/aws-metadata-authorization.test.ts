import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {metadataAuthorizationFixture} from '../testing/metadata-authorization.ts';
import {readMetadataAuthorization,validateMetadataAuthorization,type MetadataReader} from './aws-metadata-authorization.ts';
import {AWS_DIRECTORY_DATA_SERVICE} from './aws-directory-data-service.ts';
import {AWS_CONTROL_CATALOG_SERVICE} from './aws-controlcatalog-service.ts';

test('both readers bind explicit authority decisions to metadata scope and never infer approval from FIPS endpoints',()=>{
  for (const [service,blueprint,config] of [['directory-data',AWS_DIRECTORY_DATA_SERVICE,'DIRECTORY-DATA-CONFIG.json'],['control-catalog',AWS_CONTROL_CATALOG_SERVICE,'CATALOG-CONFIG.json']] as const) {
    const record=metadataAuthorizationFixture(service);
    const values={...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',directory:'d-0123456789',approved:'true',endpoint_profile:'FIPS_ENDPOINTS',authorization_record:JSON.stringify(record)};
    const result=blueprint.build(values);
    assert.deepEqual(result.findings,[]);
    assert.deepEqual(JSON.parse(result.files[config]!).authorization,record);
    assert.ok(result.files['AUTHORIZATION-RECORD.template.json']);
    for(const authorization_record of [undefined,'','{}',JSON.stringify({...record,account:'999999999999'}),JSON.stringify({...record,region:'us-west-2'}),JSON.stringify({...record,service:'other'}),JSON.stringify({...record,clientCrypto:{applicability:'REQUIRED',authorityRef:'decision',reason:'required'}})]) {
      const blocked=blueprint.build({...values,authorization_record} as never);
      assert.deepEqual(blocked.files,{});
      assert.ok(blocked.findings.some(f=>f.path==='authorization_record'));
    }
  }
});

test('missing applicable fields, unresolved decisions, duplicate JSON and endpoint-shaped approval claims fail closed',()=>{
  for (const service of ['directory-data','control-catalog'] as const) {
    const good=metadataAuthorizationFixture(service);
    for (const path of ['boundary','classification','authorityRef','dataOwner.reference','transfer.reference','transfer.sourceBoundary','transfer.destinationBoundary','retention.reference','retention.schedule','retention.disposal','clientCrypto.module','clientCrypto.version','clientCrypto.mode','clientCrypto.validationRef','clientCrypto.authorityRef','clientCrypto.reason','approvedProduct.approvalRef','architecture.authorityRef','architecture.reason']) {
      const bad=structuredClone(good) as unknown as Record<string,unknown>;
      const [parent,child]=path.split('.');
      if(child)delete (bad[parent!] as Record<string,unknown>)[child];else delete bad[parent!];
      assert.throws(()=>validateMetadataAuthorization(bad,service,good.account,good.region),path);
    }
    for(const change of [{v:true},{authorityRef:'\nforged'},{authorizationGranted:true},{clientCrypto:{applicability:'FIPS_ENDPOINTS'}},{dataOwner:{decision:'PENDING',reference:'review'}},{architecture:{applicability:'NOT_APPLICABLE',authorityRef:'review',reason:''}}]) {
      assert.throws(()=>validateMetadataAuthorization({...good,...change},service,good.account,good.region));
    }
    assert.throws(()=>readMetadataAuthorization(JSON.stringify(good).replace('"v":1','"v":1,"v":1'),service,good.account,good.region));
    assert.throws(()=>readMetadataAuthorization(' '.repeat(16385),service,good.account,good.region));
  }
});

test('authority-declared nonapplicability needs its own evidence; required architecture records are independent',()=>{
  const record=metadataAuthorizationFixture('control-catalog');
  const independent={...record,clientCrypto:{applicability:'NOT_APPLICABLE',authorityRef:'TEST review',reason:'TEST scope decision'},architecture:{applicability:'REQUIRED',authorityRef:'TEST review',reason:'TEST scope decision',approvalRef:'TEST approval'}};
  assert.deepEqual(validateMetadataAuthorization(independent,'control-catalog',record.account,record.region),independent);
});

test('unsupported classified scopes and a different receiving boundary cannot become enabled by filled references',()=>{
  for(const service of ['directory-data','control-catalog'] as const){
    const record=metadataAuthorizationFixture(service);
    for(const classification of ['CLASSIFIED','SECRET','TOP_SECRET','UNKNOWN','unclassified',''])
      assert.throws(()=>validateMetadataAuthorization({...record,classification},service,record.account,record.region));
    assert.throws(()=>validateMetadataAuthorization({...record,transfer:{...record.transfer,destinationBoundary:'another-boundary'}},service,record.account,record.region));
    assert.equal(validateMetadataAuthorization({...record,classification:'CUI'},service,record.account,record.region).classification,'CUI');
  }
});
