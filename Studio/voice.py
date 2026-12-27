import json,sys,base64
import numpy as np
from vosk import Model,KaldiRecognizer,SetLogLevel
from ai_edge_litert.interpreter import Interpreter
SetLogLevel(-1)
de=Model("models/vosk-model-small-de-0.15")
net=Interpreter(model_path='models/yamnet.tflite',num_threads=2)
net.allocate_tensors()
inp=net.get_input_details()[0]['index']
out=net.get_output_details()[0]['index']
def send(**result):print(json.dumps(result),flush=True)
def reset():
 global rec,buf,since
 rec=KaldiRecognizer(de,16000)
 buf=np.zeros(15600,np.float32)
 since=0
def analyse(raw):
 global buf,since
 audio=np.frombuffer(raw,'<i2').astype('float32')/32768
 buf=np.concatenate((buf,audio))[-15600:]
 since+=len(audio)
 final=rec.AcceptWaveform(raw)
 r=json.loads(rec.Result() if final else rec.PartialResult())
 result=dict(words=r.get('text',r.get('partial','')),final=bool(final))
 if since>=3200:
  since=0
  net.set_tensor(inp,buf);net.invoke()
  s=net.get_tensor(out)[0]
  result.update(laugh=float(max(s[13:19])),speech=float(max(s[:6])))
 return result
if __name__=='__main__':
 reset();send(ready=True)
 for line in sys.stdin:
  try:
   p=json.loads(line)
   if p.get("reset"):reset()
   elif p.get("end"):send(id=p['id'],words=json.loads(rec.FinalResult()).get('text',''),final=True)
   else:send(id=p['id'],**analyse(base64.b64decode(p['pcm'])))
  except Exception as e:send(error=str(e))
