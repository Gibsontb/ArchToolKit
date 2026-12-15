import {metadataAuthorizationFixture} from '../src/testing/metadata-authorization.ts';
/** Explicit synthetic declarations for reusable offline tests only; not production defaults. */
export function metadataAuthorizationPythonFixture(service){
 return `\ndef synthetic_authorization(region='us-east-1'):\n    record=json.loads(${JSON.stringify(JSON.stringify(metadataAuthorizationFixture(service)))})\n    record['region']=region\n    return record\n`;
}
