"""Offline integration checks. Run with python test_studio.py."""
import io,json,os,sys,tempfile,time,unittest,zipfile,base64
from unittest.mock import patch
tmp=tempfile.TemporaryDirectory()
os.environ['RIDGELINE_HOME']=tmp.name
import server as app
from server import api

def simulated(route,payload=None,job=None,callback=None,method=None):
    if route in ('tags','ps'):
        return {'models':[dict(name=t,size=5000000000,context_length=16384,size_vram=2000000000)
                          for t in ['qwen3:8b','deepseek-r1:7b']]}
    if route=='pull':
        callback(dict(status='pulling',digest='test',total=100,completed=40))
        return {'status':'success'}
    if route=='embed':return dict(embeddings=[[1,0] for x in payload['input']])
    if route!='chat':return {}
    text='This is an offline integration test.'
    if 'format' in payload:
        text=json.dumps(dict(files=[dict(path='index.html',content='<title>Hello</title>')]))
    callback(dict(message={'content':text}))
    return dict(done=True,done_reason='stop',eval_count=25,eval_duration=1000000000,prompt_eval_count=200)

def wait(x):
    for _ in range(300):
        state=api(dict(op='job',id=x['job']))
        if state.get('finished'):return state
        time.sleep(.01)
    raise TimeoutError()

class Studio(unittest.TestCase):
    def test_projects(self):
        d=api(dict(op='create',project='Alpha'))
        first=api(dict(op='save',project='Alpha',hash=d['hash'],files={'src/code.py':'n=1'}))
        with self.assertRaises(ValueError):app.save('Alpha',{'src/code.py':'n=3'},d['hash'],'stale')
        second=app.save('Alpha',{'src/code.py':'n=2','index.html':'<title>OK</title>'},first['hash'],'second')
        before=app.restore('Alpha',second['history'][0]['id'],second['hash'])
        self.assertEqual(before['files'],first['files'])
        raw=base64.b64decode(api(dict(op='archive',project='Alpha')))
        with zipfile.ZipFile(io.BytesIO(raw)) as z:self.assertEqual(z.read('Alpha/src/code.py'),b'n=1')

    def test_paths(self):
        for bad in ['../name','CON','C:/a','.git','Fake/x']:
            with self.assertRaises(ValueError):app.folder(bad,True)
        d=api(dict(op='create',project='Guard'))
        for path in ['../test.py','a/.git/setup.py','CON.py','/home/test.py','d\\b.js']:
            with self.assertRaises(ValueError):app.save('Guard',{path:'sample'},d['hash'],'bad')
        with self.assertRaises(ValueError):app.ws.parse_files('{"files":{"code as path":"hi"}}')

    @patch('server.ollama',simulated)
    def test_team_and_memory(self):
        api(dict(op='create',project='Beta'))
        api(dict(op='memory',value=dict(project='Beta',text='Use HTML')))
        params=dict(op='run',model='qwen3:8b',project='Beta',cfg={'embed':'embed:latest'})
        for mode in ['Build','Chat','Debug','Review','Plan']:
            run=api(dict(**params,mode=mode,task="Test\nmultiple lines"))
            state=wait(run)
            self.assertEqual(state['status'],'done',state)
            self.assertEqual(app.project('Beta')['files'],{})
            msg=api(dict(op='chat',id=run['chat']))['messages'][-1]
            if mode in ('Build','Debug'):self.assertIn('index.html',msg['proposal']['files'])
        self.assertEqual(wait(api(dict(op='pull',model='qwen3:8b')))['status'],'done')
        r=wait(api(dict(op='benchmark',model='qwen3:8b',sizes=[8192,16384,32768],checks=True)))
        self.assertEqual(r['status'],'done')
        self.assertEqual(len(app.items('bench')),3)

    def test_recovery(self):
        job=app.Job(dict(op='load',model='qwen3:8b'))
        job.stop();job.run()
        self.assertEqual(job.state['status'],'stopped')
        with patch('server.ollama',side_effect=RuntimeError('Ollama unavailable')):
            self.assertFalse(app.status()['online'])
            job=wait(api(dict(op='run',mode='Chat',task='Hello',model='qwen3:8b')))
            self.assertEqual(job['status'],'failed')

    def test_import(self):
        files={'src/a.html':'<h1>Hi</h1>'}
        self.assertEqual(api(dict(op='import',project='Gamma',files=files))['files'],files)
        with self.assertRaises(ValueError):api(dict(op='import',project='Other',files={'../file.py':'oops'}))

    def test_catalog(self):
        p=app.services.Catalog()
        p.feed('<a href="/library/qwen3">Qwen</a><a href="/library/wrong/path">No</a>')
        self.assertEqual(p.names,{'qwen3:latest'})

def tearDownModule():
    app.db.close()
    tmp.cleanup()

if __name__=='__main__':unittest.main(verbosity=2)
