import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {addServicesFor} from '../src/cloud/add-service-catalog.ts';
import {snapshot,wiringDigest} from './platform-delivery.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const sdkPath='.work/tmp/appconfig-session-reader-MQICMM/report.json',sdk=read(sdkPath);
const guiPath='.work/tmp/appconfig-session-browser-n3GDlF/report.json',gui=read(guiPath);
assert.equal(sdk.passed,true);assert.equal(sdk.checks.length,25);assert.equal(sdk.socketsBlocked,true);
assert.deepEqual(gui.pageErrors,[]);assert.deepEqual(gui.externalRequests,[]);assert.equal(gui.realAwsCalls,0);assert.equal(gui.cases.length,2);assert.equal(gui.unsupportedClassificationBlocked,true);
const file='docs/platform-delivery-reviews.json',reviews=read(file),id='aws-appconfig-data',review=reviews.aws.services[id],progress=reviews.aws.serviceProgress[id];
assert.equal(review.variants.length,0,'Already recorded; do not replay.');
const row=addServicesFor('aws').find(r=>r.id===id);assert.deepEqual(row.terraform.map(b=>b.id),['aws_service_appconfig_session_read']);
review.reviewedWiring=wiringDigest(snapshot('aws',[row]).services[0]);
review.variants.push({id:'existing-hosted-freeform-exact-version-one-shot-receipt-two-commercial-regions',evidence:{
 requirements:'Exact existing owner/application/environment/profile/latest COMPLETE deployment/hosted version/label and approved payload hash. Only us-east-1/us-west-2, hosted AWS.Freeform, bounded non-secret UNCLASSIFIED/CUI payload receipt; no polling or application changes.',
 implementation:'src/cloud/aws-appconfig-session-read-service.ts/files.ts; own aws-appconfig-data reader is separate from parent creation/rollout. Pinned STS/control/data endpoints, one attempt, one-use token, metadata reread and approved digest match.',
 'input-validation':'Two focused src/cloud/aws-appconfig-session-read-service.test.ts tests plus '+sdkPath+' 25 exported-Python real SDK model checks: wrong owner/profile/deployment/label/hash/type/size/empty/drift/config/classification/confirmation rejects, no network.',
 'code-export':guiPath+' two actual compiled GUI downloads match all four current generator files; manifest and SDK-only implementation match; tested reader bytes reused rather than rerunning SDK cases.',
 'provider-validation':'Not applicable: SDK-only package has no Terraform/provider resource. '+sdkPath+' uses boto3/botocore1.44.12 shapes with sockets blocked. POSIX exclusive filesystem receiver is source-reviewed only, not native operationally verified.',
 'browser-flow':guiPath+' actual own reader selection, two regional exports, classification/boundary retention, edit invalidation, SECRET rejection, zero page errors/external requests.',
 procedures:'Generated SERVICE-SETUP.md defines approved existing resources/payload digest, protected POSIX controller and receipt directory, exact command/runtime approval, permissions, failure/cleanup, owner retention and no application changes. Windows browser supported; native Windows receiver is deliberately unsupported.',
 'cost-inputs':'Reader guide identifies metered retrieval plus network/support and approved volumes; no invented price, free-call assumption or automatic resource creation.',
 'data-boundary':'Explicit UNCLASSIFIED/CUI, receiving boundary and owner/transfer/retention reference before credentials; bytebound/hash, no payload/token logging, no token persistence/retry, no overwrite. Receipt independentlyVerified=false and authorizationGranted=false; no classified/ATO inference.'}});
const completed='Reconciled existing setup navigation and implemented/qualified the separate bounded existing hosted/freeform one-shot SDK reader; parent creation flow remains unchanged. '+guiPath+'; '+sdkPath+'.';
review.remainingWork=review.remainingWork.slice(1);
progress.remainingWork=progress.remainingWork.slice(1);
progress.completedWork=[...(progress.completedWork??[]),completed];
progress.state='one-shot-reader-locally-qualified-production-client-open';progress.updated='2026-12-15';progress.evidence=completed;
progress.qualificationLimits=['POSIX filesystem execution remains unverified.','Production Agent/polling/cache/refresh and application integration remain open; one-shot receipt does not complete them.'];
writeFileSync(file,JSON.stringify(reviews,null,2)+'\n');
writeFileSync('docs/aws-appconfig-reader-dec15.json',JSON.stringify({date:'2026-12-15',service:id,variant:review.variants[0],softwareComplete:false,remainingWork:review.remainingWork,qualificationLimits:progress.qualificationLimits},null,2)+'\n');
console.log('Recorded bounded AppConfig reader; production client requirements remain open.');
