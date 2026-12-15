/** Reuse old behavioral proofs only when their actual exported program/config/template/guide bytes remain identical. */
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {WORK_TMP} from './work.mjs';import {openZip} from '../src/core/zip.ts';import {awsCloudFormationBuild} from '../src/cloud/aws-cloudformation-builds.ts';
import {IOT_TEMPLATE_FIXTURE} from '../src/testing/iot-job-template-fixture.ts';import {IOT_GROUP_JOB_FIXTURE} from '../src/testing/iot-group-job-fixture.ts';
import {IOT_CONTINUOUS_GROUP_JOB_FIXTURE} from '../src/testing/iot-continuous-group-job-fixture.ts';
const out=await mkdtemp(path.join(WORK_TMP,'iot-continuous-reuse-')),results=[];
for(const[type,fixture,archive]of [
 ['JobTemplate',IOT_TEMPLATE_FIXTURE,'.work/tmp/iot-template-ui-8prXsT/guided-job-template.zip'],
 ['Job',IOT_GROUP_JOB_FIXTURE,'.work/tmp/iot-group-ui-HrfSq7/guided-static-group-job.zip'],
 ['Job',IOT_CONTINUOUS_GROUP_JOB_FIXTURE,'.work/tmp/iot-continuous-ui-uYRxVe/guided-static-group-job.zip'],
]){const b=awsCloudFormationBuild('AWS::IoT::'+type);await b.load();const current=b.build(fixture,'template');assert.deepEqual(current.findings,[]);const zip=openZip(new Uint8Array(await readFile(archive))),files=[];for(const[name,value]of Object.entries(current.files)){assert.equal(await zip.text(name),value,type+'/'+name);files.push({name,sha256:createHash('sha256').update(value).digest('hex')});}results.push({type,archive,files,allEmittedBuilderFilesUnchanged:true});}
await writeFile(path.join(out,'report.json'),JSON.stringify({results,oldSdkMatricesRerun:false,newContinuousProofSeparate:true},null,2)+'\n');console.log('PASS original snapshot/template bytes unchanged '+out);
