"""Turns the Claude artifact version of the page (argv[1]) into the standalone tablet app (argv[2]).
Changes: loads ai.js (your own API keys), adds the AI settings box, installs as an app (manifest + service worker)."""
import sys
src, out = sys.argv[1], sys.argv[2]
s = open(src).read()
def rep(a, b):
    global s
    assert a in s, a[:80]
    s = s.replace(a, b, 1)

rep('<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n<link rel="manifest" href="manifest.json">\n<meta name="theme-color" content="#25262c">\n<link rel="icon" href="icons/icon-192.png">\n<link rel="apple-touch-icon" href="icons/icon-192.png">')
rep('Claude reads everything off them.', 'The AI reads everything off them.')
rep('<h3>Use ChatGPT, Grok or Gemini instead</h3>', '<h3>Or use an AI app (no key needed)</h3>')
rep("Claude is not available in this view. Use Copy prompt for ChatGPT or Grok below.", "Add an API key in My settings, or use Copy prompt below.")
rep("applyAnswer(out.text,out.sources,'Claude');", "applyAnswer(out.text,out.sources,out.by||'AI');")

# AI settings box at the top of My settings
rep('<details class="box"><summary>My settings <span class="mut sm">labor rate, profit, deal rules</span></summary>',
    '''<details class="box" id="setBox"><summary>My settings <span class="mut sm">AI, labor rate, profit, deal rules</span></summary>
  <div class="box" style="margin-top:14px">
    <h3>AI</h3>
    <label for="aiProv" style="margin-top:10px">Which AI does the work</label>
    <select id="aiProv"><option value="gemini">Gemini (free tier)</option><option value="claude">Claude</option><option value="openai">ChatGPT</option><option value="grok">Grok</option></select>
    <div style="margin-top:10px"><label for="aiKey">API key</label><input id="aiKey" type="password" autocomplete="off" spellcheck="false" placeholder="Paste your key"></div>
    <p class="note"><a id="aiLink" href="https://aistudio.google.com/apikey" style="color:var(--acc2)">Get a key</a> · saved on this device only</p>
    <div style="margin-top:10px"><label for="aiModel">Model</label><input id="aiModel" autocomplete="off" spellcheck="false"></div>
    <button id="aiTest" style="margin-top:12px">Test it</button>
    <p class="note" id="aiTestNote"></p>
  </div>''')

# replace the artifact's Claude hookup with the app's own AI
i = s.index("(async()=>{try{sample=await window.claude?.use?.('sample');")
j = s.index("})();", i) + len("})();")
s = s[:i] + r'''function aiForm(){const c=AIConfig.load(),id=$('aiProv').value,P=AIConfig.PROVIDERS[id];
 $('aiKey').value=(c.keys||{})[id]||'';$('aiModel').value=(c.models||{})[id]||P.model;$('aiLink').href=P.keyUrl;$('aiLink').textContent='Get a '+P.label+' key'}
function aiSave(){const c=AIConfig.load(),id=$('aiProv').value;c.provider=id;c.keys={...(c.keys||{}),[id]:$('aiKey').value.trim()};c.models={...(c.models||{}),[id]:$('aiModel').value.trim()||AIConfig.PROVIDERS[id].model};AIConfig.save(c);aiStatus()}
async function aiStatus(){lim=await sample.limits();const c=sample.current();
 $('fWeb').disabled=!lim.webSearch;if(!lim.webSearch)$('fWeb').checked=false;
 $('aiNote').textContent=!lim.ready?`Add your ${c.label} API key in My settings to start.`:`Using ${c.label}${lim.webSearch?'':' (no live lookups with this one)'}.`}
sample=makeAI();
$('aiProv').value=AIConfig.load().provider;aiForm();
$('aiProv').addEventListener('change',()=>{const c=AIConfig.load();c.provider=$('aiProv').value;AIConfig.save(c);aiForm();aiStatus()});
for(const id of['aiKey','aiModel'])$(id).addEventListener('input',e=>{e.stopPropagation();aiSave()},true);
$('aiTest').onclick=async()=>{$('aiTest').disabled=true;$('aiTestNote').textContent='Testing…';try{const r=await sample('Reply with only the word OK.');$('aiTestNote').textContent='Working: '+r.by+' answered “'+r.text.trim().slice(0,40)+'”.'}catch(e){$('aiTestNote').textContent=e.message}$('aiTest').disabled=false};
aiStatus().then(()=>{if(!lim.ready){$('setBox').open=true}});
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));''' + s[j:]

rep('<script>\n{\nconst $=i=>document.getElementById(i);', '<script src="ai.js"></script>\n<script>\n{\nconst $=i=>document.getElementById(i);')
open(out, 'w').write(s)
print('ok')
