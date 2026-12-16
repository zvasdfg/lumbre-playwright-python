import test from 'node:test';

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {initialConfiguration as base, configurationSchema, issues, compatibleFuels, defaultTemperature} from '../static/fire-plan-model.ts';
import {QUICK_COOKS} from '../data/quick-cooks.ts';
const source=readFileSync(new URL('../static/fire-plan-fuel.tsx',import.meta.url),'utf8').replaceAll('"./fire-plan-model"',JSON.stringify(new URL('../static/fire-plan-model.ts',import.meta.url).href));
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.React}}).outputText;
const {estimateFuel,kettleFuelReference,fuelAvailability}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const quickSource=readFileSync(new URL('../static/quick-fire-estimate.ts',import.meta.url),'utf8')
  .replaceAll('"./fire-plan-model.ts"',JSON.stringify(new URL('../static/fire-plan-model.ts',import.meta.url).href))
  .replaceAll('"./fire-plan-fuel.tsx"',JSON.stringify('data:text/javascript;base64,'+Buffer.from(js).toString('base64')));
const quickJs=ts.transpileModule(quickSource,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {estimateQuickFire,quickFireAlternatives,PORK_RIB_OVEN_PROFILE,QUICK_FIRE_EQUIPMENT}=await import('data:text/javascript;base64,'+Buffer.from(quickJs).toString('base64'));
const smokedRibs={goal:'ahumar',method:'indirecto',tempC:125,hours:5};

test('quick fire uses the existing kettle reference and does not invent a smoking recarga',()=>{
  const oven=estimateQuickFire(PORK_RIB_OVEN_PROFILE,'kettle');
  assert.equal(oven.kind,'briquettes');
  assert.equal(oven.configuration.kettleDiameter,'57');
  assert.equal(oven.kettle.total,48);
  const ribs=estimateQuickFire(smokedRibs,'kettle');
  assert.equal(ribs.kind,'budget');
  assert.equal(ribs.estimate.extrapolated,true);
  assert.deepEqual(ribs.estimate,estimateFuel(ribs.configuration));
  const direct=estimateQuickFire({goal:'asar',method:'directo',tempC:220,hours:.3},'kettle');
  assert.equal(direct.initialBriquettes,30);
  assert.equal(direct.kind,'budget');
});

test('quick fire requests conditional equipment confirmation and does not estimate impossible setups',()=>{
  const unconfirmed=estimateQuickFire(smokedRibs,'kamado');
  assert.equal(unconfirmed.kind,'confirmation');
  assert.equal(unconfirmed.configuration.fuelType,'carbon');
  const confirmed=estimateQuickFire(smokedRibs,'kamado',true);
  assert.equal(confirmed.kind,'budget');
  assert.deepEqual(confirmed.estimate,estimateFuel(confirmed.configuration));
  assert.equal(estimateQuickFire(smokedRibs,'abierta',true).kind,'unsupported');
  assert.equal(estimateQuickFire(smokedRibs,'gas_lp').kind,'confirmation');
  assert.equal(estimateQuickFire(smokedRibs,'gas_natural',true).estimate.unit,'m³');
});

test('alternatives keep the cooking method and separate equipment needing confirmation',()=>{
  const smoked=quickFireAlternatives(smokedRibs,'horno_electrico');
  assert.deepEqual(smoked.ready,['kettle','ahumador','offset','pellets']);
  assert.deepEqual(smoked.conditional,['kamado','gas_lp','gas_natural']);
  const oven=quickFireAlternatives(PORK_RIB_OVEN_PROFILE,'abierta');
  assert.ok(oven.ready.includes('horno_electrico'));
  assert.ok(oven.conditional.includes('offset'));
  for(const profile of [...QUICK_COOKS.map(cook=>cook.fire),PORK_RIB_OVEN_PROFILE]){
    const choices=Object.keys(QUICK_FIRE_EQUIPMENT);
    for(const current of choices){
      if(estimateQuickFire(profile,current).kind!=='unsupported') continue;
      const {ready,conditional}=quickFireAlternatives(profile,current);
      assert.ok(ready.length);
      for(const choice of choices){
        const {kind}=estimateQuickFire(profile,choice);
        assert.equal(ready.includes(choice),['budget','briquettes','electric'].includes(kind),choice);
        assert.equal(conditional.includes(choice),kind==='confirmation',choice);
        if(conditional.includes(choice)) assert.notEqual(estimateQuickFire(profile,choice,true).kind,'unsupported',choice);
      }
    }
  }
});

test('quick offset budgets leña only; electric ribs do not estimate fuel',()=>{
  const offset=estimateQuickFire(smokedRibs,'offset');
  assert.equal(offset.kind,'budget');
  assert.equal(offset.configuration.fuelType,'lena');
  assert.equal(offset.configuration.fuelStartup,'');
  assert.equal(offset.estimate.startup,0);
  assert.deepEqual(offset.estimate,estimateFuel(offset.configuration));
  assert.equal(PORK_RIB_OVEN_PROFILE.tempC,177);
  assert.equal(PORK_RIB_OVEN_PROFILE.hours,2);
  assert.deepEqual(estimateQuickFire(PORK_RIB_OVEN_PROFILE,'horno_electrico'),{kind:'electric'});
  assert.equal(estimateQuickFire(smokedRibs,'horno_electrico').kind,'unsupported');
  assert.ok(Object.values(QUICK_FIRE_EQUIPMENT).every(choice=>choice.label));
});

test('every shared preparation builds a schema-valid quick kettle configuration',()=>{
  for (const prep of QUICK_COOKS) {
    const projection=estimateQuickFire(prep.fire,'kettle');
    assert.ok(['budget','briquettes'].includes(projection.kind),prep.id);
    assert.ok(configurationSchema.safeParse(projection.configuration).success,prep.id);
  }
});
test('simple charcoal estimates explicitly use Lumbre assumptions; hours still required',()=>{
  assert.equal(estimateFuel({...base,durationHours:'2'}).extrapolated,true);
  assert.match(estimateFuel({...base,fuelRate:'1'}).reason,/horas/);
});
test('manual quantity adds warmup, startup and a separately rounded reserve',()=>{
  const e=estimateFuel({...base,durationHours:'2',fuelRate:'0,5',fuelStartup:'1',preheatMinutes:'30'});
  assert.equal(e.high,2.3);assert.equal(e.reserve,.6);assert.equal(e.total,2.9);
  assert.ok(Math.abs(e.total-e.high-e.reserve)<1e-9);
});
test('zero warmup is respected; blank migrates to 30 minutes',()=>{
  assert.equal(estimateFuel({...base,durationHours:'2',fuelRate:'1',preheatMinutes:'0'}).high,2);
  assert.equal(configurationSchema.parse({equipment:'kettle',fuelType:'carbon',cookingStyle:'directo'}).preheatMinutes,'30');
});
test('pellet references retain published bands and mark intermediate interpolation',()=>{
  const c={...base,equipment:'pellets',fuelType:'pellets',cookingStyle:'indirecto',goal:'ahumar',durationHours:'2',temperature:'120'};
  assert.equal(estimateFuel(c).total,3.2);
  assert.equal(estimateFuel({...c,unit:'F',temperature:'248'}).total,3.2);
  assert.ok(estimateFuel({...c,temperature:'160'}).total>3.2);
  assert.ok(estimateFuel({...c,temperature:'160'}).total<6.3);
  assert.equal(estimateFuel({...c,temperature:'120–250'}).total,6.3);
  assert.equal(estimateFuel({...c,temperature:'250'}).total,6.3);
  assert.ok(estimateFuel({...c,temperature:'180'}).source.includes('Weber'));
});
test('manual rate overrides reference; stages use an explicit temperature envelope',()=>{
  const c={...base,equipment:'pellets',fuelType:'pellets',cookingStyle:'indirecto',durationHours:'2',temperature:'120'};
  assert.equal(estimateFuel({...c,fuelRate:'2'}).total,6.3);
  assert.equal(estimateFuel({...c,stages:[{name:'Humo',method:'indirecto',temperature:'120',duration:'2h',notes:''}]}).total,3.2);
});
test('invalid and incompatible entries cannot calculate; units remain distinct',()=>{
  for(const fuelRate of ['0','-1','NaN','Infinity','101','1e2']) assert.ok(issues({...base,fuelRate}).length);
  assert.match(estimateFuel({...base,equipment:'gas',fuelType:'carbon',durationHours:'2',fuelRate:'1'}).reason,/Corrige/);
  assert.equal(estimateFuel({...base,equipment:'gas',fuelType:'gas_natural',durationHours:'2',fuelRate:'1'}).unit,'m³');
});

test('kettle reference preserves source units and excludes unsupported smoking/sequences',()=>{
  for(const [diameter,initial,extra,kg] of [['47',20,16,.6],['57',30,16,.6],['67',40,24,.84]]) {
    const c={...base,kettleDiameter:diameter,fuelType:'briquetas',cookingStyle:'indirecto',capabilityVerified:true,durationHours:'2.5'};
    const r=kettleFuelReference(c);
    assert.equal(r.initial,initial);assert.equal(r.additions,extra);assert.equal(r.charcoalKg,kg);
    assert.equal(kettleFuelReference({...c,goal:'ahumar'}),null);
    assert.equal(kettleFuelReference({...c,cookingStyle:'dos_zonas'}),null);
    assert.equal(kettleFuelReference({...c,fuelRate:'1'}),null);
  }
});
test('kettle shopping total includes separately identified reserve',()=>{
  const c={...base,fuelType:'briquetas',cookingStyle:'indirecto',durationHours:'4'};
  const r=kettleFuelReference(c);
  assert.deepEqual([r.initial,r.additions,r.session,r.reserve,r.total],[30,24,54,14,68]);
  assert.match(fuelAvailability(c).detail,/68 briquetas/);
  for (const kettleDiameter of ['47','57','67']) for(const durationHours of ['0.5','1','2.5','4','48']) {
    const e=kettleFuelReference({...c,kettleDiameter,durationHours});
    assert.equal(e.total,e.initial+e.additions+e.reserve);
    assert.equal(e.reserve,Math.ceil(e.session*.25));
  }
});
test('preview distinguishes extrapolation, missing hours, manual and invalid budgets',()=>{
  assert.match(fuelAvailability(base).title,/Lumbre/);
  assert.match(fuelAvailability({...base,fuelType:'briquetas',cookingStyle:'indirecto'}).detail,/Introduce las horas/);
  assert.match(fuelAvailability({...base,goal:'ahumar',cookingStyle:'indirecto'}).title,/Lumbre/);
  assert.match(fuelAvailability({...base,fuelRate:'1'}).title,/tu consumo/);
  assert.match(fuelAvailability({...base,equipment:'gas',fuelType:'gas_lp'}).title,/Lumbre/);
  assert.match(fuelAvailability({...base,equipment:'gas',fuelType:'carbon'}).title,/Revisa/);
});
test('all supported valid simple combinations provide finite ordered budgets without manual inputs',()=>{
  let checked=0;
  for(const [equipment,fuels] of Object.entries(compatibleFuels)) for(const fuelType of fuels)
  for(const goal of ['asar','ahumar','hornear']) for(const cookingStyle of ['directo','indirecto','dos_zonas']) {
    const c={...base,equipment,fuelType,goal,cookingStyle,durationHours:'4',temperature:defaultTemperature(goal,cookingStyle),capabilityVerified:true,fuelVerified:true,smokeVerified:true};
    if(issues(c).length) continue;
    const e=estimateFuel(c); checked++;
    assert.ok(!('reason' in e),JSON.stringify(c));
    assert.ok(Number.isFinite(e.total)&&e.low>0&&e.low<=e.high&&e.total>=e.high);
    assert.ok(Math.abs(e.total-Math.max(e.high,Math.ceil((e.minimum-1e-9)*10)/10)-e.reserve)<1e-8);
    assert.ok(e.sourceUrl.startsWith('https://'));
  }
  assert.ok(checked>60); console.log('Automatic fuel budgets checked:',checked);
});
test('estimated consumption responds to hours, temperature, size and fuel; C/F equivalent',()=>{
  const c={...base,durationHours:'2'};
  const e=estimateFuel(c);
  assert.ok(estimateFuel({...c,durationHours:'6'}).high>e.high);
  assert.ok(estimateFuel({...c,temperature:'300'}).high>e.high);
  assert.ok(estimateFuel({...c,kettleDiameter:'67'}).high>e.high);
  assert.equal(estimateFuel({...c,temperature:'428',unit:'F'}).high,e.high);
  assert.ok(estimateFuel({...c,fuelType:'lena',fuelVerified:true}).high>e.high);
  assert.equal(estimateFuel({...c,equipment:'gas',fuelType:'gas_natural'}).unit,'m³');
});
