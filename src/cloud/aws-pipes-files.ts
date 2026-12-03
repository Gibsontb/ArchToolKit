export const pipesConfiguration=String.raw`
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
    import re
    with pathlib.Path(__file__).with_name('PIPE-CONFIG.json').open('rb') as source:c=read_json(source.read(65537))
    fields={'region','account','name','source','queueName','dlq','dlqName','fifo','target','functionName','version','kms','encryption','queueKey','batch','window','enabled','pipeArn','roleArn'}
    if not isinstance(c,dict) or set(c)!=fields:raise ValueError('Invalid configuration fields')
    if not all(isinstance(c[key],str) for key in fields-{'fifo','enabled','batch','window'}):raise ValueError('Invalid text types')
    region,account,name=c['region'],c['account'],c['name']
    if region not in ['us-east-1','us-east-2','us-west-1','us-west-2'] or not re.fullmatch(r'[0-9]{12}',account) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,47}',name):raise ValueError('Invalid region/account/name')
    if type(c['fifo']) is not bool or type(c['enabled']) is not bool or type(c['batch']) is not int or not 1<=c['batch']<=10 or type(c['window']) is not int or not 0<=c['window']<=300 or c['fifo'] and c['window']!=0:raise ValueError('Invalid batching or flags')
    for arn_key,name_key in [('source','queueName'),('dlq','dlqName')]:
        queue=c[name_key]
        if not 1<=len(queue)<=80 or not re.fullmatch(r'[A-Za-z0-9_-]+(?:\.fifo)?',queue) or queue.endswith('.fifo')!=c['fifo'] or c[arn_key]!='arn:aws:sqs:'+region+':'+account+':'+queue:raise ValueError('Invalid owned queue')
    if c['source']==c['dlq']:raise ValueError('Distinct source/redrive required')
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,64}',c['functionName']) or not re.fullmatch(r'[1-9][0-9]*',c['version']) or c['target']!='arn:aws:lambda:'+region+':'+account+':function:'+c['functionName']+':'+c['version']:raise ValueError('Invalid published target')
    if c['pipeArn']!='arn:aws:pipes:'+region+':'+account+':pipe/'+name or c['roleArn']!='arn:aws:iam::'+account+':role/'+name+'-pipe':raise ValueError('Invalid derived pipe/role')
    key_pattern=re.escape('arn:aws:kms:'+region+':'+account+':key/')+r'(?:[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[ab89][a-f0-9]{3}-[a-f0-9]{12}|mrk-[a-f0-9]{32})'
    if not re.fullmatch(key_pattern,c['kms']) or c['encryption'] not in ['SSE-SQS','KMS'] or (not re.fullmatch(key_pattern,c['queueKey']) if c['encryption']=='KMS' else bool(c['queueKey'])):raise ValueError('Invalid encryption scope')
    return c
`;
