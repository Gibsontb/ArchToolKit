import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AWS_APPCONFIG_SESSION_READ_SERVICE} from './aws-appconfig-session-read-service.ts';
export const APPCONFIG_SESSION_READ_FIXTURE={aws_region:'us-east-1',account:'123456789012',application:'app1234',environment:'env1234',profile:'pro1234',deployment:'7',configurationVersion:'3',versionLabel:'approved-v3',sha256:'a'.repeat(64),outputParent:'/approved/appconfig',outputName:'appconfig-read',authorization:'Synthetic owner/data/output/retention decision TEST-1',dataClassification:'UNCLASSIFIED',receivingBoundary:'Synthetic offline output enclave',approved:'true'};
test('existing hosted session reader exports a separate bounded SDK package',()=>{
 const result=AWS_APPCONFIG_SESSION_READ_SERVICE.build(APPCONFIG_SESSION_READ_FIXTURE);
 assert.deepEqual(result.findings,[]);assert.deepEqual(Object.keys(result.files).sort(),['APPCONFIG-READ.json','READ-CONFIGURATION.py','SERVICE-SETUP.md','requirements.txt']);
 const c=JSON.parse(result.files['APPCONFIG-READ.json']!);assert.equal(c.deployment,7);assert.equal(c.configurationVersion,3);assert.equal(c.approved,true);
 assert.doesNotMatch(result.files['READ-CONFIGURATION.py']!,/\.create_|\.update_|\.start_deployment|\.get_hosted_configuration_version|time\.sleep/);
});
test('existing session reader rejects malformed identities, handling, version/hash and receiving choices before export',()=>{
 for(const patch of [{aws_region:'us-gov-west-1'},{aws_region:'us-east-2'},{account:'123'},{application:'friendly-name'},{environment:'ENV1234'},{profile:''},{deployment:'0'},{deployment:'1.5'},{configurationVersion:true},{versionLabel:'123'},{versionLabel:'x\n'},{sha256:'A'.repeat(64)},{sha256:'abc'},{outputParent:'/approved/../other'},{outputParent:'C:/output'},{outputName:'../existing'},{authorization:''},{authorization:'x\n'},{dataClassification:'SECRET'},{dataClassification:''},{receivingBoundary:''},{approved:true},{approved:'false'}]){
  const result=AWS_APPCONFIG_SESSION_READ_SERVICE.build({...APPCONFIG_SESSION_READ_FIXTURE,...patch});assert.ok(result.findings.length,JSON.stringify(patch));assert.deepEqual(result.files,{});
 }
});
