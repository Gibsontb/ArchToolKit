                                                                                   
/**
 * GitHub Actions (addendum A.10.11): `.github/workflows/infra.yml` and, when
 * there are golden images, `.github/workflows/images.yml`.
 *
 *   pull_request → main   every stack: fmt -check, validate, plan
 *   push to main           apply, one job per environment in promotion order
 *                          (dev → test → preprod → prod → dr), each with
 *                          `environment: <env>`, so the environment's
 *                          protection rules (required reviewers, wait timer,
 *                          branch policy) are the promotion gate; then the
 *                          Ansible site on that environment
 *
 * Signing in is OIDC federation only (`id-token: write`):
 * aws-actions/configure-aws-credentials with `role-to-assume`, azure/login
 * with client, tenant and subscription ids, google-github-actions/auth with
 * `workload_identity_provider`. No cloud key is a secret. OCI has no OIDC
 * federation for Terraform, so it signs in from an API key secret written to a
 * 0600 file for the run, or instance principal (ci/scripts/cloud-auth.sh).
 */

                                            
import { ciModel, ciReadme, ciScripts, imagePlatforms, variablesFor,                                                           } from './ci-common.js';

/** Action versions (major tags; pin to commit SHAs in your fork if your policy asks for it). */
export const GITHUB_ACTIONS = {
  checkout: 'actions/checkout@v4',
  terraform: 'hashicorp/setup-terraform@v3',
  packer: 'hashicorp/setup-packer@v3',
  aws: 'aws-actions/configure-aws-credentials@v4',
  azure: 'azure/login@v2',
  google: 'google-github-actions/auth@v2',
  upload: 'actions/upload-artifact@v4',
}         ;

const e = (expr        )         => `\${{ ${expr} }}`;
const q = (s        )         => (/^[A-Za-z0-9_./@-]+$/.test(s) && !/^(true|false|yes|no|on|off|null|\d.*)$/i.test(s) ? s : `'${s.replace(/'/g, "''")}'`);

function runnerFor(platform          )         {
  return platform === 'vmware' ? 'self-hosted' : 'ubuntu-latest';
}

