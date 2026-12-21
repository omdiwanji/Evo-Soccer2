const EVO_KIT_COLORS = [
  ['Ink', '#151b2a'], ['Slate', '#364255'], ['Storm blue', '#314a94'], ['Electric blue', '#00a8ff'],
  ['Harbor', '#17798a'], ['Cyan', '#79f2ff'], ['Pearl', '#e9f4f5'], ['Silver blue', '#b4eeff'],
  ['Violet', '#7250ba'], ['Lavender', '#a893fa'], ['Fuchsia', '#d058a3'], ['Coral', '#ff8095'],
  ['Heat red', '#ef4c5a'], ['Orange', '#ff8954'], ['Gold', '#ffcf65'], ['Yellow', '#f5b841'],
  ['Lime', '#c8ef5d'], ['Mint', '#8fffac'], ['Garden', '#397052'], ['Forest', '#254938'],
  ['Sky', '#38a8ff']
];

class EvoLocker {
  constructor(panel,visual,{collection,focusFace,sectionChanged}) {
    this.panel = panel;
    this.visual = visual;
    this.collection = collection;
    this.focusFace = focusFace;
    this.sectionChanged = sectionChanged;
    this.storageKey = 'evo-locker-v2';
    this.primaryColors = panel.querySelector('#primary-colors');
    this.secondaryColors = panel.querySelector('#secondary-colors');
    this.numberInput = panel.querySelector('#jersey-number');
    this.state = this.load();
    this.createSwatches('primary',this.primaryColors,EVO_KIT_COLORS,'Primary');
    this.createSwatches('secondary',this.secondaryColors,EVO_KIT_COLORS,'Secondary');
    this.createSwatches('hair',panel.querySelector('#hair-colors'),EVO_HAIR_COLORS,'Hair');
    this.createSwatches('eyes',panel.querySelector('#eye-colors'),EVO_EYE_COLORS,'Eyes');
    this.createSwatches('hairTip',panel.querySelector('#hair-tip-colors'),[['Solid color','off'],...EVO_HAIR_COLORS,['Electric blue','#00a8ff']],'Secondary hair');
    this.createSwatches('eyeGlow',panel.querySelector('#eye-glow-colors'),[['Match eye color','auto'],...EVO_EYE_COLORS,['Electric blue','#00a8ff']],'Glow');
    this.createSwatches('skin',panel.querySelector('#skin-colors'),[
      ['Fair','#f1c9aa'],['Light','#eaba96'],['Olive','#cfa374'],['Warm','#c58863'],
      ['Tan','#a86748'],['Copper','#935a3b'],['Deep','#794630'],['Rich','#513324']
    ],'Skin');
    const eyes=panel.querySelector('#eye-shapes');
    for (const [key,style] of Object.entries(EVO_EYE_EXPRESSIONS)) eyes.append(this.fieldButton('eyeShape',key,style.name));
    const hair = panel.querySelector('#locker-hair-styles');
    const classicHair=panel.querySelector('#locker-classic-hair-styles');
    for (const [key,label] of EVO_HAIRSTYLES) {
      const classic=EVO_CLASSIC_HAIRSTYLES.some(([id])=>id===key);
      (classic ? classicHair : hair).append(this.fieldButton('hairStyle',key,label));
    }
    panel.querySelector('#locker-classic-hair').open=EVO_CLASSIC_HAIRSTYLES.some(([id])=>id===this.state.hairStyle);
    const aura = panel.querySelector('#locker-aura-choices');
    this.selectedAura=this.equippedAura();
    this.auraPreviewTime=0;
    this.auraChoices=new Map();
    for (const [key,style] of Object.entries(EVO_AURAS)) {
      const button=evoButton('',()=>this.selectAura(key));
      button.dataset.aura=key;
      const item=EVO_AURA_ITEMS[key];
      const color=item ? cosmeticThumb(item) : evoIcon('bolt');
      if (item) button.dataset.rarity=cosmeticRarity(item);
      const label=document.createElement('span');
      const name=document.createElement('b'); name.textContent=style.name;
      const status=document.createElement('small');
      label.append(name,status);
      button.append(color,label); aura.append(button);
      this.auraChoices.set(key,{button,status});
    }
    this.views=[...panel.querySelectorAll('[data-locker-view]')];
    this.panes=[...panel.querySelectorAll('[data-locker-pane]')];
    for (const view of this.views) view.addEventListener('click',()=>this.selectSection(view.dataset.lockerView));
    this.faceButton=panel.querySelector('#locker-face');
    this.faceButton.addEventListener('click',()=>this.setCloseup(!this.closeup));
    this.auraButton=panel.querySelector('#locker-aura-preview');
    this.auraEquip=panel.querySelector('#locker-aura-equip');
    this.auraSource=panel.querySelector('#locker-aura-source');
    this.auraButton.addEventListener('click',()=>this.previewAura());
    this.auraEquip.addEventListener('click',()=>{
      const item=EVO_AURA_ITEMS[this.selectedAura];
      const current=this.collection.equipped('aura');
      if (item===current) return;
      this.collection.equip(item ?? current);
      this.updateAuraSelection();
    });
    this.options = [...panel.querySelectorAll('[data-locker-field]')];
    for (const control of this.options) {
      control.addEventListener('click', () => {
        const { lockerField, lockerValue } = control.dataset;
        this.change({ [lockerField]: lockerField === 'squad' ? lockerValue === 'on' : lockerValue });
      });
    }
    this.numberInput.addEventListener('input', () => {
      if (this.numberInput.value !== '') this.change({ number: this.readNumber(this.numberInput.value) }, false);
    });
    this.numberInput.addEventListener('change', () => {
      this.change({ number: this.readNumber(this.numberInput.value) });
    });
    for (const button of panel.querySelectorAll('[data-number-step]')) {
      button.addEventListener('click', () => this.change({
        number: this.readNumber(this.state.number + Number(button.dataset.numberStep))
      }));
    }
    this.numberInput.value = String(this.state.number);
    this.selectSection('identity');
    this.updateSelection();
    this.syncCosmetics();
  }

