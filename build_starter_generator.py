import csv, io, json, urllib.request, datetime, pathlib

BASE = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/"
FILES = ["pokemon.csv", "pokemon_species.csv", "pokemon_types.csv", "pokemon_stats.csv", "pokemon_forms.csv"]

def read_csv(filename):
    req = urllib.request.Request(BASE + filename, headers={"User-Agent": "PokemonStarterGenerator/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return list(csv.DictReader(io.StringIO(r.read().decode("utf-8"))))

def main():
    print("Downloading official PokéAPI CSV data (one-time setup)...")
    pokemon_rows, species_rows, type_rows, stat_rows, form_rows = [read_csv(f) for f in FILES]
    pokemon = {int(x["id"]): x for x in pokemon_rows}
    species = {int(x["id"]): x for x in species_rows}
    type_ids = {1:"normal",2:"fighting",3:"flying",4:"poison",5:"ground",6:"rock",7:"bug",8:"ghost",9:"steel",10:"fire",11:"water",12:"grass",13:"electric",14:"psychic",15:"ice",16:"dragon",17:"dark",18:"fairy"}
    types = {}
    for r in type_rows: types.setdefault(int(r["pokemon_id"]), []).append(type_ids[int(r["type_id"])])
    bst = {}
    for r in stat_rows: bst[int(r["pokemon_id"])] = bst.get(int(r["pokemon_id"]), 0) + int(r["base_stat"])
    forms = {int(r["pokemon_id"]):r for r in form_rows}
    regional = {"alola","galar","hisui","paldea"}
    mons = []
    for pid,p in pokemon.items():
        form = forms.get(pid,{})
        form_name = (form.get("form_identifier") or "").lower()
        default = p["is_default"] == "1"
        if not (default or form_name in regional): continue
        mons.append({"id":pid,"sid":int(p["species_id"]),"name":p["identifier"],
                     "form":"default" if default else form_name,
                     "types":types.get(pid,[]),"bst":bst.get(pid,0)})
    fams={}
    for sid,s in species.items():
        cid=int(s["evolution_chain_id"] or sid)
        f=fams.setdefault(cid,{"id":cid,"species":[],"legendary":False,"mythical":False})
        f["species"].append(sid)
        f["legendary"] |= s["is_legendary"]=="1"
        f["mythical"] |= s["is_mythical"]=="1"
    children={}
    for sid,s in species.items():
        parent=int(s["evolves_from_species_id"]) if s["evolves_from_species_id"] else None
        if parent: children.setdefault(parent,[]).append(sid)
    def paths(root):
        result=[]
        def walk(n,path):
            kids=children.get(n,[])
            if not kids: result.append(path+[n])
            else:
                for k in kids: walk(k,path+[n])
        walk(root,[])
        return result
    for f in fams.values():
        roots=[sid for sid in f["species"] if not species[sid]["evolves_from_species_id"]]
        f["paths"]=[p for root in roots for p in paths(root)]
    payload={"generated":datetime.date.today().isoformat(),"speciesCount":len(species),
             "pokemon":mons,"families":list(fams.values()),"typeNames":list(type_ids.values())}
    page=HTML.replace("__DATA__",json.dumps(payload,separators=(",",":")))
    out=pathlib.Path(__file__).with_name("starter_generator.html")
    out.write_text(page,encoding="utf-8")
    print("Created",out,"(%.0f KB)"%(out.stat().st_size/1024))
    print("Open starter_generator.html. It runs without network access.")

HTML = r'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pokémon Starter Generator</title>
<style>
:root{color-scheme:dark;--bg:#111318;--panel:#1b1e26;--line:#353a46;--muted:#a7afbd;--accent:#4c8df6;--text:#f4f5f7}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 system-ui,Segoe UI,sans-serif}main{max-width:1050px;margin:auto;padding:28px 18px 60px}h1{font-size:27px;margin:0}h2{font-size:18px;margin:0 0 12px}.sub,.muted{color:var(--muted)}.sub{margin:5px 0 22px}.panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:17px;margin:14px 0}.row{display:flex;gap:14px;flex-wrap:wrap;align-items:center}.field{flex:1;min-width:220px}label{display:block;font-weight:650;margin-bottom:7px}select,input{width:100%;padding:10px;border-radius:8px;border:1px solid var(--line);background:#11151d;color:var(--text)}input[type=range]{padding:0;accent-color:var(--accent)}button{background:var(--accent);color:white;border:0;border-radius:9px;padding:11px 16px;font-weight:700;cursor:pointer}button.secondary{background:#303746}button:disabled{opacity:.5;cursor:wait}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.stat{background:#11151d;padding:12px;border-radius:9px}.stat strong{display:block;font-size:22px}.bars{display:grid;gap:7px}.barrow{display:grid;grid-template-columns:80px 1fr 58px;gap:9px;align-items:center;font-size:12px}.bar{height:8px;background:#353a46;border-radius:8px;overflow:hidden}.bar>i{display:block;height:100%;background:var(--accent)}.trio{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.mon{border:1px solid var(--line);border-radius:11px;padding:12px;text-align:center;min-width:0}.mon .name{font-weight:750}.evo{display:flex;align-items:center;justify-content:center;gap:7px;flex-wrap:wrap;margin:9px 0}.stage{font-size:12px;background:#11151d;padding:7px;border-radius:8px}.tag{display:inline-block;border:1px solid var(--line);border-radius:20px;padding:2px 8px;font-size:11px;margin:2px}.tiny{font-size:12px}.hidden{display:none}.note{font-size:12px;color:var(--muted)}@media(max-width:650px){.trio{grid-template-columns:1fr}.stats{grid-template-columns:1fr 1fr}.barrow{grid-template-columns:65px 1fr 48px}}
</style></head><body><main><h1>Procedural Pokémon Starter Generator</h1><div class="sub">Offline starter selection · PokéAPI dataset · <span id="version"></span></div>
<section class="panel"><h2>Region configuration</h2><div class="row"><div class="field"><label>Regional exclusion target: <b id="targetVal">300</b> Pokémon</label><input id="target" type="range" min="150" max="500" step="10" value="300"></div><div class="field"><label>Evolution structure</label><select id="stages"><option value="both">Compare 2-stage and 3-stage trios</option><option value="2">Two-stage trio only</option><option value="3">Three-stage trio only</option></select></div><div class="field"><label>Selection method</label><select id="method"><option value="random">Random compatible trio</option><option value="best">Most homogeneous trio</option></select></div></div><p class="note">Exclusions are complete evolutionary families; the actual count may exceed the target. Regional forms are included. Cosmetic, Mega, Gigantamax, and battle-only forms are excluded.</p><button id="generate">Generate region and starters</button> <button id="reroll" class="secondary" disabled>Reroll starters (keep region)</button><div id="error" class="note"></div></section>
<div id="region" class="hidden"><section class="panel"><h2>Generated region</h2><div class="stats"><div class="stat"><span class="muted tiny">Excluded species</span><strong id="excluded">—</strong></div><div class="stat"><span class="muted tiny">Excluded families</span><strong id="families">—</strong></div><div class="stat"><span class="muted tiny">Eligible lines</span><strong id="candidates">—</strong></div></div><h2 style="margin-top:18px">Type representation</h2><p class="note">Excluded battle-capable forms ÷ all battle-capable forms of that type. Lower percentages mean greater regional underrepresentation.</p><div class="bars" id="typeBars"></div><p id="preferred" style="font-weight:700;margin-bottom:0"></p></section><section class="panel"><h2>Starter trios</h2><div id="results"></div></section></div><p class="note">PokéAPI dataset build <span id="footver"></span>. No network is needed after this file is generated. Sprites are omitted in this first offline version; names, types, evolution stages, and BST are bundled. The shared type is required at every evolutionary stage. Homogeneity compares the three candidates only; there is no bonus for matching traditional starter BST benchmarks.</p></main>
<script>
const DATA=__DATA__;const $=id=>document.getElementById(id);$("version").textContent=DATA.generated+" · "+DATA.speciesCount+" species";$("footver").textContent=DATA.generated;$("target").oninput=()=>{$("targetVal").textContent=$("target").value};
const names=DATA.typeNames,bySpecies={};for(const p of DATA.pokemon)(bySpecies[p.sid]??=[]).push(p);const families=DATA.families;let current=null;
const pretty=s=>s.replace(/-/g," ").replace(/\b\w/g,c=>c.toUpperCase());
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function buildLines(f){let out=[];for(const path of f.paths){if(path.length!==2&&path.length!==3)continue;const lists=path.map(s=>bySpecies[s]||[]),keys=new Set(["default"]);lists.flat().forEach(p=>{if(p.form!=="default")keys.add(p.form)});for(const key of keys){const stages=lists.map(a=>a.find(p=>p.form===key));if(stages.some(x=>!x))continue;const common=stages.map(p=>new Set(p.types)).reduce((a,b)=>new Set([...a].filter(t=>b.has(t))));if(common.size)out.push({familyId:f.id,stages,stageCount:path.length,types:[...common],form:key})}}return out}
function score(t){const a=t.map(x=>x.stages[0].bst),b=t.map(x=>x.stages.at(-1).bst),r1=Math.max(...a)-Math.min(...a),r2=Math.max(...b)-Math.min(...b),av1=a.reduce((x,y)=>x+y,0)/3,av2=b.reduce((x,y)=>x+y,0)/3,hom=100*Math.max(0,1-.48*r1/65-.52*r2/90);return{r1,r2,av1,av2,hom,score:hom}}
function pick(pool,method){const groups=new Map();pool.forEach(x=>{if(!groups.has(x.familyId))groups.set(x.familyId,[]);groups.get(x.familyId).push(x)});const a=[...groups.values()].map(x=>x[Math.floor(Math.random()*x.length)]);if(a.length<3)return null;if(method!=="best"){const trio=shuffle(a).slice(0,3);return{trio,s:score(trio)}}let best=null;const n=a.length<130?Math.min(250000,a.length**3):150000;for(let i=0;i<n;i++){const trio=shuffle(a).slice(0,3),s=score(trio);if(!best||s.score>best.s.score)best={trio,s}}return best}
function makeRegion(target){const excluded=new Set();let count=0;for(const f of shuffle(families)){if(count>=target)break;excluded.add(f.id);count+=f.species.length}const excludedSpecies=new Set();families.filter(f=>excluded.has(f.id)).forEach(f=>f.species.forEach(s=>excludedSpecies.add(s)));const totals=Object.fromEntries(names.map(t=>[t,0])),seen=Object.fromEntries(names.map(t=>[t,0]));DATA.pokemon.forEach(p=>p.types.forEach(t=>totals[t]++));DATA.pokemon.filter(p=>excludedSpecies.has(p.sid)).forEach(p=>p.types.forEach(t=>seen[t]++));const rates=names.map(type=>({type,total:totals[type],count:seen[type],rate:totals[type]?seen[type]/totals[type]:1})).filter(x=>x.total).sort((a,b)=>a.rate-b.rate);const lines=families.filter(f=>!excluded.has(f.id)&&!f.legendary&&!f.mythical).flatMap(buildLines);return{excluded,count,lines,rates}}
function pool(type,n){return current.lines.filter(x=>x.stageCount===n&&x.types.includes(type)&&x.stages.every(p=>p.types.includes(type)))}
function getType(mode){for(const r of current.rates){const ns=mode==="both"?[2,3]:[+mode];if(ns.some(n=>new Set(pool(r.type,n).map(x=>x.familyId)).size>=3))return r.type}return null}
function card(x,i){return `<div class="mon"><div class="tiny muted">STARTER ${i+1}</div><div class="name">${pretty(x.stages[0].name)}</div><div class="evo">${x.stages.map((p,j)=>`${j?"<span>→</span>":""}<span class="stage"><b>${pretty(p.name)}</b><br>${p.bst} BST<br><span class="muted">${p.types.map(pretty).join(" / ")}</span></span>`).join("")}</div><div class="tiny">Shared type throughout: <b>${x.types.map(pretty).join(", ")}</b></div><div class="tiny muted">${x.form==="default"?"Standard form":pretty(x.form)+" form"}</div><div class="tiny">First: ${x.stages[0].bst} · Final: ${x.stages.at(-1).bst}</div></div>`}
function render(){ $("region").classList.remove("hidden");$("excluded").textContent=current.count.toLocaleString();$("families").textContent=current.excluded.size.toLocaleString();$("candidates").textContent=current.lines.length.toLocaleString();$("typeBars").innerHTML=current.rates.map(r=>`<div class="barrow"><span>${pretty(r.type)}</span><div class="bar"><i style="width:${Math.max(1,r.rate*100)}%"></i></div><span>${(r.rate*100).toFixed(1)}%</span></div>`).join("");const mode=$("stages").value,type=getType(mode);if(!type){$("preferred").textContent="No type has three eligible families for this stage setting."; $("results").textContent="Try a different region or stage setting.";return}$("preferred").textContent=`Preferred shared starter type: ${pretty(type)} (${(current.rates.find(x=>x.type===type).rate*100).toFixed(1)}% representation)`;const rs=(mode==="both"?[2,3]:[+mode]).map(n=>({n,p:pool(type,n),r:pick(pool(type,n),$("method").value)}));let html="";const valid=rs.filter(x=>x.r);if(mode==="both"&&valid.length){const b=[...valid].sort((x,y)=>y.r.s.hom-x.r.s.hom)[0];html+=`<p><b>Most homogeneous structure: ${b.n} stages</b></p>`}for(const x of rs){html+=`<div style="margin:16px 0"><h2>${x.n}-stage trio</h2><p class="note">${new Set(x.p.map(c=>c.familyId)).size} eligible families · ${x.p.length} line variants</p>`;if(!x.r){html+='<p class="muted">Not enough eligible families.</p></div>';continue}const s=x.r.s;html+=`<div class="trio">${x.r.trio.map(card).join("")}</div><p class="note">Homogeneity ${s.hom.toFixed(1)}/100 · First BST range ${s.r1} (average ${Math.round(s.av1)}) · Final BST range ${s.r2} (average ${Math.round(s.av2)}).</p></div>`}$("results").innerHTML=html}
$("generate").onclick=()=>{current=makeRegion(+$("target").value);render();$("reroll").disabled=false};$("reroll").onclick=()=>{if(current)render()};$("stages").onchange=()=>{if(current)render()};
</script></body></html>'''

if __name__ == "__main__":
    main()
