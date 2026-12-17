const EVO_SETTINGS_SECTIONS = [
  ['display','Video'], ['audio','Audio'], ['controls','Controls'], ['ball','Match']
];
const EVO_BOT_LEVELS = [['rank','Rank matched'],['easy','Easy'],['medium','Medium'],['hard','Hard']];
const EVO_SETTINGS_FIELDS = {
  display:[
    ['Display',[
      {id:'resolution', name:'Render scale', value:'auto', options:[['auto','Auto'],['1','100%'],['.8','80%'],['.65','65%']], detail:'Auto adjusts resolution during matches to keep play smooth. Choose a percentage for a fixed render scale.'}
    ]],
    ['Graphics',[
      {id:'shadows', name:'Shadows', value:'on', options:[['off','Off'],['on','On']], detail:'Draw real-time shadows in the arena. Turn them off to improve performance on slower devices.'}
    ]]
  ],
  audio:[['Sound effects',[
    {id:'master', name:'Gameplay SFX volume', value:72, range:[0,100,1], unit:'%', detail:'Adjusts ball touches, strikes, rebounds, and tackle contacts.'}
  ]]],
  controls:[
    ['Keyboard',Object.entries(EVO_ACTION_NAMES).map(([id,name]) => ({id,name,binding:true, value:EVO_BINDINGS[id], detail:'Select the binding and press a key. Choosing a key already in use swaps the two bindings.'}))]
  ],
  ball:[
    ['Match',[
      {id:'arena',name:'Arena',value:'random',options:[['random','Random'],...Object.entries(ARENA_NAMES)], detail:'Choose the venue for 1v1, Practice, and Training. Random picks a different venue each time.'},
      {id:'difficulty',name:'Opponent difficulty',value:'rank',options:EVO_BOT_LEVELS,detail:'Rank matched scales the 1v1 outfield opponent to your rating. Other presets are exhibitions.'}
    ]]
  ]
};
const EVO_SETTINGS_ALL = Object.values(EVO_SETTINGS_FIELDS).flatMap(groups => groups.flatMap(([,fields]) => fields));
const EVO_SETTINGS_DEFAULTS = Object.fromEntries(EVO_SETTINGS_ALL.map(field=>[field.id,field.value]));

