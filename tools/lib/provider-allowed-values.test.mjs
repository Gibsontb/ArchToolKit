import {it} from 'node:test';import assert from 'node:assert/strict';import {allowedValues} from './provider-allowed-values.mjs';
it('excludes quoted argument-dependency prose from AppSync, DX and Bedrock docs',()=>{
 for(const text of [
  'ARN of the source API. One of `source_api_arn` or `source_api_id` must be specified.',
  'Exactly one of `bgp_asn` or `bgp_asn_long` must be specified.',
  'Only one of `lambda` or `custom_control` can be specified.',
  'You must specify either `expression` or `metric_stat`, but not both.',
  'At least one of `css` or `image_file` is required.',
 ])assert.deepEqual(allowedValues(text),[],text);
 assert.deepEqual(allowedValues('Valid values: `RETURN_CONTROL`. Only one of `custom_control` or `lambda` can be specified.'),['RETURN_CONTROL']);
});
it('preserves genuine one-of/either enums and quoted values',()=>{
 assert.deepEqual(allowedValues('Can be one of bios or efi.'),['bios','efi']);
 assert.deepEqual(allowedValues('Can be either `HTTP` or `HTTPS`.'),['HTTP','HTTPS']);
 assert.deepEqual(allowedValues('Valid values are `OFF`, `ON`, and `OPTIONAL`.'),['OFF','ON','OPTIONAL']);
 assert.deepEqual(allowedValues('Enum options - IN_OUT, IN, OUT.'),['IN_OUT','IN','OUT']);
 assert.deepEqual(allowedValues('Valid values for `header_behavior` are `none` and `whitelist`.'),['none','whitelist']);
});
