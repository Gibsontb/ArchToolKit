export const schedulerConfiguration=String.raw`
def read_json(raw):
    import math
    if isinstance(raw,str):raw=raw.encode('utf-8')
    if not isinstance(raw,bytes) or len(raw)>65536:raise ValueError('Invalid JSON size')
    def unique(pairs):
        result={}
        for key,value in pairs:
            if key in result:raise ValueError('Duplicate JSON key')
            result[key]=value
        return result
    def invalid(value):raise ValueError('Nonfinite JSON')
    def finite(value):
        number=float(value)
        if not math.isfinite(number):raise ValueError('Nonfinite JSON number')
        return number
    return json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=invalid,parse_float=finite)

def load_configuration():
    import re,datetime
    from zoneinfo import ZoneInfo
    with pathlib.Path(__file__).with_name('SCHEDULE-CONFIG.json').open('rb') as source:c=read_json(source.read(65537))
    fields={'region','account','partition','name','target','functionName','version','kms','group','groupArn','scheduleArn','roleArn','queue','queueArn','expression','timezone','input','attempts','age','enabled'}
    if not isinstance(c,dict) or set(c)!=fields or not all(isinstance(c[key],str) for key in fields-{'attempts','age','enabled'}):raise ValueError('Invalid configuration fields/types')
    region,account,partition,name=c['region'],c['account'],c['partition'],c['name']
    if region not in ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'] or partition!=('aws-us-gov' if region.startswith('us-gov-') else 'aws') or not re.fullmatch(r'[0-9]{12}',account) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,47}',name):raise ValueError('Invalid scope/name')
    if type(c['enabled']) is not bool or type(c['attempts']) is not int or not 0<=c['attempts']<=185 or type(c['age']) is not int or not 60<=c['age']<=86400:raise ValueError('Invalid state/retries/age')
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,64}',c['functionName']) or not re.fullmatch(r'[1-9][0-9]*',c['version']) or c['target']!='arn:'+partition+':lambda:'+region+':'+account+':function:'+c['functionName']+':'+c['version']:raise ValueError('Invalid published target')
    key_pattern=re.escape('arn:'+partition+':kms:'+region+':'+account+':key/')+r'(?:[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[ab89][a-f0-9]{3}-[a-f0-9]{12}|mrk-[a-f0-9]{32})'
    if not re.fullmatch(key_pattern,c['kms']):raise ValueError('Invalid regional owned key')
    prefix='arn:'+partition+':scheduler:'+region+':'+account+':'
    expected={'group':name+'-group','groupArn':prefix+'schedule-group/'+name+'-group','scheduleArn':prefix+'schedule/'+name+'-group/'+name,'roleArn':'arn:'+partition+':iam::'+account+':role/'+name+'-scheduler','queue':name+'-delivery-dlq','queueArn':'arn:'+partition+':sqs:'+region+':'+account+':'+name+'-delivery-dlq'}
    if any(c[key]!=value for key,value in expected.items()):raise ValueError('Invalid derived resource identity')
    if len(c['input'].encode('utf-8'))>8192 or not isinstance(read_json(c['input']),dict):raise ValueError('Invalid input object')
    if not 1<=len(c['timezone'])<=50 or not re.fullmatch(r'[A-Za-z0-9_+/-]+',c['timezone']) or c['timezone'][0] in '+-' or '..' in c['timezone']:raise ValueError('Invalid time zone label')
    ZoneInfo(c['timezone'])
    expression=c['expression'];valid=False
    rate=re.fullmatch(r'rate\(([1-9][0-9]{0,6}) (minute|minutes|hour|hours|day|days)\)',expression)
    if rate:
        value=int(rate[1]);valid=value<=1000000 and rate[2].endswith('s')==(value!=1)
    calendar=re.fullmatch(r'cron\(([0-9]{1,2}) ([0-9]{1,2}) (\*|\?|[0-9]{1,2}) \* (\?|MON|TUE|WED|THU|FRI|SAT|SUN) \*\)',expression)
    if calendar:
        minute,hour,day,weekday=calendar.groups();valid=int(minute)<=59 and int(hour)<=23 and ((day=='*' and weekday=='?') or (day=='?' and weekday!='?') or (day.isdigit() and 1<=int(day)<=31 and weekday=='?'))
    once=re.fullmatch(r'at\(([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})\)',expression)
    if once:
        try:valid=datetime.datetime.strptime(once[1],'%Y-%m-%dT%H:%M:%S').isoformat(timespec='seconds')==once[1]
        except ValueError:valid=False
    if not valid:raise ValueError('Invalid bounded schedule expression')
    return c
`;
