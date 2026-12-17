const FLOW_REACTIONS={
  puzzle:{cut:[.86,1.15],skill:[.83,.91],shot:[.76,1.08],volley:[.83,.99],beat:[1.12,.87],dash:[.64,.65],demo:'cut'},
  monster:{cut:[.91,.73],skill:[.82,.83],shot:[1.04,.87],volley:[.89,.72],beat:[1.38,1.25],dash:[.72,.53],demo:'beat'},
  speed:{cut:[.58,.65],skill:[.62,.56],shot:[.54,.49],volley:[.60,.47],beat:[.74,.74],dash:[.93,1.22],demo:'dash'},
  water:{cut:[.92,1.08],skill:[.93,1.03],shot:[.66,.63],volley:[.78,.84],beat:[1.04,1.01],trap:[.93,.96],dash:[.84,.91],demo:'cut'},
  icebound:{cut:[.89,.96],skill:[.91,1.02],shot:[.75,.82],volley:[.94,1.12],beat:[.91,.83],trap:[1.10,1.14],dash:[.72,.71],demo:'trap'},
  neon:{cut:[.80,1.04],skill:[.92,1.07],shot:[.89,1.03],volley:[.89,.94],beat:[1.01,1.08],dash:[.93,1.15],demo:'dash'}
};

class AthleteFlow {
  static eye() {
    const T=window.THREE;
    const material=new T.ShaderMaterial({
      uniforms:{tint:{value:new T.Color(0x79d5ff)},strength:{value:0}},
      vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform vec3 tint;uniform float strength;varying vec2 v;
        void main(){float taper=(1.-v.x)*(1.-v.x);float y=abs(v.y-.5+v.x*v.x*.17);
          float glow=(1.-smoothstep(.06,.40,y))*taper;float core=(1.-smoothstep(.008,.08,y))*taper;
          gl_FragColor=vec4(mix(tint,vec3(.8,.93,1.),core*.68),strength*(glow*.48+core*.49));
          #include <encodings_fragment>
        }`,
      transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false
    });
    const eye=new T.Mesh(new T.PlaneGeometry(.175,.059),material);
    eye.geometry.translate(.039,0,0);
    eye.renderOrder=6;eye.visible=false;
    return eye;
  }

  constructor(parent,eyes,iris) {
    this.parent=parent;
    this.eyes=eyes;
    this.iris=iris;
    this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.setStyle('puzzle');
  }
  setStyle(id) {
    id=Object.hasOwn(EVO_AURAS,id) ? id : 'puzzle';
    if (this.id===id) return;
    this.effect?.dispose();
    this.id=id;
    this.style=EVO_AURAS[id];
    this.effect=id==='off' ? null : new AthleteAuraEffect(id,this.style.color);
    if (this.effect) this.parent.add(this.effect.root);
    this.reset();
  }
  reset() {
    this.clock=this.strength=this.previewTime=0;
    this.pulseState={event:'',age:99,duration:0,gain:0};
    if (this.effect) this.effect.root.visible=false;
    this.iris.emissiveIntensity=.24;
    for (const eye of this.eyes) eye.visible=false;
  }
  pulse(duration=.78,intensity=1,event='pulse') {
    if (!this.effect) return;
    const active=this.pulseState;
    if (active.age<active.duration && active.gain>intensity && active.duration-active.age>duration*.44) return;
    this.pulseState={event,age:0,duration,gain:intensity};
  }
  signal(event,power=1) {
    const profile=FLOW_REACTIONS[this.id]?.[event];
    if (!profile) return;
    const [duration,gain]=profile;
    this.pulse(duration,gain*(.64+.36*window.THREE.MathUtils.clamp(power,0,1)),event);
  }
  preview() {
    if (!this.effect) return;
    this.previewTime=2.65;
    this.pulse(2.15,1.17,FLOW_REACTIONS[this.id].demo);
  }
  step(dt,speed,context,stride) {
    if (!this.effect) return;
    this.clock+=dt;
    this.previewTime=Math.max(0,this.previewTime-dt);
    this.pulseState.age+=dt;
    const {damp,smoothstep}=window.THREE.MathUtils;
    const preview=this.previewTime>0;
    const dribbling=Boolean(context.dribbling || (preview && this.id==='water'));
    const velocity=preview ? 8.7 : speed;
    const sprint=context.sprinting || preview ? smoothstep(velocity,dribbling ? 6.51 : 7.75,dribbling ? 7.43 : 8.85) : 0;
    const charge=context.charge?.key==='i' ? context.charge.amount : 0;
    const stamina=smoothstep(context.stamina ?? 100,32,93);
    const base={
      puzzle:sprint*.74,
      monster:Math.max(sprint*.66,smoothstep(charge,.22,.86)*.94),
      speed:sprint*.91,
      water:Math.max(sprint*.80,dribbling ? .19+smoothstep(velocity,.8,6.3)*.38 : 0),
      icebound:Math.max(sprint*.68,context.closeControl ? .46 : 0),
      neon:Math.max(sprint*.8,smoothstep(charge,.25,.9)*.78)
    }[this.id];
    const pulse=this.pulseState;
    const cinematic=pulse.event==='goal' || pulse.event==='egoist';
    const fadeStart=cinematic ? Math.max(0,pulse.duration-.42) : pulse.duration*.36;
    const flare=pulse.gain*(1-smoothstep(pulse.age,fadeStart,Math.max(.001,pulse.duration)));
    const wanted=Math.max(base*(.79+.21*stamina),flare);
    this.strength=damp(this.strength,wanted,wanted>this.strength ? 15 : 7,dt);
    const visible=this.strength>.025;
    this.effect.root.visible=visible;
    this.iris.emissiveIntensity=.24+this.strength*.93;
    for (const eye of this.eyes) {
      eye.visible=visible;
      eye.material.uniforms.strength.value=this.strength*(this.reduced ? .49 : .85);
      eye.material.uniforms.tint.value.copy(this.iris.emissive);
    }
    if (!visible) return;
    this.effect.root.scale.setScalar(.88+Math.min(1.85,this.strength)*.19);
    this.effect.draw({clock:this.reduced ? 0 : this.clock,strength:this.strength*(this.reduced ? .56 : 1),speed:velocity,
      pulse,stride,charge,dribbling,preview,burst:context.burst ?? 0});
  }
}
