import {feelings,temperaments,styles,weather,cameras,lights} from './film-score.mjs'
export const by=id=>document.getElementById(id)
export function options(el,choices){
 el.replaceChildren()
 for(const [id,title] of Object.entries(choices))el.add(new Option(Array.isArray(title)?title[0]:title,id))
}
export function installFilm(){
 by('clipPanel').querySelector('h2').insertAdjacentHTML('afterend',`
 <div id="filmTabs"><button id="clipsTab" class="selected">Clips</button><button id="filmTab">Regie & Spuren</button></div>
 <div id="filmControls" hidden>
 <div class="filmSection"><b>Musikvideo</b><span id="ensembleSlot"></span></div>
 <div class="filmGrid">
 <label>Stimmung<select id="filmMood"></select></label>
 <label>Persönlichkeit<select id="filmPersona"></select></label>
 <label>Bildstil<select id="filmStyle"></select></label>
 <label>Kamera<select id="filmCamera"></select></label>
 <label>Beleuchtung<select id="filmLight"></select></label>
 <label>Wetter<select id="filmWeather"></select></label>
 <label>Bildformat<select id="filmFormat"><option value="16:9">16∶9 · Breitbild</option><option value="21:9">21∶9 · Kino</option><option value="9:16">9∶16 · Hochkant</option></select></label>
 <label>Tiefenschärfe<input id="filmDof" type="range" min="0" max="1" step=".01"></label>
 <label>Wind<input id="filmWind" type="range" min="0" max="1" step=".01"></label>
 </div>
 <button id="createFilm" class="primary">Musikvideo erstellen</button>
 <div class="filmChecks"><label><input id="filmShadows" type="checkbox"> Schatten</label><label><input id="filmReflections" type="checkbox"> Spiegelung</label><label><input type="checkbox" id="filmStory"> Handlung</label></div>
 <details><summary>Liedtext & Analyse</summary>
 <p>Optional eigenen Text einfügen, eine Zeile pro Phrase. Zeitangaben wie [01:12] sind möglich. Ohne Text nutzt die lokale Analyse die deutsche Spracherkennung.</p>
 <textarea id="filmText" rows="4" maxlength="80000" placeholder="Eigener Liedtext"></textarea>
 <button id="filmAnalyse">Stimmung analysieren</button><div id="analysisResult"></div></details>
 <div id="filmStatus" role="status">Die Regie verwendet die gewählte Figur und Bühne.</div>
 <div class="filmSection"><b>Keyframe</b><button id="keyUndo" title="Spuren rückgängig">↶</button><button id="keyRedo" title="Spuren wiederholen">↷</button></div>
 <div class="filmGrid">
 <label>Spur<select id="keyTrack"></select></label><label>Aktion<select id="keyValue"></select></label>
 <label>Zeit (s)<input type="number" id="keyTime" min="0" step=".01"></label>
 <label>Übergang (s)<input type="number" id="keyFade" min="0" max="60" step=".1"></label>
 </div>
 <label>Stärke <output id="keyPercent"></output><input type="range" id="keyPower" min="0" max="1" step=".01"></label>
 <div class="filmSection"><button id="keySet">Setzen</button><button id="keyCopy">Kopieren</button><button id="keyPaste">Einfügen</button><button id="keyDel">Löschen</button></div>
 <div class="filmSection"><select id="filmSize" aria-label="Exportauflösung"><option value="720">HD</option><option value="1080">Full HD</option><option value="2160">4K UHD</option></select><button id="filmExport" class="primary">Video exportieren</button></div>
 </div>`)
 by('scrollScore').insertAdjacentHTML('afterend','<div id="filmLanes" hidden></div>')
 document.body.insertAdjacentHTML('beforeend','<dialog id="filmProgress"><h2>Musikvideo</h2><p></p><progress max="100"></progress><button>Abbrechen</button></dialog>')
 options(by('filmMood'),{auto:'Aus Song und Text',...feelings})
 options(by('filmPersona'),{natural:'Natürlich',...temperaments})
 options(by('filmStyle'),styles);options(by('filmWeather'),weather)
 options(by('filmCamera'),cameras);options(by('filmLight'),lights)
}
export function busy(label,controller){
 const dlg=by('filmProgress')
 dlg.querySelector('button').onclick=()=>controller.abort()
 dlg.oncancel=e=>{e.preventDefault();controller.abort()}
 const update=(v,description=label)=>{
  dlg.querySelector('p').textContent=description+' · '+Math.round(v)+' %'
  dlg.querySelector('progress').value=v
 }
 update(0);dlg.showModal()
 return {update,close:()=>dlg.close()}
}
