const HEAT_CHECK = Object.freeze({ release:.84, impact:1.04 });

// Columns: time, foot reach, sweep, lift, toe pitch, hips up, spine pitch, arm balance,
// support-foot reach, slide height blend. Distances are offsets from the running pose.
function actionClip(duration, contact, keys) {
  const frames = [[0],...keys,[1]].map(frame => Array.from({length:10},(_,i)=>frame[i] ?? 0));
  // Preserve the speed through each pose without overshooting the authored positions.
  const slopes = frames.map((frame,index) => frame.map((value,channel)=>{
    if (channel === 0 || index === 0 || index === frames.length-1) return 0;
    const previous = frames[index-1], next = frames[index+1];
    const incomingTime = frame[0]-previous[0], outgoingTime = next[0]-frame[0];
    const incoming = (value-previous[channel])/incomingTime, outgoing = (next[channel]-value)/outgoingTime;
    if (incoming*outgoing <= 0) return 0;
    const firstWeight = 2*outgoingTime+incomingTime, secondWeight = outgoingTime+2*incomingTime;
    return (firstWeight+secondWeight)/(firstWeight/incoming+secondWeight/outgoing);
  }));
  return {duration,contact,frames,slopes};
}

const ATHLETIC_ACTIONS = {
  // Driven kicks load the support leg, accelerate through contact, then recover in stride.
  shot:actionClip(.37,.095,[
    [.06,-.09,.03,.06,-.14,-.018,.05,.12,.04],
    [.14,-.23,.06,.17,-.29,-.045,.13,.24,.12],
    [.20,-.02,.10,.13,-.12,-.022,.18,.37,.14],
    [.095/.37,.52,.12,.12,.24,.011,.22,.48,.11],
    [.35,.62,.13,.19,.34,.044,.22,.50,.02],
    [.49,.60,.07,.24,.37,.052,.13,.34,-.08],
    [.66,.30,.01,.17,.18,.037,.07,.21,-.07],
    [.83,.08,-.02,.045,.02,-.015,.035,.09,-.01]
  ]),
  pass:actionClip(.30,.072,[
    [.06,-.08,.04,.03,-.12,-.01,.05,.09,.034],
    [.12,-.18,.09,.07,-.28,-.024,.10,.17,.075],
    [.18,.06,.09,.07,-.06,-.017,.15,.23,.082],
    [.24,.44,.07,.08,.13,0,.21,.31,.054],
    [.37,.51,.07,.11,.23,.014,.18,.28,-.02],
    [.55,.43,.03,.14,.26,.02,.13,.22,-.065],
    [.72,.19,.01,.088,.14,.012,.065,.123,-.04],
    [.86,.065,0,.025,.038,-.008,.024,.052,0]
  ]),
  lob:actionClip(.40,.094,[
    [.055,-.10,.02,.047,-.11,-.02,.03,.17,.036],
    [.12,-.205,.065,.10,-.24,-.051,.04,.37,.096],
    [.18,.15,.09,.052,-.28,-.042,-.035,.42,.106],
    [.235,.50,.08,.11,-.23,-.015,-.11,.44,.075],
    [.34,.54,.11,.22,-.04,.042,-.17,.46,.018],
    [.51,.49,.10,.28,.16,.07,-.16,.37,-.068],
    [.69,.25,.047,.18,.092,.043,-.079,.22,-.043],
    [.86,.056,.011,.034,.034,-.009,-.021,.07]
  ]),
  finesse:actionClip(.37,.095,[
    [.065,-.09,-.045,.034,-.10,-.015,.04,-.12,.044],
    [.13,-.21,-.10,.09,-.22,-.038,.075,-.25,.096],
    [.207,.065,-.07,.085,-.10,-.025,.12,-.10,.11],
    [.095/.37,.43,.06,.093,.12,.004,.17,.36,.07],
    [.37,.51,.19,.146,.25,.035,.16,.49,.008],
    [.53,.41,.24,.199,.28,.039,.10,.36,-.075],
    [.71,.17,.114,.11,.13,.019,.06,.22,-.045],
    [.87,.045,.019,.026,.03,-.005,.023,.063]
  ]),
  chip:actionClip(.40,.094,[
    [.06,-.057,.012,.04,-.058,-.012,-.01,.14,.045],
    [.13,-.12,.018,.081,-.17,-.05,-.044,.29,.101],
    [.189,.16,.025,.041,-.29,-.047,-.10,.31,.10],
    [.235,.42,.031,.071,-.31,-.028,-.16,.40,.071],
    [.34,.51,.044,.16,-.15,.023,-.18,.43,.016],
    [.53,.36,.055,.264,.06,.044,-.12,.31,-.041],
    [.71,.16,.026,.14,.09,.023,-.06,.19,-.031],
    [.87,.049,.01,.036,.029,-.005,-.016,.051]
  ]),
  'quick-shot':actionClip(.25,0,[
    [.08,.19,.018,.04,.07,-.017,.06,.20,.05],
    [.17,.50,.055,.09,.20,-.021,.16,.44,.075],
    [.29,.61,.085,.14,.35,.018,.24,.54,.033],
    [.43,.55,.066,.19,.34,.037,.20,.47,-.045],
    [.61,.32,.037,.134,.212,.024,.128,.32,-.074],
    [.77,.126,.015,.067,.103,.004,.047,.16,-.042],
    [.91,.025,0,.018,.025,-.006,.014,.042]
  ]),
  'half-volley':actionClip(.37,0,[
    [.07,.22,.012,.074,.12,-.029,-.08,.40,.041],
    [.13,.41,.03,.13,.23,-.055,-.12,.68,.07],
    [.22,.57,.05,.15,.28,.006,.12,.81,.06],
    [.34,.69,.075,.18,.31,.09,.26,.87,.014],
    [.49,.49,.06,.22,.26,.075,.19,.61,-.069],
    [.67,.24,.034,.102,.18,.035,.11,.41,-.044],
    [.82,.096,.016,.064,.088,.014,.053,.205,-.025],
    [.92,.022,.005,.016,.025,-.006,.016,.054]
  ]),
  push:actionClip(.34,.09,[
    [.06,-.076,0,.046,-.13,-.013,.07,.15,.062],
    [.14,-.21,0,.12,-.32,-.023,.14,.25,.13],
    [.205,.09,.011,.084,-.08,-.01,.18,.30,.11],
    [.09/.34,.53,.02,.045,.08,0,.23,.34,.067],
    [.38,.63,.044,.069,.215,.012,.21,.33,.024],
    [.51,.50,.049,.114,.267,.023,.17,.26,-.035],
    [.68,.24,.035,.09,.132,.015,.13,.18,-.054],
    [.85,.06,.010,.027,.022,-.005,.044,.052]
  ]),
  flick:actionClip(.51,.17,[
    [.085,-.08,-.02,.06,-.14,-.024,.09,.15,.05],
    [.20,-.25,-.08,.11,-.36,-.075,.26,.34,.13],
    [.265,-.39,-.028,.19,.07,-.016,.33,.48,.08],
    [.17/.51,-.42,.075,.29,.66,.073,.39,.61,.021],
    [.425,-.18,.162,.30,.59,.128,.36,.65,-.064],
    [.54,.14,.18,.25,.36,.15,.27,.59,-.108],
    [.73,.33,.08,.135,-.10,.049,.13,.31,-.057],
    [.86,.155,.028,.048,-.069,-.018,.045,.14,-.01],
    [.94,.036,0,.02,-.017,-.007,.018,.05]
  ]),
  cut:actionClip(.39,.12,[
    [.065,.066,-.08,.09,-.07,-.018,.034,-.10,.056],
    [.16,.23,-.26,.23,-.22,-.045,.10,-.27,.128],
    [.235,.33,-.055,.19,-.05,-.063,.18,.07,.14],
    [.12/.39,.37,.28,.12,.21,-.062,.24,.62,.088],
    [.43,.20,.38,.079,.24,-.027,.19,.64,.011],
    [.60,-.04,.39,.085,.18,.013,.12,.51,-.051],
    [.76,-.08,.16,.091,.078,.019,.06,.26,-.021],
    [.91,-.022,.029,.027,.012,-.005,.02,.07]
  ]),
  'carry-cut':actionClip(.25,.065,[
    [.06,-.024,-.020,.023,-.051,-.012,.023,.073,.033],
    [.14,-.06,-.055,.056,-.14,-.027,.06,.18,.074],
    [.20,.08,.056,.054,-.035,-.034,.09,.24,.082],
    [.26,.30,.19,.046,.13,-.034,.13,.30,.04],
    [.39,.285,.24,.034,.16,-.03,.103,.26,.012],
    [.52,.18,.22,.033,.13,-.023,.065,.22,-.026],
    [.72,.074,.108,.040,.05,-.009,.034,.12,-.038],
    [.87,.015,.023,.010,.012,.004,.016,.04]
  ]),
  // Receptions start as the ball reaches the player and give under the impact.
  tap:actionClip(.25,0,[
    [.08,.12,.035,.028,.044,-.017,.063,.13,.038],
    [.16,.29,.064,.056,.14,-.027,.104,.26,.074],
    [.24,.43,.09,.067,.22,-.022,.13,.34,.08],
    [.34,.37,.115,.052,.25,-.031,.116,.29,.035],
    [.50,.23,.085,.085,.23,-.012,.086,.21,-.025],
    [.67,.115,.045,.075,.14,.011,.059,.133,-.047],
    [.84,.034,.013,.031,.046,.006,.023,.052]
  ]),
  intercept:actionClip(.33,0,[
    [.07,.16,.074,.043,-.11,-.024,.067,.26,.05],
    [.15,.32,.19,.086,-.18,-.053,.153,.48,.106],
    [.26,.43,.27,.073,-.08,-.084,.218,.60,.12],
    [.37,.29,.25,.061,.11,-.09,.241,.57,.079],
    [.50,.14,.19,.081,.22,-.06,.17,.45,.004],
    [.65,.055,.104,.11,.18,-.026,.085,.28,-.042],
    [.80,.037,.039,.062,.096,.011,.04,.14,-.038],
    [.91,.012,.012,.021,.034,.006,.014,.051]
  ]),
  'chest-trap':actionClip(.30,0,[
    [.06,-.026,0,.043,-.024,.018,-.11,.28,.035],
    [.16,-.068,0,.097,-.072,.042,-.254,.61,.074],
    [.30,-.06,.006,.11,-.08,.038,-.26,.73,.084],
    [.43,.034,.016,.091,-.026,-.012,-.053,.57,.032],
    [.58,.17,.02,.08,.08,-.04,.22,.41,-.043],
    [.74,.12,.016,.092,.089,-.023,.15,.27,-.052],
    [.87,.04,.006,.041,.034,.008,.045,.104]
  ]),
  'heel-trap':actionClip(.28,0,[
    [.07,-.11,.019,.048,-.12,-.01,.09,.18,.041],
    [.19,-.28,.034,.15,-.29,-.023,.19,.34,.084],
    [.33,-.38,.04,.17,-.42,-.026,.24,.43,.076],
    [.43,-.27,.071,.204,-.18,-.02,.20,.38,.033],
    [.57,.019,.08,.145,.145,-.009,.13,.29,-.008],
    [.69,.13,.048,.094,.17,.01,.077,.211,-.047],
    [.84,.068,.019,.033,.088,.016,.029,.092,-.023]
  ]),
  'side-trap':actionClip(.26,0,[
    [.06,.03,.089,.036,-.048,-.016,.041,.14,.03],
    [.18,.08,.27,.099,-.17,-.037,.112,.38,.073],
    [.32,.13,.38,.09,-.12,-.053,.16,.58,.068],
    [.44,.221,.30,.063,.018,-.034,.149,.49,.023],
    [.59,.272,.187,.06,.08,-.008,.09,.34,-.027],
    [.73,.156,.091,.082,.087,.012,.043,.205,-.04],
    [.87,.052,.025,.035,.034,.008,.02,.083,-.012]
  ]),
  // Defensive moves continue through balance and recovery even on a miss.
  press:actionClip(.34,0,[
    [.08,-.06,.012,.05,-.12,-.02,.106,.18,.085],
    [.20,.16,.037,.10,.032,-.045,.24,.32,.10],
    [.34,.34,.068,.074,.16,-.065,.30,.48,.046],
    [.49,.31,.081,.037,.18,-.054,.263,.42,-.065],
    [.62,.14,.058,.085,.104,-.02,.20,.28,-.075],
    [.77,.047,.036,.083,.05,.02,.10,.18,-.035],
    [.91,.012,.014,.022,.016,.009,.028,.048]
  ]),
  poke:actionClip(.25,0,[
    [.065,.11,.025,.035,.085,-.027,.052,.175,.047],
    [.13,.31,.059,.071,.158,-.052,.129,.35,.086],
    [.22,.46,.081,.085,.224,-.07,.195,.46,.065],
    [.34,.36,.098,.057,.268,-.057,.185,.38,.013],
    [.50,.20,.064,.08,.218,-.021,.124,.256,-.047],
    [.67,.088,.036,.091,.123,.009,.063,.16,-.046],
    [.84,.032,.01,.036,.041,.006,.024,.055]
  ]),
  slide:actionClip(.52,0,[
    [.06,.036,.04,.03,-.10,-.01,.13,.18,.025,.08],
    [.15,.089,.075,.043,-.14,-.024,.091,.42,-.08,.48],
    [.24,.145,.1,.018,-.04,-.029,-.068,.64,-.21,.88],
    [.36,.17,.13,.012,.03,-.023,-.20,.67,-.29,1],
    [.52,.134,.105,.02,.078,-.023,-.14,.53,-.27,.93],
    [.64,.084,.076,.08,.041,-.020,.12,.39,-.19,.71],
    [.76,-.075,.041,.146,-.025,.024,.26,.29,-.09,.44],
    [.88,-.036,.025,.068,.024,.04,.17,.14,.033,.16],
    [.95,.014,0,.033,.015,.016,.067,.056,.028,.046]
  ]),
  dash:actionClip(.32,0,[
    [.07,-.037,.015,.034,-.095,-.021,.086,.16,.04],
    [.18,-.16,.032,.07,-.16,-.046,.21,.29,.10],
    [.31,.075,.059,.17,-.056,-.019,.31,.46,-.012],
    [.44,.36,.052,.24,.095,.035,.29,.43,-.13],
    [.56,.39,.032,.13,.20,.056,.22,.34,-.10],
    [.70,.21,.029,.055,.19,.03,.148,.25,-.036],
    [.86,.071,.012,.046,.06,.014,.055,.102,.03]
  ]),
  backstep:actionClip(.30,0,[
    [.07,-.068,.022,.031,-.069,-.017,-.075,.18,.07],
    [.18,-.198,.053,.113,-.132,-.036,-.13,.33,.13],
    [.31,-.36,.073,.157,-.18,-.025,-.19,.452,.11],
    [.43,-.39,.092,.081,-.09,.017,-.16,.39,.048],
    [.57,-.26,.078,.036,.093,.011,-.083,.29,-.06],
    [.71,-.09,.042,.075,.097,-.018,.01,.18,-.049],
    [.86,-.021,.013,.032,.035,-.012,.026,.069]
  ]),
  // Aerial clips separate preparation, strike, airborne follow-through and landing.
  volley:actionClip(.51,.12,[
    [.06,-.12,.083,.106,-.16,-.024,-.069,.28,.056],
    [.12,-.30,.23,.29,-.38,-.05,-.17,.58,.102],
    [.18,-.02,.27,.48,-.12,.025,-.255,.73,.014],
    [.12/.51,.61,.21,.79,.22,.10,-.31,.86,-.092],
    [.34,.72,.19,.82,.34,.156,-.275,.81,-.142],
    [.47,.68,.13,.63,.45,.155,-.156,.60,-.129],
    [.61,.431,.096,.39,.31,.107,.015,.48,-.066],
    [.76,.15,.05,.16,.092,.025,.092,.29,.015],
    [.90,.027,.015,.059,.018,-.032,.115,.14,.051]
  ]),
  scissor:actionClip(.55,.135,[
    [.06,-.12,.082,.093,-.138,-.021,-.081,.24,.046],
    [.11,-.24,.19,.22,-.28,-.046,-.21,.52,.095],
    [.18,-.073,.306,.422,-.033,.032,-.273,.69,-.019],
    [.135/.55,.52,.43,.73,.22,.17,-.36,.97,-.11],
    [.34,.65,.40,.77,.30,.229,-.362,.94,-.164],
    [.48,.66,.33,.58,.34,.243,-.32,.82,-.138],
    [.62,.39,.22,.35,.24,.183,-.18,.632,-.074],
    [.76,.17,.11,.142,.091,.049,-.004,.32,.028],
    [.89,.042,.031,.064,.031,-.023,.086,.152,.057]
  ]),
  bicycle:actionClip(.64,.18,[
    [.06,-.061,.044,.12,-.15,-.028,-.103,.27,.05],
    [.14,-.18,.11,.25,-.44,-.061,-.27,.56,.093],
    [.21,-.074,.13,.60,.045,.101,-.64,.77,-.05],
    [.18/.64,.25,.09,1.03,.70,.25,-1.04,.93,-.138],
    [.35,.48,.07,1.08,.74,.286,-1.29,.99,-.178],
    [.46,.55,.081,.87,.58,.265,-1.25,.93,-.136],
    [.58,.40,.115,.55,.32,.176,-.89,.70,-.068],
    [.72,.24,.12,.26,.074,.089,-.50,.47,.018],
    [.84,.12,.09,.10,-.16,.029,-.22,.30,.063],
    [.93,.034,.025,.037,-.051,-.042,.053,.12,.021]
  ]),
  header:actionClip(.39,.12,[
    [.07,-.041,0,.069,0,-.024,-.135,.19,.044],
    [.15,-.10,0,.14,0,-.054,-.33,.51,.067],
    [.226,-.022,.008,.167,.013,.043,-.126,.61,.022],
    [.12/.39,.10,.014,.18,.024,.16,.33,.65,-.073],
    [.41,.154,.019,.139,.043,.154,.36,.56,-.101],
    [.55,.11,.014,.07,.027,.10,.23,.4,-.071],
    [.69,.061,.018,.104,.06,.057,.116,.27,-.035],
    [.85,.021,.006,.030,.031,-.024,.078,.11,.027]
  ]),
  'dive-header':actionClip(.47,.12,[
    [.07,-.059,.009,.081,-.023,-.021,-.087,.29,.056],
    [.15,-.12,.018,.18,-.014,-.04,-.19,.72,.10],
    [.20,-.014,.033,.224,.024,.069,.30,.79,-.032],
    [.12/.47,.18,.04,.24,.051,.19,.83,.84,-.125],
    [.38,.31,.073,.276,.077,.228,.93,.81,-.19],
    [.55,.37,.08,.22,.08,.18,.92,.61,-.141],
    [.70,.22,.051,.128,.073,.079,.66,.43,-.044],
    [.82,.088,.021,.086,.064,.02,.36,.274,.052],
    [.93,.016,.007,.029,.026,-.023,.134,.086,.026]
  ])
};

