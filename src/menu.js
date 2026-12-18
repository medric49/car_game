(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const paths = {
    left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7', forward:'M4 5l7 7-7 7m9-14 7 7-7 7',
    check:'M5 12l5 5L20 7', close:'M5 5l14 14M5 19L19 5', pause:'M7 5v14M17 5v14',
    volume:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',
    muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
    settings:'M5 7h14M5 17h14M9 4v6m6 4v6',
    keys:'M2 5h20v14H2zM6 9h.5m3 0h.5m3 0h.5m3 0h.5M6 12h.5m3 0h.5m3 0h.5m3 0h.5M8 15h8',
    song:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
    rotate:'M8 6C-1 8 0 15 9 16m6 0c9-1 10-8 1-10M6 13l3 3-3 3m12-6-3 3 3 3',
    camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
    speed:'M3 18a10 10 0 1 1 18 0H3zM12 15l5-6M6 12h1m5-5v1',
    accel:'M14 2 4 14h7l-1 8 10-13h-7z',
    grip:'M5 3v6l3 3-3 3v6m6-18v6l3 3-3 3v6m6-18v6l3 3-3 3v6',
    brake:'M6 4Q0 12 6 20M18 4q6 8 0 16M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M12 10v2m0 2v.1',
    stability:'M3 12h18l-3-6H6zM4 12v5h16v-5M6 17v2m12-2v2M7 14.5h1m8 0h1'
  };
  const icon = key => '<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
  const pad = n => String(n).padStart(2,'0');
  const wrap = (n,size) => ((n%size)+size)%size;
  const km = m => (m/1000).toFixed(2)+' km';
  const formatTime = seconds => {
    // Repeated 1/120 s steps can land a fraction of a nanosecond below a whole ms.
    const ms=Math.floor(seconds*1000+1e-6);
    return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
  };

  function mapPoint(track,s) {
    const b=track.bounds, p=track.sample(s);
    const factor=Math.min(146/(b.maxX-b.minX),94/(b.maxZ-b.minZ));
    return [80+(p.x-(b.maxX+b.minX)/2)*factor,54+(p.z-(b.maxZ+b.minZ)/2)*factor];
  }
  function map(track,drivers=0) {
    const points=[];
    for(let i=0;i<180;i++) points.push(mapPoint(track,i*track.length/180).map(n=>n.toFixed(1)).join(','));
    const start=mapPoint(track,0);
    let dots='';
    for(let i=drivers-1;i>=0;i--) dots+='<circle id="dot'+i+'" r="'+(i===0?5.5:3)+'" stroke="#0b0f16" stroke-width="1" fill="'+(i===0?'#ff601d':'white')+'"/>';
    return '<svg viewBox="0 0 160 108" class="track-map" aria-hidden="true"><path d="M'+points.join(' ')+'Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M'+(start[0]-6)+' '+start[1]+'h12" stroke="#ff601d" stroke-width="6"/>'+dots+'</svg>';
  }

  const dimensions=[['speed','Top speed'],['accel','Acceleration'],['grip','Grip'],['brake','Braking'],['stability','Stability']];
  function stats(car) {
    return '<div class="stats">'+dimensions.map(([k,name])=>{
      const speed=k==='speed', value=speed?car[k]/3.8:car[k];
      return '<div class="stat"><label>'+icon(k)+name+'</label><span class="meter" style="--value:'+value+'%"></span><strong>'+car[k]+(speed?' <small>km/h</small>':'')+'</strong></div>';
    }).join('')+'</div>';
  }
  function heading(label,index,total,title) {
    const count=total?'<span>'+pad(index+1)+' <em>/ '+pad(total)+'</em></span>':'';
    return '<div class="eyebrow">'+label+count+'</div><h1 style="--size:'+Math.min(5.25,44/title.length)+'vw">'+title+'</h1>';
  }
  const bindings=[
    ['Accelerate','W / ↑'],['Brake','S / ↓'],['Steer','A D / ← →'],['Handbrake','Space'],
    ['Change camera','C'],['Recover car','R'],['Mute sound','M'],['Pause / resume','Esc / P']
  ];
  function controls() {
    return '<div class="bindings">'+bindings.map(([action,k])=>'<div>'+action+'<kbd>'+k+'</kbd></div>').join('')+
      '</div><p>Brake before tight bends and steer in short taps. Use the handbrake to slide.</p>';
  }

  class Menu {
    constructor(renderer,audio,launch) {
      this.gl=renderer;
      this.sound=audio;
      this.launch=launch;
      this.page=0;
      this.selection=[0,0,0];
      this.opponents=5;
      this.laps=2;
      this.angle=0;
      this.muted=false;
      this.levels={music:62,sfx:72};
      this.thumbs=Racer.cars.map(c=>renderer.thumbnail(c));
      this.steps=[...document.querySelectorAll('[data-step]')];
      this.bind();
      this.render();
    }
    get car(){return Racer.cars[this.selection[0]]}
    get track(){return Racer.tracks[this.selection[1]]}
    get config(){return {track:this.track,car:this.car,laps:this.laps,opponents:this.opponents}}
    get items(){return this.page===0?Racer.cars:Racer.tracks}
    get song(){return this.page===0?0:Racer.songs.findIndex(s=>s.biome===this.track.biome)}
    play(index) {
      this.sound.play(index);
      $('music').innerHTML=icon('song')+Racer.songs[index].name;
    }
    setLevels() {
      this.sound.setVolume(...['music','sfx'].map(k=>this.muted?0:this.levels[k]/100));
      $('mute').innerHTML=icon(this.muted?'muted':'volume');
      $('mute').title=(this.muted?'Enable':'Mute')+' sound (M)';
      $('mute').setAttribute('aria-label',$('mute').title);
    }
    toggleMute(){this.muted=!this.muted;this.setLevels()}
    bind() {
      this.steps.forEach((el,i)=>el.onclick=()=>this.go(i));
      for(const [id,key] of Object.entries({prev:'left',next:'right',settings:'settings',view:'camera',pause:'pause'})) $(id).innerHTML=icon(key);
      $('controls').innerHTML=icon('keys')+'Controls';
      $('rotate').innerHTML=icon('rotate')+'Drag to rotate';
      $('prev').onclick=()=>this.move(-1);
      $('next').onclick=()=>this.move(1);
      $('continue').onclick=()=>this.go(this.page+1);
      $('back').onclick=()=>this.go(this.page-1);
      $('settings').onclick=()=>this.options();
      $('music').onclick=()=>this.options();
      $('controls').onclick=()=>this.options(true);
      $('mute').onclick=()=>this.toggleMute();
      this.setLevels();
      const drag=$('rotate');
      let last=null;
      drag.onpointerdown=e=>{drag.setPointerCapture(e.pointerId);last=e.clientX};
      drag.onpointermove=e=>{
        if(last===null)return;
        this.angle+=(e.clientX-last)*.012;
        last=e.clientX;
        this.draw();
      };
      drag.onlostpointercapture=()=>{last=null};
    }
    options(help=false,done=()=>{}) {
      const panel=$('panel');
      const mix=['music','sfx'].map(k=>'<label class="range">'+(k==='music'?'Music':'Effects')+'<input type="range" id="'+k+'-level" min="0" max="100" value="'+this.levels[k]+'"><output>'+this.levels[k]+'%</output></label>').join('');
      const list=Racer.songs.map((s,i)=>'<option value="'+i+'">'+s.name+' · '+s.bpm+' BPM</option>').join('');
      panel.innerHTML='<div class="dialogHead"><h2>'+(help?'Controls':'Settings')+'</h2><button aria-label="Close" class="icon" id="close">'+icon('close')+'</button></div>'+
        (help?'':'<label class="songSelect">Soundtrack<select id="song">'+list+'</select></label>'+mix)+controls();
      if(!help){
        $('song').value=this.sound.index;
        $('song').onchange=e=>this.play(Number(e.target.value));
        for(const k of ['music','sfx']) $(k+'-level').oninput=e=>{
          this.levels[k]=Number(e.target.value);
          e.target.nextElementSibling.value=this.levels[k]+'%';
          this.muted=false;
          this.setLevels();
        };
      }
      const close=()=>{panel.close();done()};
      panel.oncancel=e=>{e.preventDefault();close()};
      $('close').onclick=close;
      if(!panel.open)panel.showModal();
    }
    go(i) {
      if(i<0)return;
      if(i===3){this.launch(this.config);return}
      this.page=i;
      this.render();
    }
    move(n) {
      if(this.page===2)return this.adjust(this.selection[2],n);
      this.selection[this.page]=wrap(this.selection[this.page]+n,this.items.length);
      this.angle=0;
      this.render();
    }
    adjust(index,n) {
      this.selection[2]=index;
      if(index===0)this.opponents=Math.min(11,Math.max(0,this.opponents+n));
      else this.laps=Math.min(5,Math.max(1,this.laps+n));
      this.render();
    }
    key(key) {
      if(key==='ArrowLeft'||key==='ArrowRight')this.move(key==='ArrowLeft'?-1:1);
      else if(key==='ArrowUp'||key==='ArrowDown'){
        if(this.page===2)this.adjust(1-this.selection[2],0);
        else this.move(key==='ArrowUp'?-5:5);
      }
      else if(key==='Enter')this.go(this.page+1);
      else if(key==='Escape')this.go(this.page-1);
    }
    draw() {
      if(this.page===0)this.gl.garage(this.car,this.angle);
      if(this.page===1)this.gl.preview(this.track);
      if(this.page===2)this.gl.race(this.grid);
    }
    render() {
      const {page,car,track,selection}=this;
      const index=selection[page],list=this.items;
      $('setup').dataset.page=page;
      this.steps.forEach((step,i)=>{
        if(i===page)step.setAttribute('aria-current','step');
        else step.removeAttribute('aria-current');
        step.disabled=i>page+1;
      });
      $('back').hidden=page===0;
      $('rotate').hidden=page!==0;
      $('moveHint').innerHTML=page===2?'<kbd>↑</kbd><kbd>↓</kbd> Field <kbd>←</kbd><kbd>→</kbd> Adjust':'<kbd>←</kbd><kbd>→</kbd> Select';
      $('continue').innerHTML=['Continue','Continue','Start race'][page]+icon('forward');
      if(page===0){
        $('details').innerHTML=heading('Select car',index,list.length,car.name)+
          '<div class="tags"><b>'+car.kind+'</b>'+car.mass.toLocaleString('en-US')+' kg</div>'+stats(car);
      }else if(page===1){
        $('details').innerHTML=heading('Select circuit',index,list.length,track.name)+
          '<div class="tags"><b>'+track.biome+'</b>'+track.difficulty+' &nbsp; / &nbsp; '+km(track.length)+'</div>'+
          '<p class="blurb">'+track.description+'</p>'+map(track);
      }else{
        this.grid=new Racer.Race(this.config);
        $('details').innerHTML=heading('Race setup',0,0,this.opponents?'Starting grid':'Time trial')+
          '<div class="tags"><b>'+track.difficulty+'</b>'+km(track.length*this.laps)+' total</div><div class="grid-select">'+
          [this.opponents,this.laps].map((v,i)=>{
            const name=i?'Laps':'AI opponents';
            return '<div class="stepper '+(index===i?'active':'')+'"><label>'+name+'</label><button data-change="'+i+'" aria-label="Fewer '+name+'" '+(v===i?'disabled':'')+'>−</button><strong>'+v+'</strong><button data-change="'+(i+2)+'" aria-label="More '+name+'" '+(v===(i?5:11)?'disabled':'')+'>+</button></div>';
          }).join('')+'</div><p class="blurb">'+(this.opponents?'Choose zero opponents for a solo time trial.':'Race the clock on a clear circuit.')+'</p>';
        document.querySelectorAll('[data-change]').forEach(b=>b.onclick=()=>{
          const n=Number(b.dataset.change);this.adjust(n%2,n<2?-1:1);
        });
        $('cards').innerHTML='<div class="summary"><img alt="" src="'+this.thumbs[car.id]+'"><div><small>Car</small><b>'+car.name+'</b></div>'+map(track)+'<div><small>Circuit</small><b>'+track.name+'</b></div></div>';
      }
      if(page<2){
        const visible=matchMedia('(max-width:720px) and (min-height:571px), (max-aspect-ratio:111/100)').matches ? 3 : 5;
        const start=Math.max(0,Math.min(index-Math.floor(visible/2),list.length-visible));
        $('cards').innerHTML=list.slice(start,start+visible).map(item=>{
          const chosen=item.id===index;
          const picture=page===0?'<img draggable="false" alt="" src="'+this.thumbs[item.id]+'">':map(item);
          return '<button class="card '+(page?'track-card':'')+'" aria-pressed="'+chosen+'" data-id="'+item.id+'">'+picture+'<b>'+item.name+'</b>'+(chosen?'<span class="check">'+icon('check')+'</span>':'')+'</button>';
        }).join('');
        for (const el of document.querySelectorAll('[data-id]')) el.onclick=()=>this.move(Number(el.dataset.id)-index);
      }
      if(this.previousBiome!==this.song){
        this.play(this.song);
        this.previousBiome=this.song;
      }
      this.draw();
    }
  }
  Object.assign(Racer, {Menu,icon,formatTime,map,mapPoint,wrap});
})();
