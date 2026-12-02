/** Generated-client checks with a local boto3 stub. No credentials/network/model calls. */
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { defaultValues } from '../src/kit/blueprint.ts';
import { AWS_BEDROCK_SERVICE } from '../src/cloud/aws-bedrock-service.ts';
import { WORK_TMP } from './work.mjs';
const work = mkdtempSync(join(WORK_TMP, 'bedrock-client-test-'));
const cases = [{ mode: 'SYNC' }, { mode: 'SYNC', guardrail: true }, { mode: 'SYNC', text: true }, { mode: 'STREAM' }, { mode: 'STREAM', guardrail: true }, { mode: 'STREAM', error: true }];
const stub = [
  'import json',
  'from pathlib import Path',
  'ROOT = Path(__file__).parent',
  'CONFIG = json.loads((ROOT / "client-config.json").read_text())',
  'CASE = json.loads((ROOT / "case.json").read_text())',
  'class Stub:',
  '    def get_caller_identity(self): return {"Account":"123456789012","Arn":"arn:aws:sts::123456789012:assumed-role/Application/fixture"}',
  '    def get_project(self, **request):',
  '        assert request == {"projectIdentifier": CONFIG["project"]}',
  '        return {"arn":CONFIG["project"],"id":CONFIG["project"].split("/")[-1],"status":"active"}',
  '    def check(self, request, mode):',
  '        assert mode == CONFIG["mode"], "Wrong SDK method"',
  '        assert request["modelId"] == CONFIG["model"]',
  '        assert request["projectIdentifier"] == CONFIG["project"]',
  '        assert request["inferenceConfig"] == {"maxTokens": 256}',
  '        text = "Approved mock text — no cloud request." if CASE.get("text") else "Reply with hello."',
  '        assert request["messages"] == [{"role": "user", "content": [{"text": text}]}]',
  '        if CONFIG.get("guardrail"):',
  '            assert request["guardrailConfig"] == {"guardrailIdentifier": CONFIG["guardrail"], "guardrailVersion": "2"}',
  '        else:',
  '            assert "guardrailConfig" not in request',
  '        (ROOT / "mock-request.json").write_text(json.dumps(request))',
  '    def converse(self, **request):',
  '        self.check(request, "SYNC")',
  '        return {"output": {"message": {"content": [{"text": "mock hello"}]}}, "usage": {"outputTokens": 2}}',
  '    def converse_stream(self, **request):',
  '        self.check(request, "STREAM")',
  '        events = [{"contentBlockDelta": {"delta": {"text": "mock hello"}}}]',
  '        events.append({"internalServerException": {"message": "mock failure"}} if CASE.get("error") else {"metadata": {"usage": {"outputTokens": 2}}})',
  '        return {"stream": iter(events)}',
  'class Session:',
  '    def __init__(self, **options): assert options == {"region_name":"us-east-1"}',
  '    def client(self, service, **options):',
  '        assert service in ["sts","bedrock","bedrock-runtime"]',
  '        assert options["region_name"] == "us-east-1"',
  '        assert options["config"].options == {"region_name":"us-east-1","signature_version":"v4","use_fips_endpoint":False,"use_dualstack_endpoint":False,"ignore_configured_endpoint_urls":True,"retries":{"mode":"standard","total_max_attempts":1}}',
  '        return Stub()',
].join('\n');
for (const [index, fixture] of cases.entries()) {
  const directory = join(work, String(index)); mkdirSync(directory);
  const result = AWS_BEDROCK_SERVICE.build({ ...defaultValues(AWS_BEDROCK_SERVICE), aws_region: 'us-east-1', name: 'mock-inference', role: 'arn:aws:iam::123456789012:role/Application', model: 'amazon.nova-micro-v1:0', mode: fixture.mode, ...(fixture.guardrail ? { guardrail: 'arn:aws:bedrock:us-east-1:123456789012:guardrail/abc123', guardrail_version: '2' } : {}) });
  assert.deepEqual(result.findings, []);
  for (const name of ['CLIENT.py', 'client-config.json']) writeFileSync(join(directory, name), result.files[name]);
  writeFileSync(join(directory, 'boto3.py'), stub);
  mkdirSync(join(directory,'botocore'));
  writeFileSync(join(directory,'botocore/__init__.py'),'');
  writeFileSync(join(directory,'botocore/config.py'),'class Config:\n    def __init__(self, **options): self.options=options\n');
  writeFileSync(join(directory, 'case.json'), JSON.stringify(fixture));
  writeFileSync(join(directory, 'message.txt'), 'Approved mock text — no cloud request.');
  const check = spawnSync(process.env.PYTHON_PATH || 'python', [join(directory, 'CLIENT.py'),'--confirm-approved-invoke', ...(fixture.text ? ['--text-file', join(directory, 'message.txt')] : [])], { cwd: directory, encoding: 'utf8', timeout: 30000, windowsHide: true });
  if (check.error) throw check.error;
  if (fixture.error) { assert.notEqual(check.status, 0); assert.match(check.stderr, /partial stream/);assert.doesNotMatch(check.stderr,/mock failure/); }
  else { assert.equal(check.status, 0, check.stderr); assert.match(check.stdout, /mock hello/); assert.match(check.stdout, /outputTokens/); }
  assert.equal(JSON.parse(readFileSync(join(directory, 'mock-request.json'), 'utf8')).modelId, 'amazon.nova-micro-v1:0');
}
console.log('Passed six local client cases: sync/stream, guardrails, UTF-8 text and stream errors. No model API called.');
console.log('Mock artifacts: ' + work);
