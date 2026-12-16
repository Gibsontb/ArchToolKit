/** One-time finite core evidence link; leaves all broader gates open. */
import {readFileSync,writeFileSync,createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const proof=read('docs/aws-mixed-os-core-dec15.json');
assert.equal(proof.status,'finite-local-mixed-os-workflow-qualified');
assert.equal(proof.pricing.instances,2);
assert.equal(proof.pricing.uniqueSourceUids,2);
assert.equal(proof.pricing.originalAssignmentBytesPreserved,true);
assert.equal(proof.pricing.actualBillingOrLicenseEligibilityProven,false);
const hash=createHash('sha256');
for await(const chunk of createReadStream(proof.project.file))hash.update(chunk);
assert.equal(hash.digest('hex'),proof.project.sha256);
const path='docs/platform-delivery-reviews.json',reviews=read(path);
const gates=['inventory-to-sizing','plan-procedures-code-report','onprem-destination-tco'];
for(const gate of gates)assert.equal(reviews.aws.integrationProgress[gate].mixedOsCore,undefined,'Already recorded; do not replay');
for(const gate of gates)reviews.aws.integrationProgress[gate].mixedOsCore={
 date:'2026-12-15',state:'FINITE_COMMERCIAL_MIXED_OS_CORE_LOCALLY_QUALIFIED',
 evidence:'docs/aws-mixed-os-core-dec15.json',broaderGateClosed:false,liveAcceptanceVerified:false,
 scope:'Supported two-VM Ubuntu/Windows Server 2022 normal-entry wizard, Foundation, Waves, reviewed separate OS/license synthetic compute quotes and exact original assignment bytes in actual combined Reports code download. Not actual billing, complete TCO, live host acceptance or GovCloud Windows transport qualification.'
};
writeFileSync(path,JSON.stringify(reviews,null,2)+'\n');
console.log('Recorded finite commercial mixed-OS core evidence; broader gates remain open.');
