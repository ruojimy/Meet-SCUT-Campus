"""Meet SCUT: local, single-user campus call service."""
import argparse
import functools
import json
import mimetypes
from pathlib import Path
import re
import threading
import traceback
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import guide

HERE = Path(__file__).resolve().parent
WEB = HERE / "web"
CARDS = {i["id"]:i for i in guide.cards()}
import hashlib
import struct
import speech
import articulation
import face8
try:
    import brain
except ImportError:
    brain=None

def state():
    return brain.state() if brain else dict(ready=False,semantic=False,model='',loading=False,error='No local model')

def ask(q,history,fast=False):
    if brain:
        try:
            return brain.ask(q,history,fast=fast)
        except Exception:
            traceback.print_exc()
    return dict(guide.answer(q,history),fallback=True)

def audio_path(text):
    return HERE/"narration"/(hashlib.sha256(text.encode()).hexdigest()[:20]+".wav")

@functools.lru_cache(maxsize=70)
def synthesize(text):
    path=audio_path(text)
    return path.read_bytes() if path.is_file() else speech.speak(text)

@functools.lru_cache(maxsize=32)
def voice(text):
    wav=synthesize(text)
    motion=articulation.analyze(wav,text)
    try:
        motion["face8"]=face8.generate(wav,text,motion["frames"])
    except Exception:
        traceback.print_exc()  # Keep the legacy audio and jaw controls on failure.
    meta=json.dumps(motion,ensure_ascii=False,separators=(',',':')).encode()
    return struct.pack("<I",len(meta))+meta+wav


class Handler(BaseHTTPRequestHandler):
    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            # A page navigation can also interrupt large GETs, e.g. the 3-D volume.
            self.close_connection=True
    def log_message(self,*args):
        pass
    def send(self,status,data,mime="application/json; charset=utf-8"):
        if not isinstance(data,bytes):
            data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","private,max-age=3600" if mime.startswith("image/") else "no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Security-Policy","default-src 'self'; img-src 'self' https://*.scut.edu.cn; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'")
        self.end_headers()
        self.wfile.write(data)
    def allowed(self):
        host=f"127.0.0.1:{self.server.server_port}"
        return self.headers.get("Host")==host and self.headers.get("Origin","http://"+host)=="http://"+host
    def do_GET(self):
        if not self.allowed(): return self.send(403,{})
        path=urllib.parse.urlsplit(self.path).path
        if path=="/api/start":
            catalog = [{"id":i["id"], "q":i["question"], "scene":i["scene"]}
                       for i in CARDS.values() if i["url"]]
            return self.send(200,dict(hello=CARDS["hello"],catalog=catalog,local=state(),
                                      photos=[p.stem for p in (WEB/"photos").glob("*.jpg")]))
        if path=="/api/state":return self.send(200,state())
        if path=="/": path="/index.html"
        walk_asset = re.fullmatch(r"/walk/(?:[a-z]+\.js|walk\.css|(?:wushan|town|international)\.json|THREE-LICENSE\.txt|xiaohua\.glb|surfaces/clouds\.hdr|surfaces/[a-z_0-9]+\.jpg)",path)
        if walk_asset or re.fullmatch(r"/(index\.html|(?:app|mic|worklet|live|explore|panorama|practice|dialogue)\.js|(?:actor|face8)\.bin|(?:ui|explore)\.css|(?:scenes|landmarks)\.json|xiaohua\.png|frames/[012]-\d{1,3}\.webp|(?:panos|photos)/[a-z_]+\.jpg|[a-z]+\.svg)",path):
            file=WEB/path[1:]
            if file.is_file():
                types={".js":"text/javascript",".webp":"image/webp",".svg":"image/svg+xml",".glb":"model/gltf-binary",".hdr":"image/vnd.radiance"}
                mime=types.get(file.suffix) or mimetypes.guess_type(str(file))[0] or "application/octet-stream"
                return self.send(200,file.read_bytes(),mime)
        return self.send(404,{})
    def do_POST(self):
        if not self.allowed():return self.send(403,{})
        try:
            size=int(self.headers["Content-Length"])
            if not (0<size<=1100000):return self.send(413,{})
            raw=self.rfile.read(size)
            if self.path=="/api/hear":
                import speech
                return self.send(200,{"text":speech.listen(raw)})
            if self.headers.get_content_type()!="application/json":return self.send(415,{})
            data=json.loads(raw)
            if not isinstance(data,dict):return self.send(400,{})
            text=str(data.get("text","")).strip()
            if self.path=="/api/chat":
                if data.get('id') in CARDS:return self.send(200,CARDS[data["id"]])
                if not (0<len(text)<=240):return self.send(400,{})
                history=[{"role":i["role"],"content":str(i["content"])[:240]} for i in data.get("history",[])[-10:] if isinstance(i,dict) and i.get("role") in ("user","assistant") and i.get("content")]
                return self.send(200,ask(text,history,fast=data.get("voice") is True))
            if 0<len(text)<=240:
                if self.path=="/api/speak":
                    return self.send(200,synthesize(text),"audio/wav")
                if self.path=="/api/voice":
                    return self.send(200,voice(text),"application/octet-stream")
            self.send(404,{})
        except ConnectionError:  # interrupted voice fetches also raise WinError 10053
            pass
        except (ValueError,KeyError,TypeError):
            self.send(400,{"error":"输入数据格式有误"})
        except Exception:
            traceback.print_exc()
            self.send(500,{"error":"本地服务暂时不可用"})

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--port",type=int,default=0)
    p.add_argument("--no-browser",action="store_true")
    p.add_argument("--walk",action="store_true",help="Open the 3D campus tour")
    args=p.parse_args()
    with ThreadingHTTPServer(("127.0.0.1",args.port),Handler) as http:
        url=f"http://127.0.0.1:{http.server_port}/"
        print(f"Meet SCUT   {url}\nKeep this window open. Press Ctrl+C to quit.",flush=True)
        def warmup():
            import speech
            speech.preload()
        threading.Thread(target=warmup,daemon=True).start()
        if brain:threading.Thread(target=brain.preload,daemon=True).start()
        if not args.no_browser:webbrowser.open(url+("?walk=wushan" if args.walk else ""))
        try:http.serve_forever()
        except KeyboardInterrupt:pass