const CANOPY_SALUTE = Object.freeze({pose:9,takeoff:.19,landing:.76});

function tidalSlideTravel(age, duration) {
  const t = Math.min(1,Math.max(0,age/duration));
  // A short plant feeds into a glide that still has forward speed at the replay cut.
  return (Math.expm1(-18*t)*1.35/18-Math.expm1(-1.35*t)) /
    (Math.expm1(-18)*1.35/18-Math.expm1(-1.35));
}

class AthleticAnimator {
  constructor(rig) {
    const { Vector3, Quaternion, Euler, Matrix4 } = window.THREE;
    this.rig = rig;
    this.down = new Vector3(0,-1,0);
    this.side = new Vector3(1,0,0);
    this.q = new Quaternion();
    this.rootPoint=new Vector3();
    this.rootRotation=new Quaternion();
    this.invPelvis = new Quaternion();
    this.euler = new Euler(0,0,0,'YXZ');
    this.armReach=new Vector3();
    this.armElbow=new Vector3();
    this.armAxis=new Vector3();
    this.armShoulder=new Quaternion();
    this.kneeThigh=new Quaternion();
    this.kneeShin=new Quaternion();
    this.kneeBoot=new Quaternion();
    this.palmX=new Vector3();
    this.palmY=new Vector3();
    this.palmZ=new Vector3(0,0,1);
    this.palmBasis=new Matrix4();
    this.palmRotation=new Quaternion();
    this.feet = [1,-1].map(side => ({
      side, target:new Vector3(), hip:new Vector3(), bend:new Vector3(), knee:new Vector3(), plant:new Vector3(),
      thighQ:new Quaternion(), shinQ:new Quaternion(), shoeQ:new Quaternion()
    }));
    this.reset();
  }

