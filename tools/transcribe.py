#!/root/vosk-env/bin/python
"""transcribe.py — sovereign ears (plan 63 E14): Vosk small-en model, fully offline.
Usage: transcribe.py <wav 16k mono s16le>  -> prints JSON {"text": ...}
Called by server/services/transcribe.js; model at /root/vosk-model (68MB, on OUR disk).
"""
import sys, json, wave
from vosk import Model, KaldiRecognizer, SetLogLevel

SetLogLevel(-1)

def main():
    wav_path = sys.argv[1]
    wf = wave.open(wav_path, 'rb')
    if wf.getnchannels() != 1 or wf.getsampwidth() != 2:
        print(json.dumps({"error": "need 16k mono s16le wav"})); return
    model = Model('/root/vosk-model')
    rec = KaldiRecognizer(model, wf.getframerate())
    text = []
    while True:
        data = wf.readframes(4000)
        if len(data) == 0:
            break
        if rec.AcceptWaveform(data):
            r = json.loads(rec.Result())
            if r.get('text'):
                text.append(r['text'])
    r = json.loads(rec.FinalResult())
    if r.get('text'):
        text.append(r['text'])
    print(json.dumps({"text": ' '.join(text).strip()}))

if __name__ == '__main__':
    main()
