export const chimeMeetingGuide=`# Inspect one existing Chime SDK meeting

1. This metadata-only workflow uses the dedicated chime-sdk-meetings namespace, not the retired Amazon Chime application or legacy chime client. Supply one existing regional meeting ARN from the application owner's records; this namespace has no ListMeetings operation. No meetings, attendees, join tokens, media pipelines, recordings, transcripts or calls are created, joined, changed or deleted.
2. Confirm the exact account, meeting control endpoint and expected media region independently. The control endpoint and media processing region can differ. Initial local qualification covers control us-east-1/us-west-2 and an explicitly selected US commercial media region. Other documented endpoints, GovCloud and FIPS require their own qualification; absence here is not a claim of unavailability. Legacy namespace meeting identifiers are not translated or migrated by this reader.
3. Record actual data-owner authorization for the meeting metadata, transient GetMeeting response and retained report under the agency/classification boundary. Review State DT product/architecture approval and any exception, applicable 5 FAM/12 FAM, RMF/ATO, privacy/consent, residency and interconnection evidence. Verify exact offering/version/cryptographic-module and STIG evidence as applicable. An AWS endpoint, SDK response or catalog entry establishes no product approval, classified authorization, DoDIN APL or CISA CDM approval. Approve control-plane and media boundaries separately.
4. Terraform only checks the expected caller account; it does not inspect or deploy a meeting. Review requirements.txt, install in an approved Python environment and use scoped authorized credentials for sts:GetCallerIdentity and chime:GetMeeting on the selected meeting where IAM supports resource scoping. Run python INSPECT.py --approve-metadata-retention --output fresh-meeting-report. The SDK pins standard regional STS and meetings-chime endpoints, matching signing region, non-FIPS mode and one-attempt reads. Environment endpoint overrides cannot redirect these clients. No credentials are written to the package.
5. A mismatched caller account/partition or returned meeting ARN, ID or media region fails without a report. Not found, expired meeting, denial, throttling and service errors are failures; they are not proof of an empty inventory or successful migration. The output directory must not exist. JSON/Markdown retains only approved meeting identity, control/media regions and observation time. ExternalMeetingId, MediaPlacement URLs, host/tenant/primary-meeting IDs, features, attendees and tokens are not saved or printed. GetMeeting still returns additional metadata transiently; this is minimization, not a claim the API returns only these fields.
6. Use the source application's registry/event history to enumerate its meetings separately. A point-in-time read of one ephemeral meeting does not establish an estate, attendance, media quality, authorization, capacity, billing or readiness. Consult current meeting-minute, attendee/media, capture/transcription, storage and egress pricing for the actual scenario; no rates or costs are inferred from this response.
7. For an application migration, map legacy/dedicated namespace clients, regional endpoint/meeting ownership, IAM/service principals, event notifications, application identity, attendee capabilities and token handling. New namespace meetings cannot address legacy-created meetings. Plan a synthetic pilot and newly created target sessions; do not assume active sessions, attendees, tokens, recordings or transcripts transfer. Test network/media paths, accessibility, consent, failure/reconnect behavior, regional processing and application acceptance before an approved traffic change. Preserve a separately tested source rollback path and retain/dispose recordings and application records under the owner-approved policy. This package implements inspection only; meeting lifecycle, client integration and migration execution remain separate.

Primary references checked November30,2026:
- https://docs.aws.amazon.com/chime-sdk/latest/APIReference/API_meeting-chime_GetMeeting.html
- https://docs.aws.amazon.com/chime-sdk/latest/dg/meeting-namespace-migration.html
- https://docs.aws.amazon.com/general/latest/gr/chime-sdk.html
- https://docs.aws.amazon.com/chime-sdk/latest/dg/pipeline-creation-code.html
`;