  reset() {
    this.phase = this.clock = this.speed = this.run = this.dribble = this.bank = this.stance = this.slide = 0;
    this.previousSpeed = this.driveLean = this.celebrating = this.celebrationWeight = this.sideStep = 0;
    this.torsoBreath = 0;
    this.celebrationKind = 0;
    this.celebrationDuration = 2.5;
    this.slideReach = 2.16;
    this.pointDown = false;
    this.kneelAge = -1;
    this.action = this.outgoing = null;
    this.chargeAmount = 0;
    this.chargeKey = this.chargeFoot = null;
    this.downAge = -1;
    this.rig.group.rotation.set(0,0,0);
    this.rig.group.position.set(0,0,0);
    this.actionOutput = this.actionScratch();
    this.touch = 0;
    this.dribbleStep=0;
    this.contactFoot=0;
    for (const foot of this.feet) foot.planted=false;
    this.ready = false;
  }

  actionScratch() {
    return {left:[0,0,0,0],right:[0,0,0,0],hop:0,spine:0,shoulder:0,twist:0,hip:0,slide:0,
      leftSupport:0,rightSupport:0,leftSwing:0,rightSwing:0,leftInstep:0,rightInstep:0};
  }

  play(kind, localYaw, foot, ballHeight, power) {
    const profile = ATHLETIC_ACTIONS[kind] ?? ATHLETIC_ACTIONS.shot;
    this.outgoing = this.action;
    this.action = { profile, kind, age:0, exit:null, yaw:localYaw, foot, ballHeight,power };
  }

