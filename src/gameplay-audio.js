/* Dry procedural contacts. Each profile is [body Hz, decay, body gain, snap Hz, snap decay, snap gain]. */
const CONTACT_SFX = {
  pass:[154,.075,.25,2450,.027,.21], lob:[112,.144,.29,1150,.043,.22],
  shot:[128,.098,.34,2650,.030,.25], volley:[105,.168,.43,3240,.041,.33],
  flick:[175,.066,.21,3450,.025,.29], cut:[160,.068,.19,2260,.032,.19], tap:[190,.059,.095,1990,.023,.12],
  poke:[147,.078,.29,1960,.028,.30], slide:[83,.154,.43,1160,.038,.28],
  turf:[109,.061,.11,630,.028,.077], board:[103,.135,.25,1320,.048,.26],
  frame:[191,.125,.145,2500,.040,.22], deflect:[119,.088,.19,1420,.035,.17]
};
const SOFT_CONTACT_GAP = {tap:.055,turf:.048,board:.055,frame:.055,deflect:.045};
const CONTACT_RECOVERY_MS = 120;

class GameplayAudio {
  constructor() {
    this.level = .72;
    this.live = false;
    this.lastSoft = Object.create(null);
    this.pendingContact = null;
  }

  unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!this.context || this.context.state === 'closed') {
      let c;
      try { c = new Context(); } catch { return; }
      this.context = c;
      this.lastSoft = Object.create(null);
      this.bus = c.createGain();
      this.bus.gain.value = 0;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -15;
      limiter.knee.value = 9;
      limiter.ratio.value = 5.2;
      limiter.attack.value = .004;
      limiter.release.value = .14;
      this.bus.connect(limiter).connect(c.destination);
      this.noise = c.createBuffer(1, Math.ceil(c.sampleRate*.36),c.sampleRate);
      const pcm = this.noise.getChannelData(0);
      for (let i=0; i<pcm.length; i++) pcm[i] = Math.random()*2-1;
      c.addEventListener('statechange', () => {
        if (this.context !== c || c.state !== 'running') return;
        this.syncVolume();
        this.flushContact();
      });
      this.syncVolume();
    }
    const c=this.context;
    if (c.state === 'running') return;
    // Some browsers report an interrupted output device rather than a suspended context.
    return c.resume().then(() => {
      if (this.context === c && c.state === 'running') this.flushContact();
    }).catch(() => {});
  }

  setVolume(level) {
    if (!Number.isFinite(level)) return;
    this.level = Math.max(0,Math.min(1,level));
    if (!this.level) this.pendingContact = null;
    this.syncVolume();
  }
  setLive(live) {
    if (this.live === live) return;
    this.live = live;
    if (!live) this.pendingContact = null;
    this.syncVolume();
  }
  syncVolume() {
    if (this.context && this.context.state !== 'closed') {
      this.bus.gain.setTargetAtTime(this.live ? this.level : 0,this.context.currentTime,.012);
    }
  }

  hit(kind, speed, power = 0, spin = 0) {
    if (!this.live || !Object.hasOwn(CONTACT_SFX,kind) || !Number.isFinite(speed)) return;
    if (!Number.isFinite(power)) power = 0;
    if (!Number.isFinite(spin)) spin = 0;
    this.onContact?.(kind,speed,power,spin);
    if (!this.level) return;
    if (this.context?.state !== 'running') {
      const now=window.performance?.now() ?? Date.now();
      if (this.pendingContact && now-this.pendingContact.time < CONTACT_RECOVERY_MS && this.pendingContact.speed > speed) return;
      this.pendingContact = {kind,speed,power,spin,time:now};
      return;
    }
    this.pendingContact = null;
    this.playContact(kind,speed,power,spin);
  }

  flushContact() {
    const pending=this.pendingContact;
    this.pendingContact = null;
    const now=window.performance?.now() ?? Date.now();
    if (this.live && this.level && pending && now-pending.time <= CONTACT_RECOVERY_MS) {
      this.playContact(pending.kind,pending.speed,pending.power,pending.spin);
    }
  }

  playContact(kind, speed, power, spin) {
    const t = this.context.currentTime;
    const gap = SOFT_CONTACT_GAP[kind];
    if (gap && (speed < 1.3 || t-(this.lastSoft[kind] ?? -Infinity) < gap)) return;
    if (gap) this.lastSoft[kind] = t;
    const energy = Math.min(1,Math.max(0,speed/24));
    const charge = Math.min(1,Math.max(0,power));
    const impact = .31+.69*Math.sqrt(energy);
    const pitch = .94+Math.random()*.12;
    const filter = .91+Math.random()*.18;
    const [body, decay, weight, snap, snapDecay, snapWeight] = CONTACT_SFX[kind];
    const strong = kind === 'shot' ? charge*charge : kind === 'volley' ? .79 : kind === 'slide' ? .62 : 0;
    this.tone(t,body*pitch,body*.48*pitch,decay+strong*.055,weight*impact);
    this.hiss(t,snap*filter,snapDecay,snapWeight*impact,1.25);
    if (strong > .04) this.tone(t+.006,62*pitch,34*pitch,.105+strong*.105,.34*strong*impact);
    const air = kind === 'lob' || kind === 'slide' ? .11 : strong*.22;
    if (air > .045) this.hiss(t+.012,(kind === 'slide' ? 630 : 1260)*filter,.14+strong*.06,air*impact,.68,.75);
    if (Math.abs(spin) > 13) {
      const curl = Math.min(1,(Math.abs(spin)-13)/14);
      this.tone(t+.035,1920*pitch,820*pitch,.13+curl*.11,.026*curl*impact);
      this.hiss(t+.038,2560*filter,.17,.082*curl*impact,1.4);
    }
    if (kind === 'board' && speed > 9) this.tone(t+.012,570*pitch,220*pitch,.11,.061*impact);
    if (kind === 'volley') {
      // Two short reflections give the aerial strike space without a continuous ambience bed.
      this.hiss(t+.075,720*filter,.095,.056*impact,.8);
      this.tone(t+.139,77*pitch,48*pitch,.102,.049*impact);
    }
  }

  envelope(time, length, gain, attack, bus) {
    const amp = this.context.createGain();
    amp.gain.setValueAtTime(.0001,time);
    amp.gain.exponentialRampToValueAtTime(Math.max(.00015,gain),time+attack);
    amp.gain.exponentialRampToValueAtTime(.0001,time+length);
    amp.connect(bus);
    return amp;
  }

  tone(time, start, end, length, gain, bus=this.bus) {
    const source = this.context.createOscillator();
    const amp = this.envelope(time,length,gain,.003,bus);
    source.frequency.setValueAtTime(start,time);
    source.frequency.exponentialRampToValueAtTime(end,time+length*.78);
    source.connect(amp);
    source.onended = () => { source.disconnect(); amp.disconnect(); };
    source.start(time); source.stop(time+length+.005);
  }

  hiss(time, frequency, length, gain, width, sweep = 1, bus=this.bus) {
    const c = this.context, source = c.createBufferSource(), filter = c.createBiquadFilter();
    const amp = this.envelope(time,length,gain,.004,bus);
    source.buffer = this.noise;
    filter.type = 'bandpass';
    filter.Q.value = width;
    filter.frequency.setValueAtTime(frequency,time);
    filter.frequency.exponentialRampToValueAtTime(frequency*sweep,time+length);
    source.connect(filter).connect(amp);
    source.onended = () => { source.disconnect(); filter.disconnect(); amp.disconnect(); };
    source.start(time, Math.random()*.12); source.stop(time+length+.005);
  }
}
