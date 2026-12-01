import { error, type Finding } from '../core/findings.ts';
import type { Blueprint } from '../kit/blueprint.ts';
import { blk, dat, output, res, x } from '../terraform/blueprints/migration/common.ts';
import { awsServiceModule, awsServiceRegion } from './aws-service-module.ts';

export const AWS_API_SERVICE = {
  id: 'aws_service_http_api', label: 'Set up a Lambda-backed HTTP API',
  description: 'Create an HTTP API route, Lambda invocation permission, throttled stage and retained access logs.',
  emits: ['aws_apigatewayv2_api', 'aws_apigatewayv2_integration', 'aws_apigatewayv2_route', 'aws_apigatewayv2_stage', 'aws_lambda_permission', 'aws_cloudwatch_log_group'],
  inputs: [
    awsServiceRegion,
    { id: 'name', label: 'API name', control: 'text' },
    { id: 'function_name', label: 'Existing Lambda function name', control: 'text', hint: 'A function in this deployment account and region that accepts the selected API Gateway payload format.' },
    { id: 'method', label: 'HTTP method', control: 'select', default: 'GET', options: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'ANY'].map(value => ({ value, label: value })) },
    { id: 'path', label: 'Route path', control: 'text', default: '/health', hint: 'For example /orders or /orders/{id}. A terminal {proxy+} matches nested paths.' },
    { id: 'authorization', label: 'Authorization', control: 'select', default: 'AWS_IAM', options: [
      { value: 'AWS_IAM', label: 'IAM — signed requests' }, { value: 'JWT', label: 'JWT — existing identity provider' }, { value: 'NONE', label: 'Public — no route authentication' },
    ] },
    { id: 'issuer', label: 'JWT issuer URL', control: 'text', showWhen: { input: 'authorization', equals: ['JWT'] } },
    { id: 'audiences', label: 'JWT audiences', control: 'text', hint: 'Comma-separated application audience identifiers.', showWhen: { input: 'authorization', equals: ['JWT'] } },
    { id: 'scopes', label: 'Required JWT scopes', control: 'text', hint: 'Optional comma-separated scopes. API Gateway requires at least one listed scope.', showWhen: { input: 'authorization', equals: ['JWT'] } },
    { id: 'payload', label: 'Lambda payload format', control: 'select', default: '2.0', options: [{ value: '2.0', label: '2.0' }, { value: '1.0', label: '1.0' }] },
    { id: 'stage', label: 'Stage name', control: 'text', default: 'prod', hint: 'Use a named stage or $default to serve from the API base URL.' },
    { id: 'rate', label: 'Requests per second', control: 'number', min: 1, default: 100 },
    { id: 'burst', label: 'Burst limit', control: 'number', min: 1, default: 200 },
    { id: 'retention', label: 'Access log retention', control: 'select', default: '30', options: [7, 14, 30, 60, 90, 180, 365].map(value => ({ value: String(value), label: value + ' days' })) },
  ],
  build(values) {
    const findings: Finding[] = [];
    const reject = (path: string, message: string) => findings.push(error('aws.http-api.' + path, message, { path }));
    const name = String(values.name ?? '').trim(), fn = String(values.function_name ?? '').trim();
    const method = String(values.method ?? ''), path = String(values.path ?? ''), auth = String(values.authorization ?? '');
    const stage = String(values.stage ?? ''), payload = String(values.payload ?? '');
    const list = (key: string) => [...new Set(String(values[key] ?? '').split(',').map(item => item.trim()).filter(Boolean))];
    const audiences = list('audiences'), scopes = list('scopes'), issuer = String(values.issuer ?? '').trim();
    const location=String(values.aws_region??'');
    for(const key of ['aws_region','name','function_name','method','path','authorization','stage','payload',...(auth==='JWT'?['audiences','scopes','issuer']:[])])if(values[key]!==undefined&&typeof values[key]!=='string')reject(key,'Enter text or select listed values.');
    if(!awsServiceRegion.options!.some(option=>option.value===location))reject('aws_region','Select a listed region.');
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(name)) reject('name', 'Use 1–100 letters, numbers, hyphens or underscores.');
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(fn)) reject('function_name', 'Enter the existing Lambda function name.');
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'ANY'].includes(method)) reject('method', 'Select an HTTP method.');
    if (!/^\/(?:[A-Za-z0-9._~-]+|\{[A-Za-z0-9_]+\}|\{proxy\+\})?(?:\/(?:[A-Za-z0-9._~-]+|\{[A-Za-z0-9_]+\}|\{proxy\+\}))*$/.test(path) || path.length > 300 || /\{proxy\+\}.+/.test(path)) reject('path', 'Enter a route path with optional named parameters or a terminal {proxy+}.');
    if(path.includes('//'))reject('path','Use one slash between route segments.');
    const parameters=[...path.matchAll(/\{([A-Za-z0-9_]+)\+?\}/g)].map(match=>match[1]);
    if(new Set(parameters).size!==parameters.length)reject('path','Use distinct route parameter names.');
    if (!['AWS_IAM', 'JWT', 'NONE'].includes(auth)) reject('authorization', 'Select route authorization.');
    if (auth === 'JWT') {
      try { const url = new URL(issuer); if (issuer.length>2048||/[\x00-\x20\x7f]/.test(issuer)||url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) throw new Error(); }
      catch { reject('issuer', 'Enter an HTTPS identity-provider issuer URL without credentials, a query or a fragment.'); }
      if (!audiences.length || audiences.length > 50 || audiences.some(item => item.length > 255||/[\x00-\x1f\x7f]/.test(item))) reject('audiences', 'Enter 1–50 audience identifiers of at most 255 characters without control characters.');
      if (scopes.length > 10 || scopes.some(item => /\s/.test(item) || item.length > 64)) reject('scopes', 'Enter at most ten scopes, each up to 64 characters without spaces.');
    }
    if (stage!=='$default'&&!/^[A-Za-z0-9_-]{1,128}$/.test(stage)) reject('stage', 'Use $default or a stage name of letters, numbers, hyphens or underscores.');
    if (!['1.0', '2.0'].includes(payload)) reject('payload', 'Select the Lambda payload format.');
    const integer = (key: string) => { const raw=values[key],value = Number(raw); if (!['string','number'].includes(typeof raw)||String(raw).trim()===''||!Number.isSafeInteger(value) || value < 1 || value > 1000000) reject(key, 'Enter a whole number from 1 to 1,000,000 and confirm account quotas.'); return value; };
    const rate = integer('rate'), burst = integer('burst'), retention = Number(values.retention);
    if (!['string','number'].includes(typeof values.retention)||![7, 14, 30, 60, 90, 180, 365].includes(retention)) reject('retention', 'Select access log retention.');
    if(findings.some(f=>f.severity==='error'))return{files:{},findings};
    return awsServiceModule(location, [
      dat('aws_caller_identity','current',{}),
      dat('aws_lambda_function', 'backend', { function_name: fn }),
      res('aws_apigatewayv2_api', 'configured', { name, protocol_type: 'HTTP' }),
      res('aws_cloudwatch_log_group', 'access', { name: '/aws/apigateway/' + name, retention_in_days: retention,skip_destroy:true }),
      res('aws_apigatewayv2_integration', 'backend', {
        api_id: x('aws_apigatewayv2_api.configured.id'), integration_type: 'AWS_PROXY',
        integration_uri: x('data.aws_lambda_function.backend.invoke_arn'), integration_method: 'POST', payload_format_version: payload, timeout_milliseconds: 30000,
      }),
      ...(auth === 'JWT' ? [res('aws_apigatewayv2_authorizer', 'jwt', {
        api_id: x('aws_apigatewayv2_api.configured.id'), name: name + '-jwt', authorizer_type: 'JWT', identity_sources: ['$request.header.Authorization'],
      }, [blk('jwt_configuration', { audience: audiences, issuer })])] : []),
      res('aws_apigatewayv2_route', 'configured', {
        api_id: x('aws_apigatewayv2_api.configured.id'), route_key: method + ' ' + path,
        target: x('"integrations/${aws_apigatewayv2_integration.backend.id}"'), authorization_type: auth,
        ...(auth === 'JWT' ? { authorizer_id: x('aws_apigatewayv2_authorizer.jwt.id'), authorization_scopes: scopes } : {}),
      }),
      res('aws_apigatewayv2_stage', 'configured', {
        api_id: x('aws_apigatewayv2_api.configured.id'), name: stage, auto_deploy: true,
        depends_on: x('[aws_apigatewayv2_route.configured, aws_lambda_permission.gateway]'),
      }, [blk('default_route_settings', { throttling_rate_limit: rate, throttling_burst_limit: burst }),
        blk('access_log_settings', { destination_arn: x('aws_cloudwatch_log_group.access.arn'), format: JSON.stringify({ requestId: '$context.requestId', routeKey: '$context.routeKey', status: '$context.status', responseLength: '$context.responseLength', integrationError: '$context.integrationErrorMessage' }) })]),
      res('aws_lambda_permission', 'gateway', {
        statement_id_prefix: 'AllowHttpApi-', action: 'lambda:InvokeFunction', function_name: x('data.aws_lambda_function.backend.function_name'),
        principal: 'apigateway.amazonaws.com', source_arn: x('"${aws_apigatewayv2_api.configured.execution_arn}/' + stage + '/*/*"'),
        source_account:x('data.aws_caller_identity.current.account_id'),
      }),
      output('api_endpoint', 'aws_apigatewayv2_stage.configured.invoke_url'),
    ], `# Lambda-backed HTTP API

## Prepare
Use an existing Lambda in the selected account and region. Verify its handler accepts the selected payload format and returns an API Gateway proxy response. Confirm HTTP API availability and account throttling limits in this region. This creates a public regional endpoint; IAM or JWT controls route access. For private REST APIs, custom domains, CORS, WebSocket APIs or VPC-link integrations, use the respective existing resource builders.

## Implement
Run terraform init, terraform validate and terraform plan -out=service.tfplan. Review the route, authentication, invocation permission, log retention and throttling. Apply the saved plan. Stage auto-deployment publishes subsequent route changes. No function code or execution-role permissions are modified.

## Verify
Read api_endpoint and append the route path. For IAM, grant callers execute-api:Invoke only for the intended API, stage, method and path and send SigV4-signed requests. For JWT, test valid, expired, wrong-issuer, wrong-audience and missing-scope tokens. For public access, confirm unauthenticated requests are intended. Test the successful response, Lambda failure handling and throttling. Inspect access logs and Lambda metrics before routing production traffic.

The $default stage uses the base API URL; named stages add their stage path. Auto-deployment publishes reviewed configuration changes immediately. JWT scopes use OR semantics: at least one listed scope must match. API Gateway currently supports RSA-based JWT signatures; verify issuer discovery/JWKS, claim rules and key-rotation overlap with the identity owner. Prefer access-token scopes to distinguish intended access tokens from ID tokens. This form checks issuer syntax, not live issuer reachability or token validity. Stage throttles are best-effort targets, not a hard usage or spending ceiling.

## Recovery
Keep the preceding application endpoint during cutover. Restore its client configuration or DNS if verification fails. Apply the previous reviewed configuration to reverse route changes. Review retention and export required access evidence before removing the log group. This package does not establish an authorization boundary or grant production approval.

The access log group is retained when removed from Terraform (skip_destroy); manage later import, retention and approved disposal explicitly. Invocation permission is scoped to this API/stage and caller account; its wildcard method/path covers the configured stage, not only this single route. Review that scope before adding other routes. Access logs contain integration error messages that may expose sensitive details; validate sanitization, access and retention.

## Cost and data authorization
Model actual API requests, data transfer, Lambda requests/duration/concurrency, log ingestion/retention and identity-provider charges in the separate TCO module. Throttling inputs do not price or guarantee the bill. Validate regional availability and real quotas before applying.

For civilian, DoD and State traffic, record classification, approved public regional endpoint, identity/operator roles, function and log boundaries, and exact service-offering authorization. Verify applicable agency product approvals/exceptions, CDM, STIG/SRG, cryptographic module validation and DoDIN interoperability evidence. IAM/JWT, TLS or local validation does not establish an ATO or classified hosting approval. No Lambda invocation, token, issuer/JWKS, logs or real endpoint is queried by this generator.

https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api.html
https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-access-control-iam.html
https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html
https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-stages.html
`, findings);
  },
} satisfies Blueprint;
