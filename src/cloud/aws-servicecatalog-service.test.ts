import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_SERVICECATALOG_SERVICE as blueprint} from './aws-servicecatalog-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'migration-products',provider:'Approved Platform Team',product:'prod-abcdefghijklm',launch_role:'arn:aws:iam::123456789012:role/catalog/ApprovedLaunch',consumer_role:'arn:aws:iam::123456789012:role/catalog/ApprovedConsumer',approved:'true',grant_approved:'true'};
test('Service Catalog publishes one protected owned product with launch constraint before optional consumer access in six US regions',()=>{
  assert.equal(addServicesFor('aws').find(row=>row.id==='aws-service-catalog')?.terraform[0],blueprint);
  for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const access of ['staged','consumer']){
    const partition=aws_region.startsWith('us-gov-')?'aws-us-gov':'aws';
    const result=blueprint.build({...values,aws_region,access,launch_role:values.launch_role.replace('arn:aws:','arn:'+partition+':'),consumer_role:values.consumer_role.replace('arn:aws:','arn:'+partition+':')});assert.deepEqual(result.findings,[]);
    const main=result.files['main.tf']!,config=JSON.parse(result.files['CATALOG-CONFIG.json']!);
    assert.equal((main.match(/^resource "/gm)??[]).length,access==='consumer'?4:3);
    assert.equal(main.includes('aws_servicecatalog_principal_portfolio_association'),access==='consumer');
    assert.match(main,/depends_on\s+= \[aws_servicecatalog_product_portfolio_association.configured\]/);
    if(access==='consumer'){assert.match(main,/depends_on\s+= \[aws_servicecatalog_constraint.configured\]/);assert.match(main,/principal_type\s+= "IAM"/);}else assert.equal(config.consumerRole,undefined);
    assert.equal((main.match(/prevent_destroy\s+= true/g)??[]).length,access==='consumer'?4:3);
    assert.match(main,/CLOUD_FORMATION_TEMPLATE/);assert.match(main,/AVAILABLE/);assert.match(result.files['providers.tf']!,/use_fips_endpoint\s+= true/);
    assert.ok(config.productArn.startsWith('arn:'+partition+':catalog:'+aws_region+':123456789012:product/'));
    assert.doesNotMatch(main,/resource "aws_iam|aws_servicecatalog_provisioned_product|aws_servicecatalog_portfolio_share|IAM_PATTERN|local-exec/);
    assert.doesNotMatch(result.files['INSPECT.py']!,/\.provision_product\(|\.describe_provisioning_artifact\(|\.describe_provisioning_parameters\(|\.associate_principal_with_portfolio\(/);
  }
});
test('Service Catalog rejects foreign/shared/unapproved access inputs and ignores hidden consumer fields while staged',()=>{
  for(const bad of [{account:'123'},{name:'invalid/name'},{provider:''},{product:'wrong'},{launch_role:values.launch_role.replace('123456789012','000000000000')},{access:'all'},{access:'consumer',consumer_role:values.launch_role},{access:'consumer',consumer_role:'*'},{access:'consumer',grant_approved:'false'},{access:'consumer',consumer_role:values.consumer_role.replace('123456789012','000000000000')},{aws_region:'eu-west-1'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
  assert.deepEqual(blueprint.build({...values,access:'staged',consumer_role:'irrelevant',grant_approved:'false'}).findings,[]);
});