class EvoSettings {
  constructor(root, input, apply, close, venuePreview) {
    this.root = root; this.input = input;
    this.applyValues = apply; this.close = close;
    this.venuePreview = venuePreview;
    this.section = 'display'; this.selected = 'resolution';
    this.list = root.querySelector('#settings-list');
    this.detail = root.querySelector('#settings-detail');
    this.nav = root.querySelector('#settings-tabs');
    this.status = root.querySelector('#settings-status');
    this.apply = root.querySelector('#settings-apply');
    this.key = 'evo-settings-v2';
    this.committed = this.load();
    this.draft = {...this.committed};
    this.applyValues(this.committed);
    this.apply.addEventListener('click',() => this.commit());
    root.querySelector('#settings-restore').addEventListener('click',() => {
      this.draft = {...EVO_SETTINGS_DEFAULTS};
      this.renderRows();
      this.status.textContent = 'Defaults ready. Apply to save.';
    });
    root.querySelector('#settings-back').addEventListener('click',() => this.close());
    root.addEventListener('keydown',event => this.onKey(event));
    for (const [id,label] of EVO_SETTINGS_SECTIONS) {
      const tab = evoButton(label,() => this.selectSection(id));
      tab.prepend(evoIcon(id));
      tab.dataset.settingsTab = id;
      this.nav.append(tab);
    }
  }
  read(key) { try { return localStorage.getItem(key); } catch { return null; } }
  parse(key) { try { return JSON.parse(this.read(key)) ?? {}; } catch { return {}; } }
  load() {
    const saved={...this.input.bindings,difficulty:this.read('evo-bot-difficulty')};
    const master = this.read('evo-audio-master');
    if (master?.trim()) saved.master = Number(master);
    Object.assign(saved,this.parse(this.key));
    const values = {...EVO_SETTINGS_DEFAULTS};
    for (const field of EVO_SETTINGS_ALL) {
      const value = saved[field.id];
      if (field.range && Number.isFinite(value)) values[field.id] = Math.min(field.range[1],Math.max(field.range[0],value));
      if (field.options?.some(([id]) => id === value) || (field.binding && Input.isBindable(value))) values[field.id] = value;
    }
    if (new Set(Object.keys(EVO_BINDINGS).map(key => values[key])).size !== Object.keys(EVO_BINDINGS).length) Object.assign(values,EVO_BINDINGS);
    return values;
  }
  get dirty() { return Object.keys(this.committed).some(key => this.committed[key] !== this.draft[key]); }
  open() { this.draft = {...this.committed}; this.status.textContent = ''; this.renderRows(); }
  commit() {
    this.save(this.draft);
    this.status.textContent = 'Settings applied.';
    this.sync();
  }
  save(values) {
    this.committed={...values};
    this.applyValues(this.committed);
    try { localStorage.setItem(this.key,JSON.stringify(this.committed)); } catch { /* Retain the session settings. */ }
  }
  selectSection(id) {
    this.section = id; this.selected = EVO_SETTINGS_FIELDS[id][0][1][0].id; this.capture = null;
    this.list.scrollTop = 0;
    this.renderRows();
  }
  onKey(event) {
    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    const code = Input.code(event);
    if (this.capture) {
      if (code === 'Tab') { this.capture = null; this.syncRows(); return; }
      if (code !== 'Escape' && !Input.isBindable(code)) return;
      event.preventDefault();
      const action = this.capture;
      this.capture = null;
      if (code !== 'Escape') {
        const other = Object.keys(EVO_BINDINGS).find(key => this.draft[key] === code);
        if (other) this.draft[other] = this.draft[action];
        this.draft[action] = code;
      }
      this.sync();
      return;
    }
    if (code === 'Escape') { event.preventDefault(); this.close(); }
    if (code === 'Enter' && event.target.matches('.settings-workspace, .settings-row input') && this.dirty) {
      event.preventDefault(); this.commit();
    }
  }
  update(field,value,refresh = true) {
    this.draft[field.id] = value;
    this.status.textContent = '';
    this.syncRows();
    if (refresh) this.paintDetail(field);
  }
  step(field,amount) {
    const index = field.options.findIndex(([id]) => id === this.draft[field.id]);
    const [value] = field.options[(index+amount+field.options.length)%field.options.length];
    this.update(field,value);
  }
  select(field) {
    if (this.selected === field.id) return;
    this.capture = null; this.selected = field.id;
    this.sync();
  }
  renderRows() {
    this.capture = null;
    this.list.replaceChildren();
    this.rows = [];
    for (const [group,fields] of EVO_SETTINGS_FIELDS[this.section]) {
      const heading = document.createElement('h3'); heading.textContent = group;
      this.list.append(heading);
      for (const field of fields) {
        const row = document.createElement('div'); row.className = 'settings-row';
        const label = evoButton(field.name,() => this.select(field),'settings-row-label');
        let value;
        row.append(label);
        row.addEventListener('focusin',() => this.select(field));
        if (field.range) {
          const [min,max,step] = field.range;
          value = document.createElement('output');
          const slider = document.createElement('input'); slider.type = 'range';
          Object.assign(slider,{min,max,step,value:this.draft[field.id]});
          slider.setAttribute('aria-label',field.name);
          slider.addEventListener('input',() => { this.select(field); this.update(field,Number(slider.value),false); });
          row.append(slider,value);
        } else if (field.options) {
          const segment = document.createElement('div'); segment.className = 'settings-stepper';
          const left = evoButton('‹',() => { this.select(field); this.step(field,-1); });
          const right = evoButton('›',() => { this.select(field); this.step(field,1); });
          left.setAttribute('aria-label',`Previous ${field.name}`); right.setAttribute('aria-label',`Next ${field.name}`);
          value = document.createElement('output');
          segment.append(left,value,right); row.append(segment);
        } else if (field.binding) {
          value = evoButton('',() => { this.select(field); this.capture = field.id; this.syncRows(); },'evo-button bind-key');
          value.setAttribute('aria-label',`Rebind ${field.name}`);
          value.addEventListener('blur',() => { if (this.capture === field.id) { this.capture = null; this.syncRows(); } });
          row.append(value);
        }
        this.rows.push({field,row,label,value});
        this.list.append(row);
      }
    }
    this.sync();
  }
  sync() {
    for (const tab of this.nav.children) tab.setAttribute('aria-pressed',String(tab.dataset.settingsTab === this.section));
    this.syncRows();
    this.paintDetail(this.rows.find(({field})=>field.id === this.selected)?.field ?? this.rows[0].field);
  }
  syncRows() {
    this.apply.disabled = !this.dirty;
    for (const {field,row,label,value} of this.rows) {
      const active = this.selected === field.id;
      row.classList.toggle('selected',active);
      label.setAttribute('aria-pressed',String(active));
      if (!value) continue;
      const current = this.draft[field.id];
      value.textContent = field.binding ? (this.capture === field.id ? 'Press key' : Input.label(current)) :
        field.options ? field.options.find(([id]) => id === current)[1] : `${Number(current.toFixed(2))}${field.unit ?? ''}`;
    }
  }
  paintDetail(field) {
    if (field.id==='arena' && this.arenaDetail?.panel.parentNode===this.detail) {
      this.syncArenaDetail();
      return;
    }
    if (this.venuePreview?.kind==='arena') this.venuePreview.hide();
    const title = document.createElement('h3'); title.textContent = field.name;
    const detail = document.createElement('p'); detail.textContent = field.detail;
    this.detail.replaceChildren(title,detail);
    if (field.id==='arena') this.paintArenaDetail(field);
    else if (field.options) {
      const options = document.createElement('div'); options.className = 'settings-options';
      for (const [id,name] of field.options) {
        const button = evoButton(name,() => {
          this.update(field,id,false);
          for (const option of options.children) option.setAttribute('aria-pressed',String(option === button));
        });
        button.setAttribute('aria-pressed',String(this.draft[field.id] === id));
        options.append(button);
      }
      this.detail.append(options);
    } else if (field.range) {
      const [min,max] = field.range;
      const range = document.createElement('small'); range.textContent = `${min}${field.unit ?? ''} – ${max}${field.unit ?? ''}`;
      this.detail.append(range);
    }
  }