  cancel(kind) {
    if (this.action?.kind === kind && this.action.exit === null) this.action.exit = 0;
  }

  celebrate(kind, pointDown = false, slideReach = 2.16, duration = 2.5) {
    this.celebrationKind = kind;
    this.pointDown = pointDown;
    this.slideReach = slideReach;
    this.celebrating = this.celebrationDuration = duration;
  }
  rubShoulder(arm,side,age,alpha) {
    const {lerp,smoothstep}=window.THREE.MathUtils,upper=side>0;
    const fold=smoothstep(age,upper ? .03 : .16,upper ? .36 : .48)*
      (1-smoothstep(age,upper ? 2.11 : 1.99,upper ? 2.49 : 2.38));
    const stroke=age*Math.PI*2*2.3+(upper ? 0 : .24);
    const rubGain=smoothstep(age,.34,.58)*(1-smoothstep(age,1.78,2.17));
    // Keep both arms on nearly the same beat so the crossed forearms keep their separation.
    const rub=(Math.sin(stroke)*.91+Math.sin(stroke*2+.38)*.09)*rubGain;
    const aim=this.armReach.set(
      side*lerp(.240,(upper ? -.061 : -.052)-rub*.017,fold),
      lerp(.085,(upper ? .484 : .326)+rub*.064,fold),
      lerp(.144,(upper ? .198 : .222)+rub*.008,fold)
    );
    const elbow=this.armElbow.set(side*.51,(upper ? -.08 : -.60)+rub*.23,1.26);
    this.reachArm(arm,aim,elbow,alpha);
    // The palm faces the upper arm while the fingertips extend toward the opposite shoulder.
    this.palmY.set(side,-(upper ? .28 : .61)+rub*.17,.16).normalize();
    this.turnPalm(arm,this.palmY,fold,alpha);
    for (const [i,finger] of arm.userData.fingers.entries()) finger.rotation.x=lerp(finger.rotation.x,-(.21+i*.035)*fold,alpha);
  }

  reachArm(arm, aim, elbow, alpha) {
    aim.sub(arm.position);
    const reach=Math.min(.386,aim.length());
    const ray=this.armAxis.copy(aim).normalize();
    // Route the upper forearm over the other arm and the lower forearm forward of it.
    aim.copy(ray).multiplyScalar(reach);
    elbow.addScaledVector(ray,-ray.dot(elbow)).normalize();
    const along=(.213**2+reach**2-.178**2)/(2*reach);
    elbow.multiplyScalar(Math.sqrt(Math.max(0,.213**2-along**2))).addScaledVector(ray,along);
    this.armShoulder.setFromUnitVectors(this.down,ray.copy(elbow).normalize());
    arm.quaternion.slerp(this.armShoulder,alpha);
    ray.copy(aim).sub(elbow).normalize().applyQuaternion(this.armShoulder.invert());
    this.q.setFromUnitVectors(this.down,ray);
    arm.userData.elbow.quaternion.slerp(this.q,alpha);
  }

  turnPalm(arm, up, fold, alpha) {
    const {elbow,wrist}=arm.userData;
    this.palmX.crossVectors(up,this.palmZ.set(0,0,1)).normalize();
    this.palmZ.crossVectors(this.palmX,up);
    this.palmRotation.setFromRotationMatrix(this.palmBasis.makeBasis(this.palmX,up,this.palmZ));
    this.q.copy(arm.quaternion).multiply(elbow.quaternion).invert().multiply(this.palmRotation);
    this.palmRotation.setFromEuler(this.euler.set(-.12,Math.sign(arm.position.x)*.16,0));
    wrist.quaternion.slerp(this.palmRotation.slerp(this.q,fold),alpha);
  }

  heatCheckArm(arm,left,age,alpha) {
    const {lerp,smoothstep}=window.THREE.MathUtils;
    const reach=smoothstep(age,.06,.43);
    const draw=smoothstep(age,.18,.69);
    const loose=smoothstep(age,HEAT_CHECK.release,HEAT_CHECK.release+.105);
    const settle=smoothstep(age,1.04,1.45);
    const aim=left ? this.armReach.set(lerp(.32,.63,reach),lerp(.31,.46,reach)+.046*(loose-settle),lerp(.22,.116,reach)) :
      this.armReach.set(.068-.184*draw-.19*loose,.34+.226*draw-.13*settle,.19-.061*draw+.04*loose);
    this.reachArm(arm,aim,this.armElbow.set(left ? .52 : -1,left ? -1 : -.85+draw,.12),alpha);
    const up=left ? this.palmY.set(-.95,-.10,-.31) : this.palmY.set(-.72,-.69,.08);
    this.turnPalm(arm,up.normalize(),1,alpha);
    for(const [i,finger] of arm.userData.fingers.entries()) {
      const curl=left ? (i===0 ? lerp(-1.32,.26,loose) : -1.65) : lerp(-1.14,-.13,loose);
      finger.rotation.x=lerp(finger.rotation.x,curl,alpha);
    }
  }

