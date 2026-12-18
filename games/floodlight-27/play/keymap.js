(() => {
  'use strict';
  const F=globalThis.FL??={};
  // A physical key belongs to one virtual button. The controller scheme
  // changes what the virtual button does, independently of the keyboard.
  const common={
    r3:'Space', l3:'KeyG', dUp:'F1', dLeft:'F2', dRight:'F3', dDown:'F4',
    knock:'ControlLeft', sound:'KeyN', pause:'Escape',
    plan1:'Digit1',plan2:'Digit2',plan3:'Digit3',plan4:'Digit4',plan5:'Digit5'
  };
  const layouts={
    wasd:{
      up:'KeyW',left:'KeyA',down:'KeyS',right:'KeyD',
      rUp:'ArrowUp',rLeft:'ArrowLeft',rDown:'ArrowDown',rRight:'ArrowRight',
      cross:'KeyL',circle:'Semicolon',square:'KeyK',triangle:'KeyO',
      l1:'KeyI',l2:'Slash',r1:'Comma',r2:'KeyP',
      skill:'ShiftRight',power:'KeyJ',slow:'Period',lock:'KeyM',flick:'Equal',camera:'KeyU',
      ...common
    },
    arrows:{
      up:'ArrowUp',left:'ArrowLeft',down:'ArrowDown',right:'ArrowRight',
      rUp:'KeyI',rLeft:'KeyJ',rDown:'KeyK',rRight:'KeyL',
      cross:'KeyS',circle:'KeyD',square:'KeyA',triangle:'KeyW',
      l1:'KeyQ',l2:'KeyC',r1:'KeyZ',r2:'KeyE',
      skill:'ShiftLeft',power:'KeyF',slow:'KeyX',lock:'KeyV',flick:'Backquote',camera:'KeyR',
      ...common
    }
  };
  const names={
    ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',
    ShiftLeft:'L Shift',ShiftRight:'R Shift',ControlLeft:'L Ctrl',ControlRight:'R Ctrl',
    Equal:'=',Minus:'−',Semicolon:';',Slash:'/',Comma:',',Period:'.',Quote:"'",Backslash:'\\',
    BracketLeft:'[',BracketRight:']',Backquote:'`',Escape:'Esc',Backspace:'Backspace',Space:'Space',
    PageUp:'PgUp', PageDown:'PgDn', NumpadAdd:'Num +',NumpadSubtract:'Num −',
    NumpadDecimal:'Num .',NumpadMultiply:'Num ×',NumpadDivide:'Num /',NumpadEnter:'Num Enter'
  };
  const allowed=code=>typeof code==='string' && (Object.hasOwn(names,code) ||
    /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F[1-9]|F1[0-2]|Enter|Home|End|Insert|Delete)$/.test(code));
  const label=code=>names[code] || code.replace(/^(Key|Digit)/,'').replace(/^Numpad/,'Num ');
  const ids=Object.keys(layouts.wasd);
  const storageKey='floodlight.controls.v1';
  class Keymap {
    constructor(storage) {
      this.layout='wasd';
      this.scheme='classic';
      this.profiles={};
      this.saved=true;
      try {
        this.storage=storage===undefined?globalThis.localStorage:storage;
        const data=JSON.parse(this.storage?.getItem(storageKey) || '{}');
        if(data?.layout==='arrows') this.layout='arrows';
        if(data?.scheme==='alternate') this.scheme='alternate';
        for(const name of Object.keys(layouts)){
          const profile=data?.profiles?.[name];
          if (!profile) continue;
          const codes=ids.map(id=>profile[id]);
          if(codes.every(allowed) && new Set(codes).size===ids.length &&
            profile.pause==='Escape') this.profiles[name]=Object.fromEntries(ids.map(id=>[id,profile[id]]));
        }
      } catch { this.saved=false; }
      this.refresh();
    }
    refresh() {
      this.keys=this.profiles[this.layout]??layouts[this.layout];
      this.lookup=new Map(ids.map(id=>[this.keys[id],id]));
    }
    save() {
      this.refresh();
      try {
        const {layout,scheme,profiles}=this;
        this.storage?.setItem(storageKey,JSON.stringify({layout,scheme,profiles}));
        this.saved=!!this.storage;
      } catch { this.saved=false; }
    }
    select(layout,scheme=this.scheme) {
      if(!Object.hasOwn(layouts,layout) || !['classic','alternate'].includes(scheme)) return;
      this.layout=layout;this.scheme=scheme;this.save();
    }
    reset() {
      delete this.profiles[this.layout];
      this.save();
    }
    assign(id,code) {
      if(!ids.includes(id) || id==='pause' || !allowed(code) || code==='Escape') return false;
      const other=this.lookup.get(code), next={...this.keys};
      if(other) next[other]=next[id];
      next[id]=code;
      this.profiles[this.layout]=next;
      this.save();
      return true;
    }
    button(code) {
      return this.lookup.get(code);
    }
    get shoot() { return this.scheme==='classic'?'circle':'square'; }
    get lob() { return this.scheme==='classic'?'square':'circle'; }
    key(id) { return label(this.keys[id]); }
    get move() { return ['up','left','down','right'].map(id=>this.key(id)).join(' '); }
    get stick() { return ['rUp','rLeft','rDown','rRight'].map(id=>this.key(id)).join(' '); }
  }
  Object.assign(F,{Keymap,keyLabel:label,validKey:allowed});
})();
