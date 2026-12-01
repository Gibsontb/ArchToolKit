import {test} from 'node:test';
import assert from 'node:assert/strict';
import {identityValidationKey,identityProviderLockKey,selfContainedProviderLockKey} from './service-validation-key.mjs';
import {AWS_COSTHUB_ENROLLMENT_SERVICE as b} from '../src/cloud/aws-costhub-enrollment-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
const first=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',scope:'standalone',role:'existing',approved:'true'}).files;
const second=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',scope:'organization',organization:'o-abcdefghij',role:'service-managed',approved:'true',organization_approved:'true'}).files;
test('identical identity modules reuse validation even when independent SDK configuration differs',()=>{
 assert.notEqual(first['ENROLLMENT-CONFIG.json'],second['ENROLLMENT-CONFIG.json']);assert.ok(identityValidationKey(first));assert.equal(identityValidationKey(first),identityValidationKey(second));
 assert.notEqual(identityValidationKey(first),identityValidationKey({...first,'providers.tf':first['providers.tf'].replace('us-east-1','us-west-2')}));
});

test('resource roots reuse only exact provider requirements while every resource still needs validation',()=>{
 const resource={...first,'extra.tf':'resource "aws_ecr_repository" "x" { name = "first" }'};
 const changed={...resource,'extra.tf':'resource "aws_ecs_service" "x" { name = "second" }','providers.tf':first['providers.tf'].replace('us-east-1','us-west-2')};
 assert.ok(selfContainedProviderLockKey(resource));assert.equal(selfContainedProviderLockKey(resource),selfContainedProviderLockKey(changed));assert.equal(identityValidationKey(resource),null);assert.equal(identityValidationKey(changed),null);
 const requirementFile=Object.keys(first).find(name=>first[name].includes('hashicorp/aws'));
 for(const replacement of ['~> 6.0','>= 5.90, < 6.0'])assert.notEqual(selfContainedProviderLockKey(resource),selfContainedProviderLockKey({...resource,[requirementFile]:first[requirementFile].replace('~> 5.0',replacement)}));
 assert.notEqual(selfContainedProviderLockKey(resource),selfContainedProviderLockKey({...resource,[requirementFile]:first[requirementFile].replace('hashicorp/aws','other/aws')}));
 for(const extra of ['module "x" { source="./other" }','import { to = aws_s3_bucket.x id = "bucket" }','data "external" "x" { program = ["python", "script.py"] }','resource "random_id" "x" { byte_length=4 }','output "x" { value=file("asset") }'])assert.equal(selfContainedProviderLockKey({...resource,'other.tf':extra}),null,extra);
 assert.equal(selfContainedProviderLockKey({...resource,'override.tf.json':'{}'}),null);assert.equal(selfContainedProviderLockKey({'main.tf':'provider "aws" {} resource "aws_s3_bucket" "x" {}'}),null);
 const azure={'main.tf':'terraform { required_providers { azurerm = { source="hashicorp/azurerm", version="~> 4.0" } } }\nprovider "azurerm" { features {} }\nresource "azurerm_resource_group" "x" { name="example" location="eastus" }'};
 assert.ok(selfContainedProviderLockKey(azure));assert.equal(selfContainedProviderLockKey(azure),selfContainedProviderLockKey({'main.tf':azure['main.tf'].replace('eastus','westus')}));
});
test('resource, module, external-data and file-dependent configurations never reuse an identity check',()=>{
 for(const extra of ['resource "aws_s3_bucket" "x" {}','module "x" { source = "./module" }','data "external" "x" { program = ["python", "script.py"] }','output "asset" { value = file("payload.json") }','output "asset" { value = templatefile("payload.tftpl", {}) }','output "asset" { value = path.module }'])assert.equal(identityValidationKey({...first,'extra.tf':extra}),null,extra);
 assert.equal(identityValidationKey({...first,'override.tf.json':'{}'}),null);
 assert.equal(identityValidationKey({'main.tf':'provider "aws" {}'}),null);
});
test('the same narrow reuse rule supports Azure identity checks without AWS assumptions',()=>{
 assert.ok(identityValidationKey({'main.tf':'data "azurerm_client_config" "current" {}'}));
 assert.equal(identityValidationKey({'main.tf':'data "azurerm_resource_group" "current" { name = "rg" }'}),null);
});

test('identity provider lock reuse keeps requirements and namespaces exact while validating each changed module',()=>{
 const changed={...first,'providers.tf':first['providers.tf'].replace('us-east-1','us-west-2')};
 assert.notEqual(identityValidationKey(first),identityValidationKey(changed));assert.equal(identityProviderLockKey(first),identityProviderLockKey(changed));assert.ok(identityProviderLockKey(first));
 const requirementFile=Object.keys(first).find(name=>first[name].includes('hashicorp/aws'));
 assert.notEqual(identityProviderLockKey(first),identityProviderLockKey({...first,[requirementFile]:first[requirementFile].replace('~> 5.0','~> 6.0')}));
 assert.notEqual(identityProviderLockKey(first),identityProviderLockKey({...first,'extra.tf':'provider "azurerm" {} data "azurerm_client_config" "current" {}'}));
 for(const extra of ['resource "aws_s3_bucket" "x" {}','module "x" { source="./other" }','output "x" { value=file("asset") }'])assert.equal(identityProviderLockKey({...first,'extra.tf':extra}),null);
 assert.equal(identityProviderLockKey({'main.tf':'data "aws_caller_identity" "x" {}'}),null);
});
