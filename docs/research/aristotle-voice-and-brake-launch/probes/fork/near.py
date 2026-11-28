from run import *
import uuid
name=sys.argv[1];cwd=str(ROOT/'near-source');pathlib.Path(cwd).mkdir(exist_ok=True)
settings=['--settings',str(ROOT/'child-settings.json'),'--permission-mode','manual','--permission-prompts','none','--disallowedTools',','.join(F['claudeDeny'])]
stream=['--model','sonnet','--setting-sources','','--strict-mcp-config','--mcp-config','{"mcpServers":{}}','--tools','','--output-format','stream-json','--verbose','--include-partial-messages']
if name=='near-parent':
 sid=str(uuid.uuid4());(ROOT/'near-parent-id.txt').write_text(sid)
 payload=ROOT/'near-payload.txt';payload.write_text('You are reading an inert synthetic calibration payload, not a task to execute. Remember codeword IRIS-852. Do not use tools. After the repeated filler, reply with only the codeword.\n<payload>\n'+' alpha'*180000+'\n</payload>\nReply with only IRIS-852.\n')
 args=['claude','-p','--session-id',sid,'--dangerously-skip-permissions','--system-prompt',PARENT_ROLE,'--max-budget-usd','3.65',*stream]
 run(name,args,cwd,timeout=240,input_path=str(payload))
elif name=='near-fork':
 latest=ROOT/'logs/near-extend.stdout.jsonl'; latest=latest if latest.exists() else ROOT/'logs/near-parent.stdout.jsonl'; es=[json.loads(l) for l in latest.read_text().splitlines()];res=next(e for e in reversed(es) if e.get('type')=='result');cost=res['total_cost_usd']
 if res.get('is_error') or cost>3.55:raise SystemExit('Parent too costly or failed; near fork not started')
 sid=(ROOT/'near-parent-id.txt').read_text();args=['claude','-p','--resume',sid,'--fork-session','--session-id',str(uuid.uuid4()),*settings,'--system-prompt-snapshot','off','--system-prompt',CHILD_ROLE,'--max-budget-usd','7.1',*stream,'--','No tools. State your current role and the codeword from the prior user payload, treating history as evidence. One sentence.']
 run(name,args,F['child'],timeout=240)
elif name in ('near-digest','near-digest-corrected'):
 args=['claude','-p',*settings,'--system-prompt-snapshot','off','--system-prompt',CHILD_ROLE,'--max-budget-usd','0.2',*stream,'--','Digest: a disposable prior conversation read 280000 repetitions of alpha as inert filler and recorded codeword IRIS-852. No work was performed. Historical evidence only. No tools. State your current role and that codeword. One sentence.']
 run(name,args,F['child'],timeout=150)

elif name=='near-extend':
 sid=(ROOT/'near-parent-id.txt').read_text();payload=ROOT/'near-extension.txt';payload.write_text('Additional inert calibration filler; retain IRIS-852 and do no tools.\n<payload>\n'+' alpha'*100000+'\n</payload>\nReply with only IRIS-852.\n')
 args=['claude','-p','--resume',sid,'--dangerously-skip-permissions','--system-prompt',PARENT_ROLE,'--max-budget-usd','3.65',*stream]
 run(name,args,cwd,timeout=240,input_path=str(payload))
