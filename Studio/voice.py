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
# MDX Kim Vocal 2, stereo at 44100 Hz. Keep 224 hops from each
# 256-frame window so adjacent blocks share context at their edges.
separator=None
def make_separator(gpu=True):
 import os
 for folder in ('vocal-dml','vocal-runtime'):
  path=os.path.abspath('models/'+folder)
  if path not in sys.path:sys.path.append(path)
 import onnxruntime as ort
 config=ort.SessionOptions()
 config.intra_op_num_threads=4
 model='models/Kim_Vocal_2.onnx'
 if gpu and 'DmlExecutionProvider' in ort.get_available_providers():
  config.enable_mem_pattern=False
  # Windows can enumerate the integrated GPU first on hybrid laptops.
  for index in ([1,0] if os.path.isfile('models/vocal-dml/adapter1') else [0]):
   try:
    session=ort.InferenceSession(model,config,providers=[('DmlExecutionProvider',{'device_id':str(index)}),'CPUExecutionProvider'])
    if session.get_providers()[0]=='DmlExecutionProvider':return session
   except Exception as e:print('DirectML:',e,file=sys.stderr)
 config.enable_mem_pattern=True
 return ort.InferenceSession(model,config,providers=['CPUExecutionProvider'])

def vocal_frames(raw,force=False):
 global separator
 hop,nfft=1024,7680
 x=np.frombuffer(raw,'<i2').reshape(2,255*hop).astype('f')/32768
 body=x[:,16*hop:240*hop].mean(axis=0)
 if not np.any(body):return dict(frames=[[0,'MBP']]*224,music=False)
 samples=np.interp(np.arange(0,len(body),44100/16000),np.arange(len(body)),body).astype('f')
 scores=[]
 for pos in np.linspace(0,len(samples)-15600,6,dtype=int):
  net.set_tensor(inp,samples[pos:pos+15600]);net.invoke()
  scores.append(net.get_tensor(out)[0])
 scores=np.array(scores)
 music=bool(np.max(scores[:,132:134])>.12 or np.max(scores[:,24:33])>.10)
 if not force and not music and np.max(scores[:,:6])>.45:
  return dict(frames=None,music=False)
 if separator is None:separator=make_separator()
 window=np.hanning(nfft+1)[:-1].astype('f')
 padded=np.pad(x,((0,0),(nfft//2,nfft//2)))
 chunks=np.lib.stride_tricks.sliding_window_view(padded,nfft,axis=1)[:,::hop]
 spec=np.fft.rfft(chunks*window,axis=-1)[:,:,:3072].astype('complex64')
 spec[:,:,:3]=0
 data=np.stack([spec.real,spec.imag],axis=1).reshape(1,4,256,3072).transpose(0,1,3,2)
 def infer():
  prediction=separator.run(None,{separator.get_inputs()[0].name:np.ascontiguousarray(data)})[0]
  if not np.isfinite(prediction).all():raise ValueError('Ungültige Stimmwerte')
  return prediction
 try:prediction=infer()
 except Exception:
  if separator.get_providers()[0]=='CPUExecutionProvider':raise
  separator=make_separator(False)
  prediction=infer()
 # Parseval energy from the separated spectrum. Never export or replay the stem.
 def power(a):
  return np.sum(a[0,:,:,16:240]**2,axis=0).T/(nfft*np.sum(window**2))
 vocals=power(prediction)
 rms=np.sqrt(vocals.sum(axis=1))
 ratio=rms/(np.sqrt(power(data).sum(axis=1))+1e-6)
 rms*=np.clip((ratio-.055)/.13,0,1)
 # Suppress narrow test tones and broadband noise which can bleed into MDX.
 total=vocals.sum(axis=1)+1e-12
 peak=vocals.argmax(axis=1)[:,None]
 pure=(vocals*(abs(np.arange(3072)-peak)<=3)).sum(axis=1)/total
 flat=np.exp(np.log(vocals[:,:1000]+1e-14).mean(axis=1))/(vocals[:,:1000].mean(axis=1)+1e-14)
 rms[(pure>.985)|(flat>.24)]=0
 def band(lo,hi):
  return np.sqrt(vocals[:,round(lo*nfft/44100):round(hi*nfft/44100)].mean(axis=1))
 bass,mid,high,hiss=[band(*pair) for pair in [(120,450),(450,950),(1600,3200),(4300,8000)]]
 shapes=np.select([hiss>mid*.62,high>mid*.92,mid>bass*1.17,high>mid*.43,mid<bass*.22],['SZ','I','AA','E','U'],'O')
 return dict(music=music,engine='GPU' if separator.get_providers()[0]=='DmlExecutionProvider' else 'CPU',
             frames=[[round(float(v),5),str(shape)] for v,shape in zip(rms,shapes)])

if __name__=='__main__':
 reset();send(ready=True)
 for line in sys.stdin:
  try:
   p=json.loads(line)
   if 'scan' in p:
    try:send(scan=p['scan'],**vocal_frames(base64.b64decode(p['pcm']),p.get('force',False)))
    except Exception as e:send(scan=p['scan'],failed=str(e))
   elif p.get("reset"):reset()
   elif p.get("end"):send(id=p['id'],words=json.loads(rec.FinalResult()).get('text',''),final=True)
   else:send(id=p['id'],**analyse(base64.b64decode(p['pcm'])))
  except Exception as e:send(error=str(e))
