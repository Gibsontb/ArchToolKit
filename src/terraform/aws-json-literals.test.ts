import { it } from 'node:test';
import assert from 'node:assert/strict';
import { resourceBlueprint } from './schema-blueprints.ts';
import { awsJsonLiteralFindings } from './aws-json-literals.ts';

it('withholds ambiguous trust and permissions policy literals without echoing input', () => {
  for (const [type, path] of [['aws_iam_role','r.assume_role_policy'],['aws_iam_policy','r.policy']]) {
    const blueprint = resourceBlueprint(type!, 'res');
    for (const input of ['{"Statement":[],"Statement":[{"Sid":"private-marker"}]}', '{"Statement":[],"Stat\\u0065ment":[]}', '{"Statement":']) {
      const out = blueprint.build({[path!]:input}, 'this');
      assert.deepEqual(out.files, {});
      assert.equal(out.findings?.[0]?.severity, 'error');
      assert.ok(!JSON.stringify(out).includes('private-marker'));
    }
    for (const input of ['{"Version":"2012-10-17","Statement":[]}', 'var.policy', 'local.policy', 'data.aws_iam_policy_document.reviewed.json', 'jsonencode({ Statement = [] })']) {
      const out = blueprint.build({[path!]:input}, 'this');
      assert.ok(out.files['main.tf']);
      assert.equal(out.findings?.length, 0);
    }
  }
});
it('preserves HCL object expressions, non-string fields and non-AWS behavior', () => {
  const paths = new Set(['r.policy']);
  assert.deepEqual(awsJsonLiteralFindings('aws_test', {'r.policy':'{ "key" = var.value }'}, paths), []);
  assert.deepEqual(awsJsonLiteralFindings('aws_test', {'r.map':'{"key":1,"key":2}'}, paths), []);
  assert.deepEqual(awsJsonLiteralFindings('vsphere_test', {'r.policy':'{"key":1,"key":2}'}, paths), []);
});
