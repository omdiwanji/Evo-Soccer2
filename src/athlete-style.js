const EVO_CLASSIC_HAIRSTYLES = [
  ['sweep','Center part'],['spiked','Two-tone wild'],['slick','Slick back'],
  ['long','Long layers'],['crop','Messy fringe'],['braid','Tied braid'],
  ['undercut','Swept undercut'],['tail','High ponytail']
];
const EVO_HAIRSTYLES = [
  ['striker','Striker Spikes'], ['crown','Wild Crown'], ['curtain','Curtain Flow'],
  ['rival','Side-Swept Rival'], ['wolf','Wolf Cut'], ['knot','Low Samurai Knot'],
  ['fade','Undercut Fade'], ['ace','Slicked-Back Ace'], ['texture','Short Textured Crop'],
  ['wavy','Wavy Prodigy'], ['cornrows','Braided Cornrows'], ['mane','Long Flowing Mane'],
  ...EVO_CLASSIC_HAIRSTYLES
];
const EVO_HAIR_COLORS = [
  ['Ink','#16161c'],['Chestnut','#48291e'],['Sand blond','#d0a16a'],['Indigo','#283966'],
  ['Silver','#b8c7dd'],['Crimson','#7a2836'],['Moss','#345355'],['Plum','#523762']
];
const EVO_EYE_COLORS = [
  ['Ocean','#437ed0'],['Slate','#53677d'],['Hazel','#ad803d'],['Amber','#d78b33'],
  ['Emerald','#368b6a'],['Violet','#7952bc'],['Ruby','#a83d50'],['Ice','#68cbdc']
];
const EVO_AURAS = {
  off:{name:'Off',color:0x16223b},
  puzzle:{name:'EVO Puzzle Aura',color:0x00a8ff},
  monster:{name:'Crimson Monster',color:0xff692d},
  speed:{name:'Leaf Speed',color:0x70d64b},
  water:{name:'Tidal Flow Aura',color:0x36d7ff},
  icebound:{name:'Icebound Aura',color:0xc7f3ff},
  neon:{name:'Neon RGB Aura',color:0xad71ff}
};
const EVO_EYE_EXPRESSIONS = {
  focused:{name:'Focused Striker',height:1,tilt:.13,brow:0},
  sharp:{name:'Sharp Predator',height:.78,tilt:.28,brow:-.003},
  calm:{name:'Calm Prodigy',height:1.14,tilt:.045,brow:.006},
  fierce:{name:'Fierce Rival',height:.92,tilt:.34,brow:-.010}
};

/* The Locker, match actor, and shop mannequin share the same appearance application. */
function applyAthleteAppearance(visual,look,squad) {
  visual.setUniform(squad?.[0] ?? look.primary,squad?.[1] ?? look.secondary,look.pattern);
  visual.setNumber(look.number);
  visual.setCompression(look.compression,look.sleeve,look.leggings);
  visual.setSkin(look.skin);
  visual.setHair(look.hair,look.hairStyle,look.hairTip,look.hairDye);
  visual.setEyes(look.eyes,look.eyeShape,look.eyeGlow);
  visual.setHeadgear(look.headgear);
  visual.setAura(look.aura);
  visual.setBoots(look.boots,look.bootStyle);
}