  tidalSalute(arm, left, age, weight, alpha) {
    const {lerp,smoothstep}=window.THREE.MathUtils;
    const settle=smoothstep(age,.07,.41);
    const breath=Math.sin(age*3.15)*.009;
    const aim=left ? this.armReach.set(lerp(.13,-.032,settle),.284+breath,.168) :
      this.armReach.set(-.217,lerp(.463,.748,settle)+breath,.157);
    const bend=left ? this.armElbow.set(.25,-1,.86) : this.armElbow.set(-1,.12,.35);
    this.reachArm(arm,aim,bend,alpha*weight);
    const up=left ? this.palmY.set(.97,-.19,-.085) : this.palmY.set(-.84,-.54,-.055);
    this.turnPalm(arm,up.normalize(),1,alpha*weight);
    for (const [index,finger] of arm.userData.fingers.entries()) {
      finger.rotation.x=lerp(finger.rotation.x,left ? -.28 : index<2 ? -.05 : -.80,alpha*weight);
    }
  }

  plantSlideKnee(leg, foot, weight) {
    this.kneeThigh.setFromUnitVectors(this.down,foot.hip.set(foot.side*.064,-.836,.545).normalize().applyQuaternion(this.invPelvis));
    this.kneeShin.setFromUnitVectors(this.down,foot.bend.set(foot.side*.078,.47,-.88).normalize().applyQuaternion(this.invPelvis));
    const {knee,ankle}=leg.userData;
    leg.quaternion.slerp(this.kneeThigh,weight);
    knee.quaternion.slerp(this.q.copy(this.kneeThigh).invert().multiply(this.kneeShin),weight);
    this.kneeBoot.setFromEuler(this.euler.set(.55,foot.side*.12,0));
    ankle.quaternion.slerp(this.q.copy(this.kneeShin).invert().multiply(this.invPelvis).multiply(this.kneeBoot),weight);
  }
  knockDown(side) { this.downAge = 0; this.downSide = side; this.action = this.outgoing = null; this.chargeAmount = 0; }
  stagger(side) {
    this.kneelAge = 0;
    this.kneelSide = side;
    this.action = this.outgoing = null;
    this.chargeAmount = 0;
  }

  addAction(action, dt, gain, pose) {
    const { clamp, smoothstep } = window.THREE.MathUtils;
    if (!action) return false;
    action.age += dt;
    if (action.exit !== null) action.exit += dt;
    const t = action.age / action.profile.duration;
    if (t >= 1 || (action.exit !== null && action.exit >= .11)) return false;
    if (gain <= 0) return true;
    const {frames,slopes} = action.profile;
    const next = Math.max(1,frames.findIndex(frame => frame[0] >= t));
    const a = frames[next-1], b = frames[next];
    const from = slopes[next-1], to = slopes[next];
    const span = b[0]-a[0], u = (t-a[0])/span;
    const curve = u*u*(3-2*u);
    const fromScale = u*(1-u)**2*span, toScale = -u*u*(1-u)*span;
    const val = i => a[i]+(b[i]-a[i])*curve+from[i]*fromScale+to[i]*toScale;
    const weight = gain * (action.exit === null ? 1 : 1 - smoothstep(action.exit,0,.11));
    const foot = action.foot === 'left' ? 1 : -1;
    const lateral = ['cut','carry-cut','side-trap','scissor','push'].includes(action.kind) ? Math.sign(action.yaw || foot) : foot;
    const strike = pose[foot > 0 ? 'left' : 'right'];
    const plant = pose[foot > 0 ? 'right' : 'left'];
    const bicycle = action.kind === 'bicycle';
    const aerial = action.kind === 'volley' || action.kind === 'scissor' || bicycle;
    const high = aerial ? smoothstep(action.ballHeight,.78,1.72) : 0;
    const heat = Math.sin(Math.PI * t) * weight;
    const swing = smoothstep(t,0,.15)*(1-smoothstep(t,.64,1))*weight;
    const sweep = action.kind === 'intercept' ? Math.sin(action.yaw)*1.3 : lateral;
    strike[0] += (val(2)*sweep+(action.kind==='push' ? val(1)*Math.sin(action.yaw)*.35 : 0))*weight;
    const power = action.kind === 'shot' || action.kind === 'finesse' ? .76+.44*(action.power ?? .5) : 1;
    strike[1] += val(3)*(aerial ? .61+high*.39 : power)*weight;
    strike[2] += val(1)*power*weight;
    strike[3] += val(4)*weight;
    plant[2] += val(8)*weight;
    if (aerial) {
      // The support leg scissors back as the leading foot climbs to meet a high ball.
      plant[2] -= heat*(bicycle ? .45 : .12 + high*.26);
      plant[1] += heat*(bicycle ? .31 : high*.16);
      plant[0] -= heat*foot*.1;
    }
    if (action.kind === 'scissor') { strike[0] += heat*lateral*.24; plant[0] -= heat*lateral*.13; }
    if (action.kind === 'flick') {
      plant[2] += heat*.06;
      plant[3] += Math.max(0,val(5))*1.8*weight;
    }
    pose.hop += val(5)*weight;
    pose.spine += val(6)*weight;
    pose.shoulder += val(7)*lateral*weight;
    pose.slide += val(9)*weight;
    pose.hip += (action.kind === 'cut' ? .19 : aerial ? .085 : .035)*lateral*heat;
    pose.twist += clamp(action.yaw,-1.45,1.45)*heat*.47;
    const support = swing*(aerial ? .51 : .86);
    const openInstep = ['pass','finesse','side-trap','intercept'].includes(action.kind);
    if (foot > 0) {
      pose.leftSwing = Math.max(pose.leftSwing,swing);
      if (openInstep) pose.leftInstep += .37*swing;
      pose.rightSupport = Math.max(pose.rightSupport,support);
    } else {
      pose.rightSwing = Math.max(pose.rightSwing,swing);
      if (openInstep) pose.rightInstep += .37*swing;
      pose.leftSupport = Math.max(pose.leftSupport,support);
    }
    return true;
  }

  rotation(node, x, y, z, alpha) {
    this.q.setFromEuler(this.euler.set(x,y,z));
    node.quaternion.slerp(this.q,alpha);
  }

