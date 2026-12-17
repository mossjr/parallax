# Runs inside the browser_exec harness (helpers js, cdp, goto_url pre-imported). Usage: exec(open(this).read()); show(run('lines','globe','out.json'))
# SC is the scratch dir that holds px-wt. Port 5190 serves the pinned build. See docs/BUGS.md PX-14 for how the numbers are read.

import time, json, os
SC=os.path.expanduser(os.environ["QA_SCRATCH"])  # directory that holds px-wt and receives the JSON results; set it before exec
MEASURE="\n".join(l for l in open(SC+"px-wt/scripts/earth-color-measure.js").read().split("\n") if not l.startswith("//"))
def run(style, model, out, url="#/demo/star-trails"):
    ensure_real_tab(); cdp('Page.enable'); cdp('Page.bringToFront')
    cdp('Emulation.setDeviceMetricsOverride', width=800, height=600, deviceScaleFactor=1, mobile=False)
    goto_url("http://localhost:5190/?perf=off"); wait_for_load(); js("localStorage.clear(); localStorage.setItem('parallax:sound-tip:v1','1')")
    goto_url("http://localhost:5190/?perf=off"+url); wait_for_load(); time.sleep(6)
    js("window.__parallax.state.set({view:'outside',model:%s})"%json.dumps(model)); time.sleep(4)
    js("window.__parallax.stage.earth.setMapStyle(%s,0)"%json.dumps(style)); time.sleep(3 if style=="satellite" else 1)
    DR=[(0,0),(160,0),(320,0),(480,0),(0,120),(0,-120),(220,120),(330,-120)]
    res=[]
    for i,(dx,dy) in enumerate(DR):
        js("(()=>{const s=window.__parallax.stage; s.cam.jumpTo({lat:51.5,lon:-0.13}, s.cam.D, 0.35)})()"); time.sleep(1.2)
        x0,y0=250,330
        cdp('Input.dispatchMouseEvent',type='mouseMoved',x=x0,y=y0); cdp('Input.dispatchMouseEvent',type='mousePressed',x=x0,y=y0,button='left',clickCount=1)
        for k in range(1,11): cdp('Input.dispatchMouseEvent',type='mouseMoved',x=x0+dx*k/10,y=y0+dy*k/10,button='left',buttons=1); time.sleep(0.02)
        cdp('Input.dispatchMouseEvent',type='mouseReleased',x=x0+dx,y=y0+dy,button='left',clickCount=1); time.sleep(1.3)
        m=js(MEASURE); m.update(style=style,model=model,pose=i,drag=[dx,dy],camdir=js("window.__parallax.stage.cam.camera.position.clone().normalize().toArray().map(x=>+x.toFixed(2))"),mode=js("window.__parallax.stage.cam.mode")); res.append(m)
    json.dump(res,open(SC+out,"w")); return res
def show(r):
    for x in r: print(x['style'][:4],x['model'],x['pose'],x['camdir'],"n=%d sat %.3f luma %.3f clip %.1f%% dark %.1f%% | GAIN %.3f satRatio %.3f"%(x['n'],x['sat'],x['luma'],x['clipPct'],x['darkPct'],x['gainLin'],x['satRatio']))
