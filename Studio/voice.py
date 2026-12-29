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
 # Reconstruct the continuous mono vocal signal by weighted overlap-add.
 # The MDX context on either side keeps the analysis centred at block edges.
 phase=prediction[0].reshape(2,2,3072,256).mean(axis=0)
 waves=np.fft.irfft((phase[0]+1j*phase[1]).T,n=nfft,axis=1)
 stem=np.zeros(x.shape[1]+nfft)
 for i,w in enumerate(waves):
  stem[i*hop:i*hop+nfft]+=w*window
 stem=stem[nfft//2:nfft//2+x.shape[1]]*(hop/np.sum(window**2))
 centers=np.arange(16,240)*hop
 def windows(signal,size):
  return np.lib.stride_tricks.sliding_window_view(signal,size)[centers-size//2]
 def energy(signal,size):
  power=np.r_[0.,np.cumsum(np.square(signal,dtype=np.float64))]
  return np.sqrt(np.maximum(0,(power[centers+size//2]-power[centers-size//2])/size))
 # Require sustained separation from the backing track. A single loud guitar
 # transient is insufficient. Use the mix only as the reference for rejection.
 rms=energy(stem,8*hop)
 reference=np.sqrt((energy(x[0],8*hop)**2+energy(x[1],8*hop)**2)*.5)
 ratio=rms/(reference+1e-6)
 # Recheck uncertain passages with the speech/singing classifier on vocals.
 confidence=np.zeros(len(rms))
 if np.any((ratio>.12)&(ratio<.4)):
  offsets=np.arange(15600)*44100/16000
  positions=np.arange(0,len(stem)-offsets[-1],11*hop,dtype=int)
  idx=np.arange(len(stem))
  scores=[]
  for start in positions:
   clip=np.interp(start+offsets,idx,stem).astype('f')
   net.set_tensor(inp,clip);net.invoke()
   row=net.get_tensor(out)[0]
   scores.append(max(row[:13].max(),row[24:33].max()))
  confidence=np.interp(centers,positions+offsets[-1]/2,scores)
 support=np.clip((confidence-.28)/.42,0,1)
 gate=np.clip((ratio-.26+.14*support)/.15,0,1)
 gate=gate*gate*(3-2*gate)
 # Retain short consonants flanked by clear vocals, reject isolated leakage.
 padded=np.pad(gate,2,mode='edge')
 gate=np.median(np.lib.stride_tricks.sliding_window_view(padded,5),axis=1)
 # Drop brief low-confidence remnants away from a vocal phrase.
 nearby=np.lib.stride_tricks.sliding_window_view(np.pad(gate,5,mode='edge'),11)
 gate[(nearby.max(axis=1)<.55)&((nearby>.1).sum(axis=1)<5)&(support<.1)]=0
 short=windows(stem,1536)
 spectrum=np.abs(np.fft.rfft(short*np.hanning(1536),axis=1))**2
 peak=spectrum.argmax(axis=1)[:,None]
 pure=(spectrum*(abs(np.arange(spectrum.shape[1])-peak)<=1)).sum(axis=1)/(spectrum.sum(axis=1)+1e-12)
 flat=np.exp(np.log(spectrum[:,:200]+1e-14).mean(axis=1))/(spectrum[:,:200].mean(axis=1)+1e-14)
 gate[(pure>.985)|(flat>.4)]=0
 rms*=gate
 short_rms=energy(stem,hop)*gate
 edges=[85,340,530,780,1150,1650,2400,3500,5000,8500]
 bands=np.stack([np.sqrt(spectrum[:,round(l*1536/44100):round(h*1536/44100)].mean(axis=1)) for l,h in zip(edges,edges[1:])],axis=1)
 packed=np.rint(255*bands/(bands.max(axis=1,keepdims=True)+1e-9)).astype(int)
 # Retain the coarse label for compatibility with the frame format.
 bass,mid,high,hiss=bands[:,0],bands[:,2],bands[:,5],bands[:,8]
 shapes=np.select([short_rms<.009,hiss>mid*.62,high>mid*.92,mid>bass*1.17,high>mid*.43,mid<bass*.22],['MBP','SZ','I','AA','E','U'],'O')
 return dict(music=music,engine='GPU' if separator.get_providers()[0]=='DmlExecutionProvider' else 'CPU',
             frames=[[round(float(v),5),str(shape),round(float(short_rms[i]),5),*packed[i].tolist()] for i,(v,shape) in enumerate(zip(rms,shapes))])

def emotion_features(raw):
 # Separate recognizer state preserves a simultaneous microphone session.
 pcm=np.frombuffer(raw,'<i2')
 if pcm.size>16000*24: raise ValueError("Abschnitt zu lang")
 words=KaldiRecognizer(de,16000)
 words.SetWords(True)
 segments=[]
 for i in range(0,len(raw),8000):
  if words.AcceptWaveform(raw[i:i+8000]):
   segments.extend(json.loads(words.Result()).get("result",[]))
 segments.extend(json.loads(words.FinalResult()).get("result",[]))
 values=[]
 for i in range(0,len(pcm),8000):
  data=np.zeros(15600,dtype=np.float32)
  section=pcm[i:i+15600]
  data[:len(section)]=section.astype(np.float32)/32768
  net.set_tensor(inp,data);net.invoke()
  logits=net.get_tensor(out)[0]
  values.append([float(x) for x in logits[271:277]])
 return dict(words=[dict(time=w["start"],word=w["word"]) for w in segments if w["conf"]>.48],
             scores=np.mean(values,axis=0).tolist() if values else [0]*6)

if __name__=='__main__':
 reset();send(ready=True)
 for line in sys.stdin:
  try:
   p=json.loads(line)
   if 'scan' in p and p.get('film'):
    try:send(scan=p['scan'],**emotion_features(base64.b64decode(p['pcm'])))
    except Exception as e:send(scan=p['scan'],failed=str(e))
   elif 'scan' in p:
    try:send(scan=p['scan'],**vocal_frames(base64.b64decode(p['pcm']),p.get('force',False)))
    except Exception as e:send(scan=p['scan'],failed=str(e))
   elif p.get("reset"):reset()
   elif p.get("end"):send(id=p['id'],words=json.loads(rec.FinalResult()).get('text',''),final=True)
   else:send(id=p['id'],**analyse(base64.b64decode(p['pcm'])))
  except Exception as e:send(error=str(e))