  update(dt, speed, turn, slide, gait, stance, context = {}) {
    const { clamp, damp, lerp, smoothstep } = window.THREE.MathUtils;
    const v = this.rig;
    const alpha = this.ready ? 1-Math.exp(-17*dt) : 1;
    const smooth = (a,b,rate) => this.ready ? damp(a,b,rate,dt) : b;
    this.clock += dt;
    if (this.kneelAge>=0) this.kneelAge+=dt;
    const knees = smoothstep(this.kneelAge,.08,.57);
    const recoil = smoothstep(this.kneelAge,0,.11)*(1-smoothstep(this.kneelAge,.12,.38));
    const brace = smoothstep(this.kneelAge,.19,.43)*(1-smoothstep(this.kneelAge,.61,.99));
    this.speed = smooth(this.speed,speed,10);
    const launch = dt > 0 ? (this.speed - this.previousSpeed)/dt : 0;
    this.previousSpeed = this.speed;
    this.run = smooth(this.run,smoothstep(this.speed,.23,3.25),10);
    this.dribble = smooth(this.dribble,context.dribbling ? 1 : 0,12);
    const sideIntent = clamp((context.lateralSpeed ?? 0) / Math.max(2,this.speed),-1,1);
    this.sideStep = smooth(this.sideStep,sideIntent*(.52 + stance*.48)*this.run,9);
    this.bank = smooth(this.bank,clamp(turn,-1,1)*this.run + this.sideStep*.42,11);
    this.torsoBreath = Math.sin(this.clock*3.1)*(1-this.run)*.016;
    this.stance = smooth(this.stance,stance,12);
    this.slide = smooth(this.slide,slide,15);
    this.driveLean = smooth(this.driveLean,clamp(launch*.006,-.085,.11),10);
    const pace = smoothstep(this.speed,2,9.4);
    this.phase += Math.PI*2 * (.84+this.speed*.149+this.dribble*.12+(context.closeControl ? .43 : 0)) * this.run * dt;
    const stride=this.phase/(Math.PI*2);
    const previousStep=this.dribbleStep;
    this.dribbleStep=Math.floor(stride*2+.16);
    this.contactFoot=0;
    const pose = this.actionScratch();
    const actionGain = this.outgoing ? smoothstep(this.action?.age ?? .15,0,.10) : 1;
    if (!this.addAction(this.outgoing,dt,1-actionGain,pose) || actionGain >= 1) this.outgoing = null;
    if (!this.addAction(this.action,dt,actionGain,pose)) this.action = null;
    if (context.charge) {
      this.chargeKey = context.charge.key;
      this.chargeFoot = context.charge.foot;
    }
    this.chargeAmount = smooth(this.chargeAmount,context.charge ? .11+.89*context.charge.amount : 0,context.charge ? 14 : 29);
    const kickLeg = this.chargeFoot === 'left' ? 1 : -1;
    const instep = this.chargeKey === 'l';
    const charge = this.chargeAmount;
    const pull = pose[kickLeg > 0 ? 'left' : 'right'];
    pull[2] -= (instep ? .21 : .43)*charge;
    pull[1] += (instep ? .10 : .23)*charge;
    pull[0] += kickLeg*(instep ? .095 : .04)*charge;
    pose.twist += kickLeg*(instep ? .24 : .34)*charge;
    pose.spine -= (instep ? .055 : .15)*charge;
    this.actionOutput = pose;
    const cycleTurn = Math.sin(this.phase);
    const authoredSlide = this.action?.kind === 'slide' || this.outgoing?.kind === 'slide';
    const slideWeight = authoredSlide ? pose.slide : this.slide;
    const hipDrop = this.stance * .082 + slideWeight*.29;
    const hipBob = this.run*(.014+pace*.022) * (1-Math.cos(this.phase*2)) + (1-this.run)*Math.sin(this.clock*2.6)*.009;
    const shuffle = this.stance*this.sideStep*cycleTurn;
    const x = .069*this.bank + shuffle*.038 + pose.hip + recoil*(this.kneelSide ?? 1)*.064;
    const y = .676 + hipBob - hipDrop + pose.hop - knees*.406 + recoil*.044;
    const z = (pace*.05 + this.dribble*this.run*.029) * (1-slideWeight) - slideWeight*.12 + this.driveLean*.35-knees*.22-recoil*.088;
    const point = this.pointDown ? this.celebrationWeight : 0;
    const kind = this.celebrationKind;
    const emote = this.celebrationWeight;
    const gesture = Math.sin(this.clock*6.3)*emote;
    const stomp = kind===8 ? emote : 0;
    const cold=kind===6 ? emote : 0;
    const coldSettle=cold*(1-this.run);
    const previousAge = this.celebrationDuration-this.celebrating;
    this.celebrating = Math.max(0,this.celebrating-dt);
    this.celebrationWeight = smooth(this.celebrationWeight,this.celebrating ? 1 : 0,13);
    const age = this.celebrationDuration-this.celebrating;
    const heat=stomp*smoothstep(age,.045,.42);
    const recoilBow=heat*smoothstep(age,HEAT_CHECK.release,.95)*(1-smoothstep(age,.95,1.32));
    const canopy = kind===CANOPY_SALUTE.pose;
    const {takeoff,landing} = CANOPY_SALUTE;
    const flight = canopy ? clamp((age-takeoff)/(landing-takeoff),0,1) : 0;
    const lift = 4*flight*(1-flight);
    const raisedArm = canopy ? smoothstep(age,.11,.34)*(1-smoothstep(age,.48,landing)) : 0;
    const canopyPlant = canopy ? this.celebrationWeight*smoothstep(age,.04,takeoff) : 0;
    const crouch = canopy ? smoothstep(age,0,.12)*(1-smoothstep(age,.12,takeoff)) : 0;
    const absorb = canopy ? smoothstep(age,landing,.835)*(1-smoothstep(age,.84,1.14)) : 0;
    const kneeSlide = kind===5 ? emote*smoothstep(previousAge,0,.29) : 0;
    v.hips.position.set(lerp(v.hips.position.x,x-coldSettle*.024,alpha),
      lerp(v.hips.position.y,lerp(y-coldSettle*.018-.095*crouch-.093*absorb-.045*canopyPlant,.419+Math.sin(this.clock*4)*.003,kneeSlide),alpha),
      lerp(v.hips.position.z,lerp(z,.008,kneeSlide),alpha));
    this.rotation(v.hips, -.025+this.stance*.092+Math.min(0,pose.spine+.36)*.57-recoil*.22, .095*cycleTurn*this.run+pose.twist*.23+cold*.07, -this.bank*.105-pose.shoulder*.085+recoil*.16, alpha);
    const shiver=Math.sin(this.clock*6.1)*cold*.010;
    const forwardLean=pace*.17+this.driveLean+this.dribble*.07+.13*this.stance-.22*slideWeight
      +pose.spine+this.torsoBreath+point*.30+knees*.32+brace*.47-recoil*.38+shiver+.28*crouch+.12*absorb-.18*lift;
    this.rotation(v.body,lerp(forwardLean,-.14,kneeSlide),
      -.189*cycleTurn*this.run*(1-kneeSlide)+pose.twist+(kind===1 ? gesture*.13 : 0)+kneeSlide*.075-heat*1.22,
      -.195*this.bank-pose.shoulder*.245+raisedArm*.17+recoil*.18+shiver*.82+kneeSlide*.032+heat*.24+recoilBow*.14,alpha);
    this.rotation(v.head, -.48*(pace*.16+pose.spine)+this.stance*.03+point*.18+knees*.13+brace*.36-recoil*.24-cold*.105-kneeSlide*.10,
      -.44*pose.twist+.08*this.bank-cold*.044-kneeSlide*.10+heat*1.07, .14*this.bank+pose.shoulder*.095+cold*.069-kneeSlide*.066-heat*.12, alpha);
    this.invPelvis.copy(v.hips.quaternion).invert();

    const slideDistance = kind === 5 ? tidalSlideTravel(age,this.celebrationDuration)*this.slideReach : 0;
    const flip = kind === 7 ? smoothstep(age,.19,.92)*Math.PI*2 : 0;
    const spin = this.celebrationWeight && age < 1 ? flip : 0;
    // A cinematic fall holds through the cut and never alters tackle stun timers.
    this.downAge = this.downAge < 0 ? -1 : context.holdFall ? Math.min(.85,this.downAge+dt*.52) : this.downAge+dt;
    const down = this.downAge < 0 ? 0 : smoothstep(this.downAge,0,.14)*(1-smoothstep(this.downAge,1,1.27));
    const fallBrace = smoothstep(this.downAge,.02,.12)*(1-smoothstep(this.downAge,.18,.37));
    const getUpBrace = smoothstep(this.downAge,.94,1.08)*(1-smoothstep(this.downAge,1.09,1.22));
    if (this.downAge > 1.28) this.downAge = -1;
    const rise = this.downAge > 1 ? Math.sin(Math.PI*smoothstep(this.downAge,1,1.27))*.10 : 0;
    const kip = rise*10;
    const overheadAge = this.action?.kind==='bicycle' ? this.action.age : 0;
    const overhead = (smoothstep(overheadAge,.028,.23)+smoothstep(overheadAge,.23,.62))*Math.PI;
    const aerialLift = .87*(1-Math.cos(overhead))+.44*Math.sin(overhead*.5);
    const scissor = this.action?.kind==='scissor' ? Math.sin(Math.PI*clamp(this.action.age/.55,0,1))*.31*Math.sign(this.action.yaw || 1) : 0;
    const rootAlpha=this.ready ? 1-Math.exp(-36*dt) : 1;
    const canopyYaw = Math.PI*smoothstep(flight,.07,.94)*this.celebrationWeight;
    this.rootRotation.setFromEuler(this.euler.set(-spin-overhead,canopyYaw,(this.downSide ?? 1)*down*1.48+scissor));
    v.group.quaternion.slerp(this.rootRotation,canopy ? 1 : rootAlpha);
    const hop = (kind===3 ? emote*.26 : kind===2 ? emote*.15 : 0)*Math.max(0,Math.sin(age*7.7));
    const coldHop=coldSettle*.12*Math.sin(Math.PI*smoothstep(age,0,.40));
    const fallHeight=context.holdFall ? .245 : .32;
    this.rootPoint.set(0,down*fallHeight+rise+(.76*(1-Math.cos(spin))+.76*Math.sin(spin*.5))+aerialLift+Math.abs(scissor)*.32+hop+coldHop+.53*lift,
      .76*Math.sin(spin)+slideDistance+(canopy ? .42*smoothstep(flight,0,1) : 0));
    v.group.position.lerp(this.rootPoint,rootAlpha);
    if (canopy) v.group.position.y=this.rootPoint.y;
    this.touch = 0;
    this.touchSide = 0;
    for (const foot of this.feet) {
      const left = foot.side > 0;
      const plantedKnee = smoothstep(this.kneelAge,left ? .10 : .17,left ? .51 : .60);
      const leg = left ? v.leftLeg : v.rightLeg;
      const arm = left ? v.leftArm : v.rightArm;
      const action = left ? pose.left : pose.right;
      const support = left ? pose.leftSupport : pose.rightSupport;
      const activeFoot = left ? pose.leftSwing : pose.rightSwing;
      const u = (stride + (left ? 0:.5))%1;
      const stanceEnd = lerp(.62,.46,pace);
      const swing = smoothstep(u,stanceEnd,1);
      // Nearly constant rearward travel through the middle of stance reduces planted-foot skating.
      const load = clamp(u/stanceEnd,0,1);
      const stanceTravel = lerp(load,smoothstep(load,0,1),.35);
      const strideZ = u < stanceEnd ? lerp(1,-1,stanceTravel) : lerp(-1,1,swing);
      const strideY = u < stanceEnd ? 0 : Math.sin(Math.PI*swing);
      const tap = smoothstep(u,.66,.89)*(1-smoothstep(u,.94,1));
      const footZ = lerp(.22,.39,pace)*strideZ*this.run*gait*(1-.19*this.dribble)*(context.closeControl ? .75 : 1);
      const ball = context.ball;
      const wantsTouch = ball && !this.action && !context.charge && down<.08 && gait>0 && ball.z>.18 && ball.z<.95 && ball.y<.27 && Math.abs(ball.x)<.53;
      const tapWeight = wantsTouch ? tap*this.dribble*this.run*(1-support)*(1-slideWeight) : 0;
      const reach = wantsTouch ? clamp(ball.z-.18,-.03,.55) : 0;
      const touchX = wantsTouch ? clamp(ball.x+foot.side*.083,-.32,.32) : 0;
      if (this.dribbleStep!==previousStep && Boolean(this.dribbleStep%2)===!left && tapWeight>.18 && this.speed>1.25) this.contactFoot=foot.side;
      if (tapWeight > this.touch) { this.touch = tapWeight; this.touchSide = foot.side; }
      const roll = load < .22 ? lerp(-.20,0,smoothstep(load,0,.22)) : lerp(0,.33,smoothstep(load,.58,1));
      const tilt = ((u < stanceEnd ? roll : lerp(.33,-.20,swing))*this.run*(1-activeFoot*.82)
        + action[3]+tapWeight*.26)*(1-slideWeight*.52);
      const footYaw = foot.side*(.065+.27*tapWeight+(left ? pose.leftInstep : pose.rightInstep)+canopyPlant*.18);
      foot.shoeQ.setFromEuler(this.euler.set(tilt+plantedKnee*.93,footYaw+(instep && foot.side===kickLeg ? kickLeg*charge*.59 : 0),0));
      const contact = v.soleClearance(foot.shoeQ);
      const sideTravel = this.sideStep * .22 * strideZ * (1-support) * (1-slideWeight);
      const aerialClearance = smoothstep(action[1],.19,.71) * foot.side * .25;
      const targetX = (.143+this.stance*.092+.085*stomp+.055*kneeSlide+plantedKnee*.069)*foot.side*(1-.28*slideWeight) + sideTravel + action[0] + aerialClearance;
      const strideWeight = (1-support)*(1-.78*activeFoot);
      const targetY = contact + strideY*(.085+.15*pace)*this.run*strideWeight*(1-slideWeight)*(1-.30*this.stance)
        + action[1]+Math.max(0,pose.hop)+kip*.21+getUpBrace*(left ? .06 : .13)
        +(left ? stomp*.18*(1-smoothstep(age,.17,.37)) : coldHop*.57);
      const chargeStride = foot.side === kickLeg ? 1-.59*charge : 1;
      const targetZ = lerp(footZ*chargeStride*strideWeight*(1-.78*slideWeight)*(1-.57*Math.abs(this.sideStep))+action[2]
        +slideWeight*(left ? .36 : .48)-kneeSlide*.40+kip*.255
        +coldSettle*(left ? .072 : -.095)-plantedKnee*(left ? .67 : .63),reach,tapWeight*.89*(1-charge));
      const footAlpha=lerp(alpha,1-Math.exp(-38*dt),Math.max(tapWeight,activeFoot));
      foot.target.set(
        lerp(foot.target.x,lerp(lerp(targetX,touchX,tapWeight*.94),foot.side*(.325-lift*.14),canopyPlant),footAlpha),
        lerp(lerp(foot.target.y,Math.max(contact,targetY),footAlpha),contact+lift*(left ? .065 : .16),canopyPlant),
        lerp(foot.target.z,lerp(targetZ,foot.side*.075-lift*(left ? .12 : .19),canopyPlant),footAlpha)
      );
      const planting=context.moveZ!==undefined && u<stanceEnd && activeFoot<.18 && support<.15 && slideWeight<.15
        && down<.10 && (!emote || kind===6) && this.run>.44;
      if (planting) {
        if (!foot.planted) foot.plant.copy(foot.target);
        else {
          const c=Math.cos(context.turnDelta),s=Math.sin(context.turnDelta), x=foot.plant.x,z=foot.plant.z;
          foot.plant.set(c*x-s*z-context.moveX,foot.plant.y,s*x+c*z-context.moveZ);
          const reach=smoothstep(Math.hypot(foot.plant.x,foot.plant.z),.38,.57);
          const grip=smoothstep(load,.06,.23)*(1-smoothstep(load,.54,.91))*(1-reach)*(1-charge*.75);
          foot.target.x=lerp(foot.target.x,foot.plant.x,grip);
          foot.target.z=lerp(foot.target.z,foot.plant.z,grip);
        }
      }
      foot.planted=planting;
      foot.target.y = Math.max(contact,foot.target.y);
      this.solve(leg,foot,plantedKnee);
      if (kneeSlide>.001) this.plantSlideKnee(leg,foot,kneeSlide);
      if (kind===8 && this.celebrating>0) {
        this.heatCheckArm(arm,left,age,alpha);
        continue;
      }
      if (kind===6 && this.celebrating>0) {
        this.rubShoulder(arm,foot.side,age,alpha);
        continue;
      }
      if (kneeSlide>.001) {
        this.tidalSalute(arm,left,age,kneeSlide,alpha);
        continue;
      }
      const cycle = Math.sin(Math.PI*2*u);
      const braceArm = foot.side === this.downSide ? fallBrace*.88+getUpBrace*.54 : getUpBrace*.24;
      const shoulderX = cycle*(.36+.41*pace)*this.run*(1-slideWeight*.66)+pose.shoulder*.36*foot.side
        -(foot.side !== kickLeg ? charge*.76 : 0)+kip*.85-knees*.29-brace*.66-braceArm*.86
        -this.stance*(.18+foot.side*this.sideStep*.33);
      const shoulderZ = foot.side*(.105+this.stance*.25+slideWeight*.28+this.dribble*.08+recoil*.57+brace*.24+braceArm*.60)
        +.22*this.bank+pose.shoulder*.38;
      const celebrationZ = foot.side*(kind === 1 ? left ? 1.35+Math.sin(this.clock*11)*.23 : .18 :
        kind === 2 || kind === 5 ? 1.4 : kind === 4 && !left ? .18 :
          canopy ? .52+raisedArm*(left ? -.17 : -.36) : .99);
      const celebrationX = kind === 3 || kind === 7 || (kind === 4 && left) ? -1.24 :
        canopy ? .16+.69*crouch-raisedArm*(left ? .76 : 2.62) : -.39;
      const tuck=context.holdFall ? down : 0;
      this.rotation(arm,lerp(shoulderX-tuck*1.18,this.pointDown ? left ? -.83 : .42 : celebrationX,this.celebrationWeight),
        -.075*this.bank*foot.side,lerp(shoulderZ+(down*.63-tuck*.81)*foot.side,this.pointDown ? foot.side*(left ? .13 : .45) : celebrationZ,this.celebrationWeight),alpha);
      this.rotation(arm.userData.elbow,lerp(.17+(pace*.74+.18*cycle)*this.run+.32*this.stance+Math.abs(pose.shoulder)*.29+knees*.51+recoil*.36+braceArm*.49,
        kind === 4 && left ? .13 : canopy ? .15+raisedArm*(left ? .91 : .54) : .65,this.celebrationWeight),0,0,alpha);
      this.rotation(arm.userData.wrist,-.06+cycle*.19*this.run-pose.shoulder*.11,
        foot.side*(.08+.17*this.celebrationWeight),-.12*this.bank,alpha);
      for (const [i,finger] of arm.userData.fingers.entries()) {
        const curl = left ? i===0 ? point*.13 : -point*1.34 : 0;
        finger.rotation.x = lerp(finger.rotation.x,curl,alpha);
      }
    }
    this.ready = true;
  }