/** The sign-in steps for the platforms a job's matrix can hold. */
function signIn(platforms                     , ind        , cond                         ,gov                     )           {
  const out           = [];
  if (platforms.includes('aws')) {
    if(gov)out.push(`${ind}- name: Check reviewed GovCloud role boundary before authentication`,`${ind}  if: ${cond('aws')}`,`${ind}  shell: bash`,`${ind}  env:`,`${ind}    ATK_GOV_ROLE_ARN: ${e('vars.AWS_ROLE_ARN')}`,`${ind}  run: |`,`${ind}    [[ "$ATK_GOV_ROLE_ARN" =~ ^arn:aws-us-gov:iam::${gov.account}:role/[A-Za-z0-9+=,.@_/-]+$ ]] || { echo 'Role account/partition contradicts the reviewed GovCloud boundary' >&2; exit 3; }`);
    out.push(
      `${ind}- name: Sign in to AWS (OIDC)`,
      `${ind}  if: ${cond('aws')}`,
      `${ind}  uses: ${GITHUB_ACTIONS.aws}`,
      `${ind}  with:`,
      `${ind}    role-to-assume: ${e('vars.AWS_ROLE_ARN')}`,
      `${ind}    aws-region: ${gov?gov.region:e('vars.AWS_REGION')}`,
      ...(gov?[`${ind}  env:`,`${ind}    AWS_USE_FIPS_ENDPOINT: 'true'`,`${ind}    AWS_USE_DUALSTACK_ENDPOINT: 'false'`,`${ind}    AWS_IGNORE_CONFIGURED_ENDPOINT_URLS: 'true'`]:[]),
    );
  }
  if(gov&&platforms.includes('aws'))out.push(`${ind}- name: Verify reviewed GovCloud caller before resource operations`,`${ind}  if: ${cond('aws')}`,`${ind}  shell: bash`,`${ind}  env:`,`${ind}    AWS_USE_FIPS_ENDPOINT: 'true'`,`${ind}    AWS_IGNORE_CONFIGURED_ENDPOINT_URLS: 'true'`,`${ind}  run: |`,`${ind}    read -r account arn <<< "$(aws sts get-caller-identity --region ${gov.region} --endpoint-url https://sts.${gov.region}.amazonaws.com --query '[Account,Arn]' --output text)"`,`${ind}    [[ "$account" == ${gov.account} && "$arn" =~ ^arn:aws-us-gov:(iam|sts)::${gov.account}: ]] || { echo 'Caller account/partition contradicts the reviewed GovCloud boundary' >&2; exit 3; }`);
  if (platforms.includes('azure')) {
    out.push(
      `${ind}- name: Sign in to Azure (OIDC)`,
      `${ind}  if: ${cond('azure')}`,
      `${ind}  uses: ${GITHUB_ACTIONS.azure}`,
      `${ind}  with:`,
      `${ind}    client-id: ${e('vars.AZURE_CLIENT_ID')}`,
      `${ind}    tenant-id: ${e('vars.AZURE_TENANT_ID')}`,
      `${ind}    subscription-id: ${e('vars.AZURE_SUBSCRIPTION_ID')}`,
    );
  }
  if (platforms.includes('google')) {
    out.push(
      `${ind}- name: Sign in to Google Cloud (OIDC)`,
      `${ind}  if: ${cond('google')}`,
      `${ind}  uses: ${GITHUB_ACTIONS.google}`,
      `${ind}  with:`,
      `${ind}    workload_identity_provider: ${e('vars.GCP_WORKLOAD_IDENTITY_PROVIDER')}`,
      `${ind}    service_account: ${e('vars.GCP_SERVICE_ACCOUNT')}`,
    );
  }
  return out;
}

/** The job-level env: every variable and secret the jobs read. */
function jobEnv(model         , ind        )           {
  const { vars, secrets } = variablesFor(model);
  const lines = [
    ...vars.map((v) => `${ind}  ${v.name}: ${e(`vars.${v.name}`)}`),
    ...secrets.filter((s) => !s.name.startsWith('ANSIBLE_')).map((s) => `${ind}  ${s.name}: ${e(`secrets.${s.name.toUpperCase()}`)}`),
  ];
  if (model.platforms.includes('oci')) lines.push(`${ind}  OCI_AUTH: ${model.ociAuth}`);
  return lines.length > 0 ? [`${ind}env:`, ...lines] : [];
}

function matrix(stacks                    , ind        )           {
  const out = [`${ind}strategy:`, `${ind}  fail-fast: false`, `${ind}  matrix:`, `${ind}    include:`];
  for (const s of stacks) {
    out.push(
      `${ind}      - id: ${q(s.id)}`,
      `${ind}        platform: ${s.platform}`,
      `${ind}        env: ${s.env}`,
      `${ind}        dir: ${q(s.dir)}`,
      `${ind}        stack: ${q(s.name)}`,
      `${ind}        backend: ${s.backend}`,
      `${ind}        runner: ${runnerFor(s.platform)}`,
    );
  }
  return out;
}

function terraformSteps(model         , platforms                     , actions                   )           {
  const ind = '      ';
  return [
    `${ind}- uses: ${GITHUB_ACTIONS.checkout}`,
    `${ind}- uses: ${GITHUB_ACTIONS.terraform}`,
    `${ind}  with:`,
    `${ind}    terraform_version: ${model.terraformVersion}`,
    `${ind}    terraform_wrapper: false`,
    ...signIn(platforms, ind, (p) => `matrix.platform == '${p}'`,model.stacks.find(s=>s.awsGovProviderBinding)?.awsGovProviderBinding),
    `${ind}- name: Terraform ${actions.join(' and ')}`,
    `${ind}  env:`,
    `${ind}    BACKEND: ${e('matrix.backend')}`,
    `${ind}    PLATFORM: ${e('matrix.platform')}`,
    `${ind}    ENVIRONMENT: ${e('matrix.env')}`,
    `${ind}    DIR: ${e('matrix.dir')}`,
    `${ind}    STACK: ${e('matrix.stack')}`,
    `${ind}  run: |`,
    `${ind}    . ci/scripts/cloud-auth.sh "$PLATFORM"`,
    ...actions.map((a) => `${ind}    bash ci/scripts/terraform.sh "$BACKEND" "$PLATFORM" "$ENVIRONMENT" "$DIR" "$STACK" ${a}`),
  ];
}