  selectSection(section) {
    const changed=this.section!==section;
    this.section=section;
    for (const button of this.views) this.setSelected(button,button.dataset.lockerView===section);
    const active=Object.hasOwn(EVO_COSMETIC_TYPES,section) ? 'gear' : section;
    for (const pane of this.panes) pane.hidden=pane.dataset.lockerPane!==active;
    this.panel.querySelector('.locker-scroll').scrollTop=0;
    if (section!=='identity') this.setCloseup(false);
    this.stopAuraPreview();
    if (section==='flow') {
      this.selectedAura=this.equippedAura();
      this.updateAuraSelection();
    }
    this.sectionChanged?.(section);
    if (changed && this.panel.classList.contains('active') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.sectionAnimations?.forEach(animation=>animation.cancel());
      const pane=this.panes.find(pane=>!pane.hidden);
      const groups=pane.querySelector('#locker-cosmetic-items')?.children ?? pane.children;
      this.sectionAnimations=Array.from(groups).slice(0,8).map((element,index)=>element.animate([
        {opacity:0,translate:'0 7px'},{opacity:1,translate:'0 0'}
      ],{duration:205,delay:Math.min(index,5)*22,easing:'cubic-bezier(.2,.72,.2,1)',fill:'backwards'}));
    }
  }
  setCloseup(active) {
    this.closeup=active;
    this.faceButton.setAttribute('aria-pressed',String(active));
    this.faceButton.textContent=active ? 'Full body' : 'Close-up';
    this.focusFace?.(active);
  }

  equippedAura() { return this.collection.equipped('aura')?.aura ?? 'off'; }

  selectAura(id) {
    this.selectedAura=id;
    this.updateAuraSelection();
    if (id==='off') this.stopAuraPreview();
    else this.previewAura();
  }

  previewAura() {
    if (this.selectedAura==='off') return;
    this.visual.setAura(this.selectedAura);
    this.visual.flow.preview();
    this.auraPreviewTime=2.85;
  }

  stopAuraPreview() {
    if (!this.auraPreviewTime) return;
    this.auraPreviewTime=0;
    this.visual.setAura(this.equippedAura());
  }

  step(dt) {
    if (!this.auraPreviewTime) return;
    if (dt>=this.auraPreviewTime) this.stopAuraPreview();
    else this.auraPreviewTime-=dt;
  }

  updateAuraSelection() {
    const equipped=this.equippedAura();
    for (const [id,{button,status}] of this.auraChoices) {
      const item=EVO_AURA_ITEMS[id];
      const owned=item && this.collection.owns(item);
      this.setSelected(button,id===this.selectedAura);
      if (id===equipped) status.replaceChildren(evoIcon('check'),'Equipped');
      else if (id==='off' || owned) status.textContent=id==='off' ? '' : 'Unlocked';
      else status.replaceChildren(evoIcon('lock'),'Locked');
    }
    const item=EVO_AURA_ITEMS[this.selectedAura];
    const active=this.selectedAura===equipped;
    const locked=item && !this.collection.owns(item);
    this.auraButton.disabled=!item;
    this.auraEquip.disabled=active || Boolean(locked);
    this.auraEquip.textContent=active ? 'Equipped' : locked ? 'Locked' : item ? 'Equip aura' : 'Turn off';
    const sources=EVO_CONTAINERS.filter(tier=>tier.entries.includes(item)).map(crateName);
    this.auraSource.textContent=item ? `Crate drop · ${sources.join(' / ')}` : 'Unlock auras in containers.';
  }

  syncCosmetics() {
    this.apply();
    this.updateAuraSelection();
    for (const count of this.panel.querySelectorAll('[data-locker-count]')) {
      const type=count.dataset.lockerCount;
      if (type==='identity' || type==='uniform') {
        const total=this.panel.querySelectorAll(`[data-locker-pane="${type}"] [data-locker-field]`).length;
        count.textContent=`${total}/${total}`;
        continue;
      }
      const items=this.collection.items(type);
      count.textContent=`${items.filter(item=>this.collection.owns(item)).length}/${items.length}`;
      count.setAttribute('aria-label',`${items.filter(item=>this.collection.owns(item)).length} of ${items.length} unlocked`);
    }
  }