  solve(leg, foot, kneel = 0) {
    const { clamp } = window.THREE.MathUtils;
    const v = this.rig;
    const { knee, ankle } = leg.userData;
    const thighLength = .411, shinLength = .24;
    // Convert the desired ankle point into pelvis space. The bend plane faces upfield.
    const direction = foot.hip.copy(foot.target).sub(v.hips.position).applyQuaternion(this.invPelvis).sub(leg.position);
    const distance = clamp(direction.length(),.176,.648);
    direction.normalize();
    const along = (thighLength*thighLength + distance*distance - shinLength*shinLength) / (2*distance);
    const bend = foot.bend.set(.13*foot.side,-.24*kneel,1);
    bend.addScaledVector(direction,-bend.dot(direction));
    if (bend.lengthSq()<.01) bend.copy(this.side).addScaledVector(direction,-this.side.dot(direction));
    bend.normalize();
    const joint = foot.knee.copy(direction).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,thighLength*thighLength-along*along)));
    foot.thighQ.setFromUnitVectors(this.down,foot.bend.copy(joint).normalize());
    foot.shinQ.setFromUnitVectors(this.down,foot.bend.copy(direction).multiplyScalar(distance).sub(joint).normalize());
    leg.quaternion.copy(foot.thighQ);
    knee.quaternion.copy(foot.thighQ).invert().multiply(foot.shinQ);
    ankle.quaternion.copy(foot.shinQ).invert().multiply(this.invPelvis).multiply(foot.shoeQ);
  }
}