function infraWorkflow(model         )         {
  const L           = [
    '# Infrastructure: plan on pull requests; on main, apply environment by environment,',
    '# each behind its GitHub environment\'s protection rules. Signing in is OIDC only.',
    'name: infrastructure',
    '',
    'on:',
    '  pull_request:',
    '    branches: [main]',
    '  push:',
    '    branches: [main]',
    '',
    'permissions:',
    '  contents: read',
    '',
    'concurrency:',
    `  group: infrastructure-${e('github.ref')}`,
    '  cancel-in-progress: false',
    '',
    'env:',
    `  PLAN_ID: ${q(model.plan)}`,
    '  TF_IN_AUTOMATION: "1"',
    '  TF_INPUT: "0"',
    '',
    'jobs:',
    '  plan:',
    `    name: plan ${e('matrix.id')}`,
    "    if: github.event_name == 'pull_request'",
    `    runs-on: ${e('matrix.runner')}`,
    '    permissions:',
    '      contents: read',
    '      id-token: write',
    ...matrix(model.stacks, '    '),
    ...jobEnv(model, '    '),
    '    steps:',
    ...terraformSteps(model, model.platforms, ['check', 'plan']),
  ];

  let previous                    ;
  for (const wave of model.phases) {
    const env = wave.env;
    const platforms = [...new Set(wave.stacks.map((s) => s.platform))];
    const apply = `apply-${wave.id}`;
    L.push(
      '',
      `  ${apply}:`,
      `    name: apply ${env} ${e('matrix.id')}`,
      "    if: github.event_name == 'push' && github.ref == 'refs/heads/main'",
      ...(previous ? [`    needs: ${previous}`] : []),
      `    runs-on: ${e('matrix.runner')}`,
      `    environment: ${env}`,
      '    permissions:',
      '      contents: read',
      '      id-token: write',
      ...matrix(wave.stacks, '    '),
      ...jobEnv(model, '    '),
      '    steps:',
      ...terraformSteps(model, platforms, ['apply']),
    );
    previous = apply;
    if (model.ansible&&wave.configure) {
      const configure = `configure-${env}`;
      L.push(
        '',
        `  ${configure}:`,
        `    name: configure ${env} ${e('matrix.platform')}`,
        `    needs: ${apply}`,
        `    runs-on: ${model.ansibleRunner}`,
        `    environment: ${env}`,
        '    permissions:',
        '      contents: read',
        '      id-token: write',
        '    strategy:',
        '      fail-fast: false',
        '      matrix:',
        `        platform: [${platforms.join(', ')}]`,
        ...jobEnv(model, '    '),
        '    steps:',
        `      - uses: ${GITHUB_ACTIONS.checkout}`,
        ...signIn(platforms, '      ', (p) => `matrix.platform == '${p}'`,model.stacks.find(s=>s.awsGovProviderBinding)?.awsGovProviderBinding),
        '      - name: Ansible site',
        '        env:',
        `          PLATFORM: ${e('matrix.platform')}`,
        `          ENVIRONMENT: ${env}`,
        `          ANSIBLE_VAULT_PASSWORD: ${e('secrets.ANSIBLE_VAULT_PASSWORD')}`,
        `          ANSIBLE_SSH_PRIVATE_KEY: ${e('secrets.ANSIBLE_SSH_PRIVATE_KEY')}`,
        '        run: |',
        '          . ci/scripts/cloud-auth.sh "$PLATFORM"',
        '          bash ci/scripts/ansible.sh "$PLATFORM" "$ENVIRONMENT"',
      );
      previous = configure;
    }
  }
  return `${L.join('\n')}\n`;
}

