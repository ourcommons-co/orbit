"""Research: first PCM/file completion, client + shared speech-service load.

python3 bench-say.py samples.json output-directory 'Ava (Premium)'
Each run uses a fresh say client; repeated runs warm the shared speech service.
This does not measure acoustic onset or a reboot-cold macOS speech service.
"""
import json
import pathlib
import re
import subprocess
import sys
import time
import wave

samples = json.loads(pathlib.Path(sys.argv[1]).read_text())
out = pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
voice = sys.argv[3]
assert voice in subprocess.check_output(['say', '-v', '?'], text=True), 'Voice must actually be installed'

def processes(client=None):
    rows = {}
    output = subprocess.check_output(['ps', '-axo', 'pid=,rss=,time=,comm='], text=True)
    for line in output.splitlines():
        parts = line.split(None, 3)
        if len(parts) != 4:
            continue
        pid, rss, cpu, name = parts
        if int(pid) != client and not re.search(r'(SiriAUSP|speechsynthesis|MacinTalk|Synthesizer)', name):
            continue
        fields = cpu.split(':')
        seconds = float(fields[-1]) + 60 * int(fields[-2])
        rows[int(pid)] = dict(rss=int(rss)*1024, cpu=seconds, name=pathlib.Path(name).name)
    return rows

report = dict(voice=voice, python=sys.version.split()[0], runs=[])
for sample in samples:
    for temperature in ['first', 'warm-service']:
        target = out / f"{sample['id']}-{temperature}.wav"
        source = out / f"{sample['id']}.txt"
        source.write_text(sample['spoken'])
        if target.exists():
            target.unlink()
        command = ['/usr/bin/time', '-l', '/usr/bin/say', '-v', voice,
                   '--file-format=WAVE', '--data-format=LEI16', '-o', str(target), '-f', str(source)]
        before = processes()
        start = time.monotonic()
        proc = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        first = None
        peak = 0
        service_cpu = 0
        latest = {}
        try:
            while proc.poll() is None:
                latest = processes(proc.pid)
                peak = max(peak, sum(p['rss'] for p in latest.values()))
                service_cpu = max(service_cpu, sum(max(0, p['cpu']-before.get(pid, {}).get('cpu', 0))
                                                 for pid, p in latest.items() if pid != proc.pid))
                if target.exists() and target.stat().st_size > 4096 and first is None:
                    first = time.monotonic()-start
                if time.monotonic()-start > 90:
                    raise RuntimeError('say timed out')
                time.sleep(.02)
        finally:
            if proc.poll() is None:
                proc.terminate()
        elapsed = time.monotonic()-start
        stderr = proc.communicate(timeout=5)[1].decode()
        if proc.returncode:
            raise RuntimeError(stderr)
        with wave.open(str(target), 'rb') as audio:
            frames, rate = audio.getnframes(), audio.getframerate()
            assert frames > 0, 'Successful exit with empty audio is a failure'
            assert any(audio.readframes(frames)), 'Audio must be non-silent'
        timed = re.search(r'([\d.]+) real\s+([\d.]+) user\s+([\d.]+) sys', stderr)
        rss = int(re.search(r'(\d+)\s+maximum resident set size', stderr)[1])
        client_cpu = float(timed[2])+float(timed[3])
        duration = frames/rate
        record = dict(sample=sample['id'], temperature=temperature, command=command,
                      firstPcmMs=first*1000 if first is not None else None, elapsedMs=elapsed*1000,
                      durationSeconds=duration, rtf=elapsed/duration,
                      clientCpuPercent=client_cpu/elapsed*100,
                      clientAndSpeechServiceCpuPercent=(client_cpu+service_cpu)/elapsed*100,
                      clientPeakRssBytes=rss, observedServicesPeakRssBytes=peak, processes=latest)
        report['runs'].append(record)
        (out/'say.json').write_text(json.dumps(report, indent=2)+'\n')
        print(json.dumps(record), flush=True)
