// Original fictional skills for Floodlight 27. No match state or roster RNG is consumed here.
(() => {
  'use strict';
  const F = globalThis.FL ??= {};

  const positions = {
    ST:  {name:'Striker',primary:'Forward',role:'FW'},
    RW:  {name:'Right Wing',primary:'Forward',role:'FW'},
    LW:  {name:'Left Wing',primary:'Forward',role:'FW'},
    CAM: {name:'Center Attacking Midfielder',primary:'Midfielder',role:'MF'},
    CM:  {name:'Center Midfielder',primary:'Midfielder',role:'MF'},
    CDM: {name:'Center Defensive Midfielder',primary:'Midfielder',role:'MF'},
    RM:  {name:'Right Midfielder',primary:'Midfielder',role:'MF'},
    LM:  {name:'Left Midfielder',primary:'Midfielder',role:'MF'},
    CB:  {name:'Center Back',primary:'Defender',role:'DF'},
    RB:  {name:'Right Back',primary:'Defender',role:'DF'},
    LB:  {name:'Left Back',primary:'Defender',role:'DF'},
    GK:  {name:'Goalkeeper',primary:'Goalkeeper',role:'GK'}
  };
  const attributeGroups = [
    {code:'PAC',name:'Pace',fields:{acceleration:'Acceleration',sprintSpeed:'Sprint Speed'}},
    {code:'SHO',name:'Shooting',fields:{
      finishing:'Finishing',longShots:'Long Shots',penalties:'Penalties',positioning:'Positioning',
      shotPower:'Shot Power',volleys:'Volleys'
    }},
    {code:'PAS',name:'Passing',fields:{
      crossing:'Crossing',curve:'Curve',freeKicks:'Free Kicks',longPassing:'Long Passing',
      shortPassing:'Short Passing',vision:'Vision'
    }},
    {code:'DRI',name:'Dribbling',fields:{
      agility:'Agility',balance:'Balance',reactions:'Reactions',ballControl:'Ball Control',
      dribbling:'Dribbling',composure:'Composure'
    }},
    {code:'DEF',name:'Defending',fields:{
      defensiveAwareness:'Defensive Awareness',heading:'Heading',interceptions:'Interceptions',
      standingTackle:'Standing Tackle',slidingTackle:'Sliding Tackle'
    }},
    {code:'PHY',name:'Physicality',fields:{
      aggression:'Aggression',jumping:'Jumping',stamina:'Stamina',strength:'Strength'
    }},
    {code:'GK',name:'Goalkeeping',fields:{
      diving:'Diving',handling:'Handling',kicking:'Kicking',gkPositioning:'Positioning',reflexes:'Reflexes'
    }}
  ];

  // Baselines for a 78-rated player, in each group's field order above.
  // Mirrored positions share a starting point. Individual strengths differ on either flank.
  const winger = {
    PAC:[88,85], SHO:[76,73,69,78,74,69], PAS:[80,79,65,66,75,75],
    DRI:[86,81,76,82,84,74], DEF:[35,52,38,32,26], PHY:[53,65,76,60]
  };
  const wideMidfielder = {
    PAC:[82,82], SHO:[70,72,65,74,73,65], PAS:[82,78,69,74,78,76],
    DRI:[80,78,76,79,80,74], DEF:[59,58,61,57,54], PHY:[66,66,87,66]
  };
  const fullback = {
    PAC:[82,84], SHO:[53,62,55,64,69,51], PAS:[80,68,54,71,75,69],
    DRI:[77,76,76,75,73,72], DEF:[77,68,78,80,81], PHY:[76,74,88,73]
  };
  const profiles = {
    RW:winger, LW:winger, RM:wideMidfielder, LM:wideMidfielder, RB:fullback, LB:fullback,
    ST:{
      PAC:[78,80], SHO:[84,74,78,83,81,79], PAS:[62,68,62,59,72,69],
      DRI:[75,73,80,78,76,82], DEF:[31,79,32,29,24], PHY:[69,80,73,79]
    },
    CAM:{
      PAC:[77,73], SHO:[75,79,73,79,76,73], PAS:[76,82,78,79,84,87],
      DRI:[81,79,78,83,82,80], DEF:[44,55,50,45,40], PHY:[58,61,75,63]
    },
    CM:{
      PAC:[72,70], SHO:[67,75,67,71,75,65], PAS:[72,76,72,82,85,81],
      DRI:[75,76,78,81,77,80], DEF:[70,62,74,72,65], PHY:[73,67,83,72]
    },
    CDM:{
      PAC:[66,70], SHO:[57,69,61,62,76,56], PAS:[64,66,60,78,82,74],
      DRI:[68,72,78,77,71,78], DEF:[81,74,83,81,75], PHY:[83,76,82,81]
    },
    CB:{
      PAC:[63,69], SHO:[38,50,52,41,70,43], PAS:[48,50,44,70,74,61],
      DRI:[60,64,78,69,58,74], DEF:[84,81,80,82,78], PHY:[81,83,74,85]
    },
    GK:{
      PAC:[47,48], SHO:[13,16,30,14,52,15], PAS:[19,22,21,57,61,48],
      DRI:[53,48,79,42,23,69], DEF:[22,18,26,19,16], PHY:[38,76,42,73],
      GK:[79,77,73,81,81]
    }
  };
  const emergencyKeeper = [10,11,13,10,12];
  const groups = attributeGroups.map(({code,fields}) => [code,Object.keys(fields)]);
  const clamp = value => Math.min(100,Math.max(0,value));

  function playerProfile(position,rating,seed) {
    // Use an independent random sequence so adding a skill never changes the next player's identity.
    let state = seed || 1;
    function vary(range) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return ((state >>> 0)/2147483648 - 1)*range;
    }
    const {primary,role} = positions[position];
    const profile = profiles[position];
    const attributes = {}, ratings = {};
    // Some players trade physical presence for quick feet, even at the same overall rating.
    const speed = vary(6);
    const style = {acceleration:speed,sprintSpeed:speed,agility:speed,strength:-speed,heading:-speed};
    for (const [code,keys] of groups) {
      const baseline = profile[code] ?? emergencyKeeper;
      const specialty = vary(5);
      let total = 0;
      for (const [i,key] of keys.entries()) {
        const base = baseline[i];
        // Overall quality has less influence on rarely used skills such as a striker's handling.
        const quality = (rating-78)*Math.min(1,base/75);
        const value = clamp(Math.round(base+quality+specialty+(style[key] ?? 0)+vary(6)));
        attributes[key] = value;
        total += value;
      }
      ratings[code] = Math.round(total/keys.length);
    }
    // Players and substitutes share immutable skill data. Fitness belongs to a single match.
    return {position,primaryPosition:primary,role,attributes:Object.freeze(attributes),ratings:Object.freeze(ratings)};
  }

  function ability(player,key) {
    const value = player?.attributes?.[key];
    return Number.isFinite(value) ? clamp(value)/100 : .75;
  }

  Object.assign(F,{positions,attributeGroups,playerProfile,ability});
})();