function imagesWorkflow(model         )         {
  const platforms = imagePlatforms(model);
  const paths = "      - 'images/**'\n      - 'ansible/roles/**'";
  const steps = (action                      )           => [
    `      - uses: ${GITHUB_ACTIONS.checkout}`,
    `      - uses: ${GITHUB_ACTIONS.packer}`,
    '        with:',
    `          version: ${q(model.packerVersion)}`,
    ...(action === 'build' ? signIn(platforms, '      ', (p) => `matrix.platform == '${p}'`,model.stacks.find(s=>s.awsGovProviderBinding)?.awsGovProviderBinding) : []),
    ...(action === 'build' ? ['      - name: Ansible for the provisioner', '        run: python3 -m pip install --user ansible-core pywinrm'] : []),
    `      - name: Packer ${action}`,
    '        env:',
    `          PLATFORM: ${e('matrix.platform')}`,
    `          IMAGE_VERSION: ${e('github.sha')}`,
    '        run: |',
    ...(action === 'build' ? ['          . ci/scripts/cloud-auth.sh "$PLATFORM"'] : []),
    `          bash ci/scripts/packer.sh ${action} "$PLATFORM"`,
  ];
  const L = [
    '# Golden images: validated on pull requests, built on main when the templates',
    '# or the baseline roles change. The build writes images/<platform>.auto.tfvars.json;',
    '# commit it to promote the images through the environments.',
    'name: images',
    '',
    'on:',
    '  pull_request:',
    '    branches: [main]',
    '    paths:',
    paths,
    '  push:',
    '    branches: [main]',
    '    paths:',
    paths,
    '  workflow_dispatch: {}',
    '',
    'permissions:',
    '  contents: read',
    '',
    'jobs:',
    '  validate:',
    `    name: validate ${e('matrix.platform')}`,
    "    if: github.event_name == 'pull_request'",
    '    runs-on: ubuntu-latest',
    '    strategy:',
    '      fail-fast: false',
    '      matrix:',
    `        platform: [${platforms.join(', ')}]`,
    '    steps:',
    ...steps('validate'),
    '',
    '  build:',
    `    name: build ${e('matrix.platform')}`,
    "    if: github.event_name != 'pull_request'",
    `    runs-on: ${e("matrix.platform == 'vmware' && 'self-hosted' || 'ubuntu-latest'")}`,
    '    environment: images',
    '    permissions:',
    '      contents: read',
    '      id-token: write',
    '    strategy:',
    '      fail-fast: false',
    '      matrix:',
    `        platform: [${platforms.join(', ')}]`,
    ...jobEnv(model, '    ').filter((l) => !/TF_VAR_/.test(l)),
    '    steps:',
    ...steps('build'),
    `      - uses: ${GITHUB_ACTIONS.upload}`,
    '        with:',
    `          name: images-${e('matrix.platform')}`,
    '          path: |',
    '            images/manifest.json',
    `            images/${e('matrix.platform')}.auto.tfvars.json`,
  ];
  return `${L.join('\n')}\n`;
}

/** `.github/workflows/infra.yml` (and images.yml), the shared scripts, and ci/README.md. */
export function githubActionsFiles(options           )           {
  const model = ciModel(options);
  const files                         = { ...ciScripts(model) };
  files['.github/workflows/infra.yml'] = infraWorkflow(model);
  if (model.images.length > 0) files['.github/workflows/images.yml'] = imagesWorkflow(model);
  files['ci/README.md'] = ciReadme('github-actions', model, '.github/workflows/infra.yml', 'the GitHub environment of the same name: add required reviewers to test, preprod and prod, and limit its deployment branches to main');
  return { files, findings: model.findings };
}

