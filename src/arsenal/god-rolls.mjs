/**
 * Rule-based PvE/PvP recommendations over actually owned rolls. Scores traits, equipment context and synergies; it does not collect player statistics or claim community popularity.
 */
// Local, explainable heuristics for the best available OWNED roll, not popularity data.
const names=s=>new Set(s.toLowerCase().split('|'));
const PVE_CLEAR=names("Incandescent|Voltshot|Destabilizing Rounds|Jolting Feedback|Headstone|Hatchling|Kinetic Tremors|Explosive Payload|Firefly|Dragonfly|Chain Reaction|Rolling Storm|Burning Ambition|Meganeura|Crystalline Corpsebloom|Demoralize|Tear|Slice|Bewildering Burst|Ancillary Ordinance|Chill Clip|Explosive Head");
const PVE_DAMAGE=names("Bait and Switch|Elemental Honing|Aggregate Charge|One for All|Frenzy|Vorpal Weapon|Surrounded|Explosive Light|Controlled Burst|Firing Line|Focused Fury|Precision Instrument|Target Lock|Killing Tally|Rampage|Kill Clip|Mega Kill Clip|Desperate Measures|Swashbuckler|Adrenaline Junkie|Golden Tricorn|Paracausal Affinity|Binary Orbit|Gear Shift|All-Star|Chaos Reshaped|Master of Arms|Sword Logic|One-Two Punch|Trench Barrel|Reservoir Burst|Whirlwind Blade|Redirection|Cascade Point|High-Impact Reserves");
const PVE_AMMO=names("Reconstruction|Envious Arsenal|Envious Assassin|Rewind Rounds|Auto-Loading Holster|Fourth Time's the Charm|Triple Tap|Clown Cartridge|Overflow|Lead from Gold|Subsistence|Rapid Hit|Ambitious Assassin|Feeding Frenzy|Outlaw|Field Prep|Relentless Strikes|Supercharged Magazine|Trickle Charge|Lucky Shot|Impromptu Ammunition|Shoot to Loot|Air Trigger|Slideways");
const PVE_ABILITY=names("Demolitionist|Pugilist|Wellspring|Strategist|Collective Demolition|Collective Pugilism|Blast Distributor|Proximity Power|Attrition Orbs");
const PVE_SUPPORT=names("Heal Clip|Repulsor Brace|Rimestealer|Withering Gaze|Unrelenting|Dimensional Shift|Light Touch|Disruption Break|Demoralize");
const PVP_NEUTRAL=names("Lone Wolf|Opening Shot|Closing Time|Keep Away|Zen Moment|Eye of the Storm|Moving Target|Snapshot Sights|Quickdraw|Headseeker|Dynamic Sway Reduction|Tap the Trigger|Perpetual Motion|Slideshot|Slideways|Under Pressure|Firmly Planted|Threat Detector|Fragile Focus|Rangefinder|To the Pain|No Distractions|Hip-Fire Grip|Elemental Capacitor|Surplus|Well-Rounded|Impulse Amplifier|High-Impact Reserves|Precision Instrument|Explosive Payload|Rapid Hit|Stopping Power");
const PVP_KILL=names("Kill Clip|Mega Kill Clip|Killing Wind|Desperado|Heating Up|Adagio|Harmony|Onslaught|Master of Arms|Target Lock|High Ground|Rampage|Desperate Measures|Swashbuckler|Adrenaline Junkie|Paracausal Affinity");
const PVE_BOSS=names("Bait and Switch|Elemental Honing|Aggregate Charge|Explosive Light|Controlled Burst|Firing Line|Focused Fury|Target Lock|Surrounded|Vorpal Weapon|Killing Tally|Precision Instrument|Whirlwind Blade");
const PVP_RANGE=names("Opening Shot|Closing Time|Keep Away|Fragile Focus|Slideshot|Rangefinder");
const PVP_HANDLING=names("Quickdraw|Snapshot Sights|Lone Wolf|Threat Detector|Closing Time");
const PVE_RELOAD=names("Flared Magwell|Tactical Mag|Appended Mag|Extended Mag|Light Mag|Alloy Magazine|Assault Mag|Enhanced Battery|Ionized Battery|High-Velocity Rounds|Impact Casing|Spike Grenades|Burst Guard|Swordmaster's Guard|Arrowhead Brake|Fluted Barrel|Quick Launch|Smart Drift Control|Corkscrew Rifling|Flexible String|Compact Arrow Shaft|Magnetic Grenades");
const PVP_STATS=names("Accurized Rounds|Ricochet Rounds|High-Caliber Rounds|Rangefinder|Hammer-Forged Rifling|Smallbore|Fluted Barrel|Arrowhead Brake|Polygonal Rifling|Corkscrew Rifling|Projection Fuse|Particle Repeater|Assault Mag|Full Choke|Barrel Shroud|Quick Launch|Proximity Grenades|High-Velocity Rounds|Elastic String|Fiberglass Arrow Shaft|Straight Fletching|Short-Action Stock");
const SYNERGIES=[
 ['heal clip','incandescent',3,'Healing plus Solar add-clear'],
 ['repulsor brace','destabilizing rounds',4,'Void debuffs feed overshields'],
 ['demolitionist','adrenaline junkie',5,'Grenade energy feeds damage'],
 ['pugilist','swashbuckler',4,'Melee energy feeds damage'],
 ['stats for all','one for all',4,'Shared multi-target trigger'],
 ['headstone','rimestealer',4,'Stasis crystals feed Frost Armor'],
 ['chill clip','rimestealer',3,'Stasis control and survivability'],
 ['envious arsenal','bait and switch',5,'Weapon swapping feeds reload and damage'],
 ['auto-loading holster','bait and switch',3,'Weapon swapping supports burst damage'],
 ['reconstruction','bait and switch',3,'Overflowed magazine supports damage'],
 ['reconstruction','explosive light',2,'Ammo capacity supports burst damage']
];
const norm=v=>String(v||'').trim().toLowerCase().replace(/^enhanced\s+/,'');
const role=(c)=>/^trait\s*\d*$/i.test(c.label||'')||norm(c.type)==='trait'?'trait':/origin/i.test(c.label||c.type||'')?'origin':/frame|intrinsic/i.test(c.label||c.type||'')?'frame':'hardware';
function context(w){const type=norm(w.type),ammo=norm(w.ammo),heavy=ammo==='heavy'||/power/i.test(w.slot||''),special=ammo==='special'||/sniper|shotgun|fusion|trace rifle|glaive|grenade launcher/i.test(type);return {type,heavy,special,precision:/sniper|linear fusion|scout|hand cannon|pulse rifle|bow/i.test(type),close:/shotgun|sidearm|submachine|fusion/i.test(type),burst:heavy||special};}
/** Assign a mode- and weapon-context-dependent score and human-readable justification to one perk. */
export function scorePerk(p,c,w,mode){
 const name=norm(p.name),d=norm(p.description),k=role(c),x=context(w);
 let score=0,reason='';
 const favor=(n,why)=>{if(n>score){score=n;reason=why;}};
 if(k==='frame')return {score:0,reason:'Weapon frame'};
 if(k==='hardware'){
  if(mode==='pve'){
   if(PVE_RELOAD.has(name))favor(3,'Reload, reserves or handling');
   if(/magazine size|reload speed|handling|recoil direction|ammo capacity|impact damage/i.test(d))favor(2,'Sustained performance');
   if(/spike grenades|impact casing|assault mag/i.test(name)&&x.burst)favor(4,'Special/heavy damage or firing cadence');
  }else{
   if(PVP_STATS.has(name))favor(3,'Range, stability or handling');
   if(/increases? (range|stability|handling|aim assist)|improves? (range|stability|handling|accuracy)/i.test(d))favor(2,'Duel consistency');
   if(x.close&&/assault mag|barrel shroud|fluted barrel|full choke/i.test(name))favor(4,'Close-range handling and consistency');
   if(x.precision&&/accurized rounds|ricochet rounds|smallbore|hammer-forged|fluted barrel/i.test(name))favor(4,'Precision duel consistency');
  }
 }else if(mode==='pve'){
  if(PVE_CLEAR.has(name))favor(x.burst?8:12,'Add-clear and elemental effects');
  if(PVE_DAMAGE.has(name))favor(x.burst&&PVE_BOSS.has(name)?14:10,'Increased weapon damage');
  if(PVE_AMMO.has(name))favor(x.burst?12:10,'Ammo efficiency and sustained fire');
  if(PVE_ABILITY.has(name))favor(x.burst?7:10,'Ability energy and build synergy');
  if(PVE_SUPPORT.has(name))favor(10,'Survivability or team utility');
  if(/damage bonus|increases? (?:this weapon.s )?damage|increased damage|more damage/i.test(d))favor(5,'Damage bonus');
  if(/reload speed|reloads? (?:this|the) weapon|loads? (?:this weapon|the magazine)|refills?|from reserves|ammo/i.test(d))favor(4,'Ammo and reload utility');
  if(/grenade energy|melee energy|overshield|heal|restoration|weaken|scorch|jolt|sever|threadling|stasis crystal/i.test(d))favor(5,'Ability or elemental utility');
 }else{
  if(PVP_NEUTRAL.has(name))favor(11,'Neutral-game aim and consistency');
  if(PVP_KILL.has(name))favor(7,'Kill-chain damage or momentum');
  if(PVP_RANGE.has(name)&&!x.close)favor(12,'Range and precision in duels');
  if(PVP_HANDLING.has(name)&&x.burst)favor(13,'Fast aiming and close-range precision');
  if(/aim assist|aim down sight|target acquisition|flinch resistance|accuracy|stability|handling/i.test(d)&&!/combatants only/i.test(d))favor(5,'Duel consistency');
  if(/increased damage|damage bonus/i.test(d)&&!/combatants|powerful targets|bosses/i.test(d))favor(3,'Damage bonus');
  if(name==='headseeker'&&/pulse rifle/i.test(x.type))favor(13,'Pulse rifle precision forgiveness');
 }
 if(k==='origin')score*=.35;
 if(p.enhanced&&score>0)score+=.35;
 return {score,reason:reason||'Available owned perk'};
}
/** Score complementary trait pairs without considering combinations across different copies. */
function synergy(previous,next,mode,w){
 if(mode==='pve'){
  for(const [a,b,value,why] of SYNERGIES)if((previous.name===a&&next.name===b)||(previous.name===b&&next.name===a))return {score:value,reason:why};
  if(PVE_AMMO.has(previous.name)&&PVE_DAMAGE.has(next.name)||PVE_AMMO.has(next.name)&&PVE_DAMAGE.has(previous.name))return {score:2,reason:'Sustained fire plus damage'};
  if(PVE_CLEAR.has(previous.name)&&PVE_SUPPORT.has(next.name)||PVE_CLEAR.has(next.name)&&PVE_SUPPORT.has(previous.name))return {score:2,reason:'Add-clear plus utility'};
 }else if(PVP_NEUTRAL.has(previous.name)&&PVP_NEUTRAL.has(next.name))return {score:2,reason:'Complementary neutral-game perks'};
 return {score:0,reason:''};
}
const compare=(a,b)=>b.score-a.score||b.tier-a.tier||b.active-a.active||b.power-a.power||a.copyId.localeCompare(b.copyId);
/** Search feasible rolls per physical copy using bounded beam search; return the best scored selection and reason or null. */
export function recommendOwnedRoll(group,mode,perkFor){
 if(!group?.columns.length||!['pve','pvp'].includes(mode))return null;
 let best=null;
 for(const entry of group.entries){
  let beam=[{selection:{},score:0,active:0,traits:[],reasons:[],synergy:[],copyId:entry.copy.id,tier:entry.copy.gearTier||0,power:entry.copy.power||0}];
  for(const col of entry.columns){
   const k=role(col),options=col.ids.map(id=>{const p=perkFor(id)||{};return {id,name:norm(p.name),...scorePerk(p,col,group.definition,mode)};});
   // Non-trait slots are independent; evaluate all trait pairs on this exact copy.
   options.sort((a,b)=>b.score-a.score||Number(b.id===col.active)-Number(a.id===col.active)||a.id-b.id);
   const choices=k==='trait'?options:options.slice(0,1);const next=[];
   for(const state of beam)for(const option of choices){
    const bonuses=k==='trait'?state.traits.map(x=>synergy(x,option,mode,group.definition)).filter(x=>x.score):[];
    next.push({...state,selection:{...state.selection,[col.index]:option.id},score:state.score+option.score+bonuses.reduce((n,x)=>n+x.score,0),active:state.active+Number(option.id===col.active),traits:k==='trait'?[...state.traits,option]:state.traits,reasons:k==='trait'&&option.score>0?[...state.reasons,option.reason]:state.reasons,synergy:[...state.synergy,...bonuses.map(x=>x.reason)]});
   }
   beam=next.sort(compare).slice(0,128);
  }
  if(beam.length&&(!best||compare(beam[0],best)<0))best=beam[0];
 }
 return best?{...best,reason:[...new Set([...best.synergy,...best.reasons])].slice(0,2).join(' · ')||'Best available from your owned copies; limited perk choices.'}:null;
}