  fieldButton(field,value,label) {
    const button=document.createElement('button');
    button.type='button'; button.textContent=label;
    Object.assign(button.dataset,{lockerField:field,lockerValue:value});
    return button;
  }

  load() {
    let previous = {};
    try {
      const readOld = (field) => localStorage.getItem(`evo-locker-${field}`) ?? undefined;
      previous = {
        primary: readOld('kit'), secondary: readOld('trim'), number: readOld('number'),
        skin: readOld('skin'), hair: readOld('hair'), boots: readOld('boots')
      };
      Object.assign(previous, JSON.parse(localStorage.getItem(this.storageKey) ?? '{}'));
      if (['#405267','#b8c7d3','#576b9b'].includes(previous.skin)) delete previous.skin;
    } catch { /* Storage can be disabled for direct-file pages. */ }
    return this.validateLook(previous);
  }

  validateLook(previous) {
    const defaults = {
      squad: false, primary: '#314a94', secondary: '#79f2ff', pattern: 'solid', number: 7,
      sleeve:'off',compression:'off',leggings:'off',skin:'#c58863',hair:'#16161c',hairStyle:'curtain',hairTip:'off',hairDye:'tips',
      eyes:'#437ed0',eyeShape:'focused',eyeGlow:'auto',boots:'#e9f4f5',bootStyle:'speed',headgear:'off'
    };
    const valid = (name, values) => values.includes(previous[name]) ? previous[name] : defaults[name];
    const hex = (name) => /^#[0-9a-f]{6}$/i.test(typeof previous[name]==='string'?previous[name]:'') ? previous[name].toLowerCase() : defaults[name];
    return {
      squad: previous.squad === true, primary: hex('primary'), secondary: hex('secondary'),
      pattern: valid('pattern', ['solid', 'stripes', 'panels', 'retro', 'fade', 'sash']),
      number: previous.number == null ? defaults.number : this.readNumber(previous.number),
      sleeve:valid('sleeve',['off','left','right','both']),compression:valid('compression',['off','on']),
      leggings:valid('leggings',['off','on']),skin:hex('skin'),hair:hex('hair'),hairTip:hex('hairTip'),hairDye:valid('hairDye',['tips','underlayer']),
      hairStyle:valid('hairStyle',EVO_HAIRSTYLES.map(([key])=>key)),eyes:hex('eyes'),eyeGlow:hex('eyeGlow'),
      eyeShape:valid('eyeShape',Object.keys(EVO_EYE_EXPRESSIONS)),boots:hex('boots'),
      bootStyle:valid('bootStyle',['speed','aero','carbon']),headgear:valid('headgear',['off','band','visor'])
    };
  }

  readNumber(value) {
    if (value === '' || !Number.isFinite(Number(value))) return this.state?.number ?? 7;
    return window.THREE.MathUtils.clamp(Math.round(Number(value)),0,99);
  }

  createSwatches(field,container,palette,label) {
    const colors = [...palette];
    if (!colors.some(([, hex]) => hex === this.state[field])) colors.push(['Saved color', this.state[field]]);
    for (const [name, hex] of colors) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'locker-swatch';
      button.dataset.lockerField = field;
      button.dataset.lockerValue = hex;
      button.style.setProperty('--swatch', hex.startsWith('#') ? hex : '#121a2f');
      if (!hex.startsWith('#')) button.textContent='—';
      button.setAttribute('aria-label',`${label} ${name}`);
      button.title = name;
      container.append(button);
    }
  }

  change(patch, refreshNumber = true) {
    Object.assign(this.state, patch);
    if (refreshNumber && 'number' in patch) this.numberInput.value = String(this.state.number);
    this.updateSelection();
    this.apply();
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.state)); } catch { /* Keep the choice for the current session. */ }
  }

  setSelected(element, selected) {
    element.classList.toggle('active', selected);
    element.setAttribute('aria-pressed', String(selected));
  }

  updateSelection() {
    for (const control of this.options) {
      const { lockerField, lockerValue } = control.dataset;
      this.setSelected(control, lockerField === 'squad'
        ? this.state.squad === (lockerValue === 'on')
        : this.state[lockerField] === lockerValue);
      if (lockerField==='hairDye') control.disabled=this.state.hairTip==='off';
    }
  }

  appearance() { return {...this.state,aura:this.equippedAura()}; }

  apply(team = null) {
    this.auraPreviewTime=0;
    applyAthleteAppearance(this.visual,this.appearance(),this.squadColors(team));
  }
  squadColors(team) {
    if (!this.state.squad) return null;
    if (team === 'blue') return ['#2462d5', '#90dfff'];
    if (team === 'red') return ['#d33d59', '#ffb08e'];
    return null;
  }
}