export const chimeMeetingProgram=String.raw`import argparse,datetime,json,re
from pathlib import Path
import boto3
from botocore.config import Config

UUID=r'[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}'
def encoded(value):return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')
def load(raw):
    if len(raw)>1048576:raise ValueError('Oversized meeting config')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result:raise ValueError('Duplicate config key')
            result[key]=value
        return result
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))
def validate(c):
    if not isinstance(c,dict) or c.get('approved') is not True or c.get('region') not in ('us-east-1','us-west-2') or c.get('mediaRegion') not in ('us-east-1','us-east-2','us-west-1','us-west-2') or not isinstance(c.get('account'),str) or not re.fullmatch(r'[0-9]{12}',c['account']):raise ValueError('Approved exact owner/control/media regions required')
    if not isinstance(c.get('meetingArn'),str) or not re.fullmatch('arn:aws:chime:'+re.escape(c['region'])+':'+c['account']+':meeting/'+UUID,c['meetingArn']):raise ValueError('Use the exact dedicated-namespace regional meeting ARN')
    return c['meetingArn'].rsplit('/',1)[1]
def clients(c,session=None):
    session=session or boto3.Session(region_name=c['region']);cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {name:session.client(name,config=cfg,endpoint_url=endpoint) for name,endpoint in [('sts','https://sts.'+c['region']+'.amazonaws.com'),('chime-sdk-meetings','https://meetings-chime.'+c['region']+'.amazonaws.com')]}
def collect(c,approved,session=None,now=None):
    meeting_id=validate(c)
    if approved is not True:raise ValueError('Explicit metadata read/retention approval required before requests')
    now=now or datetime.datetime.now(datetime.timezone.utc)
    if now.tzinfo is None:raise ValueError('Observation time needs a timezone')
    api=clients(c,session)
    try:identity=api['sts'].get_caller_identity()
    except Exception:raise RuntimeError('Meeting caller identity check failed') from None
    if identity.get('Account')!=c['account'] or not isinstance(identity.get('Arn'),str) or not re.fullmatch(r'arn:aws:(?:iam|sts)::'+c['account']+r':[^\s]+',identity['Arn']):raise ValueError('Wrong caller account/partition identity')
    try:response=api['chime-sdk-meetings'].get_meeting(MeetingId=meeting_id)
    except Exception:raise RuntimeError('Selected meeting metadata read failed; no empty inventory or success is inferred') from None
    meeting=response.get('Meeting')
    if not isinstance(meeting,dict) or meeting.get('MeetingId')!=meeting_id or meeting.get('MeetingArn')!=c['meetingArn'] or meeting.get('MediaRegion')!=c['mediaRegion']:raise ValueError('Returned meeting identity or media boundary differs from approved selection')
    return {'scope':'ONE_EXISTING_DEDICATED_NAMESPACE_MEETING_METADATA_ONLY','observedAt':now.isoformat(),'account':c['account'],'controlRegion':c['region'],'mediaRegion':c['mediaRegion'],'meetingArn':c['meetingArn'],'meetingId':meeting_id,'externalIdsOrMediaUrlsRetained':False,'attendeesOrJoinTokensRead':False,'meetingLifecycleOrMediaOperationRequested':False,'estateInventoryOrMigrationProven':False}
def write_report(path,report):
    directory=Path(path);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'MEETING.json').open('xb') as target:target.write(encoded(report)+b'\n')
    fence=chr(96)*3;literal=json.dumps(report,sort_keys=True,indent=2).replace(chr(96),'\\u0060')
    with (directory/'MEETING.md').open('x',encoding='utf-8') as target:target.write('# Selected meeting metadata observation\n\n'+fence+'json\n'+literal+'\n'+fence+'\n')
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--approve-metadata-retention',action='store_true');parser.add_argument('--output',required=True);args=parser.parse_args()
    if Path(args.output).exists():raise ValueError('Use a fresh output directory; existing files are never overwritten')
    c=load((Path(__file__).resolve().parent/'MEETING-CONFIG.json').read_bytes());report=collect(c,args.approve_metadata_retention);write_report(args.output,report)
    print(json.dumps({'metadataObservationWritten':True,'meetingLifecycleOrMediaOperationRequested':False}))
if __name__=='__main__':main()
`;
