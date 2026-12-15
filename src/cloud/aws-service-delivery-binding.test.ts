import {test} from 'node:test';import assert from 'node:assert/strict';
import {awsServiceDelivery} from './aws-service-delivery.ts';
const input={service:'Expert AWS resource',region:'us-east-1',account:'123456789012',engine:'terraform',files:{'main.tf':'# fixture'}};
test('raw provider account disclosure distinguishes restriction from verified runtime identity',()=>{
 const original=awsServiceDelivery(input);assert.ok(!original.includes('Raw provider account restriction'));
 const bound=awsServiceDelivery({...input,accountBinding:{status:'literal-single',allowedAccounts:['123456789012']}});
 assert.match(bound,/restricts the caller.*123456789012/);assert.match(bound,/has not verified credentials/);
 assert.match(awsServiceDelivery({...input,accountBinding:{status:'unbound'}}),/has no account restriction/);
 assert.match(awsServiceDelivery({...input,accountBinding:{status:'unresolved'}}),/unresolved expression/);
 assert.equal(awsServiceDelivery({...input,accountBinding:undefined}),original);
});