  paintArenaDetail(field) {
    const panel=document.createElement('div');
    panel.className='settings-venue';
    const meta=document.createElement('div');
    meta.className='settings-venue-meta';
    const caption=document.createElement('span');
    const viewport=document.createElement('div');
    viewport.id='settings-arena-viewport';
    viewport.className='preview-viewport settings-arena-preview';
    viewport.hidden=true;
    const button=evoButton('Preview arena',()=>{
      viewport.hidden=!viewport.hidden;
      this.syncArenaDetail();
    });
    button.setAttribute('aria-controls',viewport.id);
    meta.append(caption,button);
    const fallback=document.createElement('span');
    fallback.className='crate-fallback';
    viewport.append(fallback);
    const list=document.createElement('div');
    list.className='settings-options settings-venue-options';
    const choices=new Map();
    for (const [id,name] of field.options) {
      const option=evoButton(name,()=>this.update(field,id));
      option.prepend(evoIcon(ARENA_STYLE[id]?.motif ?? 'shuffle'));
      choices.set(id,option);
      list.append(option);
    }
    panel.append(meta,viewport,list);
    this.detail.append(panel);
    this.arenaDetail={panel,caption,button,viewport,choices,fallback};
    this.syncArenaDetail();
  }

  syncArenaDetail() {
    const {caption,button,viewport,choices,fallback}=this.arenaDetail;
    const theme=this.draft.arena;
    const containers=EVO_CONTAINERS.filter(tier=>tier.arena===theme);
    const [crate]=containers;
    for (const [id,choice] of choices) choice.setAttribute('aria-pressed',String(id===theme));
    caption.textContent=crate ? containers.map(crateName).join(' / ') : 'Rotates between all six arenas';
    if (!crate) viewport.hidden=true;
    button.disabled=!crate;
    button.textContent=viewport.hidden ? 'Preview arena' : 'Close preview';
    button.setAttribute('aria-expanded',String(!viewport.hidden));
    if (viewport.hidden) {
      if (this.venuePreview.kind==='arena') this.venuePreview.hide();
    } else if (this.venuePreview.host!==viewport || this.venuePreview.arenaModel?.theme!==theme) {
      viewport.setAttribute('aria-label',`${ARENA_NAMES[theme]} live preview`);
      fallback.replaceChildren(evoIcon(crate.motif));
      this.venuePreview.arena(viewport,theme);
    }
  }
}
